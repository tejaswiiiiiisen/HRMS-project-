'use client';

import React, { useState } from 'react';
import { AlertTriangle, Calendar, Clock, Send, Loader2, X, CheckCircle2, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

interface ResignationDialogProps {
    open: boolean;
    onClose: () => void;
    onSubmit: (reason: string) => void;
    isLoading?: boolean;
}

export default function ResignationDialog({ open, onClose, onSubmit, isLoading = false }: ResignationDialogProps) {
    const [reason, setReason] = useState('');
    const [step, setStep] = useState<'info' | 'form'>('info');

    if (!open) return null;

    const lastWorkingDate = new Date();
    lastWorkingDate.setDate(lastWorkingDate.getDate() + 30);
    const formattedLWD = lastWorkingDate.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });

    const handleSubmit = () => {
        if (!reason.trim()) return;
        onSubmit(reason.trim());
    };

    const handleClose = () => {
        setReason('');
        setStep('info');
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                onClick={!isLoading ? handleClose : undefined}
            />

            {/* Dialog */}
            <div className="relative bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xl w-full max-w-lg animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-6 pt-6 pb-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-500/10">
                            <AlertTriangle className="w-5 h-5 text-red-500 dark:text-red-400" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                                {step === 'info' ? 'Resignation Process' : 'Submit Resignation'}
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                {step === 'info' ? 'Please review the process before proceeding' : 'This action cannot be undone'}
                            </p>
                        </div>
                    </div>
                    {!isLoading && (
                        <button
                            onClick={handleClose}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>

                {/* Body */}
                <div className="px-6 pb-6">
                    {step === 'info' ? (
                        /* Step 1: Information about the resignation process */
                        <div className="space-y-4">
                            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/5 border border-amber-200 dark:border-amber-500/20">
                                <p className="text-sm font-semibold text-amber-800 dark:text-amber-300 mb-3 flex items-center gap-2">
                                    <Info size={15} />
                                    What happens when you resign?
                                </p>
                                <ul className="space-y-3">
                                    {[
                                        {
                                            icon: Send,
                                            title: 'Request Submitted',
                                            desc: 'Your resignation will be sent to HR/Admin for review.',
                                            color: 'text-blue-500 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10'
                                        },
                                        {
                                            icon: Clock,
                                            title: '30-Day Notice Period',
                                            desc: 'A mandatory 30-day notice period begins from today.',
                                            color: 'text-orange-500 dark:text-orange-400 bg-orange-50 dark:bg-orange-500/10'
                                        },
                                        {
                                            icon: Calendar,
                                            title: `Last Working Date: ${formattedLWD}`,
                                            desc: 'You will remain active until this date, pending approval.',
                                            color: 'text-purple-500 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10'
                                        },
                                        {
                                            icon: CheckCircle2,
                                            title: 'HR/Admin Review',
                                            desc: 'Management will review and approve or discuss your request.',
                                            color: 'text-emerald-500 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10'
                                        }
                                    ].map((item, idx) => (
                                        <li key={idx} className="flex items-start gap-3">
                                            <div className={cn("p-1.5 rounded-lg shrink-0 mt-0.5", item.color)}>
                                                <item.icon size={13} />
                                            </div>
                                            <div>
                                                <p className="text-xs font-bold text-gray-800 dark:text-gray-200">{item.title}</p>
                                                <p className="text-[11px] text-gray-600 dark:text-gray-400 mt-0.5 leading-relaxed">{item.desc}</p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="flex items-center gap-3 pt-2">
                                <Button
                                    variant="outline"
                                    onClick={handleClose}
                                    className="flex-1 h-11 font-bold border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    variant="primary"
                                    onClick={() => setStep('form')}
                                    className="flex-1 h-11 font-bold bg-red-600 hover:bg-red-700 text-white shadow-sm"
                                >
                                    I Understand, Proceed
                                </Button>
                            </div>
                        </div>
                    ) : (
                        /* Step 2: Reason form */
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">
                                    Reason for Resignation <span className="text-red-500">*</span>
                                </label>
                                <textarea
                                    value={reason}
                                    onChange={(e) => setReason(e.target.value)}
                                    placeholder="Please provide your reason for resignation..."
                                    rows={5}
                                    maxLength={2000}
                                    disabled={isLoading}
                                    className={cn(
                                        "w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-600 resize-none focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500 transition-all font-medium",
                                        isLoading && "opacity-60 cursor-not-allowed"
                                    )}
                                />
                                <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1.5 text-right font-medium">
                                    {reason.length} / 2000
                                </p>
                            </div>

                            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                                <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2">
                                    <Calendar size={13} className="text-gray-400 shrink-0" />
                                    <span>
                                        Your estimated last working date will be <strong className="text-gray-700 dark:text-gray-300">{formattedLWD}</strong>
                                    </span>
                                </p>
                            </div>

                            <div className="flex items-center gap-3 pt-2">
                                <Button
                                    variant="outline"
                                    onClick={() => setStep('info')}
                                    disabled={isLoading}
                                    className="flex-1 h-11 font-bold border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400"
                                >
                                    Back
                                </Button>
                                <Button
                                    onClick={handleSubmit}
                                    disabled={!reason.trim() || isLoading}
                                    className="flex-1 h-11 font-bold bg-red-600 hover:bg-red-700 text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed gap-2"
                                >
                                    {isLoading ? (
                                        <>
                                            <Loader2 size={16} className="animate-spin" />
                                            Submitting...
                                        </>
                                    ) : (
                                        <>
                                            <Send size={15} />
                                            Submit Resignation
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
