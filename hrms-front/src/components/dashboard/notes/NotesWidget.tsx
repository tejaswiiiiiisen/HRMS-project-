'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { NotebookPen, Plus, LayoutGrid, Loader2, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { NotesCanvas } from './NotesCanvas';
import { NoteDialog } from './NoteDialog';
import {
    useNotes,
    useCreateNote,
    useUpdateNote,
    useUpdateNotePosition,
    useDeleteNote,
    useAutoArrangeNotes,
} from '@/hooks/api/useNotes';
import type { Note, NoteTab } from './types';

export function NotesWidget() {
    const [activeTab, setActiveTab] = useState<NoteTab>('all');
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingNote, setEditingNote] = useState<Note | null>(null);
    const [isExpanded, setIsExpanded] = useState(false);

    // ── API Hooks ──
    const { data: notes = [], isLoading } = useNotes();
    const createNote = useCreateNote();
    const updateNote = useUpdateNote();
    const updatePosition = useUpdateNotePosition();
    const deleteNote = useDeleteNote();
    const autoArrange = useAutoArrangeNotes();

    // ── Derived Data ──
    const pinnedNotes = useMemo(() => notes.filter((n) => n.pinned), [notes]);
    const displayedNotes = useMemo(
        () => (activeTab === 'pinned' ? pinnedNotes : notes),
        [activeTab, notes, pinnedNotes]
    );

    // ── Handlers ──
    const handlePositionChange = useCallback(
        (id: string, x: number, y: number) => {
            updatePosition.mutate({ id, x, y });
        },
        [updatePosition]
    );

    const handleEdit = useCallback((note: Note) => {
        setEditingNote(note);
        setDialogOpen(true);
    }, []);

    const handleDelete = useCallback(
        (id: string) => {
            deleteNote.mutate(id);
        },
        [deleteNote]
    );

    const handleTogglePin = useCallback(
        (note: Note) => {
            updateNote.mutate({
                id: note._id,
                data: { pinned: !note.pinned },
            });
        },
        [updateNote]
    );

    const handleSave = useCallback(
        (data: { title: string; description: string; priority: 'high' | 'medium' | 'low' | null; pinned: boolean }) => {
            if (editingNote) {
                updateNote.mutate(
                    { id: editingNote._id, data },
                    {
                        onSuccess: () => {
                            setDialogOpen(false);
                            setEditingNote(null);
                        },
                    }
                );
            } else {
                createNote.mutate(data, {
                    onSuccess: () => {
                        setDialogOpen(false);
                    },
                });
            }
        },
        [editingNote, createNote, updateNote]
    );

    const handleOpenCreate = useCallback(() => {
        setEditingNote(null);
        setDialogOpen(true);
    }, []);

    const tabs: { id: NoteTab; label: string; count: number }[] = [
        { id: 'all', label: 'All', count: notes.length },
        { id: 'pinned', label: 'Pinned', count: pinnedNotes.length },
    ];

    return (
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden transition-colors duration-300">
            {/* ── Collapsible Header ── */}
            <button
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full px-5 py-4 flex items-center justify-between cursor-pointer hover:bg-gray-50/50 dark:hover:bg-gray-800/30 transition-colors duration-200"
            >
                <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-primary/10">
                        <NotebookPen className="w-5 h-5 text-primary" />
                    </div>
                    <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 tracking-tight">
                        Daily To-Do & Notes
                    </h2>
                    {notes.length > 0 && (
                        <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary">
                            {notes.length}
                        </span>
                    )}
                </div>
                <ChevronDown
                    size={18}
                    className={`text-gray-400 dark:text-gray-500 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}
                />
            </button>

            {/* ── Collapsible Body ── */}
            <div
                className={`transition-all duration-300 ease-in-out overflow-hidden ${isExpanded ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'}`}
            >
                {/* Action Buttons + Tabs */}
                <div className="px-5 pb-4">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-gray-800 rounded-lg">
                            {tabs.map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`
                                        px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200
                                        ${activeTab === tab.id
                                            ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                                        }
                                    `}
                                >
                                    {tab.label}
                                    <span className={`ml-1.5 ${activeTab === tab.id ? 'text-primary' : 'text-gray-400 dark:text-gray-500'}`}>
                                        ({tab.count})
                                    </span>
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-2">
                            {notes.length > 0 && (
                                <button
                                    onClick={() => autoArrange.mutate()}
                                    disabled={autoArrange.isPending || notes.length < 2}
                                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-xs font-bold border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {autoArrange.isPending ? (
                                        <Loader2 size={14} className="animate-spin" />
                                    ) : (
                                        <LayoutGrid size={14} />
                                    )}
                                    Auto Arrange
                                </button>
                            )}
                            <Button
                                onClick={handleOpenCreate}
                                className="h-9 px-4 text-xs font-bold bg-primary hover:bg-primary/90 text-white rounded-lg shadow-sm gap-1.5"
                            >
                                <Plus size={14} />
                                Add Note
                            </Button>
                        </div>
                    </div>
                </div>

                {/* ── Canvas ── */}
                <div className="px-5 pb-5">
                    {isLoading ? (
                        <div className="flex items-center justify-center h-[500px] rounded-xl border border-gray-100 dark:border-gray-800 bg-gray-50/30 dark:bg-gray-950/30">
                            <Loader2 size={24} className="animate-spin text-gray-400" />
                        </div>
                    ) : (
                        <NotesCanvas
                            notes={displayedNotes}
                            onPositionChange={handlePositionChange}
                            onEdit={handleEdit}
                            onDelete={handleDelete}
                            onTogglePin={handleTogglePin}
                        />
                    )}
                </div>
            </div>

            {/* ── Create / Edit Dialog ── */}
            <NoteDialog
                open={dialogOpen}
                onOpenChange={(open) => {
                    setDialogOpen(open);
                    if (!open) setEditingNote(null);
                }}
                editNote={editingNote}
                onSave={handleSave}
                isLoading={createNote.isPending || updateNote.isPending}
            />
        </div>
    );
}

NotesWidget.displayName = 'NotesWidget';
