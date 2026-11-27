// src/app/(main)/employees/page.tsx
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import EmployeeHeader from '@/components/employees/EmployeeHeader';
import EmployeeFilters, { EmployeeFilterState } from '@/components/employees/EmployeeFilters';
import EmployeeTable, { Employee, PaginationState } from '@/components/employees/EmployeeTable';

// Lazy load heavy components and modals to speed up initial page render and route transitions
const EmployeeDrawer = dynamic(() => import('@/components/employees/EmployeeDrawer'), { ssr: false });
const AddEmployeeModal = dynamic(() => import('@/components/employees/AddEmployeeModal').then(mod => mod.default), { ssr: false });
const SendCredentialsModal = dynamic(() => import('@/components/employees/SendCredentialsModal'), { ssr: false });
const ImportEmployeesModal = dynamic(() => import('@/components/employees/ImportEmployeesModal'), { ssr: false });

import type { AddEmployeeSubmitMeta } from '@/components/employees/AddEmployeeModal';

import { useEmployees, useCreateEmployee } from '@/hooks/api/useEmployees';
import { employeeService } from '@/services/employeeService';
import { useDebounce } from '@/hooks/useDebounce';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { useAllProfileUpdateRequests, useReviewProfileUpdateRequest } from '@/hooks/api/useProfileUpdateRequest';
import type { ProfileUpdateRequest } from '@/hooks/api/useProfileUpdateRequest';
import { ArrowRight, Check, X, Clock, AlertCircle } from 'lucide-react';
import { useConfirm } from '@/providers/ConfirmProvider';
import { cn } from '@/utils/cn';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

function resolveCreatedEmployeeId(data: unknown): string | undefined {
    if (!data || typeof data !== 'object') return undefined;
    const row = data as Record<string, unknown>;
    if (typeof row._id === 'string') return row._id;
    if (typeof row.id === 'string') return row.id;
    const nested = row.data;
    if (nested && typeof nested === 'object') {
        const d = nested as Record<string, unknown>;
        if (typeof d._id === 'string') return d._id;
        if (typeof d.id === 'string') return d.id;
    }
    const user = row.user;
    if (user && typeof user === 'object') {
        const u = user as Record<string, unknown>;
        if (typeof u._id === 'string') return u._id;
        if (typeof u.id === 'string') return u.id;
    }
    return undefined;
}

const getChangedFields = (req: ProfileUpdateRequest) => {
    const changes: { field: string; from: string; to: string }[] = [];
    const user = req.user as any;
    if (!user) return changes;

    const requested = req.requestedChanges || {};

    // Full Name
    if (requested.name && requested.name !== user.name) {
        changes.push({ field: 'Full Name', from: user.name || 'N/A', to: requested.name });
    }

    // Father's Name
    const reqPersonal = requested.profile?.personal || {};
    const userPersonal = user.profile?.personal || {};
    if (reqPersonal.fathersName && reqPersonal.fathersName !== userPersonal.fathersName) {
        changes.push({ field: "Father's Name", from: userPersonal.fathersName || 'N/A', to: reqPersonal.fathersName });
    }

    // Date of Birth
    if (reqPersonal.dob) {
        const fromDob = userPersonal.dob ? new Date(userPersonal.dob).toISOString().split('T')[0] : 'N/A';
        const toDob = new Date(reqPersonal.dob).toISOString().split('T')[0];
        if (fromDob !== toDob) {
            changes.push({ field: 'Date of Birth', from: fromDob, to: toDob });
        }
    }

    // Phone
    if (reqPersonal.phone && reqPersonal.phone !== userPersonal.phone) {
        changes.push({ field: 'Phone Number', from: userPersonal.phone || 'N/A', to: reqPersonal.phone });
    }

    // Alternate Phone
    if (reqPersonal.alternatePhone && reqPersonal.alternatePhone !== userPersonal.alternatePhone) {
        changes.push({ field: 'Alternate Phone', from: userPersonal.alternatePhone || 'N/A', to: reqPersonal.alternatePhone });
    }

    // Address fields
    const reqAddr = reqPersonal.address || {};
    const userAddr = userPersonal.address || {};
    const addrFields: { key: keyof typeof reqAddr; label: string }[] = [
        { key: 'addressLine1', label: 'Address Line 1' },
        { key: 'addressLine2', label: 'Address Line 2' },
        { key: 'city', label: 'City' },
        { key: 'state', label: 'State' },
        { key: 'country', label: 'Country' },
        { key: 'postalCode', label: 'Postal Code' },
        { key: 'landmark', label: 'Landmark' },
        { key: 'district', label: 'District' }
    ];

    addrFields.forEach(f => {
        if (reqAddr[f.key] && reqAddr[f.key] !== userAddr[f.key]) {
            changes.push({ field: f.label, from: (userAddr[f.key] as string) || 'N/A', to: reqAddr[f.key] as string });
        }
    });

    // Bank details
    const reqBank = requested.profile?.financial?.bankDetails || {};
    const userBank = user.profile?.financial?.bankDetails || {};
    const bankFields = [
        { key: 'bankName', label: 'Bank Name' },
        { key: 'accountName', label: 'Account Holder Name' },
        { key: 'accountNumber', label: 'Account Number' },
        { key: 'ifscCode', label: 'IFSC / Routing Code' },
        { key: 'branch', label: 'Branch' },
        { key: 'accountType', label: 'Account Type' },
        { key: 'cancelledCheque', label: 'Cancelled Cheque' }
    ];

    bankFields.forEach(f => {
        const valReq = reqBank[f.key as keyof typeof reqBank];
        const valUser = userBank[f.key as keyof typeof userBank];
        if (valReq !== undefined && valReq !== valUser) {
            changes.push({ field: f.label, from: (valUser as string) || 'N/A', to: valReq as string });
        }
    });

    return changes;
};

const getInitials = (name: string) => {
    if (!name) return '??';
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
};

const getAvatarGradient = (name: string) => {
    if (!name) return 'bg-gradient-to-br from-gray-400 to-gray-500 text-white';
    const gradients = [
        'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm shadow-blue-500/20',
        'bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-sm shadow-emerald-500/20',
        'bg-gradient-to-br from-purple-500 to-indigo-600 text-white shadow-sm shadow-purple-500/20',
        'bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-sm shadow-amber-500/20',
        'bg-gradient-to-br from-rose-400 to-pink-600 text-white shadow-sm shadow-rose-500/20',
        'bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-sm shadow-cyan-500/20'
    ];
    const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return gradients[hash % gradients.length];
};

export default function EmployeesPage() {
    const router = useRouter();
    const queryClient = useQueryClient();
    
    // UI State
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
    const [credentialsModalData, setCredentialsModalData] = useState<{
        name: string;
        email: string;
        password: string;
    } | null>(null);

    // Query State
    const [page, setPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState('');
    const [filters, setFilters] = useState<EmployeeFilterState>({
        department: '', role: '', status: '', joiningDate: ''
    });

    const debouncedSearchTerm = useDebounce(searchTerm, 300);

    // Data Fetching
    const { data, isLoading, isError } = useEmployees({
        page,
        limit: 10,
        searchTerm: debouncedSearchTerm,
        filters
    });

    const createEmployeeMutation = useCreateEmployee();

    // Profile update requests state & hooks
    const [activeTab, setActiveTab] = useState<'list' | 'requests'>('list');
    const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
    const [rejectionReason, setRejectionReason] = useState('');
    const { confirm } = useConfirm();

    const { data: requests = [], isLoading: isRequestsLoading } = useAllProfileUpdateRequests();
    const reviewMutation = useReviewProfileUpdateRequest();
    const pendingRequestsCount = requests.filter(r => r.status === 'Pending').length;

    const employees = data?.employees || [];
    const pagination: PaginationState = data?.pagination || {
        currentPage: page, totalPages: 1, totalEntries: 0, entriesPerPage: 10
    };

    const handleFilterChange = (key: keyof EmployeeFilterState, value: string) => {
        setFilters(prev => ({ ...prev, [key]: value }));
        setPage(1); 
    };

    const handleRowClick = (employee: Employee) => {
        setSelectedEmployee(employee);
        setIsDrawerOpen(true);
    };

    const handleAddEmployee = async (
        payload: Record<string, unknown>,
        meta: AddEmployeeSubmitMeta
    ) => {
        try {
            const created = await createEmployeeMutation.mutateAsync(payload);
            const newId = resolveCreatedEmployeeId(created);
            if (meta.profilePhoto && newId) {
                try {
                    const fd = new FormData();
                    fd.append('photo', meta.profilePhoto);
                    await employeeService.uploadPhoto(newId, fd);
                    toast.success('Employee created and profile photo uploaded successfully!');
                } catch (uploadErr) {
                    console.error('Profile photo upload failed:', uploadErr);
                    toast.warning(
                        'Employee was created, but the profile photo could not be uploaded. You can add documents from their profile page.'
                    );
                }
            } else {
                toast.success('Employee created successfully!');
            }

            // Save details to trigger the Send Credentials modal
            const createdName = payload.name as string;
            const createdEmail = payload.email as string;
            const createdPassword = payload.password as string;

            setCredentialsModalData({
                name: createdName,
                email: createdEmail,
                password: createdPassword
            });

            setIsModalOpen(false);
        } catch (error: any) {
            console.error('Failed to add employee:', error);
            
            const responseData = error.response?.data;
            let serverMsg = 'An error occurred while creating the employee.';
            
            if (responseData) {
                if (responseData.message) {
                    serverMsg = responseData.message;
                } else if (responseData.error) {
                    serverMsg = responseData.error;
                } else if (responseData.msg) {
                    serverMsg = responseData.msg;
                } else if (Array.isArray(responseData.errors) && responseData.errors.length > 0) {
                    serverMsg = responseData.errors.map((e: any) => e.msg || e.message || JSON.stringify(e)).join(', ');
                } else if (typeof responseData === 'string' && responseData.trim() !== '') {
                    serverMsg = responseData;
                }
            } else if (error.message) {
                serverMsg = error.message;
            }

            console.error('❌ Server error details:', responseData ? JSON.stringify(responseData, null, 2) : error.response || error);
            toast.error(serverMsg);
        }
    };

    const handleExport = async () => {
        if (employees.length === 0) return toast.info("No data to export");
        
        const exportToastId = toast.loading("Preparing CSV export...");
        try {
            // Fetch all employees matching current filters and search (using high limit to retrieve all matching)
            const allData = await employeeService.getAll(1, 10000, debouncedSearchTerm, filters);
            const exportEmployees = allData?.employees || [];
            
            if (exportEmployees.length === 0) {
                toast.dismiss(exportToastId);
                return toast.info("No data to export");
            }

            const formatDate = (dateStr: string) => {
                if (!dateStr || dateStr === 'N/A') return 'N/A';
                const d = new Date(dateStr);
                if (isNaN(d.getTime())) return dateStr;
                const year = d.getFullYear();
                const month = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                return `${year}-${month}-${day}`;
            };
            
            const headers = ["ID", "Name", "Department", "Role", "Email", "Phone", "Joining Date", "Status"];
            const csvRows = [
                headers.join(","),
                ...exportEmployees.map(e => {
                    const row = [
                        e.empId || 'N/A',
                        e.name || '',
                        e.department || '',
                        e.role || '',
                        e.email || '',
                        e.phone || '',
                        formatDate(e.joiningDate),
                        e.status || ''
                    ];
                    return row.map(cell => {
                        const stringVal = cell === undefined || cell === null ? "" : String(cell);
                        if (stringVal.includes(",") || stringVal.includes('"') || stringVal.includes("\n")) {
                            return `"${stringVal.replace(/"/g, '""')}"`;
                        }
                        return stringVal;
                    }).join(",");
                })
            ];
            
            const csvContent = csvRows.join("\n");
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = `Employees_Export_${new Date().toLocaleDateString()}.csv`;
            link.click();
            toast.success('Employee list exported successfully!', { id: exportToastId });
        } catch (error) {
            console.error('Failed to export employee data:', error);
            toast.error('Failed to export employee data', { id: exportToastId });
        }
    };

    return (
        /* Premium Layout Wrapper: Handles deep dark mode backgrounds and smooth transitions */
        <div className="min-h-[calc(100vh-4rem)] bg-gray-50/50 dark:bg-[#0a0a0a] text-gray-900 dark:text-gray-100 p-6 lg:p-8 transition-colors duration-300">
            <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <EmployeeHeader 
                    searchTerm={searchTerm}
                    onSearchChange={(value) => {
                        setSearchTerm(value);
                        setPage(1);
                    }}
                    onAddClick={() => {
                        console.log("🟢 Add Employee Button Clicked!");
                        if (data?.limitReached) {
                            toast.error(`Employee limit reached! You have used all ${data.totalCapacity} available seats. Please upgrade your subscription or add more slots to add new employees.`);
                            return;
                        }
                        setIsModalOpen(true);
                    }} 
                    onExportClick={handleExport} 
                    onImportClick={() => setIsImportModalOpen(true)}
                />

                {/* Tabs Switcher */}
                <div className="flex border-b border-gray-200 dark:border-gray-800 transition-colors">
                    <button
                        onClick={() => setActiveTab('list')}
                        className={cn(
                            "px-6 py-3 text-sm font-bold border-b-2 transition-all",
                            activeTab === 'list' 
                                ? "border-blue-600 dark:border-blue-500 text-blue-600 dark:text-blue-400" 
                                : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                        )}
                    >
                        Employee Directory
                    </button>
                    <button
                        onClick={() => setActiveTab('requests')}
                        className={cn(
                            "px-6 py-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2",
                            activeTab === 'requests' 
                                ? "border-blue-600 dark:border-blue-500 text-blue-600 dark:text-blue-400" 
                                : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                        )}
                    >
                        Profile Update Requests
                        {pendingRequestsCount > 0 && (
                            <span className="bg-amber-500 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">
                                {pendingRequestsCount}
                            </span>
                        )}
                    </button>
                </div>
                
                {activeTab === 'list' ? (
                    <>
                        <EmployeeFilters 
                            filters={filters}
                            onFilterChange={handleFilterChange}
                        />  
                        
                        {isError ? (
                            <div className="flex h-[30vh] items-center justify-center">
                                <div className="p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400">
                                    Failed to load employees. Please try again later.
                                </div>
                            </div>
                        ) : (
                            /* Ensure the Table component itself has a premium card wrapper inside its own file */
                            <EmployeeTable 
                                data={employees}
                                pagination={pagination}
                                isLoading={isLoading || createEmployeeMutation.isPending}
                                onRowClick={handleRowClick} 
                                onPageChange={setPage}
                            />
                        )}
                    </>
                ) : (
                    <div className="space-y-6">
                        {isRequestsLoading ? (
                            <div className="flex h-[20vh] items-center justify-center">
                                <Clock className="w-8 h-8 animate-spin text-blue-600" />
                            </div>
                        ) : requests.length === 0 ? (
                            <Card className="border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                                <CardContent className="p-12 text-center text-gray-500 dark:text-gray-400 font-bold">
                                    No profile update requests found.
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="grid grid-cols-1 gap-6">
                                {requests.map((request) => {
                                    const user = request.user as any;
                                    if (!user) return null;
                                    const changes = getChangedFields(request);
                                    
                                    return (
                                        <Card key={request._id} className="border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden shadow-sm hover:shadow-md transition-all duration-300">
                                            <CardContent className="p-6">
                                                <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
                                                    
                                                    {/* User Info */}
                                                    <div className="flex items-center gap-4">
                                                        <div className={cn(
                                                            "w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold shrink-0 shadow-inner text-white",
                                                            getAvatarGradient(user.name)
                                                        )}>
                                                            {getInitials(user.name)}
                                                        </div>
                                                        <div>
                                                            <h4 className="text-base font-bold text-gray-900 dark:text-gray-100">{user.name}</h4>
                                                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                                                                {user.role?.toUpperCase()} · {user.email}
                                                            </p>
                                                            <p className="text-[10px] text-gray-400 font-semibold mt-1">
                                                                Requested On: {new Date(request.createdAt).toLocaleString()}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    
                                                    {/* Status Badge & Actions */}
                                                    <div className="flex items-center gap-3 self-end md:self-auto">
                                                        {request.status === 'Pending' ? (
                                                            <>
                                                                <Button
                                                                    variant="outline"
                                                                    className="border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-500/10 text-red-600 dark:text-red-400 font-bold gap-1.5"
                                                                    disabled={reviewMutation.isPending}
                                                                    onClick={() => setRejectingRequestId(request._id)}
                                                                >
                                                                    <X size={15} />
                                                                    Reject
                                                                </Button>
                                                                <Button
                                                                    variant="primary"
                                                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5"
                                                                    disabled={reviewMutation.isPending}
                                                                    onClick={async () => {
                                                                        const confirmed = await confirm(`Are you sure you want to approve profile changes for ${user.name}?`, "Approve Profile Update");
                                                                        if (confirmed) {
                                                                            try {
                                                                                await reviewMutation.mutateAsync({
                                                                                    id: request._id,
                                                                                    status: 'Approved'
                                                                                });
                                                                                toast.success('Request approved successfully!');
                                                                            } catch (err) {
                                                                                toast.error('Failed to approve request.');
                                                                            }
                                                                        }
                                                                    }}
                                                                >
                                                                    <Check size={15} />
                                                                    Approve
                                                                </Button>
                                                            </>
                                                        ) : (
                                                            <div className="flex flex-col items-end gap-1">
                                                                <Badge
                                                                    variant={request.status === 'Approved' ? 'success' : 'error'}
                                                                    className="font-bold scale-100"
                                                                >
                                                                    {request.status}
                                                                </Badge>
                                                                {request.rejectionReason && (
                                                                    <p className="text-xs text-red-500 font-semibold mt-1 max-w-xs text-right">
                                                                        Reason: {request.rejectionReason}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                                
                                                {/* Changes List */}
                                                <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-800">
                                                    <h5 className="text-xs font-extrabold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-3">Proposed Changes</h5>
                                                    <div className="bg-gray-50/50 dark:bg-gray-950/50 rounded-xl border border-gray-100 dark:border-gray-800 p-4 divide-y divide-gray-100 dark:divide-gray-800">
                                                        {changes.map((change, i) => (
                                                            <div key={i} className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 text-xs py-2.5 first:pt-0 last:pb-0">
                                                                <span className="font-extrabold text-gray-500 dark:text-gray-400 uppercase tracking-wide flex items-center">{change.field}</span>
                                                                <span className="text-gray-600 dark:text-gray-400 line-through truncate flex items-center">
                                                                    {typeof change.from === 'string' && (change.from.startsWith('/') || change.from.startsWith('http')) ? (
                                                                        <a href={change.from.startsWith('http') ? change.from : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api'}`.replace(/\/api$/, '') + change.from} target="_blank" rel="noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline">View Document</a>
                                                                    ) : change.from}
                                                                </span>
                                                                <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1.5 min-w-0">
                                                                    <ArrowRight size={14} className="shrink-0 text-emerald-500" />
                                                                    <span className="truncate">
                                                                        {typeof change.to === 'string' && (change.to.startsWith('/') || change.to.startsWith('http')) ? (
                                                                            <a href={change.to.startsWith('http') ? change.to : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api'}`.replace(/\/api$/, '') + change.to} target="_blank" rel="noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline">View Document</a>
                                                                        ) : change.to}
                                                                    </span>
                                                                </span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                                
                                            </CardContent>
                                        </Card>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
                
                <EmployeeDrawer
                    isOpen={isDrawerOpen}
                    onClose={() => setIsDrawerOpen(false)}
                    employee={selectedEmployee}
                    onViewProfile={() => selectedEmployee && router.push(`/employees/${selectedEmployee.id}`)}
                />
                
                <AddEmployeeModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    onSubmit={handleAddEmployee}
                    isSubmitting={createEmployeeMutation.isPending}
                />

                {credentialsModalData && (
                    <SendCredentialsModal
                        isOpen={!!credentialsModalData}
                        onClose={() => setCredentialsModalData(null)}
                        employeeName={credentialsModalData.name}
                        employeeEmail={credentialsModalData.email}
                        password={credentialsModalData.password}
                    />
                )}

                <ImportEmployeesModal
                    isOpen={isImportModalOpen}
                    onClose={() => setIsImportModalOpen(false)}
                    onImportSuccess={() => queryClient.invalidateQueries({ queryKey: ['employees'] })}
                />

                {/* Reject Reason Dialog */}
                {rejectingRequestId && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
                        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-md p-6 shadow-2xl flex flex-col gap-4">
                            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">Reject Profile Update</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400">Please provide a reason for rejecting this change request.</p>
                            <textarea
                                value={rejectionReason}
                                onChange={(e) => setRejectionReason(e.target.value)}
                                placeholder="e.g. Phone number verification failed."
                                className="w-full h-24 p-3 border border-gray-200 dark:border-gray-800 rounded-lg text-sm text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-950 focus:ring-2 focus:ring-red-500/20 focus:border-red-600 outline-none transition-all resize-none"
                            />
                            <div className="flex justify-end gap-3 pt-2">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => {
                                        setRejectingRequestId(null);
                                        setRejectionReason('');
                                    }}
                                    className="font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    variant="primary"
                                    className="bg-red-600 hover:bg-red-700 text-white font-bold"
                                    disabled={reviewMutation.isPending}
                                    onClick={async () => {
                                        try {
                                            await reviewMutation.mutateAsync({
                                                id: rejectingRequestId,
                                                status: 'Rejected',
                                                rejectionReason: rejectionReason.trim()
                                            });
                                            toast.success('Request rejected successfully.');
                                            setRejectingRequestId(null);
                                            setRejectionReason('');
                                        } catch (err) {
                                            toast.error('Failed to reject request.');
                                        }
                                    }}
                                >
                                    {reviewMutation.isPending ? 'Rejecting...' : 'Reject Request'}
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}