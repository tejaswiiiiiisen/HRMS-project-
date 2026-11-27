import React, { useState, useEffect } from 'react';
import apiClient from '@/services/apiClient';
import { toast } from 'sonner';
import { Plus, Edit2, Trash2, Shield, Info, Check, X, ShieldAlert } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { useAppSelector } from '@/store/hooks';
import { useConfirm } from '@/providers/ConfirmProvider';

interface Role {
    _id: string;
    name: string;
    description: string;
    permissions: string[];
    isCustom: boolean;
}

interface Permission {
    label: string;
    category: string;
}

interface PermissionGroup {
    [categoryKey: string]: {
        name: string;
        permissions: { [key: string]: Permission };
    };
}

export default function RolesSettings() {
    const { confirm } = useConfirm();
    const { user } = useAppSelector((state) => state.auth);
    const [roles, setRoles] = useState<Role[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [permissionsData, setPermissionsData] = useState<{ categories: { [key: string]: string }; permissions: { [key: string]: Permission } }>({ categories: {}, permissions: {} });
    
    // Modal states
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingRole, setEditingRole] = useState<Role | null>(null);
    const [roleName, setRoleName] = useState('');
    const [roleDescription, setRoleDescription] = useState('');
    const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
    const [isReadOnly, setIsReadOnly] = useState(false);
 
    const fetchRolesAndPermissions = async () => {
        setIsLoading(true);
        try {
            const [rolesRes, permRes] = await Promise.all([
                apiClient.get('/roles'),
                apiClient.get('/roles/permissions')
            ]);
            setRoles(rolesRes.data?.data || []);
            setPermissionsData(permRes.data?.data || { categories: {}, permissions: {} });
        } catch (error) {
            toast.error('Failed to load roles and permissions list');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchRolesAndPermissions();
    }, []);
 
    const handleOpenCreateModal = () => {
        setEditingRole(null);
        setRoleName('');
        setRoleDescription('');
        setSelectedPermissions([]);
        setIsReadOnly(false);
        setIsModalOpen(true);
    };
 
    const handleOpenEditModal = (role: Role) => {
        setEditingRole(role);
        setRoleName(role.name);
        setRoleDescription(role.description);
        setSelectedPermissions(role.permissions);
        setIsReadOnly(false);
        setIsModalOpen(true);
    };

    const handleOpenViewModal = (role: Role) => {
        setEditingRole(role);
        setRoleName(role.name);
        setRoleDescription(role.description);
        setSelectedPermissions(role.permissions);
        setIsReadOnly(true);
        setIsModalOpen(true);
    };

    const togglePermission = (key: string) => {
        setSelectedPermissions(prev => 
            prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
        );
    };

    const togglePermissionGroup = (categoryKey: string, permissionsInCategory: string[], checkAll: boolean) => {
        if (checkAll) {
            setSelectedPermissions(prev => {
                const filtered = prev.filter(p => !permissionsInCategory.includes(p));
                return [...filtered, ...permissionsInCategory];
            });
        } else {
            setSelectedPermissions(prev => prev.filter(p => !permissionsInCategory.includes(p)));
        }
    };

    const handleSaveRole = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!roleName.trim()) {
            toast.error('Role name is required');
            return;
        }

        try {
            if (editingRole) {
                await apiClient.put(`/roles/${editingRole._id}`, {
                    description: roleDescription,
                    permissions: selectedPermissions
                });
                toast.success('Custom role updated successfully');
            } else {
                await apiClient.post('/roles', {
                    name: roleName,
                    description: roleDescription,
                    permissions: selectedPermissions
                });
                toast.success('Custom role created successfully');
            }
            setIsModalOpen(false);
            fetchRolesAndPermissions();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to save role');
        }
    };

    const handleDeleteRole = async (roleId: string) => {
        const confirmed = await confirm('Are you sure you want to permanently delete this custom role? This cannot be undone.', 'Confirm Deletion');
        if (!confirmed) return;
        try {
            await apiClient.delete(`/roles/${roleId}`);
            toast.success('Custom role deleted successfully');
            fetchRolesAndPermissions();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to delete role');
        }
    };

    // Group permissions by category for rendering
    const permissionsByCategory = React.useMemo(() => {
        const groups: { [cat: string]: { key: string; item: Permission }[] } = {};
        Object.entries(permissionsData.permissions).forEach(([key, item]) => {
            const cat = item.category;
            if (!groups[cat]) groups[cat] = [];
            groups[cat].push({ key, item });
        });
        return groups;
    }, [permissionsData]);

    if (isLoading) {
        return (
            <div className="flex h-48 items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <Shield className="text-primary w-5 h-5" />
                        Roles & Permissions
                    </h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        Create custom organizational roles and manage client-side and server-side feature access.
                    </p>
                </div>
                <button
                    onClick={handleOpenCreateModal}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary/95 text-white font-semibold rounded-xl text-sm transition-all shadow-sm shadow-primary/10 hover:scale-[1.01]"
                >
                    <Plus size={16} />
                    New Custom Role
                </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
                {roles.map((role) => (
                    <Card key={role._id} className="border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 p-5 flex flex-col justify-between hover:shadow-md transition-shadow">
                        <div>
                            <div className="flex items-start justify-between">
                                <div>
                                    <h3 className="font-bold text-lg text-gray-900 dark:text-gray-100 capitalize flex items-center gap-2">
                                        {role.name}
                                        {!role.isCustom ? (
                                            <span className="text-[10px] tracking-wider uppercase font-extrabold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 border border-blue-200/50">
                                                System
                                            </span>
                                        ) : (
                                            <span className="text-[10px] tracking-wider uppercase font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50">
                                                Custom
                                            </span>
                                        )}
                                    </h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{role.description || 'No description provided.'}</p>
                                </div>
                            </div>
                            <div className="mt-4 flex flex-wrap gap-1">
                                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
                                    {role.name === 'superadmin' ? 'All Permissions Enabled' : `${role.permissions.length} Permissions`}
                                </span>
                            </div>
                        </div>

                        <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-800/60 flex justify-end gap-2 shrink-0">
                            {role.isCustom || user?.role?.toLowerCase() === 'superadmin' ? (
                                <>
                                    <button
                                        onClick={() => handleOpenEditModal(role)}
                                        className="p-2 text-gray-500 hover:text-primary hover:bg-gray-50 dark:hover:bg-gray-900 rounded-lg transition-colors"
                                        title="Edit permissions"
                                    >
                                        <Edit2 size={16} />
                                    </button>
                                    {role.isCustom && (
                                        <button
                                            onClick={() => handleDeleteRole(role._id)}
                                            className="p-2 text-gray-500 hover:text-red-500 hover:bg-gray-50 dark:hover:bg-gray-900 rounded-lg transition-colors"
                                            title="Delete custom role"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    )}
                                </>
                            ) : (
                                <button
                                    onClick={() => handleOpenViewModal(role)}
                                    className="px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 rounded-lg transition-all flex items-center gap-1.5"
                                    title="View permissions"
                                >
                                    <ShieldAlert size={14} />
                                    View Permissions
                                </button>
                            )}
                        </div>
                    </Card>
                ))}
            </div>

            {/* Create/Edit Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 w-full max-w-4xl max-h-[90vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden">
                        
                        <header className="px-6 py-4 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center shrink-0">
                            <div>
                                <h3 className="font-bold text-lg text-gray-900 dark:text-gray-100">
                                    {isReadOnly ? `View Role: ${editingRole?.name}` : editingRole ? `Edit Role: ${editingRole.name}` : 'Create Custom Role'}
                                </h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                    {isReadOnly ? 'Viewing assigned permissions for this system role' : 'Define general settings and permission access metrics.'}
                                </p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors text-gray-400">
                                <X size={18} />
                            </button>
                        </header>

                        <form onSubmit={handleSaveRole} className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6">
                            
                            {/* General details */}
                            <div className="grid gap-4 md:grid-cols-2">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Role Name</label>
                                    <input
                                        type="text"
                                        value={roleName}
                                        onChange={(e) => setRoleName(e.target.value)}
                                        disabled={!!editingRole || isReadOnly}
                                        placeholder="e.g. Project Manager, Recruiter"
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 focus:border-primary focus:outline-none dark:text-gray-100 font-medium"
                                    />
                                    {editingRole && !isReadOnly && (
                                        <p className="text-[10px] text-gray-400 mt-1">Role identifier name cannot be changed after creation.</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Description</label>
                                    <input
                                        type="text"
                                        value={roleDescription}
                                        onChange={(e) => setRoleDescription(e.target.value)}
                                        disabled={isReadOnly}
                                        placeholder="e.g. Manages projects and coordinates sprints"
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 focus:border-primary focus:outline-none dark:text-gray-100 font-medium"
                                    />
                                </div>
                            </div>

                            {/* Permissions Checklist */}
                            <div>
                                <h4 className="font-bold text-sm text-gray-900 dark:text-gray-200 mb-4 border-b pb-2 dark:border-gray-800">
                                    Configure Access Permissions
                                </h4>

                                <div className="space-y-6">
                                    {Object.entries(permissionsData.categories).map(([catKey, catName]) => {
                                        const perms = permissionsByCategory[catKey] || [];
                                        if (perms.length === 0) return null;

                                        const permKeys = perms.map(p => p.key);
                                        const allChecked = permKeys.every(k => selectedPermissions.includes(k));
                                        const someChecked = permKeys.some(k => selectedPermissions.includes(k)) && !allChecked;

                                        return (
                                            <div key={catKey} className="border border-gray-100 dark:border-gray-800/80 rounded-xl p-4 bg-gray-50/50 dark:bg-gray-950/20">
                                                <div className="flex justify-between items-center border-b border-gray-100 dark:border-gray-800/50 pb-2 mb-3">
                                                    <span className="font-bold text-sm text-gray-800 dark:text-gray-300">{catName}</span>
                                                    {!isReadOnly && (
                                                        <button
                                                            type="button"
                                                            onClick={() => togglePermissionGroup(catKey, permKeys, !allChecked)}
                                                            className="text-xs font-semibold text-primary hover:underline"
                                                        >
                                                            {allChecked ? 'Deselect All' : 'Select All'}
                                                        </button>
                                                    )}
                                                </div>

                                                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                                                    {perms.map(({ key, item }) => (
                                                        <label
                                                            key={key}
                                                            className={`flex items-start gap-3 p-3 rounded-lg border transition-all select-none ${
                                                                isReadOnly 
                                                                    ? 'cursor-default' 
                                                                    : 'cursor-pointer'
                                                            } ${
                                                                selectedPermissions.includes(key)
                                                                    ? 'border-primary/30 bg-primary/5 dark:bg-primary/10'
                                                                    : 'border-gray-200/50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/30'
                                                            }`}
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={selectedPermissions.includes(key)}
                                                                onChange={() => !isReadOnly && togglePermission(key)}
                                                                disabled={isReadOnly}
                                                                className="mt-0.5 accent-primary h-4 w-4 shrink-0 rounded"
                                                            />
                                                            <div className="text-left">
                                                                <p className="text-xs font-bold text-gray-800 dark:text-gray-200">{item.label}</p>
                                                                <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">{key}</p>
                                                            </div>
                                                        </label>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                        </form>

                        <footer className="px-6 py-4 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950/40 flex justify-end gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="px-4 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 font-semibold rounded-xl text-sm hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                            >
                                {isReadOnly ? 'Close' : 'Cancel'}
                            </button>
                            {!isReadOnly && (
                                <button
                                    onClick={handleSaveRole}
                                    className="px-4 py-2 bg-primary hover:bg-primary/95 text-white font-semibold rounded-xl text-sm transition-all shadow-sm"
                                >
                                    Save Changes
                                </button>
                            )}
                        </footer>

                    </div>
                </div>
            )}
        </div>
    );
}
