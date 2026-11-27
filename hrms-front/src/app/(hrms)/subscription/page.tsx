'use client';

import React, { useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { getSubscriptionCheck, isSubscriptionExpired } from '@/utils/subscription';
import apiClient from '@/services/apiClient';
import { useRouter } from 'next/navigation';
import {
    CreditCard, Shield, Users, CheckCircle2,
    Building2, Sparkles,
    Mail, Phone, Clock, RefreshCw,
    AlertTriangle, Loader2, History, Plus, X, Lock, Activity, Zap, Star, TrendingUp,
    Copy, MoreHorizontal
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { usePermission } from '@/hooks/usePermission';
import { toast } from 'sonner';

/* ------------------------------------------------------------------ */
/*  Animated Counter Hook                                               */
/* ------------------------------------------------------------------ */
function useCountUp(target: number, duration = 900) {
    const [count, setCount] = useState(0);
    useEffect(() => {
        let start = 0;
        const step = target / (duration / 16);
        const timer = setInterval(() => {
            start += step;
            if (start >= target) { setCount(target); clearInterval(timer); }
            else setCount(Math.floor(start));
        }, 16);
        return () => clearInterval(timer);
    }, [target, duration]);
    return count;
}

/* ------------------------------------------------------------------ */
/*  Animated progress bar                                               */
/* ------------------------------------------------------------------ */
function AnimatedProgress({ value, color = '#6D5DFD' }: { value: number; color?: string }) {
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const t = setTimeout(() => setWidth(Math.min(value, 100)), 120);
        return () => clearTimeout(t);
    }, [value]);
    const danger = value >= 90;
    const warn = value >= 75;
    const bg = danger ? '#f43f5e' : warn ? '#f59e0b' : color;
    return (
        <div className="w-full h-3 bg-gray-100 dark:bg-gray-850 rounded-full overflow-hidden">
            <div
                style={{ width: `${width}%`, background: `linear-gradient(90deg, ${bg}aa, ${bg})`, transition: 'width 1.2s cubic-bezier(0.16, 1, 0.3, 1)' }}
                className="h-full rounded-full relative"
            >
                <div className="absolute right-1 top-0 bottom-0 w-1 rounded-full bg-white/30 animate-pulse" />
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Stat mini card                                                       */
/* ------------------------------------------------------------------ */
function StatCard({ label, value, accent }: { label: string; value: React.ReactNode; accent?: string }) {
    return (
        <div 
            className="relative p-4 rounded-2xl border bg-white/80 dark:bg-gray-900/80 border-gray-100 dark:border-gray-800 transition-all duration-300 group overflow-hidden hover:-translate-y-1"
            style={{ 
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02), 0 2px 4px -1px rgba(0, 0, 0, 0.01)'
            }}
        >
            <div 
                className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
                style={{ background: `radial-gradient(ellipse at top left, ${accent || '#6D5DFD'}15, transparent 70%)` }} 
            />
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-transparent group-hover:bg-gradient-to-r transition-all duration-350" style={{ backgroundImage: `linear-gradient(90deg, transparent, ${accent || '#6D5DFD'}, transparent)` }} />
            <span className="text-xs font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest block mb-1">{label}</span>
            <span className="text-2xl font-black block" style={{ color: accent || '#6D5DFD' }}>{value}</span>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Section Header                                                       */
/* ------------------------------------------------------------------ */
function SectionHeader({ icon, title, badge, action }: { icon: React.ReactNode; title: string; badge?: React.ReactNode; action?: React.ReactNode }) {
    return (
        <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-800">
            <h2 className="text-lg font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-500/10 flex items-center justify-center border border-violet-100 dark:border-violet-500/20">
                    {icon}
                </span>
                {title}
            </h2>
            <div className="flex items-center gap-2">
                {badge}
                {action}
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Info Row                                                             */
/* ------------------------------------------------------------------ */
function InfoRow({ label, value, icon, accent }: { label: string; value: React.ReactNode; icon?: React.ReactNode; accent?: string }) {
    const getHoverClass = () => {
        if (!accent) return 'hover:from-gray-100 hover:via-gray-50/50 hover:to-transparent dark:hover:from-gray-800/40 dark:hover:via-gray-800/10';
        if (accent === '#6D5DFD') return 'hover:from-violet-100 hover:via-violet-50/50 hover:to-transparent dark:hover:from-violet-950/40 dark:hover:via-violet-950/10';
        if (accent === '#3b82f6') return 'hover:from-blue-100 hover:via-blue-50/50 hover:to-transparent dark:hover:from-blue-950/40 dark:hover:via-blue-950/10';
        if (accent === '#10b981') return 'hover:from-emerald-100 hover:via-emerald-50/50 hover:to-transparent dark:hover:from-emerald-950/40 dark:hover:via-emerald-950/10';
        return 'hover:from-violet-100 hover:via-violet-50/50 hover:to-transparent dark:hover:from-violet-950/40 dark:hover:via-violet-950/10';
    };
    return (
        <div className={cn("flex flex-col gap-0.5 py-2.5 border-b border-gray-50 dark:border-gray-850/60 last:border-0 px-2 rounded-xl -mx-2 transition-all duration-250 hover:bg-gradient-to-r hover:translate-x-0.5", getHoverClass())}>
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{label}</span>
            <span className="text-sm font-bold flex items-center gap-1.5 mt-0.5" style={accent ? { color: accent } : { color: '' }}>
                {icon && <span className="text-gray-400 shrink-0">{icon}</span>}
                {value}
            </span>
        </div>
    );
}

const getHistoryRowHoverStyles = (type: string) => {
    if (type === 'Base Plan') {
        return 'hover:from-blue-100 hover:via-blue-50/50 hover:to-transparent dark:hover:from-blue-950/40 dark:hover:via-blue-950/10';
    }
    return 'hover:from-purple-100 hover:via-purple-50/50 hover:to-transparent dark:hover:from-purple-950/40 dark:hover:via-purple-950/10';
};

const getCompanyLogoUrl = (url?: string) => {
    if (!url) return '';
    if (url.startsWith('http') || url.startsWith('/_next') || url.startsWith('data:')) return url;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
    const baseHost = apiUrl.replace(/\/api\/?$/, '');
    const cleanUrl = url.startsWith('/') ? url : `/${url}`;
    return `${baseHost}${cleanUrl}`;
};

const plans = [
    {
        id: 'Growth',
        name: 'Growth Plan',
        desc: 'Perfect for startups and small teams looking for core HR management.',
        priceMonthly: 6,
        priceYearly: 58,
        priceMonthlyINR: 499,
        priceYearlyINR: 4790,
        limit: 'Up to 50 active employees',
        features: [
            'Employee Directory & Profiles',
            'Attendance & Leave Management',
            'Projects & Tasks Management',
            'Company Policies & Notices',
            'Holiday Management'
        ]
    },
    {
        id: 'Professional',
        name: 'Professional Plan',
        desc: 'Built for scaling organizations needing advanced HR automation.',
        priceMonthly: 12,
        priceYearly: 115,
        priceMonthlyINR: 999,
        priceYearlyINR: 9590,
        limit: 'Up to 250 active employees',
        features: [
            'Everything in Growth Plan',
            'Leave & Attendance check-ins',
            'Automated Payroll Calculations',
            'Asset Management Tracker',
            'AI Assistant integration'
        ]
    },
    {
        id: 'Enterprise',
        name: 'Enterprise Plan',
        desc: 'Complete B2B HR management suite for large enterprises.',
        priceMonthly: 36,
        priceYearly: 345,
        priceMonthlyINR: 2999,
        priceYearlyINR: 28790,
        limit: 'Up to 500 active employees',
        features: [
            'AI Recruitment Portal & Screening',
            'AI Video Interview screening',
            'Slack Integration & Webhooks',
            'Dedicated SLA Support'
        ]
    }
];

const PlanCard = ({
    plan,
    customer,
    billingCycle,
    subscriptionExpired,
    setSelectedPlanForPurchase,
    setModalType,
    setIsRazorpayOpen
}: {
    plan: any;
    customer: any;
    billingCycle: string;
    subscriptionExpired: boolean;
    setSelectedPlanForPurchase: (id: string) => void;
    setModalType: (type: 'plan' | 'addon') => void;
    setIsRazorpayOpen: (open: boolean) => void;
}) => {
    const isCurrent = customer.subscriptionPlan === plan.id;
    const isYearly = billingCycle === 'Yearly';
    const priceUSD = isYearly ? plan.priceYearly : plan.priceMonthly;
    const priceINR = isYearly ? plan.priceYearlyINR : plan.priceMonthlyINR;
    let btnText = `Select ${plan.name}`;
    let isBtnDisabled = false;

    if (isCurrent) {
        if (subscriptionExpired) {
            btnText = `Renew ${plan.name}`;
        } else {
            btnText = 'Current Active Plan';
            isBtnDisabled = true;
        }
    } else {
        btnText = subscriptionExpired ? `Select ${plan.name}` : `Upgrade to ${plan.id}`;
    }


    return (
        <div
            className={`p-6 rounded-3xl border transition-all duration-300 flex flex-col justify-between space-y-6 relative ${
                isCurrent && !subscriptionExpired
                    ? 'border-[#6D5DFD] bg-blue-50/10 dark:bg-[#6D5DFD]/5 ring-2 ring-[#6D5DFD]/20 shadow-md'
                    : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 hover:-translate-y-1 hover:shadow-xl'
            }`}
        >
            {plan.id === 'Professional' && (
                <span className="absolute -top-3 right-6 px-3 py-1 bg-[#6D5DFD] text-white text-[10px] font-black uppercase tracking-wider rounded-full shadow-md">
                    Most Popular
                </span>
            )}

            {isCurrent && subscriptionExpired && (
                <span className="absolute -top-3 left-6 px-3 py-1 bg-amber-500 text-white text-[10px] font-black uppercase tracking-wider rounded-full shadow-md animate-pulse">
                    Last Active Plan / Previously Purchased
                </span>
            )}

            <div className="space-y-5">
                {/* Plan name + price row */}
                <div className="flex justify-between items-start gap-3">
                    <div>
                        <h3 className="text-lg font-black text-gray-900 dark:text-white leading-tight">{plan.name}</h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-semibold mt-1.5 leading-relaxed">{plan.desc}</p>
                    </div>
                    <div className="text-right shrink-0">
                        <span className="text-2xl font-black text-emerald-500 block leading-none">
                            ${priceUSD}
                            <span className="text-sm text-gray-400 font-bold">/{isYearly ? 'yr' : 'mo'}</span>
                        </span>
                        <span className="text-xs text-gray-400 font-semibold block mt-1">
                            ₹{priceINR.toLocaleString('en-IN')}/{isYearly ? 'yr' : 'mo'}
                        </span>
                    </div>
                </div>

                {/* Capacity */}
                <div className="border-t border-gray-100 dark:border-gray-800/80 pt-4">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1.5">Workspace Capacity</span>
                    <span className="text-sm font-bold text-gray-700 dark:text-gray-300 block">{plan.limit}</span>
                </div>

                {/* Features */}
                <div className="space-y-2.5">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Key Features</span>
                    <ul className="space-y-2 text-xs font-semibold text-gray-600 dark:text-gray-400">
                        {plan.features.map((feat: string, idx: number) => (
                            <li key={idx} className="flex items-center gap-2">
                                <span className="text-emerald-500 shrink-0 text-sm">✔</span>
                                {feat}
                            </li>
                        ))}
                    </ul>
                </div>
            </div>

            <button
                type="button"
                disabled={isBtnDisabled}
                onClick={() => {
                    setSelectedPlanForPurchase(plan.id);
                    setModalType('plan');
                    setIsRazorpayOpen(true);
                }}
                className={`w-full py-3.5 rounded-xl font-bold text-sm transition-all duration-200 cursor-pointer ${
                    isBtnDisabled
                        ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 cursor-not-allowed border border-gray-200/50 dark:border-gray-700/50'
                        : isCurrent
                        ? 'bg-[#1C54EC] hover:bg-[#1242c7] text-white shadow-md'
                        : 'bg-[#6D5DFD] hover:bg-[#5b4eed] text-white shadow-md'
                }`}
            >
                {btnText}
            </button>
        </div>
    );
};

/* ------------------------------------------------------------------ */
/*  Main Page                                                            */
/* ------------------------------------------------------------------ */
export default function SubscriptionManagementPage() {
    const dispatch = useAppDispatch();
    const router = useRouter();
    const { user, isAuthenticated } = useAppSelector((state) => state.auth);
    const { company } = useAppSelector((state) => state.settings);
    const subscriptionExpired = isSubscriptionExpired(company?.subscription);
    const { reason: expiryReason, label: expiryLabel } = getSubscriptionCheck(company?.subscription);

    const [customer, setCustomer] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [fetchError, setFetchError] = useState<string | null>(null);
    const [hasSubscription, setHasSubscription] = useState<boolean>(true);
    const [mounted, setMounted] = useState(false);
    const [isLogoZoomed, setIsLogoZoomed] = useState(false);

    const [selectedSlots, setSelectedSlots] = useState<number>(10);
    const [isRazorpayOpen, setIsRazorpayOpen] = useState(false);
    const [isPurchasing, setIsPurchasing] = useState(false);
    const [purchaseError, setPurchaseError] = useState<string | null>(null);
    const [purchaseSuccess, setPurchaseSuccess] = useState<string | null>(null);
    const [payMethod, setPayMethod] = useState<'card' | 'upi' | 'netbanking'>('card');
    const [simulatedCardNumber, setSimulatedCardNumber] = useState('4111 1111 1111 1111');
    const [simulatedUpiId, setSimulatedUpiId] = useState('');
    
    // Add states for plan selection, billing cycle, and modalType
    const [billingCycle, setBillingCycle] = useState<'Monthly' | 'Yearly'>('Monthly');
    const [modalType, setModalType] = useState<'addon' | 'plan'>('addon');
    const [selectedPlanForPurchase, setSelectedPlanForPurchase] = useState<string | null>(null);

    const role = user?.role?.toLowerCase() || 'employee';
    const isAuthorized = role === 'superadmin';

    // Strict RBAC — Only admin can access subscription management
    useEffect(() => {
        setMounted(true);
        if (isAuthenticated && !isAuthorized) {
            router.replace('/dashboard?error=unauthorized');
        }
    }, [isAuthenticated, isAuthorized, router]);

    useEffect(() => {
        if (!isAuthorized) return;
        const fetchSubscriptionProfile = async () => {
            try {
                const response = await apiClient.get('/customers/profile');
                if (response.data && response.data.success) {
                    setCustomer(response.data.customer);
                    setHasSubscription(true);
                } else {
                    setFetchError('Failed to fetch subscription profile.');
                }
            } catch (err: any) {
                if (err.response?.status === 404) setHasSubscription(false);
                else setFetchError(err.response?.data?.message || err.message || 'Failed to load subscription details.');
            } finally {
                setIsLoading(false);
            }
        };
        fetchSubscriptionProfile();
    }, [dispatch, isAuthorized]);

    useEffect(() => {
        if (customer?.name) setSimulatedUpiId(`${customer.name.toLowerCase().replace(/\s+/g, '')}@upi`);
    }, [customer]);

    const getAddonPrice = (slots: number) => {
        if (slots === 10) return 99;
        if (slots === 25) return 199;
        if (slots === 50) return 349;
        return 0;
    };

    const getAddonPriceUSD = (slots: number) => {
        if (slots === 10) return 1.20;
        if (slots === 25) return 2.40;
        if (slots === 50) return 4.20;
        return 0;
    };

    const handleBuyAddon = async () => {
        setIsPurchasing(true); setPurchaseError(null); setPurchaseSuccess(null);
        await new Promise((r) => setTimeout(r, 1500));
        try {
            const response = await apiClient.post('/customers/buy-addon', { slots: selectedSlots });
            if (response.data?.success) {
                setCustomer(response.data.customer);
                setPurchaseSuccess(`Successfully purchased +${selectedSlots} Employee slots!`);
                setTimeout(() => { setIsRazorpayOpen(false); setPurchaseSuccess(null); }, 2000);
            } else {
                setPurchaseError(response.data?.message || 'Payment verification failed.');
            }
        } catch (err: any) {
            setPurchaseError(err.response?.data?.message || err.message || 'An error occurred during payment.');
        } finally {
            setIsPurchasing(false);
        }
    };

    const handleBuyPlan = async () => {
        if (!selectedPlanForPurchase) return;
        setIsPurchasing(true);
        setPurchaseError(null);
        setPurchaseSuccess(null);

        // Simulate network latency for checkout validation
        await new Promise((resolve) => setTimeout(resolve, 1500));

        try {
            const response = await apiClient.post('/customers/change-plan', { 
                planId: selectedPlanForPurchase,
                billingCycle: billingCycle
            });
            if (response.data && response.data.success) {
                setCustomer(response.data.customer);
                setPurchaseSuccess(`Successfully upgraded/renewed to ${selectedPlanForPurchase} Plan!`);
                setTimeout(() => {
                    setIsRazorpayOpen(false);
                    setPurchaseSuccess(null);
                    window.location.reload();
                }, 2000);
            } else {
                setPurchaseError(response.data?.message || "Payment verification failed.");
            }
        } catch (err: any) {
            setPurchaseError(err.response?.data?.message || err.message || "An error occurred during payment.");
        } finally {
            setIsPurchasing(false);
        }
    };


    const getEmployeeLimits = () => {
        if (!customer) {
            return {
                baseLimit: 50,
                additionalSlots: 0,
                totalCapacity: 50,
                currentCount: 0
            };
        }
        const baseLimit = customer.subscriptionPlan === 'Growth' ? 50 : (customer.subscriptionPlan === 'Professional' ? 250 : (customer.subscriptionPlan === 'Enterprise' ? 500 : Infinity));
        const additionalSlots = customer.addonSlots || 0;
        const totalCapacity = baseLimit === Infinity ? Infinity : baseLimit + additionalSlots;
        const currentCount = customer.employeeCount || 0;
        return { baseLimit, additionalSlots, totalCapacity, currentCount };
    };

    const { baseLimit, additionalSlots, totalCapacity, currentCount } = getEmployeeLimits();
    const usagePercent = totalCapacity === Infinity ? 0 : Math.round((currentCount / totalCapacity) * 100);
    const seatsRemaining = totalCapacity === Infinity ? Infinity : Math.max(totalCapacity - currentCount, 0);
    const countedSeats = useCountUp(currentCount, 800);
    const countedTotal = useCountUp(totalCapacity === Infinity ? 0 : totalCapacity, 800);

    const fmt = (d: any) => {
        if (!d) return 'N/A';
        try {
            const dt = new Date(d);
            return isNaN(dt.getTime()) ? 'N/A' : dt.toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        } catch { return 'N/A'; }
    };
    const fmtDate = (d: any) => {
        if (!d) return 'N/A';
        try {
            const dt = new Date(d);
            return isNaN(dt.getTime()) ? 'N/A' : dt.toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });
        } catch { return 'N/A'; }
    };
    const remainDays = (expiryDateString: any) => {
        if (!expiryDateString) return 'N/A';
        try {
            const expiry = new Date(expiryDateString);
            if (isNaN(expiry.getTime())) return 'N/A';
            const now = new Date();
            const diffTime = expiry.getTime() - now.getTime();
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (diffDays <= 0) return 'Expired';
            if (diffDays === 1) return '1 day left';
            return `${diffDays} days left`;
        } catch (e) {
            return 'N/A';
        }
    };

    const calculateRemainingDays = remainDays;
    const formatDate = fmt;
    const formatDateOnly = fmtDate;

    const getBasePlanPrice = (plan: string, cycle: string) => {
        const isYearly = cycle?.toLowerCase() === 'yearly';
        if (plan === 'Growth') return isYearly ? 58 : 6;
        if (plan === 'Professional') return isYearly ? 230 : 24;
        if (plan === 'Enterprise') return isYearly ? 345 : 36;
        return 0;
    };

    const getBasePlanPriceINR = (plan: string, cycle: string) => {
        const isYearly = cycle?.toLowerCase() === 'yearly';
        if (plan === 'Growth') return isYearly ? 4790 : 499;
        if (plan === 'Professional') return isYearly ? 9590 : 999;
        if (plan === 'Enterprise') return isYearly ? 28790 : 2999;
        return 0;
    };

    const isOnFreeTrial = customer?.isFreeTrial === true;
    const validUntilDate = customer ? (customer.trialExpiryDate || customer.expiryDate) : null;
    const basePlanPrice = customer ? (isOnFreeTrial ? 0 : getBasePlanPrice(customer.subscriptionPlan, customer.billingCycle)) : 0;
    const addonsTotal = customer ? (customer.addons || []).reduce((sum: number, addon: any) => sum + getAddonPriceUSD(addon.slots), 0) : 0;
    const totalAmountPaid = isOnFreeTrial ? 0 : basePlanPrice + addonsTotal;

    const getPaymentHistory = () => {
        if (!customer) return [];
        const history: any[] = [];

        // 1. Base Plan Purchases from history
        if (customer.planHistory && customer.planHistory.length > 0) {
            customer.planHistory.forEach((item: any) => {
                const isFree = item.price === 0;
                history.push({
                    date: item.purchaseDate,
                    name: isFree
                        ? `${item.plan} Plan — 3-Day Free Trial`
                        : `${item.plan} Plan License (${item.billingCycle || 'Monthly'})`,
                    type: 'Base Plan',
                    price: isFree ? 0 : getBasePlanPrice(item.plan, item.billingCycle || 'Monthly'),
                    isFree: isFree,
                    transactionId: item.transactionId || 'N/A',
                    status: item.status || 'Paid'
                });
            });
        } else if (customer.subscriptionPlan) {
            // Fallback for legacy customer records
            history.push({
                date: customer.purchaseDate || customer.createdAt,
                name: isOnFreeTrial
                    ? `${customer.subscriptionPlan} Plan — 3-Day Free Trial`
                    : `${customer.subscriptionPlan} Plan License`,
                type: 'Base Plan',
                price: isOnFreeTrial ? 0 : basePlanPrice,
                isFree: isOnFreeTrial,
                transactionId: customer.transactionId || 'N/A',
                status: customer.paymentStatus || 'Paid'
            });
        }

        // 2. Add-on Purchases
        if (customer.addons && customer.addons.length > 0) {
            customer.addons.forEach((addon: any) => {
                history.push({
                    date: addon.purchaseDate,
                    name: addon.name,
                    type: 'Add-on',
                    price: addon.price,
                    transactionId: addon.transactionId,
                    status: 'Paid'
                });
            });
        }

        // Sort descending by date
        return history.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    };
    const paymentHistory = getPaymentHistory();

    const getPlanConfig = () => {
        if (!customer) return { maxEmployees: 0, price: '', type: '', features: [], color: '#6D5DFD' };
        const isYearly = customer.billingCycle?.toLowerCase() === 'yearly';
        if (customer.subscriptionPlan === 'Growth') {
            return {
                maxEmployees: 50,
                price: isYearly ? '$58/yr' : '$6/mo',
                type: 'B2B Growth SaaS License',
                color: '#3b82f6',
                features: [
                    'Up to 50 Employees',
                    'Employee Directory & Profiles',
                    'Attendance & Leave Management',
                    'Projects & Tasks Management',
                    'Company Policies & Notices',
                    'Asset Management (Locked)',
                    'Payroll Calculations (Locked)',
                    'AI Recruitment Portal (Locked)',
                    'AI Assistant (Locked)'
                ]
            };
        }
        if (customer.subscriptionPlan === 'Professional') {
            return {
                maxEmployees: 250,
                price: isYearly ? '$230/yr' : '$24/mo',
                type: 'B2B Professional SaaS License',
                color: '#6D5DFD',
                features: [
                    'Up to 250 Employees',
                    'Employee Directory & Profiles',
                    'Attendance & Leave Management',
                    'Projects & Tasks Management',
                    'Company Policies & Notices',
                    'Asset Management Tracker',
                    'Automatic Payroll Calculation',
                    'AI Assistant Client',
                    'AI Recruitment Portal (Locked)'
                ]
            };
        }
        return {
            maxEmployees: 500,
            price: isYearly ? '$345/yr' : '$36/mo',
            type: 'B2B Enterprise License',
            color: '#8b5cf6',
            features: [
                'Up to 500 Employees',
                'Employee Directory & Profiles',
                'Attendance & Leave Management',
                'Projects & Tasks Management',
                'Company Policies & Notices',
                'Asset Management Tracker',
                'Automatic Payroll Calculation',
                'AI Assistant Client',
                'AI Recruitment Portal & Screening',
                'Slack Integration'
            ]
        };
    };
    const planConfig = getPlanConfig();

    /* loading */
    if (!mounted || isLoading) {
        if (mounted && !isAuthorized) return null;
        return (
            <div className="min-h-[60vh] flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 rounded-full border-4 border-violet-500/20 border-t-violet-500 animate-spin" />
                    <span className="text-sm font-bold text-gray-400 animate-pulse">Loading subscription...</span>
                </div>
            </div>
        );
    }

    if (fetchError || !customer) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center bg-transparent">
                <div className="text-center space-y-2">
                    <p className="text-red-500 font-bold">{fetchError || "Subscription not found."}</p>
                    <p className="text-xs text-gray-500">Please contact support if this issue persists.</p>
                </div>
            </div>
        );
    }

    if (!isAuthorized) return null;

    /* no subscription */
    if (!hasSubscription) return (
        <main className="min-h-[calc(100vh-5rem)] py-10 px-4 md:px-8">
            <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-6 duration-500">
                <div className="relative p-6 md:p-8 rounded-3xl overflow-hidden border border-amber-200/60 dark:border-amber-800/30 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 shadow-xl">
                    <div className="absolute -top-20 -right-20 w-60 h-60 rounded-full bg-amber-400/10 blur-[80px] pointer-events-none" />
                    <div className="flex items-center gap-4 relative">
                        <div className="w-14 h-14 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center shadow-lg shadow-amber-200/50 dark:shadow-none shrink-0">
                            <AlertTriangle className="w-7 h-7 text-white" />
                        </div>
                        <div>
                            <h1 className="text-2xl font-black text-gray-900 dark:text-white">No Active Subscription</h1>
                            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Your organization is running on a local workspace without an active cloud subscription.</p>
                        </div>
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {[
                        { name: 'Growth Plan', price: '₹499/mo', color: '#3b82f6', features: ['Up to 50 employees', 'Core HR Directory', 'Leave Management', 'Basic Payroll'], cta: 'Activate Growth Plan' },
                        { name: 'Professional Plan', price: '₹1,999/mo', color: '#6D5DFD', popular: true, features: ['Up to 250 employees', 'Leave & Attendance', 'Automated Payroll', 'AI Interviews & Analytics'], cta: 'Activate Professional Plan' }
                    ].map((plan) => (
                        <div key={plan.name} className={cn("relative p-6 rounded-3xl border bg-white dark:bg-gray-900 shadow-lg flex flex-col justify-between overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-xl", plan.popular ? 'border-violet-300 dark:border-violet-700/50 ring-2 ring-violet-500/20' : 'border-gray-100 dark:border-gray-800')}>
                            <div className="absolute top-0 right-0 w-32 h-32 rounded-full blur-[60px] opacity-10 pointer-events-none" style={{ background: plan.color }} />
                            <div className="space-y-4">
                                {plan.popular && (
                                    <div className="flex">
                                        <span className="px-3 py-0.5 text-[9px] font-black uppercase tracking-widest rounded-full text-white" style={{ background: 'linear-gradient(135deg,#6D5DFD,#8B7BFF)' }}>Most Popular</span>
                                    </div>
                                )}
                                <div className="flex justify-between items-start">
                                    <h3 className="text-lg font-black text-gray-900 dark:text-white">{plan.name}</h3>
                                    <span className="px-3 py-1 text-[10px] font-black rounded-full border" style={{ color: plan.color, borderColor: `${plan.color}30`, background: `${plan.color}10` }}>{plan.price}</span>
                                </div>
                                <ul className="space-y-2">
                                    {plan.features.map((f) => (
                                        <li key={f} className="flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
                                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: plan.color }} />{f}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                            <button onClick={() => toast.error('Please register at our main portal to activate this plan.')} className="mt-5 w-full py-3 rounded-xl font-bold text-sm text-white transition-all hover:opacity-90 active:scale-95 shadow-md" style={{ background: `linear-gradient(135deg,${plan.color},${plan.color}cc)`, boxShadow: `0 8px 20px -6px ${plan.color}40` }}>
                                {plan.cta}
                            </button>
                        </div>
                    ))}
                </div>
            </div>
        </main>
    );
    return (
        <main className="min-h-[calc(100vh-5rem)] py-8 px-4 md:px-8 relative overflow-hidden bg-gray-50/50 dark:bg-[#0a0a0a]">
            {/* Ambient Background Glow Orbs */}
            <div className="absolute top-1/4 left-[10%] w-[500px] h-[500px] bg-violet-500/5 dark:bg-violet-600/5 rounded-full blur-[130px] pointer-events-none animate-pulse duration-10000" />
            <div className="absolute bottom-10 left-1/3 w-[400px] h-[400px] bg-blue-500/5 dark:bg-blue-600/5 rounded-full blur-[110px] pointer-events-none animate-pulse duration-8000" style={{ animationDelay: '1.5s' }} />

            <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-6 duration-500 relative z-10">
                {/* Welcome Greeting Header */}
                <div className="flex flex-col gap-1 animate-in fade-in duration-500">
                    <h1 className="text-3xl font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
                        Welcome back, {user?.name || 'Chester'} 👋
                    </h1>
                    <p className="text-sm font-semibold text-gray-500 dark:text-gray-400">
                        Here's what's happening with your subscription today.
                    </p>
                </div>
                {/* Hero Header */}
                <div className="relative rounded-3xl overflow-hidden border border-emerald-100 dark:border-emerald-950 bg-gradient-to-r from-emerald-50/70 via-yellow-50/40 to-teal-50/60 dark:from-emerald-950/15 dark:via-yellow-950/10 dark:to-teal-950/15 text-gray-900 dark:text-white shadow-lg shadow-emerald-500/5 animate-in fade-in duration-700 hover:shadow-xl hover:shadow-emerald-500/10 transition-all duration-300 animate-float-banner">
                    <style>{`
                        @keyframes float-banner {
                            0%, 100% { transform: translateY(0); }
                            50% { transform: translateY(-6px); }
                        }
                        .animate-float-banner {
                            animation: float-banner 4s ease-in-out infinite;
                        }
                    `}</style>
                    <div className="absolute top-0 right-0 w-48 h-48 rounded-full bg-emerald-400/5 blur-[50px] pointer-events-none" />
                    <div className="absolute bottom-0 left-10 w-32 h-32 rounded-full bg-yellow-400/5 blur-[40px] pointer-events-none" />

                    <div className="relative p-6 md:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 z-10">
                        <div className="flex items-center gap-4">
                            <div 
                                onClick={() => setIsLogoZoomed(true)}
                                className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/55 flex items-center justify-center shadow-inner text-emerald-600 overflow-hidden shrink-0 cursor-pointer hover:scale-105 active:scale-95 transition-all duration-300"
                                title="Click to zoom logo"
                            >
                                {company?.companyLogoUrl ? (
                                    <img 
                                        src={getCompanyLogoUrl(company.companyLogoUrl)} 
                                        alt="Company Logo" 
                                        className="w-full h-full object-cover"
                                    />
                                ) : (
                                    <Building2 className="w-7 h-7" />
                                )}
                            </div>
                            <div>
                                <div className="flex items-center gap-2.5 flex-wrap">
                                    <h2 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">{customer.companyName}</h2>
                                    <span className={cn("px-2.5 py-0.5 text-xs font-black rounded-full flex items-center gap-1 border", customer.subscriptionStatus === 'Active' ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30' : 'bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-900/30')}>
                                        <CheckCircle2 className="w-3 h-3" />{customer.subscriptionStatus || 'Active'}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 flex items-center gap-1.5 font-bold uppercase tracking-wider">
                                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Subscription Management
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100/50 dark:border-emerald-900/30 rounded-2xl px-4 py-3">
                            <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-emerald-100/50 dark:bg-emerald-950/50 border border-emerald-250/20 dark:border-emerald-800/30 text-emerald-600">
                                <CreditCard className="w-4 h-4" />
                            </div>
                            <div>
                                <p className="text-[10px] text-gray-400 dark:text-gray-500 font-black uppercase tracking-widest">Active Plan</p>
                                <p className="text-sm font-black text-gray-900 dark:text-white">{customer.subscriptionPlan} · <span className="font-extrabold" style={{ color: planConfig.color }}>{planConfig.price}</span></p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Important Metrics Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    {[
                        {
                            label: 'Subscription Status',
                            value: customer?.subscriptionStatus || 'Active',
                            icon: <Activity className="w-4 h-4" />,
                            accent: customer?.subscriptionStatus === 'Active' ? '#10b981' : '#f59e0b'
                        },
                        {
                            label: 'Days Remaining',
                            value: calculateRemainingDays(validUntilDate),
                            icon: <Clock className="w-4 h-4" />,
                            accent: '#6D5DFD'
                        },
                        {
                            label: 'Total Employees',
                            value: `${currentCount} / ${totalCapacity === Infinity ? '∞' : totalCapacity}`,
                            icon: <Users className="w-4 h-4" />,
                            accent: usagePercent >= 90 ? '#f43f5e' : usagePercent >= 75 ? '#f59e0b' : '#3b82f6'
                        },
                        {
                            label: 'Plan Price',
                            value: isOnFreeTrial ? 'Free Trial' : planConfig.price,
                            icon: <CreditCard className="w-4 h-4" />,
                            accent: '#10b981'
                        }
                    ].map((tile) => (
                        <div
                            key={tile.label}
                            className="p-4 rounded-2xl border bg-white dark:bg-gray-900 border-gray-100 dark:border-gray-800 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:border-gray-200 dark:hover:border-gray-700 cursor-default"
                        >
                            <div className="flex items-start justify-between">
                                <div className="flex-1 min-w-0">
                                    <span className="text-[10px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest block mb-1.5">{tile.label}</span>
                                    <span className="text-base font-black text-gray-900 dark:text-white block truncate">{tile.value}</span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {subscriptionExpired && (
                    <div className="space-y-6">
                        {/* Prominent Banner */}
                        <div className="p-5 md:p-6 rounded-3xl border border-red-200 dark:border-red-950 bg-gradient-to-r from-red-50 to-orange-50 dark:from-red-950/20 dark:to-orange-950/20 flex items-start gap-4 shadow-lg animate-in fade-in duration-300">
                            <div className="w-12 h-12 bg-red-500 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md">
                                <AlertTriangle className="w-6 h-6 animate-pulse" />
                            </div>
                            <div>
                                <h3 className="text-base font-black text-red-800 dark:text-red-300">
                                    Your subscription has expired. Renew your subscription to continue using HRMS services.
                                </h3>
                                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mt-1">
                                    Workspace access is currently restricted for all other organization members. Select a plan below to renew or upgrade.
                                </p>
                            </div>
                        </div>

                        {/* Previous Plan Details Card */}
                        <div className="bg-white dark:bg-gray-900 border border-amber-250 dark:border-amber-900/40 p-6 md:p-8 rounded-3xl shadow-xl space-y-6 animate-in fade-in duration-400">
                            <div className="flex items-center gap-2 pb-4 border-b border-gray-150 dark:border-gray-800">
                                <History className="w-5 h-5 text-amber-500" />
                                <h2 className="text-lg font-black text-gray-900 dark:text-white tracking-tight">
                                    Your Previous Plan Details
                                </h2>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Plan</span>
                                    <span className="text-sm font-black text-gray-800 dark:text-white block">{customer.subscriptionPlan}</span>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Billing</span>
                                    <span className="text-sm font-bold text-gray-700 dark:text-gray-300 block">{customer.billingCycle || 'Monthly'}</span>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Expired On</span>
                                    <span className="text-sm font-bold text-gray-700 dark:text-gray-300 block">{formatDateOnly(customer.expiryDate || customer.trialExpiryDate)}</span>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Previous Price</span>
                                    <span className="text-sm font-bold text-emerald-600 block">
                                        ${basePlanPrice} (₹{getBasePlanPriceINR(customer.subscriptionPlan, customer.billingCycle || 'Monthly').toLocaleString('en-IN')})
                                    </span>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Users / Seats</span>
                                    <span className="text-sm font-bold text-gray-700 dark:text-gray-300 block">
                                        {totalCapacity === Infinity ? 'Unlimited' : `${totalCapacity} Seats`}
                                    </span>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Add-ons</span>
                                    <div className="space-y-1 text-xs font-bold text-gray-600 dark:text-gray-400">
                                        {additionalSlots > 0 && <div>+{additionalSlots} Additional Employees</div>}
                                        {customer.addons && customer.addons.length > 0 ? (
                                            customer.addons.map((addon: any, idx: number) => (
                                                <div key={idx}>• {addon.name || addon.slots + ' Slots'}</div>
                                            ))
                                        ) : (
                                            <div className="text-gray-400">No extra modules</div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}



                {/* Dashboard Main Grid - 3 Columns */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

                    {/* Card 1: Account Information */}
                    <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-6 md:p-8 rounded-3xl shadow-xl shadow-gray-100/50 dark:shadow-none space-y-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl dark:hover:shadow-gray-900/50 hover:border-gray-200 dark:hover:border-gray-700">
                        <div className="flex items-center gap-2 pb-4 border-b border-gray-100 dark:border-gray-800">
                            <Users className="w-5 h-5 text-[#6D5DFD]" />
                            <h2 className="text-lg font-black text-gray-900 dark:text-white tracking-tight">
                                Account Information
                            </h2>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Customer Name</span>
                                <span className="text-sm font-bold text-gray-850 dark:text-gray-200 block mt-1">
                                    {customer.name || 'N/A'}
                                </span>
                            </div>

                            <div>
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Email Address</span>
                                <span className="text-sm font-bold text-gray-850 dark:text-gray-200 block mt-1 flex items-center gap-1.5">
                                    <Mail className="w-4 h-4 text-gray-400 shrink-0" />
                                    {customer.email || 'N/A'}
                                </span>
                            </div>

                            <div>
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Phone Number</span>
                                <span className="text-sm font-bold text-gray-850 dark:text-gray-200 block mt-1 flex items-center gap-1.5">
                                    <Phone className="w-4 h-4 text-gray-400 shrink-0" />
                                    {customer.phone || 'N/A'}
                                </span>
                            </div>

                            <div>
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Company Name</span>
                                <span className="text-sm font-bold text-gray-850 dark:text-gray-200 block mt-1 flex items-center gap-1.5">
                                    <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
                                    {customer.companyName || 'N/A'}
                                </span>
                            </div>

                            <div>
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Customer ID</span>
                                <span className="text-xs font-mono font-bold text-gray-500 dark:text-gray-400 block mt-1 bg-gray-50 dark:bg-gray-800/40 p-2 rounded-lg border border-gray-100 dark:border-gray-800/60 break-all">
                                    {customer._id || customer.id || 'N/A'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Card 2: Subscription Information */}
                    <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-6 md:p-8 rounded-3xl shadow-xl shadow-gray-100/50 dark:shadow-none space-y-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl dark:hover:shadow-gray-900/50 hover:border-gray-200 dark:hover:border-gray-700">
                        <div className="flex items-center gap-2 pb-4 border-b border-gray-100 dark:border-gray-800">
                            <CreditCard className="w-5 h-5 text-[#6D5DFD]" />
                            <h2 className="text-lg font-black text-gray-900 dark:text-white tracking-tight">
                                Subscription Information
                            </h2>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <div>
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Current Plan</span>
                                    <span className="text-sm font-black text-[#6D5DFD] dark:text-[#8B7BFF] block mt-1">
                                        {customer.subscriptionPlan || 'N/A'}
                                        {isOnFreeTrial && (
                                            <span className="ml-2 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                                                Free Trial
                                            </span>
                                        )}
                                    </span>
                                </div>
                            </div>


                            <div className="grid grid-cols-2 gap-4 border-t border-gray-100 dark:border-gray-800/80 pt-3">
                                <div>
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Purchase Date</span>
                                    <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mt-1">
                                        {fmtDate(customer.purchaseDate || customer.createdAt)}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Valid Until</span>
                                    <span className="text-xs font-bold text-gray-750 dark:text-gray-200 block mt-1">
                                        {fmtDate(validUntilDate)}
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 border-t border-gray-100 dark:border-gray-800/80 pt-3">
                                <div>
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Renewal Date</span>
                                    <span className="text-xs font-bold text-gray-750 dark:text-gray-200 block mt-1">
                                        {fmtDate(customer.expiryDate || customer.trialExpiryDate)}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Days Left / Status</span>
                                    <span className={cn("text-xs font-black block mt-1", subscriptionExpired ? 'text-rose-500' : 'text-emerald-500')}>
                                        {remainDays(validUntilDate)}
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 border-t border-gray-100 dark:border-gray-800/80 pt-3">
                                <div>
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Billing Cycle</span>
                                    <span className="text-xs font-bold text-gray-600 dark:text-gray-400 block mt-1">
                                        {isOnFreeTrial ? '3-Day Free Trial' : (customer.billingCycle || 'Monthly')}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Amount Paid</span>
                                    <span className="text-xs font-black text-emerald-500 block mt-1">
                                        {isOnFreeTrial ? 'Free' : `$${totalAmountPaid.toFixed(2)}`}
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 border-t border-gray-100 dark:border-gray-800/80 pt-3">
                                <div>
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Payment Status</span>
                                    <span className={`inline-block text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full border mt-1 ${(isOnFreeTrial || customer.paymentStatus === 'Paid')
                                            ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                                            : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                                        }`}>
                                        {isOnFreeTrial ? 'Free Trial' : (customer.paymentStatus || 'Paid')}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Transaction ID</span>
                                    <span className="text-xs font-mono font-bold text-gray-500 dark:text-gray-400 block mt-1 break-all">
                                        {customer.transactionId || 'N/A'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Card 3: Plan Overview */}
                    <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-6 md:p-8 rounded-3xl shadow-xl shadow-gray-100/50 dark:shadow-none space-y-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl dark:hover:shadow-gray-900/50 hover:border-gray-200 dark:hover:border-gray-700">
                        <div className="flex items-center gap-2 pb-4 border-b border-gray-100 dark:border-gray-800">
                            <Sparkles className="w-5 h-5 text-[#6D5DFD]" />
                            <h2 className="text-lg font-black text-gray-900 dark:text-white tracking-tight">
                                Plan Details
                            </h2>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Total Users Allowed</span>
                                <span className="text-sm font-bold text-gray-850 dark:text-gray-200 block mt-1 flex items-center gap-1.5">
                                    <Users className="w-4.5 h-4.5 text-gray-400" />
                                    {totalCapacity === Infinity
                                        ? 'Unlimited Active Employees'
                                        : `${totalCapacity} Employees (Base: ${baseLimit} + Addon: ${additionalSlots})`}
                                </span>
                            </div>

                            <div>
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Renewal Information</span>
                                <span className="text-xs font-bold text-gray-700 dark:text-gray-300 block mt-1 flex items-center gap-1.5">
                                    <RefreshCw className="w-4 h-4 text-[#6D5DFD]" />
                                    {isOnFreeTrial ? 'Trial ends on' : 'Auto-renews on'} {formatDateOnly(isOnFreeTrial ? validUntilDate : customer.expiryDate)}
                                </span>
                            </div>

                            <div className="border-t border-gray-100 dark:border-gray-800/80 pt-4">
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block mb-2">Features Included</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {planConfig.features.map((feat: string, idx: number) => (
                                        <span key={idx} className="px-2.5 py-1 text-[10px] font-bold rounded-lg border transition-all duration-200 hover:scale-105" style={{ color: planConfig.color, background: `${planConfig.color}0f`, borderColor: `${planConfig.color}25` }}>
                                            {feat}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Capacity + History + Addon */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 space-y-8">
                        {/* Capacity Card */}
                        <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-6 md:p-8 rounded-3xl shadow-xl shadow-gray-100/50 dark:shadow-none space-y-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl dark:hover:shadow-gray-900/50 hover:border-gray-200 dark:hover:border-gray-700">
                             <div className="flex items-center gap-2 pb-4 border-b border-gray-100 dark:border-gray-800">
                                <Users className="w-5 h-5 text-[#6D5DFD]" />
                                <h2 className="text-lg font-black text-gray-900 dark:text-white tracking-tight">
                                    Workspace Capacity
                                </h2>
                            </div>
                            <div className="space-y-3">
                                <div className="flex justify-between text-xs font-bold text-gray-400">
                                    <span>Workspace Limit Progress</span>
                                    <span className={cn("font-black", usagePercent >= 90 ? 'text-rose-500' : usagePercent >= 75 ? 'text-amber-500' : 'text-emerald-500')}>
                                        {totalCapacity === Infinity ? 'Unlimited' : `${usagePercent}% used`}
                                    </span>
                                </div>
                                <div className="w-full h-3 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                                    <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${usagePercent}%`, background: planConfig.color }} />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                <div className="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl">
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Active</p>
                                    <p className="text-lg font-black text-gray-900 dark:text-white">{countedSeats}</p>
                                </div>
                                <div className="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl">
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Base</p>
                                    <p className="text-lg font-black text-gray-900 dark:text-white">{totalCapacity === Infinity ? '∞' : baseLimit}</p>
                                </div>
                                <div className="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl">
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Addons</p>
                                    <p className="text-lg font-black text-gray-900 dark:text-white">+{additionalSlots}</p>
                                </div>
                                <div className="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl">
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Remaining</p>
                                    <p className="text-lg font-black text-gray-900 dark:text-white">{seatsRemaining === Infinity ? '∞' : seatsRemaining}</p>
                                </div>
                            </div>
                        </div>

                        {/* Payment History */}
                        <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-6 md:p-8 rounded-3xl shadow-xl shadow-gray-100/50 dark:shadow-none space-y-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl dark:hover:shadow-gray-900/50 hover:border-gray-200 dark:hover:border-gray-700">
                            <div className="flex items-center gap-2 pb-4 border-b border-gray-100 dark:border-gray-800">
                                <History className="w-5 h-5 text-[#6D5DFD]" />
                                <h2 className="text-lg font-black text-gray-900 dark:text-white tracking-tight">
                                    Payment History
                                </h2>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse text-left">
                                    <thead>
                                        <tr className="border-b border-gray-100 dark:border-gray-800 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                                            <th className="pb-4">Date</th>
                                            <th className="pb-4">Item</th>
                                            <th className="pb-4">Type</th>
                                            <th className="pb-4 text-right">Amount</th>
                                            <th className="pb-4 text-center">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                        {paymentHistory.map((p: any, idx: number) => (
                                            <tr key={idx} className="group hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors">
                                                <td className="py-4 text-xs font-mono text-gray-600 dark:text-gray-400">{fmtDate(p.date)}</td>
                                                <td className="py-4 text-sm font-bold text-gray-900 dark:text-white">{p.name}</td>
                                                <td className="py-4 text-xs font-bold text-gray-500">{p.type}</td>
                                                <td className="py-4 text-sm font-black text-emerald-500 text-right">{p.isFree ? 'Free' : `$${p.price.toFixed(2)}`}</td>
                                                <td className="py-4 text-center">
                                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400">Paid</span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    {/* Purchase Widget */}
                    {['Growth', 'Professional', 'Enterprise'].includes(customer.subscriptionPlan) && (
                        <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-6 md:p-8 rounded-3xl shadow-xl shadow-gray-100/50 dark:shadow-none space-y-6 sticky top-8 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl dark:hover:shadow-gray-900/50 hover:border-gray-200 dark:hover:border-gray-700">
                            <div className="border-b border-gray-100 dark:border-gray-800 pb-4">
                                <h2 className="text-lg font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
                                    <Plus className="w-5 h-5 text-[#6D5DFD]" /> Purchase Expansion
                                </h2>
                                <p className="text-xs text-gray-400 font-semibold mt-1">
                                    Instantly add permanent capacity to your current subscription workspace.
                                </p>
                            </div>

                            <div className="space-y-4">
                                <label className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Select Employee Pack</label>

                                <div className="space-y-3">
                                    {[
                                        { slots: 10, price: 99, usdPrice: 1.20, desc: 'Starter Capacity' },
                                        { slots: 25, price: 199, usdPrice: 2.40, desc: 'Growth Scale Pack' },
                                        { slots: 50, price: 349, usdPrice: 4.20, desc: 'Professional Boost' }
                                    ].map((tier) => {
                                        const maxLimit = customer.subscriptionPlan === 'Growth' ? 250 : (customer.subscriptionPlan === 'Professional' ? 500 : 1000);
                                        const wouldExceed = totalCapacity !== Infinity && (totalCapacity + tier.slots > maxLimit);
                                        const isSelected = selectedSlots === tier.slots;

                                        return (
                                            <div
                                                key={tier.slots}
                                                onClick={() => !wouldExceed && setSelectedSlots(tier.slots)}
                                                className={`p-4 rounded-2xl border transition-all duration-300 relative ${wouldExceed
                                                        ? 'border-gray-200 bg-gray-50/50 dark:border-gray-800/40 dark:bg-gray-900/30 opacity-50 cursor-not-allowed'
                                                        : isSelected
                                                            ? 'border-[#6D5DFD] bg-blue-50/20 dark:bg-[#6D5DFD]/5 cursor-pointer ring-2 ring-[#6D5DFD]/20'
                                                            : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 cursor-pointer'
                                                    }`}
                                            >
                                                <div className="flex justify-between items-center">
                                                    <div>
                                                        <p className="font-extrabold text-sm text-gray-900 dark:text-white">
                                                            +{tier.slots} Employees
                                                        </p>
                                                        <p className="text-[10px] text-gray-400 font-bold">
                                                            {tier.desc}
                                                        </p>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="font-black text-base text-emerald-500">
                                                            ${tier.usdPrice.toFixed(2)}
                                                        </p>
                                                     </div>
                                                </div>

                                                {wouldExceed && (
                                                    <div className="mt-2 text-[9px] text-red-500 font-black flex items-center gap-1">
                                                        <AlertTriangle className="w-3.5 h-3.5" /> Exceeds {maxLimit} Limit
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setIsRazorpayOpen(true)}
                                    disabled={(() => {
                                        const maxLimit = customer.subscriptionPlan === 'Growth' ? 250 : (customer.subscriptionPlan === 'Professional' ? 500 : 1000);
                                        return totalCapacity !== Infinity && totalCapacity + selectedSlots > maxLimit;
                                    })()}
                                    className="w-full bg-[#6D5DFD] hover:bg-[#5b4eed] disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:text-gray-400 dark:disabled:text-gray-550 disabled:cursor-not-allowed text-white py-4 px-5 rounded-2xl font-black flex items-center justify-center gap-1.5 transition text-sm shadow-lg shadow-blue-200 dark:shadow-none"
                                >
                                    <CreditCard className="w-4 h-4" /> Pay ${getAddonPriceUSD(selectedSlots).toFixed(2)} Securely
                                </button>
                            </div>
                        </div>
                    )}

                    </div>



                {/* Available Subscription Plans Section */}
                <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-6 md:p-8 rounded-3xl shadow-xl shadow-gray-100/50 dark:shadow-none space-y-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl dark:hover:shadow-gray-900/50 hover:border-gray-200 dark:hover:border-gray-700">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-gray-100 dark:border-gray-800">
                        <div className="flex items-center gap-2">
                            <CreditCard className="w-5 h-5 text-[#6D5DFD]" />
                            <h2 className="text-lg font-black text-gray-900 dark:text-white tracking-tight">
                                Available Subscription Plans
                            </h2>
                        </div>
                        
                        {/* Monthly/Yearly Toggle */}
                        <div className="flex bg-gray-50 dark:bg-gray-800/60 p-1 rounded-xl border border-gray-150 dark:border-gray-800 text-[10px] font-black text-gray-500">
                            <button
                                type="button"
                                onClick={() => setBillingCycle('Monthly')}
                                className={`px-3 py-1.5 rounded-lg transition ${billingCycle === 'Monthly' ? 'bg-white dark:bg-gray-800 shadow-sm text-gray-900 dark:text-white' : 'hover:text-gray-800 dark:hover:text-white'}`}
                            >
                                Monthly
                            </button>
                            <button
                                type="button"
                                onClick={() => setBillingCycle('Yearly')}
                                className={`px-3 py-1.5 rounded-lg transition ${billingCycle === 'Yearly' ? 'bg-white dark:bg-gray-800 shadow-sm text-gray-900 dark:text-white' : 'hover:text-gray-800 dark:hover:text-white'}`}
                            >
                                Yearly (Save ~20%)
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {plans.map((plan) => (
                            <PlanCard
                                key={plan.id}
                                plan={plan}
                                customer={customer}
                                billingCycle={billingCycle}
                                subscriptionExpired={subscriptionExpired}
                                setSelectedPlanForPurchase={setSelectedPlanForPurchase}
                                setModalType={setModalType}
                                setIsRazorpayOpen={setIsRazorpayOpen}
                            />
                        ))}

                    </div>
                </div>

            {/* Simulated Razorpay Modal */}
            {isRazorpayOpen && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 relative">
                        {/* Modal Header */}
                        <div className="bg-[#0B153C] text-white p-5 flex justify-between items-center relative">
                            <div>
                                <div className="flex items-center gap-1 text-[10px] font-black tracking-widest text-blue-400 uppercase">
                                    <Lock className="w-3 h-3 shrink-0" /> Secure Checkout
                                </div>
                                <h3 className="text-lg font-black tracking-tight mt-0.5 truncate max-w-[200px]">
                                    {customer.companyName}
                                </h3>
                                <p className="text-xs text-gray-400 font-semibold">
                                    {modalType === 'addon' 
                                        ? `Employee Expansion: +${selectedSlots} Slots`
                                        : `Plan ${customer.subscriptionPlan === selectedPlanForPurchase ? 'Renewal' : 'Upgrade'}: ${selectedPlanForPurchase} (${billingCycle})`}
                                </p>
                            </div>
                            <div className="text-right">
                                <span className="text-[10px] text-gray-400 font-bold block">Amount to Pay</span>
                                <span className="text-xl font-black text-emerald-400">
                                    {modalType === 'addon' 
                                        ? `$${getAddonPriceUSD(selectedSlots).toFixed(2)}`
                                        : `$${getBasePlanPrice(selectedPlanForPurchase || '', billingCycle).toFixed(2)}`}
                                </span>
                            </div>
                            <button onClick={() => !isPurchasing && setIsRazorpayOpen(false)} disabled={isPurchasing} className="absolute top-4 right-4 text-gray-400 hover:text-white transition disabled:opacity-50"><X className="w-5 h-5" /></button>
                        </div>
                        <div className="p-6 space-y-5">
                            {purchaseError && (
                                <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-600 text-xs rounded-xl border border-rose-100 dark:border-rose-900/30 flex items-start gap-2 font-bold animate-shake">
                                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />{purchaseError}
                                </div>
                            )}
                            {purchaseSuccess ? (
                                <div className="py-10 flex flex-col items-center justify-center text-center space-y-4">
                                    <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 rounded-full flex items-center justify-center animate-bounce"><CheckCircle2 className="w-10 h-10" /></div>
                                    <div>
                                        <h4 className="text-lg font-black text-gray-900 dark:text-white">Payment Successful!</h4>
                                        <p className="text-xs text-gray-400 font-semibold mt-1">{purchaseSuccess} Seats are now provisioned.</p>
                                    </div>
                                    <h4 className="text-base font-black text-gray-900 dark:text-white">
                                        Payment Successful!
                                    </h4>
                                    <p className="text-xs text-gray-400 font-semibold px-4">
                                        {purchaseSuccess} Your account settings are reloading.
                                    </p>
                                </div>
                            ) : isPurchasing ? (
                                <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
                                    <Loader2 className="w-10 h-10 text-violet-500 animate-spin" />
                                    <div>
                                        <h4 className="text-sm font-black text-gray-900 dark:text-white">Authorizing payment...</h4>
                                        <p className="text-xs text-gray-400 mt-1">Communicating with gateway. Do not close this window.</p>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <div className="flex bg-gray-50 dark:bg-gray-800/50 p-1 rounded-xl border border-gray-100 dark:border-gray-800 text-xs font-bold text-gray-500">
                                        {(['card', 'upi', 'netbanking'] as const).map((method) => (
                                            <button key={method} type="button" onClick={() => setPayMethod(method)}
                                                className={cn("flex-1 py-2 text-center rounded-lg capitalize transition-all duration-200", payMethod === method ? 'bg-white dark:bg-gray-850 shadow-sm text-gray-900 dark:text-white border border-gray-200/50 dark:border-gray-700/50' : 'hover:text-gray-700 dark:hover:text-white')}>
                                                {method === 'netbanking' ? 'Netbanking' : method.toUpperCase()}
                                            </button>
                                        ))}
                                    </div>
                                    {payMethod === 'card' && (
                                        <div className="space-y-3">
                                            <div>
                                                <label className="text-[10px] font-black text-gray-400 uppercase tracking-wider block mb-1">Card Number</label>
                                                <input type="text" value={simulatedCardNumber} onChange={(e) => setSimulatedCardNumber(e.target.value)} className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-850 border border-gray-200 dark:border-gray-800 rounded-xl font-mono text-xs focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none text-gray-900 dark:text-white" />
                                            </div>
                                            <div className="grid grid-cols-2 gap-3">
                                                <div>
                                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-wider block mb-1">Expiry</label>
                                                    <input type="text" defaultValue="12/29" className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-850 border border-gray-200 dark:border-gray-800 rounded-xl font-mono text-xs focus:ring-2 focus:ring-violet-500 outline-none text-gray-900 dark:text-white" />
                                                </div>
                                                <div>
                                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-wider block mb-1">CVV</label>
                                                    <input type="password" defaultValue="123" className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-850 border border-gray-200 dark:border-gray-800 rounded-xl font-mono text-xs focus:ring-2 focus:ring-violet-500 outline-none text-gray-900 dark:text-white" />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    {payMethod === 'upi' && (
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">UPI ID</label>
                                            <input type="text" value={simulatedUpiId} onChange={(e) => setSimulatedUpiId(e.target.value)} placeholder="username@upi" className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-850 border border-gray-200 dark:border-gray-800 rounded-xl font-mono text-xs focus:ring-2 focus:ring-violet-500 outline-none text-gray-900 dark:text-white" />
                                            <p className="text-[10px] text-gray-400 font-semibold">A payment request will be sent to your virtual payment address.</p>
                                        </div>
                                    )}
                                    {payMethod === 'netbanking' && (
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">Select Bank</label>
                                            <select className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-850 border border-gray-200 dark:border-gray-800 rounded-xl text-xs focus:ring-2 focus:ring-violet-500 outline-none text-gray-900 dark:text-white font-semibold">
                                                <option>State Bank of India (SBI)</option>
                                                <option>HDFC Bank</option>
                                                <option>ICICI Bank</option>
                                                <option>Axis Bank</option>
                                                <option>Kotak Mahindra Bank</option>
                                            </select>
                                        </div>
                                    )}
                                    {/* Action Button */}
                                    <div className="pt-4 border-t border-gray-100 dark:border-gray-800/80">
                                        <button
                                            type="button"
                                            onClick={modalType === 'addon' ? handleBuyAddon : handleBuyPlan}
                                            className="w-full bg-[#1C54EC] hover:bg-[#1242c7] text-white py-3.5 px-4 rounded-2xl font-black text-sm transition flex items-center justify-center gap-2 shadow-lg shadow-blue-200 dark:shadow-none"
                                        >
                                            <Shield className="w-4 h-4 text-blue-300" /> Pay {modalType === 'addon' 
                                                ? `$${getAddonPriceUSD(selectedSlots).toFixed(2)}`
                                                : `$${getBasePlanPrice(selectedPlanForPurchase || '', billingCycle).toFixed(2)}`} securely
                                        </button>
                                        <p className="text-[9px] text-gray-400 mt-3 text-center font-bold">🛡️ PCI-DSS compliant. Secure gateway connections simulated for review purposes.</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Logo Zoom Lightbox Overlay */}
            {isLogoZoomed && (
                <div 
                    className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-4 cursor-zoom-out animate-in fade-in duration-300"
                    onClick={() => setIsLogoZoomed(false)}
                >
                    <div className="relative max-w-sm max-h-[80vh] w-full aspect-square flex items-center justify-center animate-in zoom-in-[0.9] duration-300 ease-out">
                        {company?.companyLogoUrl ? (
                            <img 
                                src={getCompanyLogoUrl(company.companyLogoUrl)} 
                                alt="Company Logo Zoomed" 
                                className="max-w-full max-h-full rounded-3xl object-contain border border-white/10 shadow-2xl transition-all"
                            />
                        ) : (
                            <div className="w-48 h-48 rounded-3xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/55 flex items-center justify-center text-emerald-600 shadow-inner">
                                <Building2 className="w-24 h-24" />
                            </div>
                        )}
                    </div>
                </div>
            )}
            </div>
        </main>
    );
}
