import type { Node } from '@xyflow/react';

/**
 * Data shape for each overview card node.
 * Extensible — future phases can add `stats`, `chartData`, `tableData`, etc.
 */
export interface OverviewCardData {
    title: string;
    description: string;
    icon: string;          // lucide icon name key
    accentColor: string;   // Tailwind color class for the top accent strip
    href: string;          // Navigation target
    footerText: string;    // e.g. "Updated today"
    [key: string]: unknown; // Future extensibility
}

/**
 * Initial card nodes scattered across the canvas in a natural,
 * FigJam-style layout (not in rigid rows/columns).
 */
export const initialNodes: Node<OverviewCardData>[] = [
    {
        id: 'dashboard',
        type: 'overviewCard',
        position: { x: 80, y: 60 },
        data: {
            title: 'Dashboard',
            description: 'Real-time analytics and KPIs at a glance. Track company performance metrics.',
            icon: 'LayoutDashboard',
            accentColor: 'bg-blue-500',
            href: '/dashboard',
            footerText: 'Live data',
        },
    },
    {
        id: 'employees',
        type: 'overviewCard',
        position: { x: 440, y: 20 },
        data: {
            title: 'Employees',
            description: 'Manage your workforce directory. View profiles, departments, and designations.',
            icon: 'Users',
            accentColor: 'bg-indigo-500',
            href: '/employees',
            footerText: 'Updated today',
        },
    },
    {
        id: 'recruitment',
        type: 'overviewCard',
        position: { x: 800, y: 80 },
        data: {
            title: 'Recruitment',
            description: 'Track open positions, candidate pipelines, and interview schedules.',
            icon: 'UserPlus',
            accentColor: 'bg-violet-500',
            href: '/recruitment',
            footerText: 'Active pipeline',
        },
    },
    {
        id: 'payroll',
        type: 'overviewCard',
        position: { x: 160, y: 320 },
        data: {
            title: 'Payroll',
            description: 'Process salary calculations, deductions, bonuses, and generate payslips.',
            icon: 'DollarSign',
            accentColor: 'bg-emerald-500',
            href: '/payroll',
            footerText: 'Next cycle: Jul 1',
        },
    },
    {
        id: 'assets',
        type: 'overviewCard',
        position: { x: 560, y: 280 },
        data: {
            title: 'Assets',
            description: 'Track company assets, assignments, and inventory across departments.',
            icon: 'Package',
            accentColor: 'bg-amber-500',
            href: '/assets',
            footerText: 'Inventory synced',
        },
    },
    {
        id: 'attendance',
        type: 'overviewCard',
        position: { x: 920, y: 340 },
        data: {
            title: 'Attendance',
            description: 'Monitor clock-ins, shifts, overtime, and attendance compliance.',
            icon: 'CalendarCheck',
            accentColor: 'bg-cyan-500',
            href: '/attendance',
            footerText: 'Today\'s log',
        },
    },
    {
        id: 'projects',
        type: 'overviewCard',
        position: { x: 40, y: 580 },
        data: {
            title: 'Projects',
            description: 'Organize tasks, milestones, and team assignments across active projects.',
            icon: 'Briefcase',
            accentColor: 'bg-orange-500',
            href: '/projects',
            footerText: 'In progress',
        },
    },
    {
        id: 'leave',
        type: 'overviewCard',
        position: { x: 420, y: 540 },
        data: {
            title: 'Leave',
            description: 'Apply for and approve leave requests. View balances and team calendars.',
            icon: 'CalendarDays',
            accentColor: 'bg-rose-500',
            href: '/leave',
            footerText: 'Pending requests',
        },
    },
    {
        id: 'holidays',
        type: 'overviewCard',
        position: { x: 780, y: 600 },
        data: {
            title: 'Holidays',
            description: 'Company holiday calendar with public holidays and custom observances.',
            icon: 'CalendarHeart',
            accentColor: 'bg-pink-500',
            href: '/holidays',
            footerText: 'Next: Jul 4',
        },
    },
    {
        id: 'notice',
        type: 'overviewCard',
        position: { x: 300, y: 800 },
        data: {
            title: 'Notice Board',
            description: 'Company announcements, policy updates, and important communications.',
            icon: 'Bell',
            accentColor: 'bg-yellow-500',
            href: '/notice',
            footerText: 'Latest posted',
        },
    },
];
