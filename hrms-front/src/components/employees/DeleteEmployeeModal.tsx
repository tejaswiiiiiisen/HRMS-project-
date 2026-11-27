// src/components/employees/DeleteEmployeeModal.tsx
'use client';

import React from 'react';
import { Trash2, AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface DeleteEmployeeModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    employeeName?: string;
    isDeleting?: boolean;
}

export default function DeleteEmployeeModal({
    isOpen,
    onClose,
    onConfirm,
    employeeName,
    isDeleting = false,
}: DeleteEmployeeModalProps) {
    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Delete Employee">
            <div className="flex flex-col items-center text-center">
                {/* Warning Icon */}
                <div className="w-16 h-16 rounded-full flex items-center justify-center bg-red-100 dark:bg-red-500/10 mb-5">
                    <Trash2 className="w-8 h-8 text-red-600 dark:text-red-400" />
                </div>

                {/* Heading */}
                <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-2">
                    Are you sure?
                </h3>

                {/* Description */}
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-5 leading-relaxed">
                    You are about to delete
                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {' '}{employeeName || 'this employee'}{' '}
                    </span>
                    from the system. This action cannot be undone.
                </p>

                {/* Consequence banner */}
                <div className="w-full flex items-start gap-3 p-3 mb-6 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-left">
                    <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
                        All records related to this employee — including profile, documents, and history — will be permanently removed.
                    </p>
                </div>

                {/* Actions */}
                <div className="w-full flex gap-3">
                    <Button
                        variant="outline"
                        onClick={onClose}
                        disabled={isDeleting}
                        className="flex-1"
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="danger"
                        onClick={onConfirm}
                        disabled={isDeleting}
                        className="flex-1"
                    >
                        {isDeleting ? 'Deleting...' : 'Delete Employee'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
