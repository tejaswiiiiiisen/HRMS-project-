"use client";
import React, { useMemo, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useRouter } from 'next/navigation';
import { cn } from "@/utils/cn";
import { CalendarDays, CalendarRange, Search, ChevronDown, Upload, Loader2, Cake, LogIn, LogOut, RotateCcw, Sparkles, X, TrendingUp, TrendingDown, AlertTriangle, CheckCircle, Info, Lightbulb, ChevronRight, Users, BarChart2, Star, Cpu, GripVertical, LayoutGrid } from "lucide-react";
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import dynamic from 'next/dynamic';
import { aiService } from '@/services/aiService';

const StatCard = dynamic(() => import("@/components/dashboard/StatCard"), { ssr: false });
const WelcomePanel = dynamic(() => import("@/components/dashboard/WelcomePanel"), { ssr: false });
const EmployeeSummary = dynamic(() => import("@/components/dashboard/EmployeeSummary"), { ssr: false });
const AttendanceList = dynamic(() => import("@/components/dashboard/AttendanceList"), { ssr: false });
const AttendanceCalendar = dynamic(() => import("@/components/attendance/AttendanceCalendar"), { ssr: false });
const AttendancePunchWidget = dynamic(() => import("@/components/dashboard/AttendancePunchWidget"), { ssr: false });
const EmployeeStatCards = dynamic(() => import("@/components/dashboard/EmployeeStatCards"), { ssr: false });
import { STAT_CARDS } from "@/lib/data";
import { useAppSelector, useAppDispatch } from "@/store/hooks";
import { useDashboardStats, useDashboardAttendance, useDashboardAttendanceByDateRange, useEmployeeStats } from "@/hooks/api/useDashboard";
import { useActiveEmployees } from "@/hooks/api/useEmployees";
import { useClockIn, useClockOut, useMyAttendance, useResetTodayAttendance } from "@/hooks/api/useAttendance";
import { normalizeRoleDistribution } from "@/lib/dashboard";
export interface DateRange {
    from: string; // YYYY-MM-DD
    to: string;   // YYYY-MM-DD
}
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { logOut } from "@/store/authSlice";
import { logoutUser } from "@/services/authService";

const AttendanceChart = dynamic(
    () => import('@/components/dashboard/AttendanceChart'),
    {
        ssr: false,
        loading: () => (
            <div className="h-[320px] w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 animate-pulse rounded-xl" />
        ),
    }
);

const RoleChart = dynamic(
    () => import('@/components/(hrms)/dashboard/RoleChart'),
    {
        ssr: false,
        loading: () => (
            <div className="h-full w-full min-h-[340px] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 animate-pulse rounded-xl" />
        ),
    }
);

const NotesWidget = dynamic(
    () => import('@/components/dashboard/notes/NotesWidget').then(mod => ({ default: mod.NotesWidget })),
    {
        ssr: false,
        loading: () => (
            <div className="h-[600px] w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 animate-pulse rounded-2xl" />
        ),
    }
);

const calculateDaysToBirthday = (dobString?: string) => {
    if (!dobString) return undefined;
    const birthDate = new Date(dobString);
    if (isNaN(birthDate.getTime())) return undefined;
    const today = new Date();
    const todayZero = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const nextBirthday = new Date(today.getFullYear(), birthDate.getMonth(), birthDate.getDate());
    if (todayZero > nextBirthday) {
        nextBirthday.setFullYear(today.getFullYear() + 1);
    }
    const diffTime = nextBirthday.getTime() - todayZero.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

export default function DashboardPage() {
    const router = useRouter();
    const { user, isAuthenticated } = useAppSelector((state) => state.auth);
    const role = user?.role?.toLowerCase() || 'employee';
    const isAdminOrHR = role === 'admin' || role === 'hr' || role === 'superadmin';
    const isEmployee = role === 'employee';
    const [attendanceTimeframe, setAttendanceTimeframe] = useState<'week' | 'month'>('month');
    const activeTimeframe = isEmployee ? 'month' : attendanceTimeframe;
    const [activeDateRange, setActiveDateRange] = useState<DateRange | null>(null);

    const [colorPaletteIndex, setColorPaletteIndex] = useState(0);
    const cycleColorPalette = () => {
        setColorPaletteIndex(prev => (prev + 1) % 6);
    };

    // Layout customizer states
    const [isCustomizing, setIsCustomizing] = useState(false);
    const [layoutOrder, setLayoutOrder] = useState<string[]>(['welcome', 'todo', 'stats', 'birthdays', 'primary', 'secondary']);

    useEffect(() => {
        const storedOrder = localStorage.getItem(`dashboard_layout_${user?.id || 'default'}`);
        if (storedOrder) {
            try {
                const parsed = JSON.parse(storedOrder);
                if (!parsed.includes('todo')) {
                    const welcomeIndex = parsed.indexOf('welcome');
                    if (welcomeIndex !== -1) {
                        parsed.splice(welcomeIndex + 1, 0, 'todo');
                    } else {
                        parsed.push('todo');
                    }
                }
                setLayoutOrder(parsed);
            } catch (e) {
                console.warn('Failed to parse layout order:', e);
            }
        }
    }, [user]);

    const handleDragEnd = (result: DropResult) => {
        if (!result.destination) return;
        const items = Array.from(layoutOrder);
        const [reorderedItem] = items.splice(result.source.index, 1);
        items.splice(result.destination.index, 0, reorderedItem);
        setLayoutOrder(items);
        localStorage.setItem(`dashboard_layout_${user?.id || 'default'}`, JSON.stringify(items));
        toast.success("Dashboard layout updated successfully!");
    };

    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [showCustomPicker, setShowCustomPicker] = useState(false);
    const [customFrom, setCustomFrom] = useState('');
    const [customTo, setCustomTo] = useState('');
    const [customError, setCustomError] = useState('');
    const dropdownRef = React.useRef<HTMLDivElement>(null);

    const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);


    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    useEffect(() => {
        if (isDropdownOpen) {
            if (activeDateRange) {
                setShowCustomPicker(true);
                setCustomFrom(activeDateRange.from);
                setCustomTo(activeDateRange.to);
            } else {
                setShowCustomPicker(false);
            }
        }
    }, [isDropdownOpen, activeDateRange]);

    const handleApplyCustomFilter = () => {
        setCustomError('');
        if (!customFrom || !customTo) {
            setCustomError('Please select both From and To dates.');
            return;
        }
        if (customFrom > customTo) {
            setCustomError('"From" date cannot be after "To" date.');
            return;
        }
        setActiveDateRange({ from: customFrom, to: customTo });
        setIsDropdownOpen(false);
        cycleColorPalette();
    };

    const handleResetCustomFilter = () => {
        setCustomFrom('');
        setCustomTo('');
        setCustomError('');
        setActiveDateRange(null);
        setAttendanceTimeframe('month');
        setIsDropdownOpen(false);
        cycleColorPalette();
    };

    const dropdownLabel = useMemo(() => {
        if (activeDateRange) {
            const formatDate = (dateStr: string) => {
                const [year, month, day] = dateStr.split('-');
                return `${day}/${month}/${year}`;
            };
            return `${formatDate(activeDateRange.from)} - ${formatDate(activeDateRange.to)}`;
        }
        return activeTimeframe === 'week' ? 'This Week' : 'This Month';
    }, [activeDateRange, activeTimeframe]);

    const { data: stats, isLoading: isStatsLoading } = useDashboardStats(
        isAuthenticated && isAdminOrHR
    );

    const { data: timeframeAttendance, isLoading: isTimeframeLoading } =
        useDashboardAttendance(activeTimeframe);

    const { data: rangeAttendance, isLoading: isRangeLoading } =
        useDashboardAttendanceByDateRange(activeDateRange);

    // Use range data when a filter is active, otherwise fall back to timeframe data
    const attendanceData = activeDateRange ? rangeAttendance : timeframeAttendance;
    const isAttendanceLoading = activeDateRange ? isRangeLoading : isTimeframeLoading;

    const dispatch = useAppDispatch();
    const brandColor = useAppSelector((state) => state.settings.company?.brandColor) || '#3B82F6';

    const adjustColor = (hex: string, percent: number) => {
        try {
            const num = parseInt(hex.replace("#", ""), 16),
                  amt = Math.round(2.55 * percent),
                  R = (num >> 16) + amt,
                  G = (num >> 8 & 0x00FF) + amt,
                  B = (num & 0x0000FF) + amt;
            return "#" + (
                0x1000000 +
                (R < 255 ? R < 0 ? 0 : R : 255) * 0x10000 +
                (G < 255 ? G < 0 ? 0 : G : 255) * 0x100 +
                (B < 255 ? B < 0 ? 0 : B : 255)
            ).toString(16).slice(1);
        } catch (e) {
            return hex;
        }
    };

    const movingGradient = useMemo(() => {
        const c1 = adjustColor(brandColor, 15);
        const c2 = brandColor;
        const c3 = adjustColor(brandColor, -15);
        const c4 = adjustColor(brandColor, 10);
        return `linear-gradient(90deg, ${c1}, ${c2}, ${c3}, ${c4}, ${c1})`;
    }, [brandColor]);

    const { data: myAttendance, isLoading: isMyAttendanceLoading } = useMyAttendance();
    const clockInMutation = useClockIn();
    const clockOutMutation = useClockOut();

    const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
    const [isResetModalOpen, setIsResetModalOpen] = useState(false);
    const [isConfirmInsightsOpen, setIsConfirmInsightsOpen] = useState(false);
    const resetAttendanceMutation = useResetTodayAttendance();

    // AI Insights panel state
    const [isInsightsPanelOpen, setIsInsightsPanelOpen] = useState(false);

    useEffect(() => {
        if (!isInsightsPanelOpen) return;

        // Cache and lock scroll
        const originalBodyOverflow = document.body.style.overflow;
        const mainElem = document.querySelector("main");
        const originalMainOverflow = mainElem ? mainElem.style.overflow : "";

        document.body.style.overflow = "hidden";
        if (mainElem) {
            mainElem.style.overflow = "hidden";
        }

        // Handle Escape key press
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setIsInsightsPanelOpen(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown);

        return () => {
            document.body.style.overflow = originalBodyOverflow || "";
            if (mainElem) {
                mainElem.style.overflow = originalMainOverflow || "";
            }
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [isInsightsPanelOpen]);

    const [insightsData, setInsightsData] = useState<any>(null);

    const [isInsightsLoading, setIsInsightsLoading] = useState(false);
    const [insightsError, setInsightsError] = useState<string | null>(null);

    const fetchInsights = async (force = false) => {
        if (insightsData && !force) { setIsInsightsPanelOpen(true); return; }
        setIsInsightsPanelOpen(true);
        setIsInsightsLoading(true);
        setInsightsError(null);
        if (force) {
            setInsightsData(null);
        }
        try {
            const data = await aiService.getDashboardInsights();
            setInsightsData(data);
        } catch (err: any) {
            console.error("❌ Failed to generate AI insights:", err);
            const errMsg = err?.response?.data?.message || err?.message || '';
            if (errMsg.toLowerCase().includes('429') || errMsg.toLowerCase().includes('quota') || errMsg.toLowerCase().includes('limit') || errMsg.toLowerCase().includes('resource_exhausted')) {
                setInsightsError('Gemini API quota has been exceeded. AI Insights are temporarily unavailable. Please wait until your quota resets or upgrade your API plan.');
            } else {
                setInsightsError('AI Insights are temporarily unavailable. Please check the server connection or try again later.');
            }
        } finally {
            setIsInsightsLoading(false);
        }
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        e.currentTarget.style.setProperty('--mouse-x', `${x}px`);
        e.currentTarget.style.setProperty('--mouse-y', `${y}px`);
    };

    const handleResetAttendance = async () => {
        setIsResetModalOpen(false);
        try {
            await resetAttendanceMutation.mutateAsync();
            toast.success("Today's attendance has been reset successfully.");
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message || "Reset failed";
            toast.error(msg);
        }
    };
    const [currentTime, setCurrentTime] = useState<string>('');

    useEffect(() => {
        const updateClock = () => {
            const now = new Date();
            setCurrentTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }));
        };
        updateClock();
        const timeInterval = setInterval(updateClock, 1000);
        return () => clearInterval(timeInterval);
    }, []);

    const todayString = useMemo(() => new Date().toLocaleString('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-'), []);
    const todayLog = useMemo(() => myAttendance?.logs?.find((log: any) => log.dateString === todayString), [myAttendance, todayString]);
    
    const isClockedIn = todayLog && !todayLog.checkOutTime;
    const isClockedOut = todayLog && todayLog.checkOutTime;
    
    const isPunchPending = clockInMutation.isPending || clockOutMutation.isPending;

    const handleClockIn = async () => {
        if (isClockedIn) {
            toast.error("You are already checked in!");
            return;
        }
        if (isClockedOut) {
            toast.error("You have already checked out for today!");
            return;
        }
        try {
            await clockInMutation.mutateAsync('Office');
            toast.success("Checked in successfully!");
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message || "Check-in failed";
            toast.error(msg);
        }
    };

    const handleLogoutAfterCheckout = async () => {
        try {
            await logoutUser();
        } catch (err) {
            console.error("Backend logout failed:", err);
        } finally {
            dispatch(logOut());
            router.push('/login');
        }
    };

    const handleClockOutClick = () => {
        if (!isClockedIn) {
            toast.error("You must check in first!");
            return;
        }
        setIsCheckoutModalOpen(true);
    };

    const confirmCheckout = async (shouldLogout: boolean) => {
        setIsCheckoutModalOpen(false);
        try {
            await clockOutMutation.mutateAsync();
            toast.error("Checked out successfully!");
            if (shouldLogout) {
                toast.error("Logging out...");
                await handleLogoutAfterCheckout();
            }
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message || "Check-out failed";
            toast.error(msg);
        }
    };

    // Employee-specific stats (only fetched for employees)
    const { data: employeeStats, isLoading: isEmployeeStatsLoading } =
        useEmployeeStats(isAuthenticated && isEmployee);

    const adaptedStats = stats
        ? { ...stats, totalEmployees: stats.totalUsers, activeEmployees: stats.activeUsers }
        : null;

    const roleDistribution = useMemo(() => {
        if (stats?.roleDistribution && stats.roleDistribution.length > 0) {
            return stats.roleDistribution;
        }
        const source =
            attendanceData?.workingFormat &&
            Object.keys(attendanceData.workingFormat).length > 0
                ? attendanceData.workingFormat
                : stats?.usersByRole;
        return normalizeRoleDistribution(source);
    }, [stats?.roleDistribution, attendanceData?.workingFormat, stats?.usersByRole]);

    // Fetch all active employees for birthday reminders (Admin/HR only)
    const { data: allEmployees } = useActiveEmployees();

    const upcomingBirthdays = useMemo(() => {
        if (!allEmployees) return [];
        return allEmployees
            .map((emp: any) => ({
                emp,
                days: calculateDaysToBirthday(emp.dob),
            }))
            .filter((item: any) => item.days !== undefined && item.days <= 10)
            .sort((a: any, b: any) => (a.days ?? 0) - (b.days ?? 0));
    }, [allEmployees]);

    const csvContent = useMemo(() => {
        if (!stats) return null;

        const rows: any[][] = [];

        // 1. Overview Cards Metrics Section
        rows.push(["--- DASHBOARD OVERVIEW METRICS ---"]);
        rows.push(["Metric", "Value"]);
        rows.push(["Total Employees", stats.totalUsers ?? 0]);
        rows.push(["Active Employees", stats.activeUsers ?? 0]);
        rows.push(["Inactive Employees", stats.inactiveUsers ?? 0]);
        rows.push(["New Hires (Last 30 Days)", stats.newUsers ?? 0]);
        rows.push(["Today's Present Employees", attendanceData?.todayPresent ?? 0]);
        rows.push(["Today's Attendance Rate", stats.activeUsers > 0 ? `${Math.round(((attendanceData?.todayPresent ?? 0) / stats.activeUsers) * 100)}%` : "0%"]);
        rows.push(["Total Applicants", stats.totalApplicants ?? 0]);
        rows.push(["Open Positions", stats.openPositions ?? 0]);
        rows.push([]);

        // 2. Department Breakdown Section
        rows.push(["--- DEPARTMENT DISTRIBUTION ---"]);
        rows.push(["Department", "Employee Count"]);
        Object.entries(stats.usersByTeam || {}).forEach(([team, count]) => {
            rows.push([team || "Unassigned", count]);
        });
        rows.push([]);

        // 3. Role Breakdown Section
        rows.push(["--- ROLE DISTRIBUTION ---"]);
        rows.push(["Role", "Employee Count"]);
        Object.entries(stats.usersByRole || {}).forEach(([role, count]) => {
            const displayRole = role.charAt(0).toUpperCase() + role.slice(1);
            rows.push([displayRole, count]);
        });
        rows.push([]);

        // 4. Recent Hires Section
        rows.push(["--- RECENT HIRES ---"]);
        rows.push(["Employee ID", "Name", "Role/Designation", "Joining Date", "Status"]);
        (stats.recentEmployees || []).forEach((emp: any) => {
            rows.push([
                emp.employeeId || "N/A",
                emp.name,
                emp.jobTitle,
                emp.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : "N/A",
                emp.status
            ]);
        });
        rows.push([]);

        // 5. Pending Leaves Section
        rows.push(["--- PENDING LEAVE REQUESTS ---"]);
        rows.push(["Employee Name", "Leave Type", "Duration (Days)", "Requested On"]);
        (stats.pendingLeaves || []).forEach((leave: any) => {
            rows.push([
                leave.employeeName,
                leave.leaveType,
                leave.numberOfDays,
                leave.createdAt ? new Date(leave.createdAt).toLocaleDateString() : "N/A"
            ]);
        });

        // Map to standard CSV format with cell escaping
        return rows
            .map((row) => 
                row.map((cell) => {
                    const stringVal = cell === undefined || cell === null ? "" : String(cell);
                    if (stringVal.includes(",") || stringVal.includes('"') || stringVal.includes("\n")) {
                        return `"${stringVal.replace(/"/g, '""')}"`;
                    }
                    return stringVal;
                }).join(",")
            )
            .join("\n");
    }, [stats, attendanceData]);

    const handleExport = () => {
        if (!csvContent) return;
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", `HRMS_Report_${new Date().toLocaleDateString()}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="min-h-[calc(100vh-4rem)] bg-gray-50/50 dark:bg-[#0a0a0a] p-6 lg:p-8 transition-colors duration-300">
            <div className="max-w-7xl mx-auto flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex flex-col gap-4 items-start">
                    <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100 flex items-center gap-3 transition-colors">
                        {isEmployee ? "My Dashboard" : "Dashboard Overview"}
                        {(isStatsLoading || isAttendanceLoading) && (
                            <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                        )}
                    </h1>
                    <div className="flex items-center flex-wrap gap-3 w-full">
                        {isAuthenticated && (
                            <div className="flex items-center gap-3.5 bg-white/70 dark:bg-gray-900/70 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-gray-200/80 dark:border-gray-800/80 shadow-md transition-all duration-300">
                                {/* Live Status Clock */}
                                <div className="hidden xs:flex items-center gap-2 px-2 py-1 rounded-lg bg-gray-50 dark:bg-gray-950/60 border border-gray-100 dark:border-gray-800/50">
                                    <span className={`w-2 h-2 rounded-full ${isClockedIn ? 'bg-emerald-500 animate-pulse shadow-sm shadow-emerald-500' : 'bg-rose-500 animate-pulse shadow-sm shadow-rose-500'}`} />
                                    <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider select-none">
                                        {isClockedIn ? 'Clocked In' : 'Clocked Out'}
                                    </span>
                                    <span className="text-xs font-bold text-gray-800 dark:text-gray-200 font-mono tabular-nums border-l border-gray-200 dark:border-gray-800 pl-2">
                                        {currentTime || '00:00:00'}
                                    </span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={handleClockIn}
                                        disabled={isPunchPending || isClockedIn || isClockedOut || isMyAttendanceLoading}
                                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold tracking-wide transition-all duration-300 select-none group
                                            ${isClockedIn || isClockedOut
                                                ? 'bg-gray-100 dark:bg-gray-800/40 text-gray-400 dark:text-gray-600 cursor-not-allowed border border-transparent'
                                                : 'bg-emerald-600 hover:bg-emerald-500 hover:shadow-lg hover:shadow-emerald-500/30 active:scale-95 text-white cursor-pointer border border-emerald-600/10 shadow-[0_0_12px_rgba(16,185,129,0.2)] animate-pulse'
                                            }
                                        `}
                                    >
                                        <LogIn className="w-3.5 h-3.5 transition-transform duration-300 group-hover:rotate-12 group-hover:-translate-x-0.5" />
                                        {clockInMutation.isPending ? 'Checking In...' : 'Check In'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleClockOutClick}
                                        disabled={isPunchPending || !isClockedIn || isMyAttendanceLoading}
                                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold tracking-wide transition-all duration-300 select-none group
                                            ${!isClockedIn
                                                ? 'bg-gray-100 dark:bg-gray-800/40 text-gray-400 dark:text-gray-600 cursor-not-allowed border border-transparent'
                                                : 'bg-rose-600 hover:bg-rose-500 hover:shadow-lg hover:shadow-rose-500/30 active:scale-95 text-white cursor-pointer border border-rose-600/10 shadow-[0_0_12px_rgba(244,63,94,0.2)] animate-pulse'
                                            }
                                        `}
                                    >
                                        <LogOut className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
                                        {clockOutMutation.isPending ? 'Checking Out...' : 'Check Out'}
                                    </button>
                                </div>
                            </div>
                        )}
                        {isEmployee ? (
                            <div className="flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold capitalize bg-white/70 dark:bg-gray-900/70 backdrop-blur-md text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-850 shadow-md opacity-80 select-none">
                                <CalendarDays className="w-4 h-4 text-blue-500" />
                                This {activeTimeframe}
                            </div>
                        ) : (
                            <div ref={dropdownRef} className="relative">
                                <button
                                    type="button"
                                    onClick={() => setIsDropdownOpen(prev => !prev)}
                                    className="flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all border bg-white/70 dark:bg-gray-900/70 backdrop-blur-md text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-850 hover:bg-white dark:hover:bg-gray-900 cursor-pointer shadow-md hover:shadow-lg hover:shadow-slate-500/5 duration-200 select-none"
                                >
                                    <CalendarDays className="w-4 h-4 text-blue-500" />
                                    <span>{dropdownLabel}</span>
                                    <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
                                </button>

                                {isDropdownOpen && (
                                    <div className="absolute right-0 mt-2 w-80 rounded-2xl border bg-white dark:bg-gray-950 border-gray-200/80 dark:border-gray-800 shadow-xl dark:shadow-none p-2.5 z-50 flex flex-col gap-1.5 animate-in fade-in zoom-in-95 duration-150">
                                        <div className="px-2 py-1.5">
                                            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Select Range</p>
                                        </div>

                                        {/* Option: This Month */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setAttendanceTimeframe('month');
                                                setActiveDateRange(null);
                                                setIsDropdownOpen(false);
                                                cycleColorPalette();
                                            }}
                                            className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors text-left w-full
                                                ${activeTimeframe === 'month' && !activeDateRange
                                                    ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold'
                                                    : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-900/50'
                                                }
                                            `}
                                        >
                                            <div className="flex items-center gap-2">
                                                <CalendarDays className="w-4 h-4" />
                                                <span>This Month</span>
                                            </div>
                                            {activeTimeframe === 'month' && !activeDateRange && (
                                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                            )}
                                        </button>

                                        {/* Option: This Week */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setAttendanceTimeframe('week');
                                                setActiveDateRange(null);
                                                setIsDropdownOpen(false);
                                                cycleColorPalette();
                                            }}
                                            className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors text-left w-full
                                                ${activeTimeframe === 'week' && !activeDateRange
                                                    ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold'
                                                    : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-900/50'
                                                }
                                            `}
                                        >
                                            <div className="flex items-center gap-2">
                                                <CalendarDays className="w-4 h-4" />
                                                <span>This Week</span>
                                            </div>
                                            {activeTimeframe === 'week' && !activeDateRange && (
                                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                            )}
                                        </button>

                                        {/* Option: Custom Range */}
                                        <button
                                            type="button"
                                            onClick={() => setShowCustomPicker(prev => !prev)}
                                            className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors text-left w-full
                                                ${activeDateRange || showCustomPicker
                                                    ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold'
                                                    : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-900/50'
                                                }
                                            `}
                                        >
                                            <div className="flex items-center gap-2">
                                                <CalendarRange className="w-4 h-4" />
                                                <span>Custom Range</span>
                                            </div>
                                            {(activeDateRange || showCustomPicker) && (
                                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                            )}
                                        </button>

                                        {/* Expandable inline sub-panel */}
                                        {showCustomPicker && (
                                            <div className="flex flex-col gap-3 p-3 mt-1.5 border-t border-gray-150 dark:border-gray-800/80 animate-in fade-in slide-in-from-top-2 duration-200">
                                                <div className="flex items-center justify-between gap-2.5">
                                                    <div className="flex flex-col gap-1 flex-1">
                                                        <label className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 select-none">From</label>
                                                        <input
                                                            type="date"
                                                            value={customFrom}
                                                            max={customTo || todayStr}
                                                            onChange={(e) => { setCustomFrom(e.target.value); setCustomError(''); }}
                                                            className="h-8 px-2 rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-205 bg-gray-50 dark:bg-gray-900 border border-gray-205 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-400 transition-all cursor-pointer"
                                                        />
                                                    </div>
                                                    <span className="text-gray-300 dark:text-gray-600 text-xs mt-4 select-none">→</span>
                                                    <div className="flex flex-col gap-1 flex-1">
                                                        <label className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 select-none">To</label>
                                                        <input
                                                            type="date"
                                                            value={customTo}
                                                            min={customFrom || undefined}
                                                            max={todayStr}
                                                            onChange={(e) => { setCustomTo(e.target.value); setCustomError(''); }}
                                                            className="h-8 px-2 rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-205 bg-gray-50 dark:bg-gray-900 border border-gray-205 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-400 transition-all cursor-pointer"
                                                        />
                                                    </div>
                                                </div>
                                                {customError && (
                                                    <p className="text-[10px] font-semibold text-rose-500 dark:text-rose-400 animate-in fade-in duration-200">
                                                        ⚠ {customError}
                                                    </p>
                                                )}
                                                <div className="flex items-center gap-2 justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={handleApplyCustomFilter}
                                                        className="flex items-center gap-1 h-8 px-3 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 active:scale-95 transition-all shadow-sm cursor-pointer"
                                                    >
                                                        <Search className="w-3 h-3" />
                                                        Apply Filter
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={handleResetCustomFilter}
                                                        disabled={!activeDateRange && !customFrom && !customTo}
                                                        className="flex items-center gap-1 h-8 px-3 rounded-lg text-xs font-bold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-850 hover:bg-gray-200 dark:hover:bg-gray-800 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                                    >
                                                        <RotateCcw className="w-3 h-3" />
                                                        Reset
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                        {isAdminOrHR && (
                            <div className="ai-insights-btn-container">
                                <div className="ai-insights-btn-glow" 
                                    style={{ background: movingGradient }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setIsConfirmInsightsOpen(true)}
                                    onMouseMove={handleMouseMove}
                                    id="ai-insights-button"
                                    className="ai-insights-btn flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all border text-white cursor-pointer select-none"
                                    style={{
                                        background: movingGradient,
                                        borderColor: `${brandColor}40`,
                                        boxShadow: `0 4px 12px ${brandColor}25`
                                    }}
                                >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    AI Insights
                                </button>
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={() => setIsCustomizing(prev => !prev)}
                            className={`flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all border cursor-pointer shadow-md hover:shadow-lg duration-200 select-none
                                ${isCustomizing 
                                    ? 'bg-primary text-white border-primary' 
                                    : 'bg-white/70 dark:bg-gray-900/70 backdrop-blur-md text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-850 hover:bg-white dark:hover:bg-gray-900'
                                }
                            `}
                            style={isCustomizing ? { backgroundColor: brandColor, borderColor: brandColor } : undefined}
                        >
                            <LayoutGrid className="w-4 h-4" />
                            {isCustomizing ? 'Lock Layout' : 'Customize Layout'}
                        </button>
                        {isAdminOrHR && (
                            <button
                                type="button"
                                onClick={handleExport}
                                disabled={!stats || isStatsLoading}
                                className="flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all border bg-white/70 dark:bg-gray-900/70 backdrop-blur-md text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-850 hover:bg-white dark:hover:bg-gray-900 cursor-pointer shadow-md hover:shadow-lg hover:shadow-slate-500/5 duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Upload className="w-4 h-4 text-gray-400 dark:text-gray-500" />
                                Export CSV
                            </button>
                        )}
                        {isAdminOrHR && (
                            <button
                                type="button"
                                onClick={() => setIsResetModalOpen(true)}
                                disabled={resetAttendanceMutation.isPending}
                                title="Temporary: Reset today's attendance records"
                                className="flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all border bg-amber-50/80 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20 cursor-pointer shadow-md hover:shadow-lg duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {resetAttendanceMutation.isPending
                                    ? <Loader2 className="w-4 h-4 animate-spin" />
                                    : <RotateCcw className="w-4 h-4" />}
                                Reset Attendance
                            </button>
                        )}
                    </div>
                </div>

                <DragDropContext onDragEnd={handleDragEnd}>
                    <Droppable droppableId="dashboard-sections">
                        {(provided) => (
                            <div 
                                ref={provided.innerRef} 
                                {...provided.droppableProps}
                                className="flex flex-col gap-6"
                            >
                                {layoutOrder.map((sectionId, idx) => {
                                    let content = null;
                                    let showSection = true;

                                    if (sectionId === 'welcome') {
                                        content = <WelcomePanel />;
                                    } else if (sectionId === 'todo') {
                                        content = <NotesWidget />;
                                    } else if (sectionId === 'stats') {
                                        showSection = true;
                                        if (isEmployee) {
                                            content = (
                                                <EmployeeStatCards
                                                    stats={employeeStats}
                                                    isLoading={isEmployeeStatsLoading}
                                                />
                                            );
                                        } else if (isAdminOrHR) {
                                            content = (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                                    {STAT_CARDS.map((card) => (
                                                        <StatCard
                                                            key={card.id}
                                                            card={card}
                                                            statsData={adaptedStats}
                                                            attendanceData={attendanceData}
                                                            isLoading={isStatsLoading || isAttendanceLoading}
                                                        />
                                                    ))}
                                                </div>
                                            );
                                        } else {
                                            showSection = false;
                                        }
                                    } else if (sectionId === 'birthdays') {
                                        showSection = isAdminOrHR && upcomingBirthdays.length > 0;
                                        content = (
                                            <div className="bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-blue-500/10 dark:from-pink-500/20 dark:via-purple-500/20 dark:to-blue-500/20 rounded-xl p-5 border border-pink-500/20 dark:border-pink-500/30 shadow-sm animate-in slide-in-from-top duration-300">
                                                <div className="flex items-center gap-2 mb-3">
                                                    <Cake className="w-5 h-5 text-pink-500" />
                                                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800 dark:text-gray-200">
                                                        Upcoming Birthdays (Within 10 Days)
                                                    </h3>
                                                </div>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                                    {upcomingBirthdays.map(({ emp, days }: any) => {
                                                        const dayText = days === 0 ? "Today! 🎂" : days === 1 ? "Tomorrow!" : `in ${days} days`;
                                                        return (
                                                            <div
                                                                key={emp.id}
                                                                onClick={() => router.push(`/employees/${emp.id}`)}
                                                                className="flex items-center gap-3 p-3 bg-white/60 dark:bg-gray-900/60 hover:bg-white dark:hover:bg-gray-900 border border-gray-100 dark:border-gray-800/80 rounded-lg shadow-sm cursor-pointer hover:shadow transition-all duration-200"
                                                            >
                                                                <div className="w-10 h-10 rounded-full bg-pink-100 dark:bg-pink-900/30 flex items-center justify-center font-bold text-pink-600 dark:text-pink-400 text-sm shrink-0">
                                                                    {emp.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                                                                </div>
                                                                <div className="min-w-0 flex-1">
                                                                    <p className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">{emp.name}</p>
                                                                    <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                                                                        {emp.department} · <span className="font-bold text-pink-600 dark:text-pink-400">{dayText}</span>
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    } else if (sectionId === 'primary') {
                                        content = (
                                            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                                                {isEmployee ? (
                                                    <>
                                                        <div className="lg:col-span-3">
                                                            <AttendanceCalendar employeeId={user?.id || user?._id || ""} />
                                                        </div>
                                                        <div className="lg:col-span-2">
                                                            <AttendancePunchWidget />
                                                        </div>
                                                    </>
                                                ) : (
                                                    <>
                                                        <div className={isAdminOrHR ? "lg:col-span-3" : "lg:col-span-5"}>
                                                            <AttendanceChart
                                                                timeframe={activeTimeframe}
                                                                isEmployee={isEmployee}
                                                                chartData={attendanceData}
                                                                isLoading={isAttendanceLoading}
                                                                dateRange={activeDateRange}
                                                                colorPaletteIndex={colorPaletteIndex}
                                                            />
                                                        </div>
                                                        {isAdminOrHR && (
                                                            <div className="lg:col-span-2">
                                                                <EmployeeSummary
                                                                    employees={stats?.recentEmployees ?? []}
                                                                    isLoading={isStatsLoading}
                                                                />
                                                            </div>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        );
                                    } else if (sectionId === 'secondary') {
                                        content = (
                                            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                                                <div className={isAdminOrHR ? "lg:col-span-3" : "lg:col-span-5"}>
                                                    <AttendanceList
                                                        isEmployee={isEmployee}
                                                        listData={stats?.pendingLeaves ?? []}
                                                        isLoading={isStatsLoading}
                                                    />
                                                </div>
                                                {isAdminOrHR && (
                                                    <div className="lg:col-span-2">
                                                        <RoleChart
                                                            roleDistribution={stats?.roleDistribution}
                                                            totalEmployees={stats?.totalUsers}
                                                            isLoading={isStatsLoading}
                                                            disableAnimations={true}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    }

                                    if (!showSection || !content) return null;

                                    return (
                                        <Draggable 
                                            key={sectionId} 
                                            draggableId={sectionId} 
                                            index={idx}
                                            isDragDisabled={!isCustomizing}
                                        >
                                            {(dragProvided, snapshot) => (
                                                <div
                                                    ref={dragProvided.innerRef}
                                                    {...dragProvided.draggableProps}
                                                    className={`relative transition-all duration-300 rounded-2xl
                                                        ${isCustomizing 
                                                            ? 'p-4 border-2 border-dashed border-gray-300/80 dark:border-gray-800/80 bg-gray-50/50 dark:bg-gray-900/10 shadow-sm' 
                                                            : ''
                                                        }
                                                        ${isCustomizing && snapshot.isDragging 
                                                            ? 'scale-[1.02] border-solid border-primary/50 bg-white dark:bg-gray-900 shadow-2xl z-50 transform rotate-1' 
                                                            : ''
                                                        }
                                                        ${isCustomizing && !snapshot.isDragging 
                                                            ? 'hover:border-solid hover:border-gray-400 dark:hover:border-gray-700' 
                                                            : ''
                                                        }
                                                    `}
                                                    style={{
                                                        ...dragProvided.draggableProps.style,
                                                        borderColor: isCustomizing && snapshot.isDragging ? brandColor : undefined,
                                                        boxShadow: isCustomizing && snapshot.isDragging ? `0 20px 25px -5px ${brandColor}20` : undefined,
                                                    }}
                                                >
                                                    {/* Drag Handle Tag when customizing */}
                                                    {isCustomizing && (
                                                        <div 
                                                            {...dragProvided.dragHandleProps}
                                                            className="absolute top-3 right-3 z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 cursor-grab active:cursor-grabbing transition-all select-none"
                                                        >
                                                            <GripVertical className="w-3.5 h-3.5" />
                                                            <span className="text-[10px] font-black uppercase tracking-wider">Drag</span>
                                                        </div>
                                                    )}
                                                    {content}
                                                </div>
                                            )}
                                        </Draggable>
                                    );
                                })}
                                {provided.placeholder}
                            </div>
                        )}
                    </Droppable>
                </DragDropContext>
            </div>

            {/* ====== AI INSIGHTS SIDE PANEL ====== */}
            {isInsightsPanelOpen && typeof document !== "undefined" && createPortal(
                <div
                    className="fixed inset-0 z-[9999] flex justify-end"
                >
                    {/* Blurred backdrop */}
                    <div 
                        className="absolute inset-0 bg-black/60 backdrop-blur-md animate-in fade-in duration-300 animate-duration-300" 
                        onClick={() => setIsInsightsPanelOpen(false)}
                    />

                    {/* Panel */}
                    <div 
                        className="relative w-full max-w-full sm:max-w-2xl md:max-w-xl h-full flex flex-col bg-white dark:bg-gray-950 shadow-2xl border-l border-gray-200/80 dark:border-gray-800 animate-in slide-in-from-right duration-300"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Panel Header */}
                        <div className="flex-shrink-0 px-6 py-5 border-b border-gray-100 dark:border-gray-800"
                            style={{ background: `linear-gradient(to right, ${brandColor}15, ${brandColor}05, transparent)` }}
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-xl flex items-center justify-center shadow-lg"
                                        style={{
                                            background: `linear-gradient(to bottom right, ${brandColor}, ${brandColor}dd)`,
                                            boxShadow: `0 4px 12px ${brandColor}30`
                                        }}
                                    >
                                        <Sparkles className="w-4.5 h-4.5 text-white" />
                                    </div>
                                    <div>
                                        <h2 className="text-base font-bold text-gray-900 dark:text-gray-100">AI Dashboard Insights</h2>
                                        <p className="text-[11px] text-gray-500 dark:text-gray-400 font-medium">HRMS AI · Real-time analysis</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    {insightsData && (
                                        <button
                                            onClick={() => fetchInsights(true)}
                                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
                                            style={{
                                                color: brandColor,
                                                backgroundColor: `${brandColor}10`
                                            }}
                                        >
                                            <RotateCcw className="w-3 h-3" />
                                            Refresh
                                        </button>
                                    )}
                                    <button
                                        onClick={() => setIsInsightsPanelOpen(false)}
                                        className="w-8 h-8 flex items-center justify-center rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all cursor-pointer"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Panel Body */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-6">

                            {/* Gemini API Quota Status Card */}
                            <div className="p-5 rounded-3xl border border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/40 shadow-sm space-y-4">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Cpu className={cn("w-4 h-4", isInsightsLoading ? "animate-spin text-violet-500" : "text-violet-500")} />
                                        <div>
                                            <h3 className="text-xs font-bold text-gray-900 dark:text-gray-100">API Token Quota</h3>
                                            <p className="text-[10px] text-gray-400 font-semibold">Gemini API usage tracker</p>
                                        </div>
                                    </div>
                                    {(() => {
                                        if (isInsightsLoading) {
                                            return (
                                                <span className="text-[10px] font-bold text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-lg border border-gray-200/50 dark:border-gray-700/50 animate-pulse">
                                                    Checking...
                                                </span>
                                            );
                                        }
                                        const tokens = insightsData?.tokens;
                                        if (!tokens || typeof tokens.remaining !== 'number' || typeof tokens.total !== 'number' || tokens.total <= 0) {
                                            return (
                                                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 px-2 py-0.5 rounded-lg border border-amber-100 dark:border-amber-900/30">
                                                    Unavailable
                                                </span>
                                            );
                                        }
                                        if (tokens.remaining <= 0) {
                                            return (
                                                <span className="text-[10px] font-black text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/20 px-2 py-0.5 rounded-lg border border-rose-100 dark:border-rose-900/30 animate-pulse">
                                                    Exceeded
                                                </span>
                                            );
                                        }
                                        return (
                                            <span className="text-xs font-black text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/20 px-2 py-0.5 rounded-lg border border-violet-100 dark:border-violet-900/30">
                                                {((tokens.remaining / tokens.total) * 100).toFixed(1)}% Free
                                            </span>
                                        );
                                    })()}
                                </div>

                                {/* Progress Bar */}
                                <div className="w-full bg-gray-100 dark:bg-gray-880/80 rounded-full h-2.5 overflow-hidden p-0.5 border border-gray-200/20">
                                    <div 
                                        className={cn(
                                            "h-1.5 rounded-full transition-all duration-700 ease-out",
                                            isInsightsLoading 
                                                ? "bg-gray-300 dark:bg-gray-700 animate-pulse w-full"
                                                : insightsData?.tokens && insightsData.tokens.remaining > 0
                                                    ? "bg-gradient-to-r from-violet-500 via-purple-500 to-indigo-500"
                                                    : "bg-gray-200 dark:bg-gray-800 w-0"
                                        )}
                                        style={(!isInsightsLoading && insightsData?.tokens && insightsData.tokens.remaining > 0) ? { 
                                            width: `${Math.min(100, Math.max(0, (insightsData.tokens.remaining / insightsData.tokens.total) * 100))}%`
                                        } : {}}
                                    />
                                </div>

                                {/* Stat Labels */}
                                {(() => {
                                    if (isInsightsLoading) {
                                        return (
                                            <div className="py-2 text-[10px] text-center font-bold text-gray-400 dark:text-gray-500 animate-pulse">
                                                Fetching quota statistics...
                                            </div>
                                        );
                                    }
                                    const tokens = insightsData?.tokens;
                                    if (!tokens || typeof tokens.remaining !== 'number' || typeof tokens.total !== 'number' || tokens.total <= 0) {
                                        return (
                                            <div className="py-2 text-[10px] text-center font-bold text-amber-600 dark:text-amber-500">
                                                Quota information unavailable
                                            </div>
                                        );
                                    }
                                    return (
                                        <div className="grid grid-cols-2 gap-4 text-[10px] font-bold text-gray-500 dark:text-gray-400 pt-1">
                                            <div className="space-y-0.5">
                                                <p className="uppercase text-[8px] font-black tracking-widest text-gray-400">Tokens Used</p>
                                                <p className="text-sm font-black text-gray-900 dark:text-white">
                                                    {tokens.used.toLocaleString('en-IN')}
                                                </p>
                                            </div>
                                            <div className="space-y-0.5 text-right">
                                                <p className="uppercase text-[8px] font-black tracking-widest text-gray-400">Tokens Remaining</p>
                                                <p className={cn("text-sm font-black", tokens.remaining > 0 ? "text-emerald-500" : "text-rose-500")}>
                                                    {tokens.remaining.toLocaleString('en-IN')}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>


                            {/* Loading State */}
                            {isInsightsLoading && (
                                <div className="flex flex-col items-center justify-center h-full gap-6 py-16">
                                    <div className="relative">
                                        <div className="w-16 h-16 rounded-2xl flex items-center justify-center shadow-xl animate-pulse"
                                            style={{
                                                background: `linear-gradient(to bottom right, ${brandColor}, ${brandColor}dd)`,
                                                boxShadow: `0 4px 20px ${brandColor}30`
                                            }}
                                        >
                                            <Sparkles className="w-8 h-8 text-white" />
                                        </div>
                                        <div className="absolute -inset-2 rounded-3xl border-2 animate-ping" 
                                            style={{ borderColor: `${brandColor}40` }}
                                        />
                                    </div>
                                    <div className="text-center space-y-2">
                                        <p className="text-sm font-bold text-gray-800 dark:text-gray-200">Analyzing your organization...</p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xs">AI is processing attendance, workforce, payroll and recruitment data to generate insights.</p>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        {['Workforce', 'Attendance', 'Payroll', 'Recruitment'].map((label, i) => (
                                            <span key={label} className="px-2 py-1 rounded-full text-[10px] font-bold border" 
                                                style={{ 
                                                    animationDelay: `${i * 150}ms`,
                                                    color: brandColor,
                                                    backgroundColor: `${brandColor}10`,
                                                    borderColor: `${brandColor}20`
                                                }}
                                            >
                                                {label}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Error State */}
                            {insightsError && !isInsightsLoading && (
                                <div className="flex flex-col items-center justify-center h-full gap-4 py-16">
                                    <div className="w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-50/10 flex items-center justify-center">
                                        <AlertTriangle className="w-7 h-7 text-rose-500" />
                                    </div>
                                    <div className="text-center space-y-1">
                                        <p className="text-sm font-bold text-gray-800 dark:text-gray-200">Could not generate insights</p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xs">{insightsError}</p>
                                    </div>
                                    <button
                                        onClick={() => fetchInsights(true)}
                                        className="px-4 py-2 rounded-xl text-xs font-bold text-white transition-all cursor-pointer shadow-md"
                                        style={{
                                            backgroundColor: brandColor,
                                            boxShadow: `0 4px 12px ${brandColor}20`
                                        }}
                                    >
                                        Try Again
                                    </button>
                                </div>
                            )}

                            {/* Success State */}
                            {insightsData && !isInsightsLoading && (() => {
                                const typeConfig: Record<string, { bg: string; border: string; icon: React.ReactNode; badge: string }> = {
                                    success: {
                                        bg: 'bg-emerald-50 dark:bg-emerald-500/10',
                                        border: 'border-emerald-200 dark:border-emerald-500/25',
                                        icon: <CheckCircle className="w-4 h-4 text-emerald-500" />,
                                        badge: 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                                    },
                                    warning: {
                                        bg: 'bg-amber-50 dark:bg-amber-500/10',
                                        border: 'border-amber-200 dark:border-amber-500/25',
                                        icon: <AlertTriangle className="w-4 h-4 text-amber-500" />,
                                        badge: 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400'
                                    },
                                    critical: {
                                        bg: 'bg-rose-50 dark:bg-rose-500/10',
                                        border: 'border-rose-200 dark:border-rose-500/25',
                                        icon: <TrendingDown className="w-4 h-4 text-rose-500" />,
                                        badge: 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400'
                                    },
                                    info: {
                                        bg: 'bg-blue-50 dark:bg-blue-500/10',
                                        border: 'border-blue-200 dark:border-blue-500/25',
                                        icon: <Info className="w-4 h-4 text-blue-500" />,
                                        badge: 'bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-400'
                                    }
                                };
                                const priorityConfig: Record<string, { dot: string; label: string; labelStyle: string }> = {
                                    high: { dot: 'bg-rose-500', label: 'High Priority', labelStyle: 'text-rose-600 dark:text-rose-400' },
                                    medium: { dot: 'bg-amber-500', label: 'Medium Priority', labelStyle: 'text-amber-600 dark:text-amber-400' },
                                    low: { dot: 'bg-emerald-500', label: 'Low Priority', labelStyle: 'text-emerald-600 dark:text-emerald-400' },
                                };
                                return (
                                    <>
                                        {/* Executive Summary */}
                                        <div className="p-4 rounded-2xl bg-gradient-to-br from-violet-600/10 via-indigo-500/10 to-transparent border border-violet-300/30 dark:border-violet-500/20">
                                            <div className="flex items-start gap-3">
                                                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center flex-shrink-0 shadow-md shadow-violet-500/20">
                                                    <Star className="w-4 h-4 text-white" />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400 mb-1">Executive Summary</p>
                                                    <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed font-medium">{insightsData.summary}</p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Insights */}
                                        {insightsData.insights?.length > 0 && (
                                            <div className="space-y-3">
                                                <div className="flex items-center gap-2">
                                                    <BarChart2 className="w-4 h-4 text-gray-500" />
                                                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Key Insights</h3>
                                                    <span className="ml-auto text-[10px] font-bold text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full">{insightsData.insights.length}</span>
                                                </div>
                                                {insightsData.insights.map((insight: any, i: number) => {
                                                    const cfg = typeConfig[insight.type] || typeConfig.info;
                                                    return (
                                                        <div key={i} className={`p-4 rounded-xl border ${cfg.bg} ${cfg.border} animate-in fade-in slide-in-from-left-2 duration-300`} style={{ animationDelay: `${i * 60}ms` }}>
                                                            <div className="flex items-start gap-3">
                                                                <div className="mt-0.5 flex-shrink-0">{cfg.icon}</div>
                                                                <div className="flex-1 min-w-0">
                                                                    <div className="flex items-center gap-2 flex-wrap mb-1.5">
                                                                        <span className="text-sm font-bold text-gray-900 dark:text-gray-100">{insight.title}</span>
                                                                        <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full border border-current/10 ${cfg.badge}`}>{insight.category}</span>
                                                                    </div>
                                                                    <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">{insight.description}</p>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {/* Recommendations */}
                                        {insightsData.recommendations?.length > 0 && (
                                            <div className="space-y-3">
                                                <div className="flex items-center gap-2">
                                                    <Lightbulb className="w-4 h-4 text-amber-500" />
                                                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Recommendations</h3>
                                                    <span className="ml-auto text-[10px] font-bold text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full">{insightsData.recommendations.length}</span>
                                                </div>
                                                {insightsData.recommendations.map((rec: any, i: number) => {
                                                    const pcfg = priorityConfig[rec.priority] || priorityConfig.medium;
                                                    return (
                                                        <div key={i} className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-violet-300 dark:hover:border-violet-500/30 transition-colors animate-in fade-in slide-in-from-left-2 duration-300" style={{ animationDelay: `${i * 80}ms` }}>
                                                            <div className="flex items-start gap-3">
                                                                <ChevronRight className="w-4 h-4 text-violet-500 mt-0.5 flex-shrink-0" />
                                                                <div className="flex-1 min-w-0">
                                                                    <div className="flex items-center gap-2 mb-1.5">
                                                                        <span className={`flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider ${pcfg.labelStyle}`}>
                                                                            <span className={`w-1.5 h-1.5 rounded-full ${pcfg.dot}`} />
                                                                            {pcfg.label}
                                                                        </span>
                                                                    </div>
                                                                    <p className="text-xs font-semibold text-gray-800 dark:text-gray-200 leading-relaxed mb-1">{rec.action}</p>
                                                                    <p className="text-[11px] text-gray-500 dark:text-gray-500 leading-relaxed"><span className="font-semibold text-gray-600 dark:text-gray-400">Impact:</span> {rec.impact}</p>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </>
                                );
                            })()}
                        </div>

                        {/* Panel Footer */}
                        <div className="flex-shrink-0 px-6 py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-950">
                            <p className="text-[10px] text-center text-gray-400 dark:text-gray-600">
                                Insights generated from live organizational data · Click Refresh to regenerate
                            </p>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Reset Attendance Confirmation Modal */}
            <Modal
                isOpen={isResetModalOpen}
                onClose={() => setIsResetModalOpen(false)}
                title="Reset Today's Attendance"
            >
                <div className="flex flex-col gap-4">
                    <div className="flex items-start gap-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20">
                        <RotateCcw className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                        <p className="text-xs text-amber-700 dark:text-amber-300 font-medium leading-relaxed">
                            This will <strong>permanently delete all attendance records for today</strong> — including all check-ins and check-outs. This action cannot be undone.
                        </p>
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        This is a temporary developer utility. Use with caution.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 justify-end mt-2">
                        <button
                            type="button"
                            onClick={() => setIsResetModalOpen(false)}
                            className="px-4 py-2 rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 transition-all cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleResetAttendance}
                            className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-amber-500 hover:bg-amber-400 transition-all cursor-pointer"
                        >
                            Yes, Reset Attendance
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Checkout Confirmation Modal */}
            <Modal
                isOpen={isCheckoutModalOpen}
                onClose={() => setIsCheckoutModalOpen(false)}
                title="Confirm Checkout"
            >
                <div className="flex flex-col gap-4">
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                        You are about to check out for today. Would you like to log out of your session as well?
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 justify-end mt-4">
                        <button
                            type="button"
                            onClick={() => setIsCheckoutModalOpen(false)}
                            className="px-4 py-2 rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 transition-all cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => confirmCheckout(false)}
                            className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-all cursor-pointer"
                        >
                            Just Checkout
                        </button>
                        <button
                            type="button"
                            onClick={() => confirmCheckout(true)}
                            className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 transition-all cursor-pointer"
                        >
                            Checkout & Logout
                        </button>
                    </div>
                </div>
            </Modal>

            {/* AI Insights Confirmation Modal */}
            <Modal
                isOpen={isConfirmInsightsOpen}
                onClose={() => setIsConfirmInsightsOpen(false)}
                title="Generate AI Insights"
            >
                <div className="flex flex-col gap-4">
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                        Would you like to analyze your organization's current workforce, attendance, and payroll data to generate real-time AI insights? This will execute generative analysis using the Gemini API.
                    </p>
                    <div className="flex justify-end gap-2.5 mt-4">
                        <button
                            type="button"
                            onClick={() => setIsConfirmInsightsOpen(false)}
                            className="px-4 py-2 rounded-xl text-xs font-bold text-gray-700 dark:text-gray-300 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 transition-all cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setIsConfirmInsightsOpen(false);
                                fetchInsights(false);
                            }}
                            className="px-4 py-2 rounded-xl text-xs font-bold text-white transition-all cursor-pointer shadow-md"
                            style={{
                                background: `linear-gradient(to right, ${brandColor}, ${brandColor}dd)`,
                                boxShadow: `0 4px 12px ${brandColor}20`
                            }}
                        >
                            Generate Insights
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}