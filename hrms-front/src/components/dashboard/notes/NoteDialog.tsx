'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Pin, AlertCircle } from 'lucide-react';
import { NOTE_TEMPLATES, PRIORITY_COLORS } from './types';
import type { Note } from './types';

interface NoteDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** If provided, dialog is in "Edit" mode */
    editNote?: Note | null;
    onSave: (data: {
        title: string;
        description: string;
        priority: 'high' | 'medium' | 'low' | null;
        pinned: boolean;
    }) => void;
    isLoading?: boolean;
}

const MAX_TITLE = 80;
const MAX_DESC = 500;

export function NoteDialog({
    open,
    onOpenChange,
    editNote,
    onSave,
    isLoading = false,
}: NoteDialogProps) {
    const isEditing = !!editNote;

    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [priority, setPriority] = useState<'high' | 'medium' | 'low' | null>(null);
    const [pinned, setPinned] = useState(false);
    const [error, setError] = useState('');
    const [selectedTemplate, setSelectedTemplate] = useState('blank');

    // Reset form when dialog opens/closes or editNote changes
    useEffect(() => {
        if (open) {
            if (editNote) {
                setTitle(editNote.title);
                setDescription(editNote.description);
                setPriority(editNote.priority);
                setPinned(editNote.pinned);
                setSelectedTemplate('blank');
            } else {
                setTitle('');
                setDescription('');
                setPriority(null);
                setPinned(false);
                setSelectedTemplate('blank');
            }
            setError('');
        }
    }, [open, editNote]);

    const handleTemplateSelect = useCallback((templateId: string) => {
        setSelectedTemplate(templateId);
        const tpl = NOTE_TEMPLATES.find((t) => t.id === templateId);
        if (tpl && !isEditing) {
            // Only update placeholders — don't overwrite user's existing text
            if (!title) setTitle('');
            if (!description) setDescription('');
        }
    }, [title, description, isEditing]);

    const currentTemplate = NOTE_TEMPLATES.find((t) => t.id === selectedTemplate) || NOTE_TEMPLATES[0];

    const handleSubmit = () => {
        if (!title.trim()) {
            setError('Title is required.');
            return;
        }
        setError('');
        onSave({
            title: title.trim(),
            description: description.trim(),
            priority,
            pinned,
        });
    };

    const priorities = [
        { value: null, label: 'None' },
        { value: 'low' as const, label: 'Low', emoji: '🟢' },
        { value: 'medium' as const, label: 'Medium', emoji: '🟡' },
        { value: 'high' as const, label: 'High', emoji: '🔴' },
    ];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[520px] p-0 gap-0 overflow-hidden bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800">
                {/* Header */}
                <DialogHeader className="px-6 pt-6 pb-4 border-b border-gray-100 dark:border-gray-800">
                    <DialogTitle className="text-lg font-bold text-gray-900 dark:text-gray-100">
                        {isEditing ? 'Edit Note' : 'Create Note'}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-gray-500 dark:text-gray-400">
                        {isEditing
                            ? 'Modify your note details below.'
                            : 'Quickly create a note to keep track of your reminders.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="px-6 py-5 space-y-5 max-h-[60vh] overflow-y-auto">
                    {/* Quick Start Templates (only for create) */}
                    {!isEditing && (
                        <div>
                            <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2 block">
                                Quick Start
                            </label>
                            <div className="flex gap-2">
                                {NOTE_TEMPLATES.map((tpl) => (
                                    <button
                                        key={tpl.id}
                                        onClick={() => handleTemplateSelect(tpl.id)}
                                        className={`
                                            flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200
                                            border
                                            ${selectedTemplate === tpl.id
                                                ? 'bg-primary/10 border-primary/30 text-primary dark:text-primary'
                                                : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                                            }
                                        `}
                                    >
                                        <span>{tpl.icon}</span>
                                        {tpl.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Title */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="text-sm font-bold text-gray-700 dark:text-gray-300">
                                Title <span className="text-red-500">*</span>
                            </label>
                            <span className={`text-[10px] font-medium ${title.length > MAX_TITLE * 0.9 ? 'text-red-500' : 'text-gray-400'}`}>
                                {title.length} / {MAX_TITLE}
                            </span>
                        </div>
                        <Input
                            value={title}
                            onChange={(e) => {
                                if (e.target.value.length <= MAX_TITLE) {
                                    setTitle(e.target.value);
                                    setError('');
                                }
                            }}
                            placeholder={currentTemplate.titlePlaceholder}
                            className={`text-gray-900 dark:text-gray-100 ${error ? 'border-red-500 ring-2 ring-red-500/20' : ''}`}
                            autoFocus
                        />
                    </div>

                    {/* Description */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="text-sm font-bold text-gray-700 dark:text-gray-300">
                                Description
                            </label>
                            <span className={`text-[10px] font-medium ${description.length > MAX_DESC * 0.9 ? 'text-red-500' : 'text-gray-400'}`}>
                                {description.length} / {MAX_DESC}
                            </span>
                        </div>
                        <textarea
                            value={description}
                            onChange={(e) => {
                                if (e.target.value.length <= MAX_DESC) {
                                    setDescription(e.target.value);
                                }
                            }}
                            placeholder={currentTemplate.descriptionPlaceholder}
                            rows={3}
                            className="w-full px-3 py-2 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none transition-colors"
                        />
                    </div>

                    {/* Priority */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-bold text-gray-700 dark:text-gray-300">
                            Priority
                        </label>
                        <div className="flex gap-2">
                            {priorities.map((p) => {
                                const isSelected = priority === p.value;
                                return (
                                    <button
                                        key={p.label}
                                        onClick={() => setPriority(p.value)}
                                        className={`
                                            flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-200 border
                                            ${isSelected
                                                ? p.value
                                                    ? `${PRIORITY_COLORS[p.value].bg} ${PRIORITY_COLORS[p.value].border} ring-2 ring-primary/20`
                                                    : 'bg-gray-100 dark:bg-gray-800 border-gray-400 dark:border-gray-600 ring-2 ring-primary/20'
                                                : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                                            }
                                        `}
                                    >
                                        {p.emoji && <span>{p.emoji}</span>}
                                        {p.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Pin Toggle */}
                    <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                        <div className="flex items-center gap-2">
                            <Pin size={14} className={pinned ? 'text-primary fill-primary' : 'text-gray-400'} />
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                {pinned ? 'Pinned' : 'Pin this note'}
                            </span>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={pinned}
                            onClick={() => setPinned(!pinned)}
                            style={{ width: 44, height: 24, padding: 2 }}
                            className={`
                                relative inline-flex items-center shrink-0 rounded-full transition-colors duration-200 cursor-pointer
                                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50
                                ${pinned ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-600'}
                            `}
                        >
                            <span
                                style={{ width: 20, height: 20 }}
                                className={`
                                    inline-block rounded-full bg-white shadow-md transition-transform duration-200 pointer-events-none
                                    ${pinned ? 'translate-x-5' : 'translate-x-0'}
                                `}
                            />
                        </button>
                    </div>

                    {/* Error */}
                    {error && (
                        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
                            <AlertCircle size={14} className="text-red-500 shrink-0" />
                            <p className="text-xs text-red-600 dark:text-red-400 font-medium">{error}</p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <DialogFooter className="px-6 py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-950/50">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        className="text-sm"
                        disabled={isLoading}
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={isLoading || !title.trim()}
                        className="text-sm bg-primary hover:bg-primary/90 text-primary-foreground"
                    >
                        {isLoading ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Note'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

NoteDialog.displayName = 'NoteDialog';
