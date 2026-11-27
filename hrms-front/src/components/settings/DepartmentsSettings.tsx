import React, { useState, useEffect } from 'react';
import apiClient from '@/services/apiClient';
import { toast } from 'sonner';
import { Plus, Edit2, Trash2, Layers, Briefcase, PlusCircle, X, ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/providers/ConfirmProvider';

interface Department {
    _id: string;
    name: string;
    description: string;
}

interface Designation {
    _id: string;
    name: string;
    description: string;
    departmentId: string;
}

export default function DepartmentsSettings() {
    const { confirm } = useConfirm();
    const [departments, setDepartments] = useState<Department[]>([]);
    const [designations, setDesignations] = useState<Designation[]>([]);
    const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Modals
    const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
    const [editingDept, setEditingDept] = useState<Department | null>(null);
    const [deptName, setDeptName] = useState('');
    const [deptDescription, setDeptDescription] = useState('');

    const [isDesgModalOpen, setIsDesgModalOpen] = useState(false);
    const [editingDesg, setEditingDesg] = useState<Designation | null>(null);
    const [desgName, setDesgName] = useState('');
    const [desgDescription, setDesgDescription] = useState('');

    const fetchData = async () => {
        setIsLoading(true);
        try {
            const [deptsRes, desgRes] = await Promise.all([
                apiClient.get('/departments'),
                apiClient.get('/designations')
            ]);
            
            const depts = deptsRes.data?.data || [];
            setDepartments(depts);
            setDesignations(desgRes.data?.data || []);
            
            if (depts.length > 0 && !selectedDeptId) {
                setSelectedDeptId(depts[0]._id);
            }
        } catch (error) {
            toast.error('Failed to load departments or designations data');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    // Department operations
    const handleOpenCreateDept = () => {
        setEditingDept(null);
        setDeptName('');
        setDeptDescription('');
        setIsDeptModalOpen(true);
    };

    const handleOpenEditDept = (dept: Department) => {
        setEditingDept(dept);
        setDeptName(dept.name);
        setDeptDescription(dept.description);
        setIsDeptModalOpen(true);
    };

    const handleSaveDept = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!deptName.trim()) {
            toast.error('Department name is required');
            return;
        }

        try {
            if (editingDept) {
                await apiClient.put(`/departments/${editingDept._id}`, {
                    name: deptName,
                    description: deptDescription
                });
                toast.success('Department updated successfully');
            } else {
                const res = await apiClient.post('/departments', {
                    name: deptName,
                    description: deptDescription
                });
                toast.success('Department created successfully');
                if (res.data?.data?._id) {
                    setSelectedDeptId(res.data.data._id);
                }
            }
            setIsDeptModalOpen(false);
            fetchData();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to save department');
        }
    };

    const handleDeleteDept = async (deptId: string) => {
        const confirmed = await confirm('Are you sure you want to delete this department? All child designations must be deleted first.', 'Confirm Deletion');
        if (!confirmed) return;

        try {
            await apiClient.delete(`/departments/${deptId}`);
            toast.success('Department deleted successfully');
            if (selectedDeptId === deptId) {
                setSelectedDeptId(departments.find(d => d._id !== deptId)?._id || null);
            }
            fetchData();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to delete department');
        }
    };

    // Designation operations
    const handleOpenCreateDesg = () => {
        if (!selectedDeptId) return;
        setEditingDesg(null);
        setDesgName('');
        setDesgDescription('');
        setIsDesgModalOpen(true);
    };

    const handleOpenEditDesg = (desg: Designation) => {
        setEditingDesg(desg);
        setDesgName(desg.name);
        setDesgDescription(desg.description);
        setIsDesgModalOpen(true);
    };

    const handleSaveDesg = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!desgName.trim() || !selectedDeptId) {
            toast.error('Designation name is required');
            return;
        }

        try {
            if (editingDesg) {
                await apiClient.put(`/designations/${editingDesg._id}`, {
                    name: desgName,
                    description: desgDescription,
                    departmentId: selectedDeptId
                });
                toast.success('Designation updated successfully');
            } else {
                await apiClient.post('/designations', {
                    name: desgName,
                    description: desgDescription,
                    departmentId: selectedDeptId
                });
                toast.success('Designation created successfully');
            }
            setIsDesgModalOpen(false);
            fetchData();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to save designation');
        }
    };

    const handleDeleteDesg = async (desgId: string) => {
        const confirmed = await confirm('Are you sure you want to permanently delete this designation?', 'Confirm Deletion');
        if (!confirmed) return;

        try {
            await apiClient.delete(`/designations/${desgId}`);
            toast.success('Designation deleted successfully');
            fetchData();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to delete designation');
        }
    };

    const filteredDesignations = designations.filter(d => d.departmentId === selectedDeptId);
    const selectedDept = departments.find(d => d._id === selectedDeptId);

    if (isLoading) {
        return (
            <div className="flex h-48 items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                    <Layers className="text-primary w-5 h-5" />
                    Departments & Designations
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                    Manage structure parameters, organizational teams, and employee designations.
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                
                {/* Left Pane: Departments */}
                <div className="md:col-span-5 space-y-4">
                    <div className="flex justify-between items-center bg-gray-50 dark:bg-gray-950/40 p-3 rounded-xl border border-gray-100 dark:border-gray-800">
                        <span className="font-bold text-sm text-gray-800 dark:text-gray-300">Departments ({departments.length})</span>
                        <button
                            onClick={handleOpenCreateDept}
                            className="text-xs font-bold text-primary flex items-center gap-1 hover:underline"
                        >
                            <Plus size={14} /> Add Department
                        </button>
                    </div>

                    <div className="space-y-2">
                        {departments.map((dept) => (
                            <button
                                key={dept._id}
                                onClick={() => setSelectedDeptId(dept._id)}
                                className={`w-full flex items-center justify-between p-4 rounded-xl text-left border transition-all ${
                                    selectedDeptId === dept._id
                                        ? 'border-primary/30 bg-primary/5 dark:bg-primary/10 shadow-sm'
                                        : 'border-gray-200/50 dark:border-gray-800 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800/30'
                                }`}
                            >
                                <div className="min-w-0 pr-3">
                                    <h4 className="font-bold text-sm text-gray-900 dark:text-gray-100 truncate">{dept.name}</h4>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">{dept.description || 'No description'}</p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                    <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded">
                                        {designations.filter(d => d.departmentId === dept._id).length} jobs
                                    </span>
                                    <ChevronRight size={14} className="text-gray-400" />
                                </div>
                            </button>
                        ))}
                    </div>
                </div>

                {/* Right Pane: Designations */}
                <div className="md:col-span-7 space-y-4">
                    {selectedDept ? (
                        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-6">
                            
                            <header className="flex justify-between items-start border-b border-gray-100 dark:border-gray-800 pb-4">
                                <div className="min-w-0">
                                    <h3 className="font-extrabold text-lg text-gray-900 dark:text-gray-100">{selectedDept.name}</h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{selectedDept.description || 'No description provided.'}</p>
                                </div>
                                <div className="flex gap-2 shrink-0">
                                    <button
                                        onClick={() => handleOpenEditDept(selectedDept)}
                                        className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-850 rounded-lg text-gray-500 hover:text-primary transition-colors"
                                        title="Edit Department"
                                    >
                                        <Edit2 size={15} />
                                    </button>
                                    <button
                                        onClick={() => handleDeleteDept(selectedDept._id)}
                                        className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-850 rounded-lg text-gray-500 hover:text-red-500 transition-colors"
                                        title="Delete Department"
                                    >
                                        <Trash2 size={15} />
                                    </button>
                                </div>
                            </header>

                            <div className="space-y-4">
                                <div className="flex justify-between items-center">
                                    <h4 className="font-bold text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                                        <Briefcase size={14} /> Linked Designations
                                    </h4>
                                    <button
                                        onClick={handleOpenCreateDesg}
                                        className="text-xs font-bold text-primary flex items-center gap-1 hover:underline"
                                    >
                                        <PlusCircle size={14} /> New Designation
                                    </button>
                                </div>

                                {filteredDesignations.length > 0 ? (
                                    <div className="divide-y divide-gray-100 dark:divide-gray-800/60 border border-gray-100 dark:border-gray-800/80 rounded-xl overflow-hidden bg-gray-55/30">
                                        {filteredDesignations.map((desg) => (
                                            <div key={desg._id} className="flex justify-between items-center p-4 hover:bg-gray-50/55 dark:hover:bg-gray-850/20 transition-colors">
                                                <div className="min-w-0 pr-3">
                                                    <h5 className="font-bold text-sm text-gray-800 dark:text-gray-200">{desg.name}</h5>
                                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">{desg.description || 'No job description'}</p>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    <button
                                                        onClick={() => handleOpenEditDesg(desg)}
                                                        className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-400 hover:text-primary transition-colors"
                                                    >
                                                        <Edit2 size={14} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteDesg(desg._id)}
                                                        className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-400 hover:text-red-500 transition-colors"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-center py-8 border border-dashed border-gray-250 dark:border-gray-800 rounded-xl">
                                        <Briefcase className="mx-auto text-gray-300 w-8 h-8 mb-2" />
                                        <p className="text-xs text-gray-500 dark:text-gray-400">No designations added to this department yet.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-16 border border-dashed border-gray-200 dark:border-gray-800 rounded-2xl bg-white dark:bg-gray-900">
                            <Layers className="mx-auto text-gray-300 w-12 h-12 mb-3" />
                            <h3 className="font-bold text-gray-900 dark:text-gray-100 mb-1">No Departments Selected</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400">Create or select a department to configure its organizational designations.</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Department Modal */}
            {isDeptModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 w-full max-w-md rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                        <header className="px-6 py-4 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center shrink-0">
                            <h3 className="font-bold text-base text-gray-900 dark:text-gray-100">
                                {editingDept ? 'Edit Department' : 'Create Department'}
                            </h3>
                            <button onClick={() => setIsDeptModalOpen(false)} className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-400">
                                <X size={16} />
                            </button>
                        </header>

                        <form onSubmit={handleSaveDept}>
                            <div className="p-6 space-y-4">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Department Name</label>
                                    <input
                                        type="text"
                                        value={deptName}
                                        onChange={(e) => setDeptName(e.target.value)}
                                        placeholder="e.g. Engineering, Sales"
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 focus:border-primary focus:outline-none dark:text-gray-100 font-medium"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Description</label>
                                    <textarea
                                        value={deptDescription}
                                        onChange={(e) => setDeptDescription(e.target.value)}
                                        placeholder="Brief details about the department..."
                                        rows={3}
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 focus:border-primary focus:outline-none dark:text-gray-100 font-medium resize-none"
                                    />
                                </div>
                            </div>

                            <footer className="px-6 py-4 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950/40 flex justify-end gap-3 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setIsDeptModalOpen(false)}
                                    className="px-4 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 font-semibold rounded-xl text-sm hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 bg-primary hover:bg-primary/95 text-white font-semibold rounded-xl text-sm transition-all"
                                >
                                    Save
                                </button>
                            </footer>
                        </form>
                    </div>
                </div>
            )}

            {/* Designation Modal */}
            {isDesgModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 w-full max-w-md rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                        <header className="px-6 py-4 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center shrink-0">
                            <h3 className="font-bold text-base text-gray-900 dark:text-gray-100">
                                {editingDesg ? 'Edit Designation' : 'Create Designation'}
                            </h3>
                            <button onClick={() => setIsDesgModalOpen(false)} className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-400">
                                <X size={16} />
                            </button>
                        </header>

                        <form onSubmit={handleSaveDesg}>
                            <div className="p-6 space-y-4">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Designation Name</label>
                                    <input
                                        type="text"
                                        value={desgName}
                                        onChange={(e) => setDesgName(e.target.value)}
                                        placeholder="e.g. Lead Engineer, Account Director"
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 focus:border-primary focus:outline-none dark:text-gray-100 font-medium"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Description</label>
                                    <textarea
                                        value={desgDescription}
                                        onChange={(e) => setDesgDescription(e.target.value)}
                                        placeholder="Brief job description details..."
                                        rows={3}
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 focus:border-primary focus:outline-none dark:text-gray-100 font-medium resize-none"
                                    />
                                </div>
                            </div>

                            <footer className="px-6 py-4 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950/40 flex justify-end gap-3 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setIsDesgModalOpen(false)}
                                    className="px-4 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 font-semibold rounded-xl text-sm hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 bg-primary hover:bg-primary/95 text-white font-semibold rounded-xl text-sm transition-all"
                                >
                                    Save
                                </button>
                            </footer>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
