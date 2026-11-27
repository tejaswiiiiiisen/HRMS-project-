'use client';

import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, Loader2, AlertCircle, LogIn, CheckCircle2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAppDispatch } from '@/store/hooks';
import { setCredentials } from '@/store/authSlice';
import { setCompanySettings } from '@/store/settingsSlice';
import { loginUser } from '@/services/authService';
import apiClient from '@/services/apiClient';
import { getSubscriptionExpiryReason, isSubscriptionExpired } from '@/utils/subscription';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import Link from 'next/link';
import Cookies from 'js-cookie';

export default function UnifiedLoginForm() {
    const router = useRouter();
    const dispatch = useAppDispatch();
    
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [infoMessage, setInfoMessage] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const registered = params.get('registered');
            const err = params.get('error');
            if (registered === 'true') {
                setInfoMessage('Workspace registered successfully! Please sign in with your administrator email and password.');
            } else if (err === 'session_expired') {
                setError('Your session has expired. Please sign in again.');
            } else if (err === 'subscription_expired') {
                setError('Your organization subscription or free trial has ended. Sign in to view renewal options.');
            }
        }
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsLoading(true);
        
        try {
            const data = await loginUser({ email, password });
            const raw = data.user;
            
            // Store tokens
            if (data.accessToken) {
                localStorage.setItem('hrms_token', data.accessToken);
                Cookies.set('hrms_token', data.accessToken, { expires: 7, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' });
            }
            if (data.refreshToken) {
                localStorage.setItem('hrms_refreshToken', data.refreshToken);
            }
            if (data.user?.role) {
                Cookies.set('hrms_role', data.user.role.toLowerCase(), { expires: 7, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' });
            }
            
            // Normalize Mongoose _id to frontend id
            const user = {
                ...raw,
                id: String((raw as any)._id || raw.id || ''),
            };
            
            dispatch(setCredentials({ user }));

            try {
                const settingsRes = await apiClient.get('/settings/company');
                const settings = settingsRes.data?.data;
                if (settings) {
                    dispatch(setCompanySettings(settings));
                }

                if (isSubscriptionExpired(settings?.subscription)) {
                    const reason = getSubscriptionExpiryReason(settings?.subscription) || 'plan_expired';
                    router.push(`/subscription-expired?reason=${reason}`);
                    return;
                }
            } catch {
                if (data.subscription && !data.subscription.isActive) {
                    const reason = data.subscription.reason || 'plan_expired';
                    router.push(`/subscription-expired?reason=${reason}`);
                    return;
                }
            }

            // Redirect based on role
            const role = user.role?.toLowerCase();
            if (role === 'admin' || role === 'hr' || role === 'employee' || role === 'manager') {
                router.push('/dashboard');
            } else {
                router.push('/dashboard');
            }
        } catch (err: any) {
            setError(err.message || 'Invalid credentials or server error.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="bg-white dark:bg-gray-900 p-8 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-800 animate-in fade-in zoom-in-95 duration-300">
            <div className="mb-8 text-center">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 tracking-tight">
                    Workspace Member Login
                </h1>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 font-medium">
                    Sign in with your organization credentials
                </p>
            </div>
            
            {error && (
                <div className="mb-6 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm rounded-lg flex items-center justify-center gap-2 font-medium">
                    <AlertCircle size={18} className="shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {infoMessage && (
                <div className="mb-6 p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 text-sm rounded-lg flex items-center justify-center gap-2 font-medium">
                    <CheckCircle2 size={18} className="shrink-0" />
                    <span>{infoMessage}</span>
                </div>
            )}
            
            {/* Demo Quick Fill Switcher */}
            <div className="mb-6 bg-gray-50 dark:bg-gray-800/60 p-3 rounded-xl border border-gray-150 dark:border-gray-700">
                <p className="text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2.5 text-center">
                    Quick Demo Credentials (Click to fill)
                </p>
                <div className="grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setEmail('maynard.wunsch.admin1@hrms.com');
                            setPassword('Admin@123');
                        }}
                        className="text-left px-2.5 py-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-[#6D5DFD] dark:hover:border-[#6D5DFD] transition-all group"
                    >
                        <div className="text-[11px] font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1">
                            <span>👑 Admin / Super</span>
                        </div>
                        <div className="text-[9.5px] text-gray-400 truncate">Admin@123</div>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setEmail('elias.leuschke.hr1@hrms.com');
                            setPassword('HR@123');
                        }}
                        className="text-left px-2.5 py-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-[#6D5DFD] dark:hover:border-[#6D5DFD] transition-all group"
                    >
                        <div className="text-[11px] font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1">
                            <span>🧑‍💼 HR</span>
                        </div>
                        <div className="text-[9.5px] text-gray-400 truncate">HR@123</div>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setEmail('carey.schroeder.manager1@hrms.com');
                            setPassword('Manager@123');
                        }}
                        className="text-left px-2.5 py-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-[#6D5DFD] dark:hover:border-[#6D5DFD] transition-all group"
                    >
                        <div className="text-[11px] font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1">
                            <span>👔 Manager</span>
                        </div>
                        <div className="text-[9.5px] text-gray-400 truncate">Manager@123</div>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setEmail('bessie.hackett.employee1@hrms.com');
                            setPassword('Employee@123');
                        }}
                        className="text-left px-2.5 py-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-[#6D5DFD] dark:hover:border-[#6D5DFD] transition-all group"
                    >
                        <div className="text-[11px] font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1">
                            <span>👨‍💻 Employee</span>
                        </div>
                        <div className="text-[9.5px] text-gray-400 truncate">Employee@123</div>
                    </button>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-1.5">
                    <label className="text-sm font-bold text-gray-700 dark:text-gray-300">Email Address</label>
                    <Input
                        type="email"
                        placeholder="name@company.com"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="text-gray-900 dark:text-gray-100"
                    />
                </div>
                
                <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                        <label className="text-sm font-bold text-gray-700 dark:text-gray-300">Password</label>
                        <Link href="/forgot-password" className="text-xs font-bold text-[#6D5DFD] dark:text-[#8B7BFF] hover:underline">
                            Forgot Password?
                        </Link>
                    </div>
                    <div className="relative">
                        <Input
                            type={showPassword ? "text" : "password"}
                            placeholder="••••••••"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="pr-10 text-gray-900 dark:text-gray-100"
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </div>
                </div>
                
                <Button
                    type="submit"
                    variant="primary"
                    className="w-full py-6 text-base font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#6D5DFD]/20 dark:shadow-none bg-[#6D5DFD] hover:bg-[#5b4eed]"
                    disabled={isLoading}
                >
                    {isLoading ? <Loader2 className="animate-spin w-5 h-5" /> : (
                        <>
                            <LogIn size={18} />
                            Sign In
                        </>
                    )}
                </Button>
            </form>
            
            <div className="mt-8 pt-6 border-t border-gray-100 dark:border-gray-800">
                <p className="text-center text-sm text-gray-500 dark:text-gray-400 font-medium">
                    Don&apos;t have a workspace yet?{' '}
                    <Link href="/register-company" className="text-[#6D5DFD] dark:text-[#8B7BFF] font-bold hover:underline">
                        Register Company
                    </Link>
                </p>
            </div>
        </div>
    );
}
