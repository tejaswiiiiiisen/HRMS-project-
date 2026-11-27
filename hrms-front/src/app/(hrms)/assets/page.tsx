// src/app/(main)/assets/page.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { Download, Plus, Loader2, ChevronLeft, ChevronRight, Monitor, Smartphone, Laptop as LaptopIcon, Headphones, Search, X, RotateCcw, ChevronDown, Upload, History, BarChart3, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import AssetStats from '@/components/assets/AssetStats';
import AssetAnalytics from '@/components/assets/AssetAnalytics';
import { QRCodeSVG } from 'qrcode.react';
import AssetTable, { Asset } from '@/components/assets/AssetTable';
import AssignAssetModal, { AssignAssetPayload } from '@/components/assets/AssignAssetModal';
import AddAssetModal, { AddAssetPayload } from '@/components/assets/AddAssetModal';
import { useAppSelector } from '@/store/hooks';
import { useAssetData, useAssetFormOptions, useAvailableAssets, useCreateAsset, useAssignAsset, useDeleteAsset, useUpdateAssetStatus, useUpdateAsset } from '@/hooks/api/useAssets';
import { useAssetStatusData } from '@/hooks/api/useAssetStatuses';
import { assetService } from '@/services/assetService';
import { useDebounce } from '@/hooks/useDebounce';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { cn } from '@/utils/cn';
import { useConfirm } from '@/providers/ConfirmProvider';

const getCategoryIcon = (category: string) => {
    switch (category?.toLowerCase()) {
        case 'laptop': return <LaptopIcon size={20} />;
        case 'monitor': return <Monitor size={20} />;
        case 'mobile': return <Smartphone size={20} />;
        case 'accessories': return <Headphones size={20} />;
        default: return <Monitor size={20} />;
    }
};

const getStatusBadgeVariant = (status: string) => {
    switch (status) {
        case 'Available': return 'success';
        case 'Assigned': return 'info';
        case 'Maintenance':
        case 'In Maintenance': return 'warning';
        default: return 'default';
    }
};

export default function AssetsPage() {
    const { confirm } = useConfirm();
    const router = useRouter();
    const queryClient = useQueryClient();
    // 1. Strict RBAC Enforcement
    const { user, isAuthenticated } = useAppSelector((state) => state.auth);
    const role = user?.role?.toLowerCase() || 'employee';
    const isManagerial = role === 'admin' || role === 'hr' || role === 'superadmin';
    const isAdmin = role === 'admin' || role === 'superadmin';

    // 2. Search & Filter State
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const debouncedSearchTerm = useDebounce(searchTerm, 300);

    // 3. Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const [entriesPerPage, setEntriesPerPage] = useState(10);

    // 4. React Query Data Layer
    const { data: assetData, isLoading: isAssetsLoading } = useAssetData(currentPage, entriesPerPage, statusFilter, debouncedSearchTerm);
    const { data: employeesData = [], isLoading: isEmpLoading } = useAssetFormOptions(isAuthenticated && isManagerial);
    const { data: availableAssets = [] } = useAvailableAssets(isAuthenticated && isManagerial);
    const { data: statusData } = useAssetStatusData(1, 100, '', true);
    
    const createAssetMutation = useCreateAsset();
    const assignAssetMutation = useAssignAsset();
    const deleteAssetMutation = useDeleteAsset();
    const updateAssetStatusMutation = useUpdateAssetStatus();
    const updateAssetMutation = useUpdateAsset();

    const activeStatuses = statusData?.records || [];
    const defaultStatusName = activeStatuses.find(s => s.isDefault)?.name || 'Available';

    const stats = assetData?.stats || null;
    const records: Asset[] = assetData?.records || [];
    const pagination = assetData?.pagination || { currentPage: 1, totalPages: 1, totalEntries: 0 };
    const totalPages = pagination.totalPages || 1;
    const totalEntries = pagination.totalEntries || 0;

    const isLoading = isAssetsLoading || createAssetMutation.isPending || assignAssetMutation.isPending || deleteAssetMutation.isPending || updateAssetStatusMutation.isPending;

    // Reset pagination when page size, status filter, or search term changes
    useEffect(() => {
        setCurrentPage(1);
    }, [entriesPerPage, statusFilter, debouncedSearchTerm]);

    // 5. Local UI State
    const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isViewModalOpen, setIsViewModalOpen] = useState(false);
    const [selectedAssetForView, setSelectedAssetForView] = useState<Asset | null>(null);

    const [isEditing, setIsEditing] = useState(false);
    const [editFormData, setEditFormData] = useState({
        name: '',
        category: '',
        model: '',
        manufacturer: '',
        serialNumber: '',
        cost: 0,
        condition: 'New',
        notes: '',
        status: 'Available',
        assetTag: ''
    });

    useEffect(() => {
        if (selectedAssetForView) {
            setEditFormData({
                name: selectedAssetForView.name || '',
                category: selectedAssetForView.category || '',
                model: (selectedAssetForView as any).model || '',
                manufacturer: (selectedAssetForView as any).manufacturer || '',
                serialNumber: (selectedAssetForView as any).serialNumber || '',
                cost: (selectedAssetForView as any).cost || 0,
                condition: (selectedAssetForView as any).condition || 'New',
                notes: selectedAssetForView.notes || '',
                status: selectedAssetForView.status || 'Available',
                assetTag: selectedAssetForView.id || ''
            });
        } else {
            setIsEditing(false);
        }
    }, [selectedAssetForView]);

    const [selectedAssetIdForAssign, setSelectedAssetIdForAssign] = useState<string>('');
    const [isConfigureOpen, setIsConfigureOpen] = useState(false);
    const [isActionsOpen, setIsActionsOpen] = useState(false);
    const [showAnalytics, setShowAnalytics] = useState(false);



    const handleAddAsset = async (payload: AddAssetPayload) => {
        try {
            await createAssetMutation.mutateAsync(payload);
            setIsAddModalOpen(false);
            toast.success('Asset added successfully!');
        } catch (error: any) {
            if (error.response?.status === 400) {
                toast.error(error.response.data.message);
            } else {
                toast.error('Failed to add asset.');
            }
        }
    };

    const handleAssignAsset = async (payload: AssignAssetPayload) => {
        try {
            await assignAssetMutation.mutateAsync(payload);
            setIsAssignModalOpen(false);
            toast.success('Asset assigned successfully!');
        } catch (error) {
            toast.error('Failed to assign asset.');
        }
    };

    const handleDeleteAsset = async (record: Asset) => {
        if (!isAdmin) {
            toast.error('Unauthorized: Only administrators can delete assets.');
            return;
        }
        const confirmed = await confirm(`Are you sure you want to delete the asset "${record.name}" (${record.id})?`, "Confirm Deletion");
        if (confirmed) {
            try {
                await deleteAssetMutation.mutateAsync(record.dbId);
                toast.success('Asset deleted successfully!');
            } catch (error) {
                toast.error('Failed to delete asset.');
            }
        }
    };

    const handleUnassignAsset = async (record: Asset) => {
        const confirmed = await confirm(`Are you sure you want to unassign "${record.name}" from ${record.assignee}?`, "Confirm Unassign");
        if (confirmed) {
            try {
                await updateAssetStatusMutation.mutateAsync({ id: record.dbId, status: defaultStatusName });
                toast.success('Asset unassigned successfully!');
            } catch (error) {
                toast.error('Failed to unassign asset.');
            }
        }
    };



    const handleExportInventory = async () => {
        try {
            // Fetch all assets (up to 1000) for a full inventory export matching current filters
            const data = await assetService.getDashboardData(1, 1000, statusFilter, debouncedSearchTerm);
            const allRecords = data.records.map((rec: any) => ({
                id: rec.assetTag,
                name: rec.name,
                category: rec.category,
                assignee: rec.assignee?.name || 'Unassigned',
                date: rec.assignedDate ? new Date(rec.assignedDate).toLocaleDateString() : '-',
                status: rec.status
            }));

            if (allRecords.length === 0) return toast.info("No records to export.");
            
            const headers = ['Asset Tag', 'Name', 'Category', 'Assignee', 'Assigned Date', 'Status'];
            const csvRows = allRecords.map((rec: any) => [
                rec.id,
                `"${rec.name}"`,
                rec.category,
                `"${rec.assignee}"`,
                rec.date,
                rec.status
            ].join(','));
            
            const csvContent = [headers.join(','), ...csvRows].join('\n');
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `Asset_Inventory_${new Date().toISOString().split('T')[0]}.csv`;
            link.click();
            toast.success('Inventory exported successfully!');
        } catch (error) {
            toast.error('Failed to export full inventory.');
        }
    };

    if (!isAuthenticated) return null;

    return (
        <div className="min-h-[calc(100vh-4rem)] bg-gray-50/50 dark:bg-[#0a0a0a] text-gray-900 dark:text-gray-100 p-6 lg:p-8 transition-colors duration-300">
            <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                
                {/* Header Area */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 tracking-tight transition-colors">
                            {isManagerial ? 'Asset Management' : 'My Assets'}
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 font-medium transition-colors">
                            {isManagerial ? 'Track company hardware, software licenses, and equipment' : 'View your assigned company assets'}
                        </p>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-3">
                        {/* Configure Dropdown */}
                        {isAdmin && (
                            <div className="relative">
                                <Button 
                                    variant="outline" 
                                    onClick={() => setIsConfigureOpen(!isConfigureOpen)}
                                    disabled={isLoading} 
                                    className="gap-2 shadow-sm bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-55 dark:hover:bg-gray-850 transition-colors font-semibold whitespace-nowrap"
                                >
                                    <span className="hidden sm:inline">Configure</span>
                                    <span className="sm:hidden">Config</span>
                                    <ChevronDown size={16} className={cn("transition-transform duration-200", isConfigureOpen && "rotate-180")} />
                                </Button>
                                {isConfigureOpen && (
                                    <>
                                        <div className="fixed inset-0 z-10" onClick={() => setIsConfigureOpen(false)} />
                                        <div className="absolute right-0 mt-2 w-48 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-lg z-20 py-1.5 animate-in fade-in slide-in-from-top-2 duration-150">
                                            <button 
                                                onClick={() => { setIsConfigureOpen(false); router.push('/assets/categories'); }}
                                                className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors font-medium cursor-pointer"
                                            >
                                                Asset Categories
                                            </button>
                                            <button 
                                                onClick={() => { setIsConfigureOpen(false); router.push('/assets/statuses'); }}
                                                className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors font-medium cursor-pointer"
                                            >
                                                Asset Statuses
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        )}

                        {/* Actions Dropdown */}
                        {isManagerial && (
                            <div className="relative">
                                <Button 
                                    variant="outline" 
                                    onClick={() => setIsActionsOpen(!isActionsOpen)}
                                    disabled={isLoading} 
                                    className="gap-2 shadow-sm bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-55 dark:hover:bg-gray-850 transition-colors font-semibold whitespace-nowrap"
                                >
                                    <span className="hidden xl:inline">Inventory Actions</span>
                                    <span className="xl:hidden">Actions</span>
                                    <ChevronDown size={16} className={cn("transition-transform duration-200", isActionsOpen && "rotate-180")} />
                                </Button>
                                {isActionsOpen && (
                                    <>
                                        <div className="fixed inset-0 z-10" onClick={() => setIsActionsOpen(false)} />
                                        <div className="absolute right-0 mt-2 w-52 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-lg z-20 py-1.5 animate-in fade-in slide-in-from-top-2 duration-150">
                                            <button 
                                                onClick={() => { setIsActionsOpen(false); handleExportInventory(); }}
                                                className="w-full flex items-center gap-2 text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors font-medium cursor-pointer"
                                            >
                                                <Download size={14} />
                                                <span>Export Inventory</span>
                                            </button>
                                            <button 
                                                onClick={() => { setIsActionsOpen(false); router.push('/assets/import'); }}
                                                className="w-full flex items-center gap-2 text-left px-4 py-2 text-sm text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50/10 dark:hover:bg-emerald-500/10 transition-colors font-medium cursor-pointer"
                                            >
                                                <Upload size={14} />
                                                <span>Import Assets</span>
                                            </button>
                                            <button 
                                                onClick={() => { setIsActionsOpen(false); router.push('/assets/import/history'); }}
                                                className="w-full flex items-center gap-2 text-left px-4 py-2 text-sm text-amber-600 dark:text-amber-400 hover:bg-amber-50/10 dark:hover:bg-amber-500/10 transition-colors font-medium cursor-pointer"
                                            >
                                                <History size={14} />
                                                <span>Import History</span>
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        )}

                        {/* Visual Insights Toggle Button */}
                        {isManagerial && (
                            <Button 
                                variant="outline" 
                                onClick={() => setShowAnalytics(!showAnalytics)}
                                className={cn(
                                    "gap-2 shadow-sm font-semibold transition-colors whitespace-nowrap",
                                    showAnalytics 
                                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/50 hover:bg-blue-100 dark:hover:bg-blue-900/60" 
                                        : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                                )}
                            >
                                <BarChart3 size={16} />
                                <span className="hidden xl:inline">Visual Insights</span>
                                <span className="xl:hidden">Insights</span>
                            </Button>
                        )}

                        {isManagerial && (
                            <Button 
                                variant="outline" 
                                onClick={() => setIsAddModalOpen(true)} 
                                disabled={isLoading}
                                className="gap-2 shadow-sm bg-white dark:bg-gray-900 font-bold text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/50 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors whitespace-nowrap"
                            >
                                {createAssetMutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} strokeWidth={2.5} />}
                                <span className="hidden xl:inline">Add Asset</span>
                                <span className="xl:hidden">Add</span>
                            </Button>
                        )}
                        {isManagerial && (
                            <Button 
                                variant="primary" 
                                onClick={() => { setSelectedAssetIdForAssign(''); setIsAssignModalOpen(true); }} 
                                disabled={isLoading || isEmpLoading}
                                className="gap-2 shadow-sm shadow-blue-500/25 dark:shadow-none font-bold whitespace-nowrap"
                            >
                                {assignAssetMutation.isPending || isEmpLoading ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} strokeWidth={2.5} />}
                                <span className="hidden xl:inline">Assign Asset</span>
                                <span className="xl:hidden">Assign</span>
                            </Button>
                        )}
                    </div>
                </div>

                {/* Dashboard Stats */}
                {isManagerial && <AssetStats data={stats} isLoading={isAssetsLoading} />}

                {/* Visual Insights Charts Panel */}
                {isManagerial && showAnalytics && (
                    <AssetAnalytics assets={records} isLoading={isAssetsLoading} />
                )}

                {/* Filter and Search Bar */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl border border-gray-200/80 dark:border-gray-800/60 bg-white/70 dark:bg-[#0a0a0a]/60 backdrop-blur-md shadow-lg shadow-gray-100/10 dark:shadow-none transition-all duration-300">
                    <div className="relative w-full sm:max-w-md group">
                        <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-gray-400 dark:text-gray-500 group-focus-within:text-blue-500 transition-colors duration-200">
                            <Search size={18} />
                        </span>
                        <input
                            type="text"
                            placeholder="Search asset, tag, category, assignee..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-10 py-2.5 text-sm border border-gray-200 dark:border-gray-800 rounded-xl bg-gray-50/50 dark:bg-gray-950/40 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 outline-none focus:border-blue-500 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:focus:ring-blue-500/5 transition-all duration-300 font-semibold shadow-inner"
                        />
                        {searchTerm && (
                            <button
                                onClick={() => setSearchTerm('')}
                                className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-gray-400 dark:text-gray-500 hover:text-gray-650 dark:hover:text-gray-350 transition-colors"
                            >
                                <X size={16} />
                            </button>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto justify-end">
                        <div className="relative w-full sm:w-48 group">
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="w-full pl-4 pr-10 py-2.5 text-sm border border-gray-200 dark:border-gray-800 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 outline-none focus:border-blue-500 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:focus:ring-blue-500/5 transition-all duration-300 cursor-pointer font-semibold appearance-none shadow-sm"
                            >
                                <option value="" className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">All Statuses</option>
                                {activeStatuses.length > 0 ? (
                                    activeStatuses.map(s => (
                                        <option key={s.name} value={s.name} className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">{s.name}</option>
                                    ))
                                ) : (
                                    <>
                                        <option value="Available" className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">Available</option>
                                        <option value="Assigned" className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">Assigned</option>
                                        <option value="In Maintenance" className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">In Maintenance</option>
                                    </>
                                )}
                            </select>
                            <span className="absolute inset-y-0 right-0 flex items-center pr-3.5 pointer-events-none text-gray-400 dark:text-gray-500 group-hover:text-gray-600 dark:group-hover:text-gray-350 transition-colors duration-200">
                                <ChevronDown size={16} />
                            </span>
                        </div>

                        {(searchTerm || statusFilter) && (
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setSearchTerm('');
                                    setStatusFilter('');
                                }}
                                className="w-full sm:w-auto gap-2 border-dashed border-gray-300 dark:border-gray-700 hover:border-blue-500 dark:hover:border-blue-550 text-gray-500 dark:text-gray-450 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50/20 dark:hover:bg-blue-500/5 transition-all duration-300 shrink-0 font-bold rounded-xl"
                            >
                                <RotateCcw size={14} />
                                <span>Reset Filters</span>
                            </Button>
                        )}
                    </div>
                </div>

                {/* Data Table */}
                <Card className="border-gray-200/80 dark:border-gray-800/60 shadow-lg shadow-gray-100/10 dark:shadow-none bg-white dark:bg-gray-900 transition-all duration-300 hover:border-gray-305 hover:border-gray-300 dark:hover:border-gray-700 rounded-2xl overflow-hidden">
                    <CardHeader className="pb-3 border-b border-gray-100 dark:border-gray-800 transition-colors">
                        <CardTitle className="text-lg text-gray-900 dark:text-gray-100 transition-colors">
                            {isManagerial ? 'Company Assets List' : 'My Assigned Assets'}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0 sm:p-0">
                        <AssetTable
                            assets={records}
                            isLoading={isAssetsLoading}
                            defaultStatusName={defaultStatusName}
                            isManagerial={isManagerial}
                            onView={(record) => {
                                setSelectedAssetForView(record);
                                setIsViewModalOpen(true);
                                setIsEditing(true);
                            }}
                            onAssign={isManagerial ? (record) => {
                                setSelectedAssetIdForAssign(record.dbId);
                                setIsAssignModalOpen(true);
                            } : undefined}
                            onUnassign={isManagerial ? handleUnassignAsset : undefined}
                            onDelete={isAdmin ? handleDeleteAsset : undefined}
                        />
                    </CardContent>

                    {/* Pagination Toolbar */}
                    {!isAssetsLoading && records.length > 0 && (
                        <div className="p-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-950/20 flex flex-col sm:flex-row justify-between items-center gap-4 transition-colors font-medium">
                            <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 transition-colors">
                                <span>Show</span>
                                <select 
                                    value={entriesPerPage} 
                                    onChange={(e) => setEntriesPerPage(Number(e.target.value))}
                                    className="border border-gray-300 dark:border-gray-700 rounded px-2 py-1 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-blue-500/40 transition-all shadow-sm dark:shadow-none cursor-pointer font-semibold"
                                >
                                    <option value={5}>5</option>
                                    <option value={10}>10</option>
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                </select>
                                <span>entries</span>
                            </div>
                            <div className="text-sm text-gray-500 dark:text-gray-400 transition-colors">
                                Showing <span className="font-semibold text-gray-900 dark:text-gray-100">{totalEntries === 0 ? 0 : (currentPage - 1) * entriesPerPage + 1}</span> to <span className="font-semibold text-gray-900 dark:text-gray-100">{Math.min(currentPage * entriesPerPage, totalEntries)}</span> of <span className="font-semibold text-gray-900 dark:text-gray-100">{totalEntries}</span> entries
                            </div>
                            <div className="flex items-center gap-2">
                                <button 
                                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                    disabled={currentPage === 1 || isAssetsLoading}
                                    className="p-1.5 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors bg-white dark:bg-gray-900 shadow-sm"
                                    aria-label="Previous Page"
                                >
                                    <ChevronLeft size={18} />
                                </button>
                                <span className="text-sm font-semibold text-gray-700 dark:text-gray-300 px-2 transition-colors">
                                    Page {currentPage} of {totalPages}
                                </span>
                                <button 
                                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                    disabled={currentPage === totalPages || isAssetsLoading}
                                    className="p-1.5 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors bg-white dark:bg-gray-900 shadow-sm"
                                    aria-label="Next Page"
                                >
                                    <ChevronRight size={18} />
                                </button>
                            </div>
                        </div>
                    )}
                </Card>

                {/* Modals */}
                <AssignAssetModal
                    isOpen={isAssignModalOpen}
                    onClose={() => setIsAssignModalOpen(false)}
                    onSubmit={handleAssignAsset}
                    employees={employeesData}
                    availableAssets={availableAssets}
                    isSubmitting={assignAssetMutation.isPending}
                    selectedAssetId={selectedAssetIdForAssign}
                />
                
                <AddAssetModal
                    isOpen={isAddModalOpen}
                    onClose={() => setIsAddModalOpen(false)}
                    onSubmit={handleAddAsset}
                    isSubmitting={createAssetMutation.isPending}
                />


                <Modal isOpen={isViewModalOpen} onClose={() => { setIsViewModalOpen(false); setSelectedAssetForView(null); setIsEditing(false); }} title={isEditing ? "Edit Asset Details" : "Asset Details"} className="max-w-3xl">
                    {selectedAssetForView && (() => {
                        return (
                            <div className="space-y-6 p-2">
                                {/* Top header info */}
                                <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-4">
                                    <div className="flex items-center gap-4">
                                        <div className="p-3 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl">
                                            {getCategoryIcon(selectedAssetForView.category)}
                                        </div>
                                        <div>
                                            <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100">{selectedAssetForView.name}</h3>
                                            <p className="text-sm font-mono text-gray-500 dark:text-gray-400 mt-0.5">{selectedAssetForView.id}</p>
                                        </div>
                                    </div>
                                    {isManagerial && !isEditing && (
                                        <Button
                                            variant="outline"
                                            onClick={() => setIsEditing(true)}
                                            className="font-bold border-blue-200 dark:border-blue-900 text-blue-600 dark:text-blue-400"
                                        >
                                            Edit Asset
                                        </Button>
                                    )}
                                </div>

                                {isEditing ? (
                                    <form onSubmit={async (e) => {
                                        e.preventDefault();
                                        try {
                                            await updateAssetMutation.mutateAsync({
                                                id: selectedAssetForView.dbId,
                                                payload: editFormData
                                            });
                                            toast.success('Asset updated successfully!');
                                            setIsViewModalOpen(false);
                                            setSelectedAssetForView(null);
                                            setIsEditing(false);
                                        } catch (err: any) {
                                            toast.error(err.response?.data?.message || 'Failed to update asset.');
                                        }
                                    }} className="space-y-6">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider block mb-1">Device Name</label>
                                                <input
                                                    type="text"
                                                    value={editFormData.name}
                                                    onChange={(e) => setEditFormData(prev => ({ ...prev, name: e.target.value }))}
                                                    required
                                                    className="w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm font-semibold"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider block mb-1">Asset Tag</label>
                                                <input
                                                    type="text"
                                                    value={editFormData.assetTag}
                                                    onChange={(e) => setEditFormData(prev => ({ ...prev, assetTag: e.target.value }))}
                                                    required
                                                    className="w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm font-mono font-semibold"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider block mb-1">Category</label>
                                                <input
                                                    type="text"
                                                    value={editFormData.category}
                                                    onChange={(e) => setEditFormData(prev => ({ ...prev, category: e.target.value }))}
                                                    required
                                                    className="w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm font-semibold"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider block mb-1">Status</label>
                                                <select
                                                    value={editFormData.status}
                                                    onChange={(e) => setEditFormData(prev => ({ ...prev, status: e.target.value }))}
                                                    className="w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm font-semibold"
                                                >
                                                    <option value="Available">Available</option>
                                                    <option value="Assigned">Assigned</option>
                                                    <option value="In Maintenance">In Maintenance</option>
                                                    <option value="Retired">Retired</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider block mb-1">Model</label>
                                                <input
                                                    type="text"
                                                    value={editFormData.model}
                                                    onChange={(e) => setEditFormData(prev => ({ ...prev, model: e.target.value }))}
                                                    className="w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm font-semibold"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider block mb-1">Manufacturer</label>
                                                <input
                                                    type="text"
                                                    value={editFormData.manufacturer}
                                                    onChange={(e) => setEditFormData(prev => ({ ...prev, manufacturer: e.target.value }))}
                                                    className="w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm font-semibold"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider block mb-1">Serial Number</label>
                                                <input
                                                    type="text"
                                                    value={editFormData.serialNumber}
                                                    onChange={(e) => setEditFormData(prev => ({ ...prev, serialNumber: e.target.value }))}
                                                    className="w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm font-mono font-semibold"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider block mb-1">Procurement Cost ($)</label>
                                                <input
                                                    type="number"
                                                    value={editFormData.cost}
                                                    onChange={(e) => setEditFormData(prev => ({ ...prev, cost: Number(e.target.value) }))}
                                                    className="w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm font-semibold"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider block mb-1">Condition</label>
                                                <select
                                                    value={editFormData.condition}
                                                    onChange={(e) => setEditFormData(prev => ({ ...prev, condition: e.target.value }))}
                                                    className="w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-650 text-sm font-semibold"
                                                >
                                                    <option value="New">New</option>
                                                    <option value="Good">Good</option>
                                                    <option value="Fair">Fair</option>
                                                    <option value="Poor">Poor</option>
                                                    <option value="Broken">Broken</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 dark:text-gray-505 uppercase tracking-wider block mb-1">Assigned To</label>
                                                <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-2 bg-gray-55 dark:bg-gray-950 p-2.5 rounded-lg border border-gray-200 dark:border-gray-800">
                                                    {selectedAssetForView.assignee || 'Unassigned'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-gray-400 dark:text-gray-505 uppercase tracking-wider block mb-1">Condition Notes</label>
                                            <textarea
                                                value={editFormData.notes}
                                                onChange={(e) => setEditFormData(prev => ({ ...prev, notes: e.target.value }))}
                                                rows={3}
                                                className="w-full p-3 rounded-lg border border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm font-semibold"
                                            />
                                        </div>

                                        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                                            <Button type="button" variant="outline" onClick={() => setIsEditing(false)}>
                                                Cancel
                                            </Button>
                                            <Button type="submit" variant="primary" disabled={updateAssetMutation.isPending}>
                                                {updateAssetMutation.isPending ? <Loader2 size={16} className="animate-spin mr-2" /> : null}
                                                Save Changes
                                            </Button>
                                        </div>
                                    </form>
                                ) : (
                                    <>
                                        {/* Main Grid: Single column list of properties */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div>
                                                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Category</span>
                                                <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">{selectedAssetForView.category}</p>
                                            </div>
                                            <div>
                                                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Status</span>
                                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                                    <Badge variant={getStatusBadgeVariant(selectedAssetForView.status)}>
                                                        {selectedAssetForView.status}
                                                    </Badge>
                                                    {isManagerial && (
                                                        selectedAssetForView.status.toLowerCase() === defaultStatusName.toLowerCase() || 
                                                        selectedAssetForView.status.toLowerCase() === 'available' || 
                                                        selectedAssetForView.status.toLowerCase() === 'in maintenance'
                                                    ) && (
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            disabled={updateAssetStatusMutation.isPending}
                                                            onClick={async () => {
                                                                const isCurrentlyAvailable = 
                                                                    selectedAssetForView.status.toLowerCase() === 'available' ||
                                                                    selectedAssetForView.status.toLowerCase() === defaultStatusName.toLowerCase();
                                                                const nextStatus = isCurrentlyAvailable ? 'In Maintenance' : defaultStatusName;
                                                                try {
                                                                    await updateAssetStatusMutation.mutateAsync({
                                                                        id: selectedAssetForView.dbId,
                                                                        status: nextStatus
                                                                    });
                                                                    toast.success(`Asset status updated to ${nextStatus}!`);
                                                                    setSelectedAssetForView((prev) => prev ? { ...prev, status: nextStatus as any } : null);
                                                                } catch (error) {
                                                                    toast.error('Failed to update asset status.');
                                                                }
                                                            }}
                                                            className="px-2 py-0.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 border border-blue-200 dark:border-blue-900/50 rounded transition-all gap-1 h-7 shrink-0"
                                                        >
                                                            {updateAssetStatusMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : null}
                                                            Send to {selectedAssetForView.status.toLowerCase() === 'available' || selectedAssetForView.status.toLowerCase() === defaultStatusName.toLowerCase() ? 'In Maintenance' : defaultStatusName}
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                            <div>
                                                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Model</span>
                                                <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">{(selectedAssetForView as any).model || 'N/A'}</p>
                                            </div>
                                            <div>
                                                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Manufacturer</span>
                                                <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">{(selectedAssetForView as any).manufacturer || 'N/A'}</p>
                                            </div>
                                            <div>
                                                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Serial Number</span>
                                                <p className="text-sm font-mono font-bold text-gray-800 dark:text-gray-200 mt-0.5">{(selectedAssetForView as any).serialNumber || 'N/A'}</p>
                                            </div>
                                            <div>
                                                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Procurement Cost</span>
                                                <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">${(selectedAssetForView as any).cost || 0}</p>
                                            </div>
                                            <div>
                                                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Condition</span>
                                                <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">{(selectedAssetForView as any).condition || 'New'}</p>
                                            </div>
                                            <div>
                                                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Assigned To</span>
                                                <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">{selectedAssetForView.assignee || 'Unassigned'}</p>
                                            </div>
                                            {selectedAssetForView.assignee && (
                                                <>
                                                    <div>
                                                        <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Assignment Date</span>
                                                        <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">{selectedAssetForView.date || 'N/A'}</p>
                                                    </div>
                                                    <div>
                                                        <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Expected Return</span>
                                                        <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">{(selectedAssetForView as any).expectedReturnDate || 'N/A'}</p>
                                                    </div>
                                                    <div>
                                                        <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Assigned By</span>
                                                        <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">{(selectedAssetForView as any).assignedBy || 'N/A'}</p>
                                                    </div>
                                                </>
                                            )}
                                        </div>

                                        {selectedAssetForView.notes && (
                                            <div className="border-t border-gray-100 dark:border-gray-800 pt-4">
                                                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Condition Notes</span>
                                                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 bg-gray-50 dark:bg-gray-950 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
                                                    {selectedAssetForView.notes}
                                                </p>
                                            </div>
                                        )}

                                        <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-800">
                                            <Button variant="primary" onClick={() => { setIsViewModalOpen(false); setSelectedAssetForView(null); }}>
                                                Close
                                            </Button>
                                        </div>
                                    </>
                                )}
                            </div>
                        );
                    })()}
                </Modal>

            </div>
        </div>
    );
}