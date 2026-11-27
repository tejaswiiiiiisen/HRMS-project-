'use client';

import React, { useState, useRef, useEffect } from 'react';
import { UploadCloud, Save, Building2, Trash2, Lock, Palette, Calendar, Globe, DollarSign, Clock, AlertCircle, ShieldAlert, X, Check, Edit2, Plus } from 'lucide-react';
import { cn } from '@/utils/cn';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAppSelector } from '@/store/hooks';
import { Modal } from '@/components/ui/Modal';

export interface CompanySettings {
    companyName: string;
    companyLogoUrl: string;
    timezone: string;
    currency: string;
    brandColor: string;
    dateFormat: string;
    lastCompanyUpdate?: string | null;
    roles?: string[];
    departments?: string[];
    address?: string;
    country?: string;
    state?: string;
    district?: string;
    city?: string;
    zipCode?: string;
    leave?: {
        defaultAnnualLeaveQuota: number;
    };
    isActive?: boolean;
}

interface GeneralSettingsProps {
    initialData?: CompanySettings | null;
    onSave?: (data: FormData) => void;
    onDeactivateToggle?: (isActive: boolean) => void;
}

const defaultSettings: CompanySettings = {
    companyName: '',
    companyLogoUrl: '',
    timezone: 'UTC',
    currency: 'USD',
    brandColor: '#3B82F6',
    dateFormat: 'MM/DD/YYYY',
    lastCompanyUpdate: null,
};

const popularColors = [
    { name: 'Corporate Blue', hex: '#3B82F6' },
    { name: 'Emerald Green', hex: '#10B981' },
    { name: 'Indigo Elegance', hex: '#6366F1' },
    { name: 'Crimson Red', hex: '#EF4444' },
    { name: 'Deep Purple', hex: '#8B5CF6' },
    { name: 'Amber Gold', hex: '#F59E0B' },
];

export default function GeneralSettings({
    initialData,
    onSave,
    onDeactivateToggle
}: GeneralSettingsProps) {
    const [name, setName] = useState('');
    const [timezone, setTimezone] = useState('UTC');
    const [currency, setCurrency] = useState('USD');
    const [brandColor, setBrandColor] = useState('#3B82F6');
    const [dateFormat, setDateFormat] = useState('MM/DD/YYYY');
    const [lastCompanyUpdate, setLastCompanyUpdate] = useState<string | null>(null);
    const [roles, setRoles] = useState<string[]>([]);
    const [departments, setDepartments] = useState<string[]>([]);
    const [editingRoleIndex, setEditingRoleIndex] = useState<number | null>(null);
    const [editingRoleValue, setEditingRoleValue] = useState('');
    const [editingDeptIndex, setEditingDeptIndex] = useState<number | null>(null);
    const [editingDeptValue, setEditingDeptValue] = useState('');
    const [newRoleValue, setNewRoleValue] = useState('');
    const [newDeptValue, setNewDeptValue] = useState('');
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [confirmOrgName, setConfirmOrgName] = useState('');
    const [modalAction, setModalAction] = useState<'deactivate' | 'reactivate'>('deactivate');

    const [companyAddress, setCompanyAddress] = useState('');
    const [country, setCountry] = useState('');
    const [state, setState] = useState('');
    const [district, setDistrict] = useState('');
    const [city, setCity] = useState('');
    const [zipCode, setZipCode] = useState('');
    const [defaultAnnualLeaveQuota, setDefaultAnnualLeaveQuota] = useState(21);

    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [logoPreview, setLogoPreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const { user } = useAppSelector((state) => state.auth);
    const userRole = user?.role?.toLowerCase() || '';
    const isUserAdmin = userRole === 'admin' || userRole === 'superadmin';

    // Cooldown state
    const [cooldownDaysLeft, setCooldownDaysLeft] = useState(0);
    const [isBrandingLocked, setIsBrandingLocked] = useState(false);

    useEffect(() => {
        if (initialData) {
            setName(initialData.companyName || '');
            setTimezone(initialData.timezone || 'UTC');
            setCurrency(initialData.currency || 'USD');
            setBrandColor(initialData.brandColor || '#3B82F6');
            setDateFormat(initialData.dateFormat || 'MM/DD/YYYY');
            setLastCompanyUpdate(initialData.lastCompanyUpdate || null);
            setRoles(initialData.roles || ['employee', 'manager', 'hr', 'admin']);
            setDepartments(initialData.departments || ['HR', 'Engineering', 'Marketing', 'Sales', 'Finance']);
            setCompanyAddress(initialData.address || '');
            setCountry(initialData.country || '');
            setState(initialData.state || '');
            setDistrict(initialData.district || '');
            setCity(initialData.city || '');
            setZipCode(initialData.zipCode || '');
            setDefaultAnnualLeaveQuota(initialData.leave?.defaultAnnualLeaveQuota || 21);
            setLogoFile(null);

            if (initialData.companyLogoUrl) {
                let fullUrl = initialData.companyLogoUrl;
                if (!initialData.companyLogoUrl.startsWith('http') && !initialData.companyLogoUrl.startsWith('/') && !initialData.companyLogoUrl.startsWith('data:')) {
                    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
                    const baseHost = apiUrl.replace(/\/api\/?$/, '');
                    const cleanUrl = initialData.companyLogoUrl.startsWith('/') ? initialData.companyLogoUrl : `/${initialData.companyLogoUrl}`;
                    fullUrl = `${baseHost}${cleanUrl}`;
                }
                setLogoPreview(fullUrl);
            } else {
                setLogoPreview(null);
            }

            // Check if updates are locked (30 days lock)

            setIsBrandingLocked(false);
            setCooldownDaysLeft(0);

        }
    }, [initialData]);

    const handleAddRole = () => {
        if (!newRoleValue.trim()) return;
        const normalized = newRoleValue.trim().toLowerCase();
        if (roles.includes(normalized)) {
            toast.error('Role already exists');
            return;
        }
        setRoles([...roles, normalized]);
        setNewRoleValue('');
    };

    const handleDeleteRole = (indexToDelete: number) => {
        if (roles.length <= 1) {
            toast.error('At least one role is required');
            return;
        }
        setRoles(roles.filter((_, idx) => idx !== indexToDelete));
    };

    const handleStartEditRole = (index: number, val: string) => {
        setEditingRoleIndex(index);
        setEditingRoleValue(val);
    };

    const handleSaveEditRole = (index: number) => {
        if (!editingRoleValue.trim()) return;
        const normalized = editingRoleValue.trim().toLowerCase();
        if (roles.some((r, idx) => r === normalized && idx !== index)) {
            toast.error('Role already exists');
            return;
        }
        const updated = [...roles];
        updated[index] = normalized;
        setRoles(updated);
        setEditingRoleIndex(null);
        setEditingRoleValue('');
    };

    const handleAddDept = () => {
        if (!newDeptValue.trim()) return;
        const normalized = newDeptValue.trim();
        if (departments.some(d => d.toLowerCase() === normalized.toLowerCase())) {
            toast.error('Department already exists');
            return;
        }
        setDepartments([...departments, normalized]);
        setNewDeptValue('');
    };

    const handleDeleteDept = (indexToDelete: number) => {
        if (departments.length <= 1) {
            toast.error('At least one department is required');
            return;
        }
        setDepartments(departments.filter((_, idx) => idx !== indexToDelete));
    };

    const handleStartEditDept = (index: number, val: string) => {
        setEditingDeptIndex(index);
        setEditingDeptValue(val);
    };

    const handleSaveEditDept = (index: number) => {
        if (!editingDeptValue.trim()) return;
        const normalized = editingDeptValue.trim();
        if (departments.some((d, idx) => d.toLowerCase() === normalized.toLowerCase() && idx !== index)) {
            toast.error('Department already exists');
            return;
        }
        const updated = [...departments];
        updated[index] = normalized;
        setDepartments(updated);
        setEditingDeptIndex(null);
        setEditingDeptValue('');
    };
    const handleLogoButtonClick = () => {
        if (!isUserAdmin || isBrandingLocked) return;
        fileInputRef.current?.click();
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!isUserAdmin || isBrandingLocked) return;
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setLogoFile(file);
            setLogoPreview(URL.createObjectURL(file));
        }
    };

    const handleRemoveLogo = () => {
        if (!isUserAdmin || isBrandingLocked) return;
        setLogoFile(null);
        setLogoPreview(null);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!isUserAdmin) return;

        const formData = new FormData();
        formData.append('companyName', name);
        formData.append('timezone', timezone);
        formData.append('currency', currency);
        formData.append('brandColor', brandColor);
        formData.append('dateFormat', dateFormat);
        formData.append('roles', JSON.stringify(roles));
        formData.append('departments', JSON.stringify(departments));
        formData.append('address', companyAddress);
        formData.append('country', country);
        formData.append('state', state);
        formData.append('district', district);
        formData.append('city', city);
        formData.append('zipCode', zipCode);
        formData.append('leave', JSON.stringify({ defaultAnnualLeaveQuota }));

        if (logoFile) {
            formData.append('logo', logoFile);
        } else if (logoPreview === null) {
            // Logo removed
            formData.append('removeLogo', 'true');
        }

        onSave?.(formData);
    };

    const canEditGeneral = isUserAdmin;
    const canEditBranding = isUserAdmin && !isBrandingLocked;

    return (
        <div className="animate-in fade-in duration-300 max-w-4xl">

            <div className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 tracking-tight transition-colors">Company Workspace Settings</h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 transition-colors">
                        Configure regional localization, currency properties, and company brand visual identity.
                    </p>
                </div>
                {!canEditGeneral ? (
                    <span className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded-md text-xs font-semibold uppercase tracking-wider transition-colors">
                        <Lock size={14} /> Read Only
                    </span>
                ) : null}
            </div>

            <form onSubmit={handleSubmit} className="space-y-8">

                {/* Logo & Brand Color Section */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Logo Segment */}
                    <section className="flex flex-col sm:flex-row items-center gap-6 p-6 bg-gray-50/50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-800 rounded-2xl transition-colors">
                        <div className="relative group shrink-0">
                            {logoPreview ? (
                                <img
                                    src={logoPreview}
                                    alt="Company Logo"
                                    className={cn(
                                        "w-24 h-24 rounded-2xl object-cover border border-gray-200 dark:border-gray-700 shadow-sm transition-opacity",
                                        !canEditBranding && "opacity-80"
                                    )}
                                />
                            ) : (
                                <div className="w-24 h-24 bg-white dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-2xl flex items-center justify-center text-3xl font-black text-primary shadow-sm transition-colors">
                                    {name ? name.charAt(0).toUpperCase() : <Building2 size={36} className="text-gray-400 dark:text-gray-600" />}
                                </div>
                            )}
                            <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handleFileChange}
                                className="hidden"
                                accept="image/*"
                                disabled={!canEditBranding}
                            />
                        </div>

                        <div className="space-y-2 text-center sm:text-left">
                            <h3 className="font-bold text-gray-900 dark:text-gray-100">Company Logo</h3>
                            {canEditBranding ? (
                                <div className="space-y-2">
                                    <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={handleLogoButtonClick}
                                            className="gap-2 bg-white dark:bg-gray-950 border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-100 transition-colors"
                                        >
                                            <UploadCloud size={16} />
                                            Upload Logo
                                        </Button>
                                        {logoPreview && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={handleRemoveLogo}
                                                className="text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 transition-colors"
                                            >
                                                <Trash2 size={16} />
                                            </Button>
                                        )}
                                    </div>
                                    <p className="text-[10px] text-gray-400 dark:text-gray-500 font-medium">
                                        PNG, JPG, SVG up to 2MB.
                                    </p>
                                </div>
                            ) : (
                                <p className="text-xs text-gray-500 dark:text-gray-400 max-w-[200px] leading-relaxed">
                                    {isBrandingLocked ? "Branding logo is locked due to cooldown timer." : "Requires administrator role to modify branding."}
                                </p>
                            )}
                        </div>
                    </section>

                    {/* Brand Color Segment */}
                    <section className="flex flex-col p-6 bg-gray-50/50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-800 rounded-2xl justify-between transition-colors">
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <Palette size={18} className="text-gray-400 dark:text-gray-500" />
                                <h3 className="font-bold text-gray-900 dark:text-gray-100">Primary Brand Color</h3>
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                Set the base theme color used across sidebar highlights, action buttons, and loading bars.
                            </p>
                        </div>

                        <div className="mt-4 flex flex-col gap-3">
                            <div className="flex flex-wrap gap-2">
                                {popularColors.map((color) => (
                                    <button
                                        key={color.hex}
                                        type="button"
                                        disabled={!canEditBranding}
                                        onClick={() => setBrandColor(color.hex)}
                                        className={cn(
                                            "w-7 h-7 rounded-lg border transition-all relative flex items-center justify-center cursor-pointer",
                                            brandColor.toLowerCase() === color.hex.toLowerCase()
                                                ? "border-gray-900 dark:border-white scale-110 shadow-sm"
                                                : "border-gray-200 dark:border-gray-800 hover:scale-105",
                                            !canEditBranding && "cursor-not-allowed opacity-75"
                                        )}
                                        style={{ backgroundColor: color.hex }}
                                        title={color.name}
                                    >
                                        {brandColor.toLowerCase() === color.hex.toLowerCase() && (
                                            <span className="w-1.5 h-1.5 rounded-full bg-white shadow-sm" />
                                        )}
                                    </button>
                                ))}
                            </div>

                            <div className="flex items-center gap-3">
                                <input
                                    type="color"
                                    value={brandColor}
                                    onChange={(e) => setBrandColor(e.target.value)}
                                    disabled={!canEditBranding}
                                    className={cn(
                                        "w-8 h-8 rounded-lg cursor-pointer border border-gray-200 dark:border-gray-800 bg-transparent shrink-0",
                                        !canEditBranding && "cursor-not-allowed opacity-50"
                                    )}
                                />
                                <Input
                                    value={brandColor}
                                    onChange={(e) => setBrandColor(e.target.value)}
                                    disabled={!canEditBranding}
                                    placeholder="#2563EB"
                                    className="max-w-[120px] text-xs h-8 text-gray-900 dark:text-gray-100 disabled:bg-gray-100/50 dark:disabled:bg-gray-950/20"
                                />
                            </div>
                        </div>
                    </section>
                </div>

                {/* General Profile Configurations */}
                <Card className="border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm dark:shadow-none transition-colors duration-300">
                    <CardContent className="p-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">

                            {/* Company Name */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Company Name</label>
                                <Input
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="e.g. Acme Corp"
                                    required
                                    disabled={!canEditBranding}
                                    className="text-gray-900 dark:text-gray-100 disabled:bg-gray-50 dark:disabled:bg-gray-900/50 disabled:text-gray-500 dark:disabled:text-gray-400 transition-colors font-medium"
                                />
                            </div>

                            {/* Regional Localization (Timezone) */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Default Timezone</label>
                                <div className="relative flex items-center">
                                    <Globe className="w-4 h-4 text-gray-400 absolute left-3 z-10" />
                                    <select
                                        value={timezone}
                                        onChange={(e) => setTimezone(e.target.value)}
                                        disabled={!canEditGeneral}
                                        className={cn(
                                            "w-full h-10 pl-9 pr-4 py-2 rounded-md border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-transparent text-sm bg-white dark:bg-gray-950 font-medium text-gray-700 dark:text-gray-300 transition-all shadow-sm dark:shadow-none cursor-pointer",
                                            !canEditGeneral && "bg-gray-50 dark:bg-gray-900/50 text-gray-500 dark:text-gray-400 cursor-not-allowed opacity-90"
                                        )}
                                    >
                                        <option value="UTC">Coordinated Universal Time (UTC)</option>
                                        <option value="Asia/Kolkata">India Standard Time (IST - Asia/Kolkata)</option>
                                        <option value="America/New_York">Eastern Time (EST/EDT - America/New_York)</option>
                                        <option value="Europe/London">London Time (GMT/BST - Europe/London)</option>
                                    </select>
                                </div>
                            </div>

                            {/* Currency (Tied to Payroll) */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Default Payroll Currency</label>
                                <div className="relative flex items-center">
                                    <DollarSign className="w-4 h-4 text-gray-400 absolute left-3 z-10" />
                                    <select
                                        value={currency}
                                        onChange={(e) => setCurrency(e.target.value)}
                                        disabled={!canEditGeneral}
                                        className={cn(
                                            "w-full h-10 pl-9 pr-4 py-2 rounded-md border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-transparent text-sm bg-white dark:bg-gray-950 font-medium text-gray-700 dark:text-gray-300 transition-all shadow-sm dark:shadow-none cursor-pointer",
                                            !canEditGeneral && "bg-gray-50 dark:bg-gray-900/50 text-gray-500 dark:text-gray-400 cursor-not-allowed opacity-90"
                                        )}
                                    >
                                        <option value="USD">United States Dollar (USD - $)</option>
                                        <option value="INR">Indian Rupee (INR - ₹)</option>
                                        <option value="EUR">Euro (EUR - €)</option>
                                        <option value="GBP">British Pound (GBP - £)</option>
                                    </select>
                                </div>
                            </div>

                            {/* Date Format (Tied to Attendance) */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Default Date Format</label>
                                <div className="relative flex items-center">
                                    <Calendar className="w-4 h-4 text-gray-400 absolute left-3 z-10" />
                                    <select
                                        value={dateFormat}
                                        onChange={(e) => setDateFormat(e.target.value)}
                                        disabled={!canEditGeneral}
                                        className={cn(
                                            "w-full h-10 pl-9 pr-4 py-2 rounded-md border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-transparent text-sm bg-white dark:bg-gray-950 font-medium text-gray-700 dark:text-gray-300 transition-all shadow-sm dark:shadow-none cursor-pointer",
                                            !canEditGeneral && "bg-gray-50 dark:bg-gray-900/50 text-gray-500 dark:text-gray-400 cursor-not-allowed opacity-90"
                                        )}
                                    >
                                        <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 12/25/2026)</option>
                                        <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 25/12/2026)</option>
                                    </select>
                                </div>
                            </div>

                            {/* Leave Quota */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Default Annual Paid Leaves Quota</label>
                                <div className="relative flex items-center">
                                    <Input
                                        type="number"
                                        value={defaultAnnualLeaveQuota}
                                        onChange={(e) => setDefaultAnnualLeaveQuota(Number(e.target.value))}
                                        disabled={!canEditGeneral}
                                        min={1}
                                        max={365}
                                        className="text-gray-900 dark:text-gray-100 disabled:bg-gray-50 dark:disabled:bg-gray-900/50 disabled:text-gray-500 dark:disabled:text-gray-400 transition-colors font-medium"
                                    />
                                </div>
                            </div>

                        </div>
                    </CardContent>
                </Card>

                {/* Company Address Card */}
                <Card className="border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm dark:shadow-none transition-colors duration-300">
                    <CardContent className="p-6 space-y-6">
                        <div className="flex items-center gap-2 pb-3 border-b border-gray-100 dark:border-gray-800 transition-colors">
                            <Building2 size={18} className="text-blue-500 dark:text-blue-400 transition-colors" />
                            <h3 className="font-bold text-gray-900 dark:text-gray-100">Company Address Details</h3>
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                            {/* Company Address */}
                            <div className="space-y-1.5 md:col-span-2">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Company Address</label>
                                <Input
                                    value={companyAddress}
                                    onChange={(e) => setCompanyAddress(e.target.value)}
                                    placeholder="e.g. 123 Corporate Blvd Suite 100"
                                    disabled={!canEditGeneral}
                                    className="text-gray-900 dark:text-gray-100 disabled:bg-gray-50 dark:disabled:bg-gray-900/50 disabled:text-gray-500 dark:disabled:text-gray-400 transition-colors font-medium"
                                />
                            </div>

                            {/* Country */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Country</label>
                                <Input
                                    value={country}
                                    onChange={(e) => setCountry(e.target.value)}
                                    placeholder="e.g. United States"
                                    disabled={!canEditGeneral}
                                    className="text-gray-900 dark:text-gray-100 disabled:bg-gray-50 dark:disabled:bg-gray-900/50 disabled:text-gray-500 dark:disabled:text-gray-400 transition-colors font-medium"
                                />
                            </div>

                            {/* State */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">State</label>
                                <Input
                                    value={state}
                                    onChange={(e) => setState(e.target.value)}
                                    placeholder="e.g. California"
                                    disabled={!canEditGeneral}
                                    className="text-gray-900 dark:text-gray-100 disabled:bg-gray-50 dark:disabled:bg-gray-900/50 disabled:text-gray-500 dark:disabled:text-gray-400 transition-colors font-medium"
                                />
                            </div>

                            {/* District */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">District</label>
                                <Input
                                    value={district}
                                    onChange={(e) => setDistrict(e.target.value)}
                                    placeholder="e.g. Santa Clara"
                                    disabled={!canEditGeneral}
                                    className="text-gray-900 dark:text-gray-100 disabled:bg-gray-50 dark:disabled:bg-gray-900/50 disabled:text-gray-500 dark:disabled:text-gray-400 transition-colors font-medium"
                                />
                            </div>

                            {/* City */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">City</label>
                                <Input
                                    value={city}
                                    onChange={(e) => setCity(e.target.value)}
                                    placeholder="e.g. San Jose"
                                    disabled={!canEditGeneral}
                                    className="text-gray-900 dark:text-gray-100 disabled:bg-gray-50 dark:disabled:bg-gray-900/50 disabled:text-gray-550 dark:disabled:text-gray-400 transition-colors font-medium"
                                />
                            </div>

                            {/* Zip Code */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Zip Code</label>
                                <Input
                                    value={zipCode}
                                    onChange={(e) => setZipCode(e.target.value)}
                                    placeholder="e.g. 95131"
                                    disabled={!canEditGeneral}
                                    className="text-gray-900 dark:text-gray-100 disabled:bg-gray-50 dark:disabled:bg-gray-900/50 disabled:text-gray-550 dark:disabled:text-gray-400 transition-colors font-medium"
                                />
                            </div>
                        </div>
                    </CardContent>
                </Card>




                {/* Footer Save Action */}
                {canEditGeneral && (
                    <div className="pt-6 border-t border-gray-200 dark:border-gray-800 flex justify-end transition-colors">
                        <Button
                            type="submit"
                            variant="primary"
                            className="gap-2 px-8 shadow-md shadow-primary/20 font-semibold h-11"
                        >
                            <Save size={18} />
                            Save Configuration
                        </Button>
                    </div>
                )}
            </form>

            {/* Danger Zone: Only for Superadmin */}
            {userRole === 'superadmin' && initialData && (
                <div className="mt-12 pt-8 border-t border-red-200 dark:border-red-950 transition-colors">
                    <Card className="border-red-200 dark:border-red-950 bg-red-50/10 dark:bg-red-950/5 shadow-sm rounded-2xl overflow-hidden transition-all duration-300">
                        <CardContent className="p-6 space-y-6">
                            <div className="flex items-center gap-3 pb-3 border-b border-red-100 dark:border-red-900/30">
                                <ShieldAlert size={20} className="text-red-500 dark:text-red-400" />
                                <h3 className="font-bold text-red-600 dark:text-red-400 text-lg">Danger Zone</h3>
                            </div>
                            
                            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                                <div className="space-y-1">
                                    <p className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                        {initialData.isActive !== false ? 'Deactivate Organization Workspace' : 'Reactivate Organization Workspace'}
                                    </p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xl leading-relaxed">
                                        {initialData.isActive !== false 
                                            ? 'Deactivating this organization will immediately log out and block access for all managers, HR, and employees. Only the Superadmin will be able to log in to reactivate it.' 
                                            : 'Reactivating this organization will restore access for all employees, managers, and HR personnel to log in and use the workspace.'
                                        }
                                    </p>
                                </div>
                                
                                <Button
                                    type="button"
                                    onClick={() => {
                                        const currentStatus = initialData.isActive !== false;
                                        setModalAction(currentStatus ? 'deactivate' : 'reactivate');
                                        setConfirmOrgName('');
                                        setIsConfirmModalOpen(true);
                                    }}
                                    className={cn(
                                        "w-full md:w-auto font-bold px-6 py-2.5 h-11 shrink-0 transition-colors shadow-sm",
                                        initialData.isActive !== false
                                            ? "bg-red-600 hover:bg-red-700 text-white border-none"
                                            : "bg-emerald-600 hover:bg-emerald-700 text-white border-none"
                                    )}
                                >
                                    {initialData.isActive !== false ? (
                                        <span className="flex items-center gap-2">
                                            <X size={16} strokeWidth={2.5} />
                                            Deactivate Workspace
                                        </span>
                                    ) : (
                                        <span className="flex items-center gap-2">
                                            <Check size={16} strokeWidth={2.5} />
                                            Reactivate Workspace
                                        </span>
                                    )}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Confirmation Modal Card */}
            <Modal
                isOpen={isConfirmModalOpen}
                onClose={() => setIsConfirmModalOpen(false)}
                title={modalAction === 'deactivate' ? 'Deactivate Workspace' : 'Reactivate Workspace'}
                className="max-w-md"
            >
                <div className="space-y-5">
                    <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed font-medium">
                        {modalAction === 'deactivate' ? (
                            <>
                                This is a highly destructive action. Deactivating <strong>{name}</strong> will immediately terminate all active sessions, log out and block access for all managers, HR, and employees.
                            </>
                        ) : (
                            <>
                                You are about to reactivate <strong>{name}</strong>. This will restore access for all employees, managers, and HR personnel to log in and use the workspace.
                            </>
                        )}
                    </p>

                    {modalAction === 'deactivate' ? (
                        <div className="space-y-2">
                            <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                                Type organization name <span className="text-red-500 font-extrabold">{name}</span> to confirm:
                            </label>
                            <Input
                                type="text"
                                placeholder={name}
                                value={confirmOrgName}
                                onChange={(e) => setConfirmOrgName(e.target.value)}
                                className="w-full text-sm font-semibold"
                            />
                        </div>
                    ) : null}

                    <div className="flex gap-3 pt-4 border-t border-gray-100 dark:border-gray-800 transition-colors">
                        <Button
                            variant="outline"
                            onClick={() => setIsConfirmModalOpen(false)}
                            className="flex-1 font-bold text-xs"
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="primary"
                            disabled={modalAction === 'deactivate' && confirmOrgName.trim().toLowerCase() !== name.trim().toLowerCase()}
                            onClick={() => {
                                setIsConfirmModalOpen(false);
                                onDeactivateToggle?.(modalAction !== 'deactivate');
                            }}
                            className={cn(
                                "flex-1 font-bold text-xs",
                                modalAction === 'deactivate' 
                                    ? "bg-red-600 hover:bg-red-750 text-white border-none disabled:bg-red-200 dark:disabled:bg-red-950/20 disabled:text-gray-400" 
                                    : "bg-emerald-650 hover:bg-emerald-700 text-white border-none"
                            )}
                        >
                            Confirm {modalAction === 'deactivate' ? 'Deactivate' : 'Reactivate'}
                        </Button>
                    </div>
                </div>
            </Modal>

        </div>
    );
}