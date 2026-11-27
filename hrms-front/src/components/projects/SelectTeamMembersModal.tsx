'use client';

import React, { useState, useMemo } from 'react';
import { Search, Loader2, Users, Check, UserPlus } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useEmployees } from '@/hooks/api/useEmployees';
import { getAvatarUrl, getInitials } from '@/utils/avatarUtils';

interface SelectTeamMembersModalProps {
    isOpen: boolean;
    onClose: () => void;
    existingTeamMembers: any[];
    onAddSelected: (selectedEmpIds: string[]) => Promise<void>;
}

export default function SelectTeamMembersModal({
    isOpen,
    onClose,
    existingTeamMembers = [],
    onAddSelected
}: SelectTeamMembersModalProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Fetch all active employees in the organization (filtered for employee role only)
    const { data: employeesData, isLoading } = useEmployees({
        page: 1,
        limit: 500,
        searchTerm,
        filters: { department: '', role: 'employee', status: '', joiningDate: '' }
    });

    const allEmployees: any[] = useMemo(() => {
        const list = (employeesData?.employees || []) as any[];
        return list.filter((emp: any) => {
            const roleLower = String(emp.role || '').toLowerCase();
            return roleLower === 'employee' || (!['hr', 'admin', 'superadmin'].includes(roleLower));
        });
    }, [employeesData]);

    // Helper set for existing team member IDs
    const existingMemberIds = useMemo(() => {
        return new Set(existingTeamMembers.map((m: any) => String(m._id || m.id || m)));
    }, [existingTeamMembers]);

    // Filter available employees not yet joined
    const availableEmployees = useMemo(() => {
        return allEmployees.filter((emp: any) => !existingMemberIds.has(String(emp._id || emp.id)));
    }, [allEmployees, existingMemberIds]);

    const toggleSelectAll = () => {
        if (selectedEmpIds.length === availableEmployees.length && availableEmployees.length > 0) {
            setSelectedEmpIds([]);
        } else {
            setSelectedEmpIds(availableEmployees.map(emp => String(emp._id || emp.id)));
        }
    };

    const toggleSelect = (empId: string) => {
        setSelectedEmpIds(prev => {
            if (prev.includes(empId)) {
                return prev.filter(id => id !== empId);
            } else {
                return [...prev, empId];
            }
        });
    };

    const handleSubmit = async () => {
        if (selectedEmpIds.length === 0) return;
        setIsSubmitting(true);
        try {
            await onAddSelected(selectedEmpIds);
            setSelectedEmpIds([]);
            setSearchTerm('');
            onClose();
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleClose = () => {
        setSelectedEmpIds([]);
        setSearchTerm('');
        onClose();
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            title="Add Employees to Project Team"
            className="max-w-xl"
        >
            <div className="space-y-4">
                <p className="text-xs text-gray-500 dark:text-gray-400">
                    Select one or multiple employees from your organization to add them to this project.
                </p>

                {/* Search Bar */}
                <div className="relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                    <Input
                        placeholder="Search by name, email, department, or role..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-9 text-xs text-gray-900 dark:text-gray-100"
                    />
                </div>

                {/* Header Actions & Selection Count */}
                <div className="flex items-center justify-between text-xs font-semibold px-1 py-0.5 text-gray-600 dark:text-gray-400">
                    <label className="flex items-center gap-2 cursor-pointer select-none hover:text-gray-900 dark:hover:text-gray-100">
                        <input
                            type="checkbox"
                            checked={availableEmployees.length > 0 && selectedEmpIds.length === availableEmployees.length}
                            onChange={toggleSelectAll}
                            disabled={availableEmployees.length === 0}
                            className="rounded border-gray-300 dark:border-gray-700 text-[#6D5DFD] focus:ring-[#6D5DFD]"
                        />
                        <span>Select All Available ({availableEmployees.length})</span>
                    </label>
                    {selectedEmpIds.length > 0 && (
                        <span className="text-[#6D5DFD] dark:text-[#8B7BFF] font-bold">
                            {selectedEmpIds.length} selected
                        </span>
                    )}
                </div>

                {/* Employee List */}
                <div className="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800/60 border border-gray-200 dark:border-gray-800 rounded-xl bg-gray-50/50 dark:bg-gray-950/40">
                    {isLoading ? (
                        <div className="p-8 text-center text-xs text-gray-500 dark:text-gray-400 flex items-center justify-center gap-2">
                            <Loader2 size={16} className="animate-spin text-[#6D5DFD]" /> Loading employees...
                        </div>
                    ) : allEmployees.length === 0 ? (
                        <div className="p-8 text-center text-xs text-gray-500 dark:text-gray-400">
                            No employees found in organization.
                        </div>
                    ) : (
                        allEmployees.map((emp: any) => {
                            const empId = String(emp._id || emp.id);
                            const isAlreadyJoined = existingMemberIds.has(empId);
                            const isSelected = selectedEmpIds.includes(empId);
                            const departmentName = emp.profile?.employment?.department || '';

                            return (
                                <div
                                    key={empId}
                                    onClick={() => !isAlreadyJoined && toggleSelect(empId)}
                                    className={`p-3 flex items-center justify-between transition-colors ${
                                        isAlreadyJoined
                                            ? 'bg-gray-100/50 dark:bg-gray-900/30 opacity-60 cursor-not-allowed'
                                            : 'cursor-pointer hover:bg-blue-50/40 dark:hover:bg-blue-950/20'
                                    }`}
                                >
                                    <div className="flex items-center gap-3 min-w-0 pr-2">
                                        <input
                                            type="checkbox"
                                            checked={isAlreadyJoined || isSelected}
                                            disabled={isAlreadyJoined}
                                            onChange={() => {}} // Handled by container onClick
                                            className="rounded border-gray-300 dark:border-gray-700 text-[#6D5DFD] focus:ring-[#6D5DFD] shrink-0"
                                        />
                                        {emp.profile?.avatar ? (
                                            <img
                                                src={getAvatarUrl(emp.profile.avatar) || ''}
                                                alt={emp.name}
                                                className="w-9 h-9 rounded-full object-cover border border-gray-200 dark:border-gray-700 shrink-0"
                                                onError={(e) => (e.currentTarget.style.display = 'none')}
                                            />
                                        ) : (
                                            <div className="w-9 h-9 rounded-full bg-gray-200 dark:bg-gray-800 flex items-center justify-center text-xs font-bold text-gray-600 dark:text-gray-300 shrink-0">
                                                {getInitials(emp.name)}
                                            </div>
                                        )}
                                        <div className="truncate">
                                            <p className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                                                {emp.name}
                                            </p>
                                            <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                                {emp.email} {departmentName ? `• ${departmentName}` : ''}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="shrink-0 pl-2">
                                        {isAlreadyJoined ? (
                                            <span className="text-[10px] font-bold uppercase tracking-wider bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-400 px-2 py-0.5 rounded">
                                                Joined
                                            </span>
                                        ) : (
                                            <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded">
                                                {emp.role || 'Employee'}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer Controls */}
                <div className="flex items-center justify-end gap-3 pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={handleClose}
                        disabled={isSubmitting}
                        className="text-xs h-9 px-4"
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onClick={handleSubmit}
                        disabled={selectedEmpIds.length === 0 || isSubmitting}
                        className="bg-[#6D5DFD] hover:bg-[#5b4eed] text-white font-bold text-xs h-9 px-4 gap-1.5 shadow-md"
                    >
                        {isSubmitting ? (
                            <>
                                <Loader2 size={14} className="animate-spin" /> Adding...
                            </>
                        ) : (
                            <>
                                <UserPlus size={14} /> Add Selected ({selectedEmpIds.length})
                            </>
                        )}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
