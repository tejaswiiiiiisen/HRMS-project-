'use client';

import React, { useState, useEffect } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import CommandPalette from './CommandPalette';
import { usePathname, useRouter } from 'next/navigation';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { logOut } from '@/store/authSlice';
import { logoutUser } from '@/services/authService';
import { Button } from '@/components/ui/Button';
import { AlertTriangle, CreditCard, LogOut, Mail, Shield } from 'lucide-react';
import { cn } from '@/utils/cn';
import {
    getSubscriptionCheck,
    isSubscriptionExpired,
    canAccessPathWhenSubscriptionExpired,
} from '@/utils/subscription';

export default function MainLayoutWrapper({ children }: { children: React.ReactNode }) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const pathname = usePathname();
    const router = useRouter();
    const { company } = useAppSelector((state) => state.settings);
    const { user } = useAppSelector((state) => state.auth);

    const role = user?.role?.toLowerCase() || '';
    const isSuperAdmin = role === 'superadmin';
    const isAdmin = role === 'admin' || role === 'superadmin';
    const subscriptionExpired = isSubscriptionExpired(company?.subscription);
    const { reason } = getSubscriptionCheck(company?.subscription);

    useEffect(() => {
        if (!company || subscriptionExpired) return;

        if (pathname.startsWith('/subscription-expired')) {
            router.replace('/dashboard');
            return;
        }

        const plan = company.subscription?.plan || 'Growth';
        const isProfessionalOrEnterprise = plan === 'Professional' || plan === 'Enterprise';
        const isEnterprise = plan === 'Enterprise';

        if (pathname.startsWith('/assets') && !isProfessionalOrEnterprise) {
            router.replace('/dashboard');
        } else if (pathname.startsWith('/ai-assistant') && !isProfessionalOrEnterprise) {
            router.replace('/dashboard');
        } else if (pathname.startsWith('/payroll') && !isProfessionalOrEnterprise) {
            router.replace('/dashboard');
        } else if (pathname.startsWith('/recruitment') && !isEnterprise) {
            router.replace('/dashboard');
        }
    }, [pathname, company, router, subscriptionExpired]);

    useEffect(() => {
        if (!subscriptionExpired || !company?.subscription) return;
        if (!isSuperAdmin) return;

        const isAllowed = canAccessPathWhenSubscriptionExpired(pathname, isSuperAdmin);
        if (!isAllowed) {
            router.replace('/subscription');
        }
    }, [subscriptionExpired, company, isSuperAdmin, pathname, router]);

    const dispatch = useAppDispatch();
    const handleLogout = async () => {
        try {
            await logoutUser();
        } catch {
            // continue local cleanup
        }
        dispatch(logOut());
        router.push('/login');
    };

    const showModal = subscriptionExpired && !canAccessPathWhenSubscriptionExpired(pathname, isSuperAdmin) && company?.subscription;
    const hideChrome = subscriptionExpired && pathname.startsWith('/subscription-expired');

    return (
        <div className="flex h-screen bg-white overflow-hidden dark:bg-gray-950">
            {/* Global Command Palette (Cmd + K) */}
            <CommandPalette />

            {!hideChrome && (
                <Sidebar
                    isOpen={isSidebarOpen}
                    onClose={() => setIsSidebarOpen(false)}
                />
            )}

            <div 
                className={cn(
                    "flex-1 flex flex-col min-w-0",
                    hideChrome ? "md:ml-0" : (isSidebarOpen ? "md:ml-[250px]" : "md:ml-[76px]")
                )}
                style={{
                    transition: 'margin-left 280ms cubic-bezier(0.25, 1, 0.5, 1)',
                    willChange: 'margin-left'
                }}
            >
                {!hideChrome && (
                    <Header 
                        onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)} 
                        isSidebarOpen={isSidebarOpen}
                    />
                )}

                <main className={cn(
                    "flex-1 overflow-y-auto bg-gray-50/80 dark:bg-gray-950",
                    hideChrome ? "p-0" : "p-4 md:p-6 lg:p-8"
                )}>
                    <div key={pathname} className="animate-page-transition w-full">
                        {children}
                    </div>
                </main>
            </div>

            {/* Subscription lockout removed to allow unrestricted workspace usage */}
        </div>
    );
}