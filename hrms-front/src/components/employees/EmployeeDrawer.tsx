// src/components/employees/EmployeeDrawer.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Mail, Phone, Briefcase, Calendar } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export type EmployeeStatus = 'Active' | 'Inactive' | 'On Leave' | 'Pending';

export interface EmployeeDrawerData {
    id: string;
    name: string;
    role: string;
    department: string;
    email: string;
    phone: string;
    joiningDate: string;
    status: EmployeeStatus;
}

interface EmployeeDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    employee: EmployeeDrawerData | null;
    onViewProfile: () => void;
}

// UI Helpers
const getInitials = (name: string) => name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

// Optimized to match the exact hash logic and colors of the EmployeeTable for visual consistency
const getAvatarColor = (name: string) => {
    if (!name) return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
    const colors = [
        'bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400',
        'bg-green-100 text-green-700 dark:bg-green-500/10 dark:text-green-400',
        'bg-purple-100 text-purple-700 dark:bg-purple-500/10 dark:text-purple-400',
        'bg-orange-100 text-orange-700 dark:bg-orange-500/10 dark:text-orange-400',
        'bg-pink-100 text-pink-700 dark:bg-pink-500/10 dark:text-pink-400'
    ];
    const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return colors[hash % colors.length];
};

const getStatusBadgeVariant = (status: EmployeeStatus) => {
    switch (status) {
        case 'Active': return 'success';
        case 'Pending': return 'warning';
        case 'On Leave': return 'warning';
        case 'Inactive': return 'error';
        default: return 'default';
    }
};

export default function EmployeeDrawer({ isOpen, onClose, employee, onViewProfile }: EmployeeDrawerProps) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        return () => setMounted(false);
    }, []);

    // Performance & Accessibility: Lock background scrolling only when open
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "unset";
        }
        return () => {
            document.body.style.overflow = "unset";
        };
    }, [isOpen]);

    if (!employee || !mounted) return null;

    const contactDetails = [
        { label: "Department", value: employee.department, icon: <Briefcase size={18} /> },
        { label: "Email Address", value: employee.email, icon: <Mail size={18} /> },
        { label: "Phone Number", value: employee.phone, icon: <Phone size={18} /> },
        { label: "Joining Date", value: employee.joiningDate, icon: <Calendar size={18} /> },
    ];

    return createPortal(
        <>
            {/* Backdrop */}
            <div
                className={cn(
                    "fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-[2px] z-[9999] transition-opacity duration-300",
                    isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
                )}
                onClick={onClose}
                aria-hidden="true"
            />
            
            {/* Drawer Panel */}
            <div
                className={cn(
                    "fixed top-0 right-0 h-full w-full sm:w-[420px] bg-[#F8FAFC] dark:bg-[#0a0a0f] border-l border-gray-200/30 dark:border-gray-800 shadow-2xl z-[10000] flex flex-col transition-all duration-300 ease-in-out",
                    isOpen ? "translate-x-0" : "translate-x-full"
                )}
                role="dialog"
                aria-modal="true"
            >
                {/* Header */}
                <div className="sticky top-0 bg-white/80 dark:bg-[#0a0a0f]/80 backdrop-blur-md z-10 flex items-center justify-between px-6 py-5 border-b border-gray-200/50 dark:border-gray-800/80 transition-colors">
                    <h2 className="text-base font-extrabold text-gray-900 dark:text-gray-100 uppercase tracking-wider">Employee Preview</h2>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onClose}
                        className="h-8 w-8 rounded-xl p-0 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800/60 transition-all duration-200"
                        aria-label="Close drawer"
                    >
                        <X size={18} />
                    </Button>
                </div>
                
                {/* Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-gray-700">
                    
                    {/* Profile Summary Card */}
                    <div className="flex flex-col items-center text-center p-6 bg-white dark:bg-[#111118] rounded-2xl border border-gray-200/50 dark:border-gray-800/60 shadow-sm transition-all duration-300 hover:shadow-md">
                        <div className={cn(
                            "w-20 h-20 rounded-full flex items-center justify-center text-2xl font-black mb-3 shadow-md ring-4 ring-[#6D5DFD]/10 dark:ring-[#6D5DFD]/20",
                            getAvatarColor(employee.name)
                        )}>
                            {getInitials(employee.name)}
                        </div>
                        <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 transition-colors">{employee.name}</h3>
                        <p className="text-xs font-semibold text-[#6D5DFD] dark:text-[#8B7BFF] mt-1 transition-colors uppercase tracking-wider">{employee.role}</p>
                        <div className="mt-3">
                            <Badge variant={getStatusBadgeVariant(employee.status)} className="font-extrabold text-[10px] uppercase px-2.5 py-0.5 rounded-full tracking-wider border">
                                {employee.status}
                            </Badge>
                        </div>
                    </div>
                    
                    {/* Details List */}
                    <div className="space-y-4">
                        <h4 className="text-[10px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest px-1">Details Information</h4>
                        {contactDetails.map((detail, index) => (
                            <div 
                                key={index} 
                                style={{ animationDelay: `${index * 50}ms` }}
                                className="flex items-center gap-4 p-4 bg-white dark:bg-[#111118] rounded-2xl border border-gray-200/50 dark:border-gray-800/60 hover:border-gray-300 dark:hover:border-gray-700/80 shadow-sm hover:shadow-md transition-all duration-300 group min-w-0 animate-in fade-in slide-in-from-bottom-2 duration-300"
                            >
                                <div className="p-2.5 bg-[#6D5DFD]/5 dark:bg-[#6D5DFD]/10 rounded-xl text-[#6D5DFD] dark:text-[#8B7BFF] group-hover:scale-110 transition-transform duration-300 shrink-0">
                                    {detail.icon}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[10px] text-gray-400 dark:text-gray-500 font-extrabold uppercase tracking-wider transition-colors">{detail.label}</p>
                                    <div className="overflow-x-auto scrollbar-none max-w-full mt-0.5">
                                        <p className="text-sm font-bold text-gray-800 dark:text-gray-200 transition-colors whitespace-nowrap">{detail.value || 'N/A'}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                
                {/* Footer */}
                <div className="sticky bottom-0 p-6 border-t border-gray-200/50 dark:border-gray-800/80 bg-white/80 dark:bg-[#0a0a0f]/80 backdrop-blur-md transition-colors">
                    <Button
                        variant="primary"
                        onClick={onViewProfile}
                        className="w-full shadow-lg shadow-[#6D5DFD]/10 dark:shadow-none font-bold py-6 rounded-2xl bg-[#6D5DFD] hover:bg-[#5b4eed] transition-all duration-300 hover:scale-[1.01] active:scale-[0.99]"
                    >
                        View Full Profile
                    </Button>
                </div>
            </div>
        </>,
        document.body
    );
}