'use client';

import React, { useState, useEffect } from 'react';
import { Save, AlertTriangle, Trash2, Loader2, ChevronDown } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/providers/ConfirmProvider';

export type ProjectStatus = 'In Progress' | 'Completed' | 'On Hold';

export interface ProjectSettingsPayload {
    id: string;
    projectName: string;
    managerId: string;
    description: string;
    status: ProjectStatus;
    dueDate: string;
}

export interface ManagerOption {
    id: string;
    name: string;
}

interface ProjectSettingsTabProps {
    data?: ProjectSettingsPayload;
    managers?: ManagerOption[];
    isLoading?: boolean;
    isSubmitting?: boolean; // Accept loading state from parent's React Query mutation
    onSave?: (data: ProjectSettingsPayload) => Promise<void>;
    onDelete?: (projectId: string) => Promise<void>;
}

export default function ProjectSettingsTab({
    data,
    managers = [],
    isLoading = false,
    isSubmitting = false,
    onSave,
    onDelete
}: ProjectSettingsTabProps) {
    const { confirm } = useConfirm();
    const [formData, setFormData] = useState<ProjectSettingsPayload>({
        id: '',
        projectName: '',
        managerId: '',
        description: '',
        status: 'In Progress',
        dueDate: ''
    });

    const [isDeleting, setIsDeleting] = useState(false);

    useEffect(() => {
        if (data) {
            setFormData(data);
        }
    }, [data]);

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (onSave) {
            try {
                await onSave(formData);
            } catch (error) {
                console.error("Save failed");
            }
        }
    };

    const handleDelete = async () => {
        const confirmed = await confirm('Are absolutely sure you want to delete this project? This action cannot be undone.', 'Confirm Deletion');
        if (confirmed) {
            if (onDelete) {
                setIsDeleting(true);
                try {
                    await onDelete(formData.id);
                } catch (error) {
                    console.error("Delete failed");
                    setIsDeleting(false);
                }
            }
        }
    };

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-20 animate-in fade-in duration-300">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-500 mb-4" />
                <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Loading settings...</p>
            </div>
        );
    }

    return (
        <div className="max-w-4xl animate-in fade-in duration-300 space-y-8">

            {/* General Settings Card */}
            <Card className="border-gray-200 dark:border-gray-800 shadow-sm bg-white dark:bg-gray-900 transition-colors">
                <CardHeader className="border-b border-gray-100 dark:border-gray-800 pb-4 mb-6 transition-colors">
                    <CardTitle className="text-lg text-gray-900 dark:text-gray-100 transition-colors">General Details</CardTitle>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-gray-700 dark:text-gray-300 transition-colors">Project Name</label>
                                <input
                                    type="text"
                                    name="projectName"
                                    value={formData.projectName}
                                    onChange={handleChange}
                                    required
                                    className="w-full h-10 px-3.5 rounded-xl border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500/40 focus:border-transparent text-sm font-semibold bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-all shadow-sm dark:shadow-none"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-gray-700 dark:text-gray-300 transition-colors">Project Manager</label>
                                <div className="relative group">
                                    <select
                                        name="managerId"
                                        value={formData.managerId}
                                        onChange={handleChange}
                                        required
                                        className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500/40 focus:border-transparent text-sm font-semibold bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-all shadow-sm dark:shadow-none cursor-pointer appearance-none"
                                    >
                                        <option value="" disabled className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">Select Manager...</option>
                                        {formData.managerId &&
                                            !managers.find((m) => m.id === formData.managerId) && (
                                                <option value={formData.managerId} className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
                                                    Current manager
                                                </option>
                                            )}
                                        {managers.map((manager) => (
                                            <option key={manager.id} value={manager.id} className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
                                                {manager.name}
                                            </option>
                                        ))}
                                    </select>
                                    <span className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-gray-400 dark:text-gray-500 group-hover:text-gray-650 transition-colors duration-200">
                                        <ChevronDown size={16} />
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-sm font-semibold text-gray-700 dark:text-gray-300 transition-colors">Description</label>
                            <textarea
                                name="description"
                                value={formData.description}
                                onChange={handleChange}
                                required
                                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500/40 focus:border-transparent min-h-[100px] resize-y bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-all shadow-sm dark:shadow-none font-semibold"
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-gray-700 dark:text-gray-300 transition-colors">Status</label>
                                <div className="relative group">
                                    <select
                                        name="status"
                                        value={formData.status}
                                        onChange={handleChange}
                                        className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500/40 focus:border-transparent text-sm font-semibold bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-all shadow-sm dark:shadow-none cursor-pointer appearance-none"
                                    >
                                        <option value="In Progress" className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">In Progress</option>
                                        <option value="Completed" className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">Completed</option>
                                        <option value="On Hold" className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">On Hold</option>
                                    </select>
                                    <span className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-gray-400 dark:text-gray-500 group-hover:text-gray-650 transition-colors duration-200">
                                        <ChevronDown size={16} />
                                    </span>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-gray-700 dark:text-gray-300 transition-colors">Due Date</label>
                                <input
                                    type="date"
                                    name="dueDate"
                                    value={formData.dueDate}
                                    onChange={handleChange}
                                    required
                                    className="w-full h-10 px-3.5 rounded-xl border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500/40 focus:border-transparent text-sm font-semibold bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-all shadow-sm dark:shadow-none [color-scheme:light] dark:[color-scheme:dark]"
                                />
                            </div>
                        </div>

                        <div className="pt-4 pb-2 border-t border-gray-100 dark:border-gray-800 flex justify-end transition-colors">
                            <Button type="submit" variant="primary" disabled={isSubmitting} className="gap-2 shadow-md shadow-blue-500/20 dark:shadow-none min-w-[150px] font-bold rounded-xl h-10">
                                {isSubmitting ? (
                                    <Loader2 size={16} className="animate-spin" />
                                ) : (
                                    <Save size={16} />
                                )}
                                {isSubmitting ? 'Saving...' : 'Save Changes'}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            {/* Danger Zone Card */}
            <Card className="border-red-200 dark:border-red-900/50 bg-red-50/30 dark:bg-red-500/10 overflow-hidden shadow-sm dark:shadow-none transition-colors">
                <CardContent className="p-6">
                    <h2 className="text-lg font-bold text-red-700 dark:text-red-400 mb-2 flex items-center gap-2 transition-colors">
                        <AlertTriangle size={20} />
                        Danger Zone
                    </h2>
                    <p className="text-sm text-red-600 dark:text-red-300/80 mb-6 transition-colors">
                        Irreversible actions regarding this project.
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-white dark:bg-gray-900 border border-red-100 dark:border-red-900/30 rounded-xl transition-colors">
                        <div>
                            <h3 className="font-bold text-gray-900 dark:text-gray-100 transition-colors">Delete Project</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 transition-colors">
                                Once deleted, it will be gone forever. Please be certain.
                            </p>
                        </div>
                        <Button
                            type="button"
                            onClick={handleDelete}
                            disabled={isDeleting}
                            className="shrink-0 gap-2 bg-white dark:bg-gray-950 border-2 border-red-100 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950 hover:border-red-200 dark:hover:border-red-800 min-w-[140px] transition-colors"
                        >
                            {isDeleting ? (
                                <Loader2 size={16} className="animate-spin" />
                            ) : (
                                <Trash2 size={16} />
                            )}
                            {isDeleting ? 'Deleting...' : 'Delete Project'}
                        </Button>
                    </div>
                </CardContent>
            </Card>



        </div>
    );
}