'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setCredentials, logOut } from '@/store/authSlice';
import { setCompanySettings } from '@/store/settingsSlice';
import { fetchCurrentUser } from '@/services/authService';
import apiClient from '@/services/apiClient';
import { Loader2 } from 'lucide-react';
import Cookies from 'js-cookie';
import { useTheme } from 'next-themes';
import {
    canAccessPathWhenSubscriptionExpired,
    getSubscriptionExpiryReason,
    isSubscriptionExpired,
} from '@/utils/subscription';

const isPublicRoute = (pathname: string): boolean => {
    const PUBLIC_ROUTES = [
        '/',
        '/login',
        '/signup',
        '/hrms-login',
        '/kiosk',
        '/privacy-policy',
        '/terms-and-conditions',
        '/privacy',
        '/about',
        '/blog',
        '/contact',
        '/features',
        '/pricing',
        '/checkout-privacy',
        '/checkout-terms',
        '/register-company',
        '/payment-success',
        '/subscription-expired'
    ];
    return PUBLIC_ROUTES.includes(pathname) || pathname.startsWith('/careers');
};

export default function AuthInitializer({ children }: { children: React.ReactNode }) {
    const dispatch = useAppDispatch();
    const persistedUser = useAppSelector((state) => state.auth.user);
    const [isHydrated, setIsHydrated] = useState(false);
    const isFirstRun = useRef(true);
    const { setTheme } = useTheme();

    useEffect(() => {
        if (persistedUser?.profile?.settings?.theme) {
            setTheme(persistedUser.profile.settings.theme);
        }
    }, [persistedUser, setTheme]);

    useEffect(() => {
        if (typeof window !== 'undefined' && persistedUser?.mustChangePassword) {
            const isOnSecuritySettings = window.location.pathname === '/settings' && window.location.search === '?tab=security';
            if (!isOnSecuritySettings) {
                window.location.href = '/settings?tab=security';
            }
        }
    }, [persistedUser]);

    useEffect(() => {
        if (!isFirstRun.current) return;
        isFirstRun.current = false;

        const hydrateAuth = async () => {
            const STATIC_COMPLIANCE_ROUTES = [
                '/privacy-policy',
                '/terms-and-conditions',
                '/privacy',
                '/checkout-privacy',
                '/checkout-terms'
            ];
            
            const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
            const isComplianceRoute = STATIC_COMPLIANCE_ROUTES.includes(pathname);
            const isCustomerRoute = pathname.startsWith('/billing') || pathname.startsWith('/subscriptions');
            
            if (isCustomerRoute || isComplianceRoute) {
                setIsHydrated(true);
                return;
            }

            const token = typeof window !== 'undefined' ? localStorage.getItem('hrms_token') : null;
            const cachedUserStr = typeof window !== 'undefined' ? localStorage.getItem('hrms_user') : null;
            let cachedUser: { role?: string } | null = null;
            try {
                if (cachedUserStr) cachedUser = JSON.parse(cachedUserStr);
            } catch (e) {}

            const resolvedRole = (persistedUser?.role || cachedUser?.role || '').toLowerCase();
            let loadedSettings: { subscription?: { plan?: string; status?: string; expiryDate?: string; isFreeTrial?: boolean; trialExpiryDate?: string | null; hasUsedFreeTrial?: boolean } | null } | null = null;

            // Hydrate global company settings
            try {
                const settingsRes = await apiClient.get('/settings/company', { timeout: 4000 }).catch(() => null);
                const settings = settingsRes?.data?.data;
                loadedSettings = settings;
                if (settings) {
                    dispatch(setCompanySettings(settings));
                    if (settings.brandColor) {
                        document.documentElement.style.setProperty('--primary-color', settings.brandColor);
                    }
                    if (settings.subscription?.hasUsedFreeTrial) {
                        Cookies.set('has_used_free_trial', 'true', { expires: 3650, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' });
                    }
                }
            } catch (e) {
                // Silently ignore settings fetch failure on boot
            }

            if (token && (persistedUser || cachedUser)) {
                try {
                    // apiClient will automatically attempt a refresh if the access token is expired.
                    const verifiedUser = await fetchCurrentUser();
                    localStorage.setItem('hrms_user', JSON.stringify(verifiedUser)); 
                    dispatch(setCredentials({ user: verifiedUser }));

                    if (verifiedUser?.mustChangePassword) {
                        const isOnSecuritySettings = window.location.pathname === '/settings' && window.location.search === '?tab=security';
                        if (!isOnSecuritySettings) {
                            window.location.href = '/settings?tab=security';
                            return;
                        }
                    }

                    // Keep cookies in sync for edge middleware
                    const currentToken = localStorage.getItem('hrms_token');
                    if (currentToken) {
                        Cookies.set('hrms_token', currentToken, { expires: 7, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' });
                    }
                    if (verifiedUser?.role) {
                        Cookies.set('hrms_role', verifiedUser.role.toLowerCase(), { expires: 7, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' });
                    }

                    // Client-side automatic redirect if user is on /login with valid session
                    const isAuthRoute = window.location.pathname.startsWith('/login');
                    if (isAuthRoute) {
                        const searchParams = new URLSearchParams(window.location.search);
                        const redirectTo = searchParams.get('redirect_to') || '/dashboard';
                        window.location.href = redirectTo;
                    }
                } catch (error) {
                    // If we reach this catch block, the token is dead AND the refresh failed.
                    console.log("Session verification failed. Logging out.");
                    dispatch(logOut());
                    sessionStorage.removeItem('hrms_user');
                    sessionStorage.removeItem('hrms_token');
                    sessionStorage.removeItem('hrms_refreshToken');
                    sessionStorage.removeItem('persist:employeeAuth');
                    sessionStorage.removeItem('persist:customerAuth');
                    localStorage.removeItem('hrms_user');
                    localStorage.removeItem('hrms_token');
                    localStorage.removeItem('hrms_refreshToken');
                    Cookies.remove('hrms_token', { path: '/' });
                    Cookies.remove('hrms_role', { path: '/' });
                    
                    // CRITICAL: Prevent zombie state if we are on a protected route
                    if (typeof window !== 'undefined' && !isPublicRoute(window.location.pathname)) {
                        window.location.href = '/login?error=session_expired';
                    }
                } finally {
                    setIsHydrated(true);
                }
            } else {
                // If there's no user cached, they are a guest.
                dispatch(logOut());
                sessionStorage.removeItem('hrms_user');
                sessionStorage.removeItem('hrms_token');
                sessionStorage.removeItem('hrms_refreshToken');
                sessionStorage.removeItem('persist:employeeAuth');
                sessionStorage.removeItem('persist:customerAuth');
                localStorage.removeItem('hrms_user');
                localStorage.removeItem('hrms_token');
                localStorage.removeItem('hrms_refreshToken');
                Cookies.remove('hrms_token', { path: '/' });
                Cookies.remove('hrms_role', { path: '/' });

                if (typeof window !== 'undefined' && !isPublicRoute(window.location.pathname)) {
                    window.location.href = '/login?error=session_expired';
                } else {
                    setIsHydrated(true);
                }
            }
        };

        hydrateAuth();
    }, [dispatch, persistedUser]);

    if (!isHydrated) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950 transition-colors duration-300">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-500" />
            </div>
        );
    }

    return <>{children}</>;
}