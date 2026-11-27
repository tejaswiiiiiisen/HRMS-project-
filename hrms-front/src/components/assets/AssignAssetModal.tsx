// src/components/assets/AssignAssetModal.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { User, Laptop, Calendar, AlignLeft, Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export interface SelectOption {
    id: string;
    label: string;
}

export interface AssignAssetPayload {
    employeeId: string;
    assetId: string;
    assignmentDate: string;
    notes: string;
}

interface AssignAssetModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit?: (payload: AssignAssetPayload) => Promise<void>; 
    employees?: SelectOption[];
    availableAssets?: SelectOption[];
    isSubmitting?: boolean; // Synced with React Query from parent
    selectedAssetId?: string;
}

const getLocalDatetimeString = (date: Date = new Date()) => {
    const tzOffset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
};

const initialFormState: AssignAssetPayload = {
    employeeId: '',
    assetId: '',
    assignmentDate: '',
    notes: ''
};

export default function AssignAssetModal({
    isOpen,
    onClose,
    onSubmit,
    employees = [],
    availableAssets = [],
    isSubmitting = false,
    selectedAssetId = ''
}: AssignAssetModalProps) {
    const [formData, setFormData] = useState<AssignAssetPayload>(initialFormState);
    const [dateError, setDateError] = useState('');

    useEffect(() => {
        if (isOpen) {
            setFormData({
                ...initialFormState,
                assetId: selectedAssetId || '',
                assignmentDate: getLocalDatetimeString()
            });
            setDateError('');
            // Pre-select employee if only one is available (e.g., viewing an employee's profile)
            if (employees.length === 1) {
                setFormData(prev => ({ ...prev, employeeId: employees[0].id }));
            }
        }
    }, [isOpen, employees, selectedAssetId]);

    const handleChange = (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));

        if (name === 'assignmentDate') {
            const minTime = getLocalDatetimeString();
            if (value && value < minTime) {
                setDateError('Assignment date and time cannot be in the past.');
            } else {
                setDateError('');
            }
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        const minTime = getLocalDatetimeString();
        if (formData.assignmentDate && formData.assignmentDate < minTime) {
            setDateError('Assignment date and time cannot be in the past.');
            return;
        }
        
        try {
            if (onSubmit) {
                await onSubmit(formData);
            }
            // onClose() is triggered by the parent upon success
        } catch (error) {
            console.error('Submission failed:', error);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Assign Asset" className="max-w-lg">
            <form onSubmit={handleSubmit} className="flex flex-col h-full">
                <div className="flex-1 space-y-5 p-2">
                    
                    {/* Employee Select */}
                    <div className="space-y-1.5">
                        <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 transition-colors">
                            <User size={16} className="text-gray-400 dark:text-gray-500" /> Employee
                        </label>
                        <select
                            name="employeeId"
                            value={formData.employeeId}
                            onChange={handleChange}
                            required
                            disabled={employees.length === 1 || isSubmitting}
                            className="w-full h-10 px-3 rounded-md border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500/40 focus:border-transparent text-sm bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-900 disabled:text-gray-500 dark:disabled:text-gray-600 transition-all"
                        >
                            <option value="" disabled>Search employee...</option>
                            {employees.map((emp, index) => (
                                <option key={emp.id || `emp-${index}`} value={emp.id || ""}>{emp.label}</option>
                            ))}
                        </select>
                    </div>
                    
                    {/* Asset Select */}
                    <div className="space-y-1.5">
                        <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 transition-colors">
                            <Laptop size={16} className="text-gray-400 dark:text-gray-500" /> Available Asset
                        </label>
                        <select
                            name="assetId"
                            value={formData.assetId}
                            onChange={handleChange}
                            required
                            disabled={isSubmitting || !!selectedAssetId}
                            className="w-full h-10 px-3 rounded-md border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500/40 focus:border-transparent text-sm bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-900 disabled:text-gray-500 dark:disabled:text-gray-600 transition-all"
                        >
                            <option value="" disabled>Select available asset...</option>
                            {availableAssets.length === 0 && (
                                <option value="" disabled>No assets currently available</option>
                            )}
                            {availableAssets.map((asset, index) => (
                                <option key={asset.id || `asset-${index}`} value={asset.id || ""}>
                                    {asset.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    
                    {/* Assignment Date */}
                    <div className="space-y-1.5">
                        <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 transition-colors">
                            <Calendar size={16} className="text-gray-400 dark:text-gray-500" /> Assignment Date
                        </label>
                        <Input
                            type="datetime-local"
                            name="assignmentDate"
                            value={formData.assignmentDate}
                            onChange={handleChange}
                            disabled={isSubmitting}
                            required
                            min={getLocalDatetimeString()}
                            error={dateError}
                            className="text-gray-900 dark:text-gray-100 [color-scheme:light] dark:[color-scheme:dark]"
                        />
                    </div>
                    
                    {/* Condition Notes */}
                    <div className="space-y-1.5">
                        <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 transition-colors">
                            <AlignLeft size={16} className="text-gray-400 dark:text-gray-500" /> Condition Notes
                        </label>
                        <textarea
                            name="notes"
                            value={formData.notes}
                            onChange={handleChange}
                            disabled={isSubmitting}
                            placeholder="Add any notes about the asset's condition before handover..."
                            className="w-full px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500/40 focus:border-transparent min-h-[100px] resize-y bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 disabled:bg-gray-50 dark:disabled:bg-gray-900 disabled:text-gray-500 dark:disabled:text-gray-600 placeholder:text-gray-400 dark:placeholder:text-gray-600 transition-all"
                        />
                    </div>
                </div>
                
                {/* Footer Actions */}
                <div className="pt-6 mt-6 border-t border-gray-100 dark:border-gray-800 flex justify-end gap-3 px-2 pb-2 shrink-0 transition-colors">
                    <Button 
                        type="button" 
                        variant="ghost" 
                        onClick={onClose} 
                        disabled={isSubmitting}
                        className="text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        disabled={isSubmitting || !formData.employeeId || !formData.assetId}
                        className="min-w-[140px] gap-2 font-semibold shadow-sm shadow-blue-500/25 dark:shadow-none"
                    >
                        {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : null}
                        {isSubmitting ? 'Assigning...' : 'Assign Asset'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}