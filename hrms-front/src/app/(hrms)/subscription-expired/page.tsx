'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CreditCard, LogOut, Mail, Shield } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { getSubscriptionCheck } from '@/utils/subscription';
import { logoutUser } from '@/services/authService';
import { useAppDispatch } from '@/store/hooks';
import { logOut } from '@/store/authSlice';
import { Button } from '@/components/ui/Button';

function SubscriptionExpiredContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const dispatch = useAppDispatch();
    const { user } = useAppSelector((state) => state.auth);
    const { company } = useAppSelector((state) => state.settings);

    const role = user?.role?.toLowerCase() || 'employee';
    const isAdmin = role === 'admin' || role === 'superadmin';
    const urlReason = searchParams.get('reason');
    const { reason: settingsReason, label } = getSubscriptionCheck(company?.subscription);
    const reason = urlReason === 'trial_expired' || urlReason === 'plan_expired'
        ? urlReason
        : (settingsReason || 'plan_expired');
    const isTrial = reason === 'trial_expired';

    const handleLogout = async () => {
        try {
            await logoutUser();
        } catch {
            // continue local cleanup
        }
        dispatch(logOut());
        router.push('/login');
    };

    return (
        <main className="min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-10">
            <div className="max-w-lg w-full bg-white dark:bg-gray-900 border border-gray-150 dark:border-gray-800 rounded-3xl shadow-xl shadow-gray-100/50 dark:shadow-none p-8 md:p-10 text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
                <div className="w-16 h-16 bg-amber-50 dark:bg-amber-950/30 text-amber-500 rounded-2xl flex items-center justify-center mx-auto">
                    <AlertTriangle className="w-8 h-8" />
                </div>

                <div className="space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
                        {label || (isTrial ? 'Free Trial Ended' : 'Subscription Ended')}
                    </p>
                    <h1 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">
                        {isTrial ? 'Your 3-Day Free Trial Has Ended' : 'Your Plan Has Expired'}
                    </h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 font-medium leading-relaxed">
                        {isAdmin ? (
                            isTrial ? (
                                <>Your workspace trial period is over. Purchase a plan to restore full access for your organization.</>
                            ) : (
                                <>Your organization&apos;s subscription is no longer active. Renew or upgrade your plan to continue using HRMS.</>
                            )
                        ) : (
                            <>Your organization&apos;s {isTrial ? 'free trial' : 'subscription'} has ended. Please contact your workspace administrator to renew or upgrade the plan.</>
                        )}
                    </p>
                </div>

                {company?.subscription?.plan && (
                    <div className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-gray-50/80 dark:bg-gray-950/40 p-4 text-left space-y-2">
                        <div className="flex justify-between text-xs">
                            <span className="text-gray-400 font-bold uppercase tracking-wider">Previous Plan</span>
                            <span className="font-black text-[#6D5DFD]">{company.subscription.plan}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                            <span className="text-gray-400 font-bold uppercase tracking-wider">Organization</span>
                            <span className="font-bold text-gray-700 dark:text-gray-300">{company.companyName}</span>
                        </div>
                    </div>
                )}

                <div className="flex flex-col gap-3 pt-2">
                    {isAdmin ? (
                        <Link href="/subscription">
                            <Button className="w-full py-5 text-sm font-black bg-[#6D5DFD] hover:bg-[#5b4eed] text-white flex items-center justify-center gap-2 rounded-xl shadow-lg shadow-[#6D5DFD]/20">
                                <CreditCard className="w-4 h-4" />
                                Manage Subscription &amp; Upgrade
                            </Button>
                        </Link>
                    ) : (
                        <div className="flex items-center justify-center gap-2 text-xs font-semibold text-gray-500 dark:text-gray-400 bg-blue-50/80 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30 rounded-xl px-4 py-3">
                            <Mail className="w-4 h-4 text-[#6D5DFD] shrink-0" />
                            <span>Ask your admin to renew the workspace subscription.</span>
                        </div>
                    )}

                    <Button
                        type="button"
                        variant="outline"
                        onClick={handleLogout}
                        className="w-full py-5 text-sm font-bold flex items-center justify-center gap-2 rounded-xl"
                    >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                    </Button>
                </div>

                <p className="text-[10px] text-gray-400 font-bold flex items-center justify-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-emerald-500" />
                    Workspace access is paused until the subscription is active again.
                </p>
            </div>
        </main>
    );
}

export default function SubscriptionExpiredPage() {
    return (
        <Suspense fallback={
            <main className="min-h-[calc(100vh-5rem)] flex items-center justify-center">
                <div className="w-8 h-8 border-4 border-[#6D5DFD] border-t-transparent rounded-full animate-spin" />
            </main>
        }>
            <SubscriptionExpiredContent />
        </Suspense>
    );
}
