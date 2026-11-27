'use client';

import React, { useState } from 'react';
import { Loader2, Edit3, Trash2, RotateCcw, Calendar } from 'lucide-react';
import { useDeleteHoliday, useRestoreHoliday } from '@/hooks/api/useHolidays';
import { useConfirm } from '@/providers/ConfirmProvider';
import type { Holiday } from '@/services/holidayService';
import { cn } from '@/utils/cn';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface HolidayTableProps {
    holidays: Holiday[];
    isLoading: boolean;
    isAdmin: boolean;
    onEdit: (holiday: Holiday) => void;
}

const TYPE_BADGE_COLORS: Record<string, string> = {
    National: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
    Regional: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
    Optional: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
    Company: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    Religious: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
};

const getRowHoverStyles = (type: string) => {
    const t = type || '';
    if (t === 'National') {
        return 'hover:from-blue-50/70 hover:via-blue-50/20 hover:to-transparent dark:hover:from-blue-950/20 dark:hover:via-blue-950/5';
    } else if (t === 'Regional') {
        return 'hover:from-purple-50/70 hover:via-purple-50/20 hover:to-transparent dark:hover:from-purple-950/20 dark:hover:via-purple-950/5';
    } else if (t === 'Optional') {
        return 'hover:from-gray-100/50 hover:via-gray-100/10 hover:to-transparent dark:hover:from-gray-800/20 dark:hover:via-gray-800/5';
    } else if (t === 'Company') {
        return 'hover:from-emerald-50/70 hover:via-emerald-50/20 hover:to-transparent dark:hover:from-emerald-950/20 dark:hover:via-emerald-950/5';
    } else if (t === 'Religious') {
        return 'hover:from-amber-50/70 hover:via-amber-50/20 hover:to-transparent dark:hover:from-amber-950/20 dark:hover:via-amber-950/5';
    }
    return 'hover:bg-gray-50 dark:hover:bg-gray-800/50';
};

export default function HolidayTable({ holidays, isLoading, isAdmin, onEdit }: HolidayTableProps) {
    const { confirm } = useConfirm();
    const deleteHoliday = useDeleteHoliday();
    const restoreHoliday = useRestoreHoliday();


    const handleDelete = async (id: string) => {
        const confirmed = await confirm('Are you sure you want to delete this holiday?', 'Confirm Deletion');
        if (confirmed) {
            await deleteHoliday.mutateAsync(id);
        }
    };

    const formatDate = (dateStr: string) => {
        const d = new Date(dateStr);
        return d.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
    };

    const getDayOfWeek = (dateStr: string) => {
        return new Date(dateStr).toLocaleDateString('en-US', { weekday: 'long' });
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="w-7 h-7 animate-spin text-blue-600 dark:text-blue-500" />
            </div>
        );
    }

    if (holidays.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400 dark:text-gray-600">
                <Calendar size={48} strokeWidth={1.5} className="mb-4" />
                <p className="text-base font-semibold">No holidays found</p>
                <p className="text-sm mt-1">Try adjusting your filters or add a new holiday.</p>
            </div>
        );
    }

    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-950/30">
                        <th className="text-left py-3 px-5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Holiday</th>
                        <th className="text-left py-3 px-5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Date</th>
                        <th className="text-left py-3 px-5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 hidden md:table-cell">Day</th>
                        <th className="text-left py-3 px-5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 hidden sm:table-cell">Country</th>
                        <th className="text-left py-3 px-5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 hidden lg:table-cell">Type</th>
                        <th className="text-left py-3 px-5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 hidden lg:table-cell">Status</th>
                        {isAdmin && (
                            <th className="text-right py-3 px-5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Actions</th>
                        )}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {holidays.map((holiday) => {
                        const isPast = new Date(holiday.date) < new Date();
                        return (
                            <tr
                                key={holiday._id}
                                className={cn(
                                    "hover:bg-gradient-to-r hover:to-transparent cursor-pointer transition-all duration-205 group hover:translate-x-1",
                                    getRowHoverStyles(holiday.type),
                                    isPast && 'opacity-65'
                                )}
                            >
                                <td className="py-3.5 px-5 relative overflow-hidden">
                                    {/* Left Side Glowing Status Bar Indicator on hover */}
                                    <div className={cn(
                                        "absolute left-0 top-0 bottom-0 w-[4px] transition-all duration-300 scale-y-0 group-hover:scale-y-100 origin-center z-10",
                                        holiday.type === 'National' && 'bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.7)]',
                                        holiday.type === 'Regional' && 'bg-purple-500 shadow-[0_0_12px_rgba(168,85,247,0.7)]',
                                        holiday.type === 'Optional' && 'bg-gray-400 shadow-[0_0_12px_rgba(156,163,175,0.7)]',
                                        holiday.type === 'Company' && 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.7)]',
                                        holiday.type === 'Religious' && 'bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.7)]'
                                    )} />
                                    <div>
                                        <p className="font-semibold text-gray-900 dark:text-gray-100 transition-colors">{holiday.name}</p>
                                        {holiday.description && (
                                            <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5 line-clamp-1 max-w-[200px]">{holiday.description}</p>
                                        )}
                                    </div>
                                </td>
                                <td className="py-3.5 px-5 font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">{formatDate(holiday.date)}</td>
                                <td className="py-3.5 px-5 text-gray-500 dark:text-gray-400 hidden md:table-cell">{getDayOfWeek(holiday.date)}</td>
                                <td className="py-3.5 px-5 hidden sm:table-cell">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                                        {holiday.country}
                                    </span>
                                </td>
                                <td className="py-3.5 px-5 hidden lg:table-cell">
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${TYPE_BADGE_COLORS[holiday.type] || TYPE_BADGE_COLORS.Optional}`}>
                                        {holiday.type}
                                    </span>
                                </td>
                                <td className="py-3.5 px-5 hidden lg:table-cell">
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold ${
                                        holiday.status === 'Active'
                                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                            : holiday.status === 'Expired'
                                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                            : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                                    }`}>
                                        {holiday.status}
                                    </span>
                                </td>
                                {isAdmin && (
                                    <td className="py-3.5 px-5 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                            <button
                                                onClick={() => onEdit(holiday)}
                                                className="p-1.5 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg transition-colors"
                                                title="Edit"
                                            >
                                                <Edit3 size={15} />
                                            </button>
                                            {holiday.isDeleted ? (
                                                <button
                                                    onClick={() => restoreHoliday.mutateAsync(holiday._id)}
                                                    className="p-1.5 text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-lg transition-colors"
                                                    title="Restore"
                                                >
                                                    <RotateCcw size={15} />
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={() => handleDelete(holiday._id)}
                                                    className="p-1.5 text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors"
                                                    title="Delete"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                )}
                            </tr>
                        );
                    })}
                </tbody>
            </table>


        </div>
    );
}
