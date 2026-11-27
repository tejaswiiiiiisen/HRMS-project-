'use client';

import React, { useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Pin, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PRIORITY_COLORS, CARD_WIDTH, CARD_HEIGHT } from './types';
import type { Note } from './types';

interface NoteCardProps {
    note: Note;
    onEdit: (note: Note) => void;
    onDelete: (id: string) => void;
    onTogglePin: (note: Note) => void;
    isDragging?: boolean;
}

export function NoteCard({ note, onEdit, onDelete, onTogglePin, isDragging: externalDragging }: NoteCardProps) {
    const [isMenuOpen, setIsMenuOpen] = useState(false);

    const { attributes, listeners, setNodeRef, transform, isDragging: dndDragging } = useDraggable({
        id: note._id,
        data: { note },
    });

    const isDragging = externalDragging || dndDragging;

    const priority = note.priority || 'none';
    const colors = PRIORITY_COLORS[priority as keyof typeof PRIORITY_COLORS] || PRIORITY_COLORS.none;

    const style: React.CSSProperties = {
        position: 'absolute',
        left: note.x,
        top: note.y,
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        transform: CSS.Translate.toString(transform),
        zIndex: isDragging ? 50 : 1,
        transition: isDragging ? 'none' : 'transform 200ms ease, box-shadow 200ms ease',
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`
                group rounded-xl border shadow-sm
                ${colors.bg} ${colors.border}
                ${isDragging
                    ? 'scale-[1.02] shadow-xl cursor-grabbing ring-2 ring-primary/20'
                    : `cursor-grab hover:-translate-y-1 hover:shadow-lg ${colors.hoverBorder}`
                }
                transition-all duration-200
                select-none
            `}
            {...listeners}
            {...attributes}
        >
            {/* Card Content */}
            <div className="p-4 h-full flex flex-col">
                {/* Header Row */}
                <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        {note.pinned && (
                            <Pin size={14} className="text-primary shrink-0 fill-primary" />
                        )}
                        <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 line-clamp-2 leading-tight">
                            {note.title}
                        </h3>
                    </div>

                    {/* Actions Menu */}
                    <div
                        className={`shrink-0 ${isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition-opacity duration-200`}
                        onPointerDown={(e) => e.stopPropagation()}
                    >
                        <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
                            <DropdownMenuTrigger asChild>
                                <button
                                    className="p-1 rounded-md hover:bg-gray-200/60 dark:hover:bg-gray-700/60 transition-colors"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <MoreHorizontal size={16} className="text-gray-500 dark:text-gray-400" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-40">
                                <DropdownMenuItem
                                    onClick={() => { onEdit(note); setIsMenuOpen(false); }}
                                    className="cursor-pointer"
                                >
                                    <Pencil size={14} className="mr-2" />
                                    Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => { onTogglePin(note); setIsMenuOpen(false); }}
                                    className="cursor-pointer"
                                >
                                    <Pin size={14} className="mr-2" />
                                    {note.pinned ? 'Unpin' : 'Pin'}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => { onDelete(note._id); setIsMenuOpen(false); }}
                                    className="cursor-pointer text-red-600 dark:text-red-400 focus:text-red-600 dark:focus:text-red-400"
                                >
                                    <Trash2 size={14} className="mr-2" />
                                    Delete
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </div>

                {/* Description */}
                {note.description && (
                    <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-3 leading-relaxed flex-1">
                        {note.description}
                    </p>
                )}

                {/* Footer */}
                <div className="mt-auto pt-2 flex items-center justify-between">
                    {note.priority && (
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                            <span className={`w-1.5 h-1.5 rounded-full ${colors.dot}`} />
                            {colors.label}
                        </span>
                    )}
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 ml-auto">
                        {new Date(note.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                </div>
            </div>
        </div>
    );
}

NoteCard.displayName = 'NoteCard';
