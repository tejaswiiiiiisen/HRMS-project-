'use client';

import React, { useCallback, useMemo } from 'react';
import { DndContext, DragEndEvent, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { NoteCard } from './NoteCard';
import { NotebookPen } from 'lucide-react';
import { CARD_WIDTH, CARD_HEIGHT, GRID_SNAP, CANVAS_HEIGHT } from './types';
import type { Note } from './types';

interface NotesCanvasProps {
    notes: Note[];
    onPositionChange: (id: string, x: number, y: number) => void;
    onEdit: (note: Note) => void;
    onDelete: (id: string) => void;
    onTogglePin: (note: Note) => void;
}

/** Snap a value to the nearest grid point */
function snapToGrid(value: number): number {
    return Math.round(value / GRID_SNAP) * GRID_SNAP;
}

/**
 * Check if a position overlaps with any other note (excluding itself).
 * Returns true if collision detected.
 */
function hasCollision(x: number, y: number, noteId: string, allNotes: Note[]): boolean {
    return allNotes.some((n) => {
        if (n._id === noteId) return false;
        return (
            x < n.x + CARD_WIDTH &&
            x + CARD_WIDTH > n.x &&
            y < n.y + CARD_HEIGHT &&
            y + CARD_HEIGHT > n.y
        );
    });
}

/**
 * Find nearest free position by spiraling outward from the requested position.
 */
function findNearestFreePosition(
    requestedX: number,
    requestedY: number,
    noteId: string,
    allNotes: Note[]
): { x: number; y: number } {
    // Try the requested position first
    if (!hasCollision(requestedX, requestedY, noteId, allNotes)) {
        return { x: requestedX, y: requestedY };
    }

    // Spiral outward to find a free position
    for (let radius = 1; radius <= 20; radius++) {
        for (let dx = -radius; dx <= radius; dx++) {
            for (let dy = -radius; dy <= radius; dy++) {
                if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue; // Only check the perimeter
                const testX = snapToGrid(requestedX + dx * (CARD_WIDTH + GRID_SNAP));
                const testY = snapToGrid(requestedY + dy * (CARD_HEIGHT + GRID_SNAP));

                if (testX < 0 || testY < 0) continue; // Keep inside canvas bounds

                if (!hasCollision(testX, testY, noteId, allNotes)) {
                    return { x: testX, y: testY };
                }
            }
        }
    }

    // Ultimate fallback
    return { x: requestedX, y: requestedY };
}

export function NotesCanvas({
    notes,
    onPositionChange,
    onEdit,
    onDelete,
    onTogglePin,
}: NotesCanvasProps) {
    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 5, // 5px move before drag starts (prevents accidental drags on menu click)
            },
        })
    );

    /** Calculate the minimum canvas height to contain all cards */
    const dynamicHeight = useMemo(() => {
        if (notes.length === 0) return CANVAS_HEIGHT;
        const maxBottom = notes.reduce((max, n) => Math.max(max, n.y + CARD_HEIGHT + GRID_SNAP), 0);
        return Math.max(CANVAS_HEIGHT, maxBottom);
    }, [notes]);

    const handleDragEnd = useCallback(
        (event: DragEndEvent) => {
            const { active, delta } = event;
            const noteId = active.id as string;
            const note = notes.find((n) => n._id === noteId);
            if (!note) return;

            // Calculate new position with grid snap
            let newX = snapToGrid(Math.max(0, note.x + delta.x));
            let newY = snapToGrid(Math.max(0, note.y + delta.y));

            // Resolve collisions
            const freePos = findNearestFreePosition(newX, newY, noteId, notes);
            newX = freePos.x;
            newY = freePos.y;

            onPositionChange(noteId, newX, newY);
        },
        [notes, onPositionChange]
    );

    if (notes.length === 0) {
        return (
            <div
                className="flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50 transition-colors"
                style={{ height: CANVAS_HEIGHT }}
            >
                <NotebookPen size={40} className="text-gray-300 dark:text-gray-700 mb-3" />
                <h4 className="text-sm font-bold text-gray-500 dark:text-gray-400">No notes yet.</h4>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                    Click &quot;Add Note&quot; to create your first reminder.
                </p>
            </div>
        );
    }

    return (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <div
                className="relative overflow-auto rounded-xl border border-gray-100 dark:border-gray-800 bg-gray-50/30 dark:bg-gray-950/30 transition-colors"
                style={{ height: CANVAS_HEIGHT, minHeight: CANVAS_HEIGHT }}
            >
                {/* Subtle dot grid pattern */}
                <div
                    className="absolute inset-0 pointer-events-none opacity-[0.15] dark:opacity-[0.08]"
                    style={{
                        backgroundImage: 'radial-gradient(circle, #94a3b8 0.7px, transparent 0.7px)',
                        backgroundSize: `${GRID_SNAP}px ${GRID_SNAP}px`,
                    }}
                />

                {/* Canvas content */}
                <div className="relative" style={{ minHeight: dynamicHeight, minWidth: '100%' }}>
                    {notes.map((note) => (
                        <NoteCard
                            key={note._id}
                            note={note}
                            onEdit={onEdit}
                            onDelete={onDelete}
                            onTogglePin={onTogglePin}
                        />
                    ))}
                </div>
            </div>
        </DndContext>
    );
}

NotesCanvas.displayName = 'NotesCanvas';
