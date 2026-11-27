'use client';

import React, { memo } from 'react';
import { type NodeProps } from '@xyflow/react';
import { cn } from '@/utils/cn';
import type { OverviewCardData } from './initialNodes';
import {
    LayoutDashboard, Users, UserPlus, DollarSign, Package,
    CalendarCheck, Briefcase, CalendarDays, CalendarHeart, Bell,
    Clock,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/** Map icon string keys to actual Lucide components */
const iconMap: Record<string, LucideIcon> = {
    LayoutDashboard,
    Users,
    UserPlus,
    DollarSign,
    Package,
    CalendarCheck,
    Briefcase,
    CalendarDays,
    CalendarHeart,
    Bell,
};

/**
 * OverviewCard — Custom React Flow node.
 *
 * Renders a premium card with icon, title, description, accent strip,
 * and footer. No handles/ports — this is NOT a flowchart node.
 */
function OverviewCardComponent({ data, selected }: NodeProps & { data: OverviewCardData }) {
    const Icon = iconMap[data.icon] || LayoutDashboard;

    return (
        <div
            className={cn(
                // Base card styles
                'w-[280px] rounded-xl border bg-white dark:bg-gray-900',
                'border-gray-200 dark:border-gray-800',
                'shadow-sm dark:shadow-none',
                'transition-all duration-200 ease-out',
                // Hover: elevate
                'hover:shadow-lg hover:shadow-gray-200/60 dark:hover:shadow-black/30',
                'hover:-translate-y-0.5',
                // Cursor
                'cursor-grab active:cursor-grabbing',
                // Selected state
                selected && 'ring-2 ring-blue-500/50 shadow-lg shadow-blue-500/10',
            )}
        >
            {/* Accent Strip */}
            <div className={cn('h-1 rounded-t-xl', data.accentColor)} />

            {/* Card Body */}
            <div className="p-5">
                {/* Icon + Title */}
                <div className="flex items-center gap-3 mb-3">
                    <div
                        className={cn(
                            'flex items-center justify-center w-9 h-9 rounded-lg',
                            'bg-gray-100 dark:bg-gray-800',
                            'transition-colors duration-200',
                        )}
                    >
                        <Icon
                            size={18}
                            strokeWidth={2}
                            className="text-gray-700 dark:text-gray-300"
                        />
                    </div>
                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 tracking-tight">
                        {data.title}
                    </h3>
                </div>

                {/* Description */}
                <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400 mb-4">
                    {data.description}
                </p>

                {/* Footer */}
                <div className="flex items-center gap-1.5 pt-3 border-t border-gray-100 dark:border-gray-800">
                    <Clock size={12} className="text-gray-400 dark:text-gray-500" />
                    <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500">
                        {data.footerText}
                    </span>
                </div>
            </div>
        </div>
    );
}

export const OverviewCard = memo(OverviewCardComponent);
