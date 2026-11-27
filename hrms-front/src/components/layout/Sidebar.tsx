'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { logOut } from '@/store/authSlice';
import { logoutUser } from '@/services/authService';
import { playSound } from '@/utils/sound';
import { useUserTheme } from '@/hooks/useUserTheme';
import { useThemeRipple } from '@/components/theme/ThemeToggle';
import Cookies from 'js-cookie';
import { toast } from 'sonner';

import {
    LayoutDashboard,
    Users,
    CalendarCheck,
    Clock,
    Briefcase,
    DollarSign,
    UserCheck,
    Settings,
    Shield,
    HardDrive,
    ScrollText,
    PartyPopper,
    Bell,
    ChevronLeft,
    ChevronRight,
    Sun,
    Moon,
    LogOut,
    Menu,
    X,
    CreditCard
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface SidebarProps {
    isOpen: boolean;
    onClose: () => void;
}

const getCompanyInitials = (name?: string) => {
    if (!name) return 'H';
    const words = name.trim().split(' ');
    if (words.length > 1) {
        return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
    }
    return words[0].charAt(0).toUpperCase();
};

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
    const pathname = usePathname();
    const router = useRouter();
    const dispatch = useAppDispatch();
    const { theme, setTheme } = useUserTheme();
    const { trigger: rippleTrigger, RippleLayer } = useThemeRipple();
    const [mounted, setMounted] = useState(false);
    const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
    const [sidebarSpinning, setSidebarSpinning] = useState(false);
    const [ripples, setRipples] = useState<{ id: number; key: string; x: number; y: number; size: number }[]>([]);

    const createRipple = (e: React.MouseEvent<HTMLElement>, key: string) => {
        const element = e.currentTarget;
        const rect = element.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        const x = e.clientX - rect.left - size / 2;
        const y = e.clientY - rect.top - size / 2;

        const newRipple = {
            id: Date.now(),
            key,
            x,
            y,
            size
        };

        setRipples((prev) => [...prev, newRipple]);
        setTimeout(() => {
            setRipples((prev) => prev.filter((r) => r.id !== newRipple.id));
        }, 400);
    };

    const fireTheme = (e: React.MouseEvent, mode: 'light' | 'dark') => {
        const x = e.clientX;
        const y = e.clientY;
        const w = window.innerWidth;
        const h = window.innerHeight;
        const r = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
        
        document.documentElement.style.setProperty('--ripple-x', `${x}px`);
        document.documentElement.style.setProperty('--ripple-y', `${y}px`);
        document.documentElement.style.setProperty('--ripple-r', `${r}px`);

        rippleTrigger(e, mode === 'dark');
        setSidebarSpinning(true);
        playSound.toggle();
        setTimeout(() => setSidebarSpinning(false), 500);
        setTheme(mode);
    };

    const { user } = useAppSelector((state) => state.auth);
    const { company } = useAppSelector((state) => state.settings);
    
    const role = mounted ? (user?.role?.toLowerCase() || 'employee') : 'employee';
    const isSuperAdmin = mounted && role === 'superadmin';
    const isAdminOrHR = mounted && (role === 'admin' || role === 'hr' || role === 'superadmin');

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isLogoutModalOpen) {
                setIsLogoutModalOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isLogoutModalOpen]);

    const isDarkMode = mounted && theme === 'dark';

    const menuItems = useMemo(() => {
        const plan = company?.subscription?.plan || 'Growth';
        const isProfessionalOrEnterprise = plan === 'Professional' || plan === 'Enterprise';
        const isEnterpriseOnly = plan === 'Enterprise';

        const items = [
            { id: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard', show: true },
            { id: 'Employees', href: '/employees', icon: Users, label: 'Employees', show: isAdminOrHR },
            { id: 'Attendance', href: '/attendance', icon: CalendarCheck, label: 'Attendance', show: true },
            { id: 'Leave', href: '/leave', icon: Clock, label: 'Leave', show: true },
            { id: 'Projects', href: '/projects', icon: Briefcase, label: 'Projects', show: true },
            { id: 'Payroll', href: '/payroll', icon: DollarSign, label: 'Payroll', show: isProfessionalOrEnterprise },
            { id: 'Recruitment', href: '/recruitment', icon: UserCheck, label: 'Recruitment', show: isEnterpriseOnly },
            { id: 'Assets', href: '/assets', icon: HardDrive, label: 'Asset Management', show: isProfessionalOrEnterprise },
            { id: 'Policies', href: '/policies', icon: ScrollText, label: 'Company Policies', show: true },
            { id: 'Holidays', href: '/holidays', icon: PartyPopper, label: 'Holiday Calendar', show: true },
            { id: 'Notice', href: '/notice', icon: Bell, label: 'Notice', show: true },
            { id: 'Settings', href: '/settings', icon: Settings, label: 'Settings', show: true },
            { id: 'Subscription', href: '/subscription', icon: CreditCard, label: 'Subscription Management', show: role === 'superadmin' },
        ];
        return items.filter(item => item.show);
    }, [isAdminOrHR, user, role, company]);

    const [isDesktop, setIsDesktop] = useState(false);

    useEffect(() => {
        const checkIsDesktop = () => {
            setIsDesktop(window.innerWidth >= 768);
        };
        checkIsDesktop();
        window.addEventListener('resize', checkIsDesktop);
        return () => window.removeEventListener('resize', checkIsDesktop);
    }, []);

    const isCollapsed = isDesktop && !isOpen;

    const executeLogout = async () => {
        try {
            await logoutUser(); 
        } catch (error) {
            console.error("Backend logout failed:", error);
        } finally {
            dispatch(logOut());
            sessionStorage.removeItem('hrms_user');
            sessionStorage.removeItem('hrms_token');
            sessionStorage.removeItem('hrms_refreshToken');
            sessionStorage.removeItem('persist:employeeAuth');
            sessionStorage.removeItem('persist:customerAuth');
            localStorage.removeItem('hrms_user');
            localStorage.removeItem('hrms_token');
            localStorage.removeItem('hrms_refreshToken');
            localStorage.removeItem('persist:employeeAuth');
            localStorage.removeItem('persist:customerAuth');
            Cookies.remove('hrms_token', { path: '/' });
            Cookies.remove('hrms_role', { path: '/' });
            Cookies.remove('role', { path: '/' });
            Cookies.remove('customer_token', { path: '/' });
            Cookies.remove('customer_refreshToken', { path: '/' });
            toast.error("You have been logged out successfully.");
            setIsLogoutModalOpen(false);
            if (typeof onClose === 'function') onClose();
            window.location.href = '/login';
        }
    };

    const handleLogout = () => {
        setIsLogoutModalOpen(true);
    };

    const getSidebarWidth = () => {
        if (!isDesktop) return '250px';
        return isCollapsed ? '76px' : '250px';
    };

    const getCompanyLogoUrl = (url?: string) => {
        if (!url) return '';
        if (url.startsWith('http://') || url.startsWith('https://')) return url;
        const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
        const serverBase = apiBase.replace('/api', '');
        return `${serverBase}${url.startsWith('/') ? '' : '/'}${url}`;
    };

    return (
        <>
            {isOpen && !isDesktop && (
                <div
                    className="fixed inset-0 bg-gray-900/50 dark:bg-black/60 backdrop-blur-sm z-40 md:hidden animate-in fade-in duration-200"
                    onClick={onClose}
                    aria-hidden="true"
                />
            )}

            <div 
                className="fixed left-0 top-0 h-full bg-gray-50 border-r border-gray-200 flex flex-col z-50 dark:bg-gray-900 dark:border-gray-800 transition-all duration-300 ease-in-out"
                style={{
                    width: getSidebarWidth(),
                    transform: isDesktop ? 'translate3d(0, 0, 0)' : (isOpen ? 'translate3d(0, 0, 0)' : 'translate3d(-250px, 0, 0)'),
                    opacity: isDesktop ? 1 : (isOpen ? 1 : 0),
                    boxShadow: isCollapsed ? 'none' : '0 10px 30px -10px rgba(0,0,0,0.08)'
                }}
            >
                <div className={cn(
                    "h-20 flex items-center border-b border-gray-200 dark:border-gray-800 shrink-0 overflow-hidden transition-all duration-300",
                    isCollapsed ? "px-0 justify-center" : "px-6 gap-2"
                )}>
                    <div className="flex items-center space-x-3">
                        {company?.companyLogoUrl ? (
                            <img 
                                src={getCompanyLogoUrl(company.companyLogoUrl)} 
                                alt="Branding" 
                                className="w-8 h-8 rounded-lg object-cover border border-gray-200 dark:border-gray-800 shrink-0"
                            />
                        ) : (
                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center font-black text-primary shrink-0">
                                {getCompanyInitials(company?.companyName)}
                            </div>
                        )}
                        <span className={cn(
                            "text-lg font-bold tracking-tight text-primary truncate max-w-[140px] transition-all duration-300 origin-left",
                            isCollapsed ? "w-0 opacity-0 scale-75 pointer-events-none hidden" : "w-auto opacity-100 scale-100"
                        )}>
                            {company?.companyName || 'HRMS'}
                        </span>
                    </div>
                </div>

                <nav className={cn(
                    "flex-1 py-6 space-y-1.5 overflow-y-auto custom-scrollbar transition-all duration-300",
                    isCollapsed ? "px-2" : "px-4",
                    isDesktop || isOpen ? "sidebar-menu-open" : "sidebar-menu-closed"
                )}>
                    {menuItems.map((item, index) => {
                        const Icon = item.icon;
                        const isActive = item.href === '/dashboard'
                            ? pathname === '/dashboard'
                            : pathname.startsWith(item.href);

                        return (
                            <Link
                                key={item.id}
                                href={item.href}
                                prefetch={true}
                                onClick={(e) => {
                                    playSound.click();
                                    createRipple(e, item.id);
                                    if (!isDesktop && typeof onClose === 'function') {
                                        onClose();
                                    }
                                }}
                                title={isCollapsed ? item.label : undefined}
                                className={cn(
                                    "w-full flex items-center rounded-xl transition-all duration-200 group outline-none focus-visible:ring-2 focus-visible:ring-primary sidebar-menu-item relative overflow-hidden",
                                    isActive
                                        ? "bg-gradient-to-r from-primary/12 via-primary/6 to-transparent text-primary border border-primary/10 dark:border-primary/25 shadow-sm shadow-primary/5 font-extrabold"
                                        : "text-gray-500 hover:bg-white hover:text-gray-900 hover:shadow-sm dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100 border border-transparent",
                                    isCollapsed ? "justify-center px-0 py-3 space-x-0" : "space-x-3 px-4 py-3"
                                )}
                                style={{
                                    '--item-index': index
                                } as React.CSSProperties}
                            >
                                {isActive && (
                                    <span className="absolute left-1.5 top-2.5 bottom-2.5 w-[3px] bg-primary rounded-full animate-in fade-in zoom-in-75 duration-200" />
                                )}
                                <Icon size={20} strokeWidth={isActive ? 2.5 : 2} className={cn("transition-transform duration-200 shrink-0", !isActive && "group-hover:scale-110")} />
                                <span className={cn(
                                    "font-semibold text-sm truncate transition-all duration-200 origin-left",
                                    isCollapsed ? "w-0 opacity-0 scale-75 pointer-events-none hidden" : "w-auto opacity-100 scale-100"
                                )}>
                                    {item.label}
                                </span>
                                {ripples
                                    .filter((r) => r.key === item.id)
                                    .map((r) => (
                                        <span
                                            key={r.id}
                                            className="animate-local-ripple"
                                            style={{
                                                top: r.y,
                                                left: r.x,
                                                width: r.size,
                                                height: r.size,
                                            }}
                                        />
                                    ))}
                            </Link>
                        );
                    })}
                </nav>

                <div className={cn(
                    "border-t border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900 shrink-0 transition-all duration-300",
                    isCollapsed ? "p-2" : "p-4"
                )}>
                    {RippleLayer}
                    {isCollapsed ? (
                        <button
                            type="button"
                            className="w-full flex items-center justify-center py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-850 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200 shadow-sm focus:outline-none transition-all duration-200"
                            onClick={(e) => fireTheme(e, isDarkMode ? 'light' : 'dark')}
                            disabled={!mounted}
                            title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
                        >
                            <span
                                style={{
                                    transition: 'transform 0.45s cubic-bezier(0.34,1.56,0.64,1), opacity 0.3s ease',
                                    transform: sidebarSpinning ? 'rotate(180deg) scale(0.6)' : 'rotate(0deg) scale(1)',
                                    opacity: sidebarSpinning ? 0.2 : 1,
                                }}
                            >
                                {isDarkMode ? (
                                    <Sun size={16} strokeWidth={2.5} className="text-amber-500" />
                                ) : (
                                    <Moon size={16} strokeWidth={2.5} className="text-indigo-500" />
                                )}
                            </span>
                        </button>
                    ) : (
                        <div className="flex items-center justify-between p-1 bg-white dark:bg-gray-850 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-xs">
                            <button
                                type="button"
                                onClick={(e) => fireTheme(e, 'light')}
                                disabled={!mounted}
                                className={cn(
                                    "flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all duration-200",
                                    !isDarkMode
                                        ? "bg-gradient-to-r from-amber-50 to-orange-50 text-amber-700 dark:from-gray-800 dark:to-gray-800 dark:text-amber-400 shadow-xs border border-amber-200/50 dark:border-gray-700"
                                        : "text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
                                )}
                            >
                                <Sun size={15} strokeWidth={2.5} className={!isDarkMode ? "text-amber-500" : ""} />
                                <span>Light</span>
                            </button>
                            <button
                                type="button"
                                onClick={(e) => fireTheme(e, 'dark')}
                                disabled={!mounted}
                                className={cn(
                                    "flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all duration-200",
                                    isDarkMode
                                        ? "bg-gradient-to-r from-indigo-950 to-purple-950 text-indigo-300 border border-indigo-800/50 shadow-xs"
                                        : "text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
                                )}
                            >
                                <Moon size={15} strokeWidth={2.5} className={isDarkMode ? "text-indigo-400" : ""} />
                                <span>Dark</span>
                            </button>
                        </div>
                    )}

                    <button
                        onClick={handleLogout}
                        className={cn(
                            "w-full mt-2.5 flex items-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 transition-all duration-200 border border-transparent hover:border-rose-200/50 dark:hover:border-rose-900/40 group",
                            isCollapsed ? "justify-center px-0 py-2.5" : "space-x-3 px-4 py-2.5"
                        )}
                        title={isCollapsed ? "Logout" : undefined}
                    >
                        <LogOut size={18} strokeWidth={2.5} className="shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
                        <span className={cn(
                            "font-bold text-sm truncate transition-all duration-200 origin-left",
                            isCollapsed ? "w-0 opacity-0 scale-75 pointer-events-none hidden" : "w-auto opacity-100 scale-100"
                        )}>
                            Logout
                        </span>
                    </button>
                </div>
            </div>

            <Modal
                isOpen={isLogoutModalOpen}
                onClose={() => setIsLogoutModalOpen(false)}
                title="Confirm Logout"
            >
                <div className="space-y-4">
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                        Are you sure you want to log out of HRMS?
                    </p>
                    <div className="flex justify-end space-x-3 pt-2">
                        <Button
                            variant="outline"
                            onClick={() => setIsLogoutModalOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="danger"
                            onClick={executeLogout}
                        >
                            Logout
                        </Button>
                    </div>
                </div>
            </Modal>
        </>
    );
}