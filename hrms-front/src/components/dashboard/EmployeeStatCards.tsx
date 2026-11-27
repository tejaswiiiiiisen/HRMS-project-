"use client";

import React from "react";
import { FolderKanban, CalendarOff, CalendarDays, UserCheck, Loader2, ArrowRight } from "lucide-react";
import { cn } from "@/utils/cn";
import { useRouter } from "next/navigation";
import type { EmployeeStats } from "@/hooks/api/useDashboard";

interface EmployeeStatCardsProps {
    stats: EmployeeStats | undefined;
    isLoading: boolean;
}

const CARDS = [
    {
        id: "assigned-projects",
        title: "Assigned Projects",
        key: "assignedProjects" as keyof EmployeeStats,
        icon: FolderKanban,
        href: "/projects",
        colors: {
            iconBg: "bg-blue-50 dark:bg-blue-500/10",
            iconText: "text-blue-600 dark:text-blue-400",
            accent: "text-blue-600 dark:text-blue-400",
            hoverBorder: "hover:border-blue-200 dark:hover:border-blue-800",
        },
    },
    {
        id: "leave-balance",
        title: "Leave Balance",
        key: "leaveBalance" as keyof EmployeeStats,
        icon: CalendarOff,
        href: "/leave",
        suffix: "days",
        colors: {
            iconBg: "bg-amber-50 dark:bg-amber-500/10",
            iconText: "text-amber-600 dark:text-amber-400",
            accent: "text-amber-600 dark:text-amber-400",
            hoverBorder: "hover:border-amber-200 dark:hover:border-amber-800",
        },
    },
    {
        id: "total-working-days",
        title: "Working Days",
        key: "totalWorkingDays" as keyof EmployeeStats,
        icon: CalendarDays,
        href: "/attendance",
        suffix: "this month",
        colors: {
            iconBg: "bg-violet-50 dark:bg-violet-500/10",
            iconText: "text-violet-600 dark:text-violet-400",
            accent: "text-violet-600 dark:text-violet-400",
            hoverBorder: "hover:border-violet-200 dark:hover:border-violet-800",
        },
    },
    {
        id: "total-present-days",
        title: "Present Days",
        key: "totalPresentDays" as keyof EmployeeStats,
        icon: UserCheck,
        href: "/attendance",
        suffix: "this month",
        colors: {
            iconBg: "bg-emerald-50 dark:bg-emerald-500/10",
            iconText: "text-emerald-600 dark:text-emerald-400",
            accent: "text-emerald-600 dark:text-emerald-400",
            hoverBorder: "hover:border-emerald-200 dark:hover:border-emerald-800",
        },
    },
];

export default function EmployeeStatCards({ stats, isLoading }: EmployeeStatCardsProps) {
    const router = useRouter();

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CARDS.map((card) => {
                const Icon = card.icon;
                const value = stats?.[card.key] ?? 0;

                return (
                    <div
                        key={card.id}
                        onClick={() => router.push(card.href)}
                        className={cn(
                            "relative flex flex-col gap-3 p-4 sm:p-5 rounded-xl cursor-pointer select-none overflow-hidden",
                            "bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800",
                            "shadow-sm dark:shadow-none transition-all duration-300",
                            "hover:shadow-md dark:hover:shadow-none hover:-translate-y-0.5",
                            card.colors.hoverBorder
                        )}
                    >
                        {/* Loading Overlay */}
                        {isLoading && (
                            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/60 dark:bg-gray-900/60 backdrop-blur-[1px]">
                                <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                            </div>
                        )}

                        {/* Icon + Title */}
                        <div className="flex items-center gap-2.5">
                            <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors", card.colors.iconBg)}>
                                <Icon className={cn("w-5 h-5", card.colors.iconText)} />
                            </div>
                            <span className="text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 truncate transition-colors">
                                {card.title}
                            </span>
                        </div>

                        {/* Value + Subtitle */}
                        <div className="flex items-end justify-between mt-0.5">
                            <span className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight text-gray-900 dark:text-gray-100 transition-colors">
                                {value}
                            </span>
                            {card.suffix ? (
                                <span className={cn("text-xs font-semibold pb-0.5 transition-colors", card.colors.accent)}>
                                    {card.suffix}
                                </span>
                            ) : (
                                <span className={cn("text-xs font-bold flex items-center gap-1 transition-colors group/link pb-0.5", card.colors.accent)}>
                                    View
                                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5" />
                                </span>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
