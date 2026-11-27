'use client';
import React, { useState, useEffect } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useAppSelector } from '@/store/hooks';
import { useCompanySettings, useDynamicRoles, useDynamicDepartments } from '@/hooks/api/useSettings';

export interface EmployeeFilterState {
    department: string;
    role: string;
    status: string;
    joiningDate: string;
}

interface EmployeeFiltersProps {
    filters: EmployeeFilterState;
    onFilterChange: (key: keyof EmployeeFilterState, value: string) => void;
}

interface FilterSelectProps {
    value: string;
    onChange: (value: string) => void;
    options: { label: string; value: string }[];
    placeholder: string;
    className?: string;
}

const FilterSelect = ({ value, onChange, options, placeholder, className }: FilterSelectProps) => (
    <div className={cn("relative w-full sm:w-44 group", className)}>
        <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={cn(
                "w-full h-9 appearance-none border border-gray-200 text-gray-700 pl-3 pr-9 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer text-sm font-medium transition-all shadow-sm bg-white dark:bg-gray-950 dark:border-gray-800 dark:text-gray-100 dark:focus:ring-blue-500",
                value ? "bg-blue-50/50 border-blue-200 text-blue-800 dark:bg-blue-900/20 dark:border-blue-800 dark:text-blue-400" : "bg-white hover:bg-gray-50 dark:bg-gray-950 dark:hover:bg-gray-900"
            )}
        >
            <option value="">{placeholder}</option>
            {options.map((opt, idx) => (
                <option key={`${opt.value}-${idx}`} value={opt.value}>
                    {opt.label}
                </option>
            ))}
        </select>
        <ChevronDown
            className={cn(
                "absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none transition-colors",
                value ? "text-blue-500" : "text-gray-400 dark:text-gray-500 group-hover:text-gray-600 dark:group-hover:text-gray-400"
            )}
            size={16}
        />
    </div>
);

export default function EmployeeFilters({ filters, onFilterChange }: EmployeeFiltersProps) {
    const { user } = useAppSelector((state) => state.auth);
    const { data: companySettings } = useCompanySettings();
    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        setMounted(true);
    }, []);
    const isAdmin = mounted && user?.role?.toLowerCase() === 'admin';

    const { data: dynamicRolesList } = useDynamicRoles();
    const { data: dynamicDeptsList } = useDynamicDepartments();

    const rawDepartments: string[] = dynamicDeptsList?.map((d: any) => String(d.name || '')) || companySettings?.departments || ['HR', 'Engineering', 'Marketing', 'Sales', 'Finance'];
    const uniqueDeptNames: string[] = Array.from(new Set<string>(rawDepartments.map((d: string) => String(d).trim()))).filter(Boolean);
    const departments = uniqueDeptNames.map((d: string) => ({
        label: d,
        value: d
    }));

    const rawRoles: string[] = dynamicRolesList?.map((r: any) => String(r.name || '')) || companySettings?.roles || ['employee', 'manager', 'hr', 'admin'];
    const uniqueRoleNames: string[] = Array.from(new Set<string>(rawRoles.map((r: string) => String(r).trim().toLowerCase())))
        .filter((r: string) => Boolean(r && r !== 'superadmin'));
    const roles = uniqueRoleNames.map((r: string) => ({
        label: r.charAt(0).toUpperCase() + r.slice(1),
        value: r
    }));

    const statuses = [
        { label: 'Active', value: 'Active' },
        { label: 'Pending', value: 'Pending' },
        { label: 'Inactive', value: 'Inactive' },
    ];

    if (isAdmin) {
        statuses.push({ label: 'Past Employees', value: 'Past' });
    }

    // Check if any filter is currently active
    const hasFilters = Object.values(filters).some(val => val !== '');

    const clearAllFilters = () => {
        onFilterChange('department', '');
        onFilterChange('role', '');
        onFilterChange('status', '');
        onFilterChange('joiningDate', '');
    };

    return (
        <div className="flex flex-col sm:flex-row flex-wrap items-center gap-3 sm:gap-4 py-1 animate-in fade-in duration-300">
            <FilterSelect
                value={filters.department}
                onChange={(val) => onFilterChange('department', val)}
                options={departments}
                placeholder="All Departments"
            />

            <FilterSelect
                value={filters.role}
                onChange={(val) => onFilterChange('role', val)}
                options={roles}
                placeholder="All Roles"
            />

            <FilterSelect
                value={filters.status}
                onChange={(val) => onFilterChange('status', val)}
                options={statuses}
                placeholder="All Status"
            />

            {/* Dynamic Clear Button */}
            {hasFilters && (
                <button
                    onClick={clearAllFilters}
                    className="flex items-center gap-1.5 h-9 px-4 ml-1.5 sm:ml-2 text-sm font-semibold text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-colors animate-in zoom-in-95 shrink-0"
                >
                    <RotateCcw size={14} />
                    Clear
                </button>
            )}
        </div>
    );
}