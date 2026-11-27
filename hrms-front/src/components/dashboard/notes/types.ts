export interface Note {
    _id: string;
    title: string;
    description: string;
    priority: 'high' | 'medium' | 'low' | null;
    pinned: boolean;
    x: number;
    y: number;
    createdAt: string;
    updatedAt: string;
}

export type NoteTab = 'all' | 'pinned';

export interface NoteTemplate {
    id: string;
    icon: string;
    label: string;
    titlePlaceholder: string;
    descriptionPlaceholder: string;
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
    { id: 'blank', icon: '📝', label: 'Blank', titlePlaceholder: 'Note title...', descriptionPlaceholder: 'Add description...' },
    { id: 'task', icon: '📋', label: 'Task', titlePlaceholder: 'Complete...', descriptionPlaceholder: 'Steps to complete this task...' },
    { id: 'reminder', icon: '📌', label: 'Reminder', titlePlaceholder: 'Remember to...', descriptionPlaceholder: 'Don\'t forget to...' },
    { id: 'idea', icon: '💡', label: 'Idea', titlePlaceholder: 'New Idea', descriptionPlaceholder: 'Describe your idea...' },
];

export const PRIORITY_COLORS = {
    high: {
        bg: 'bg-red-50 dark:bg-red-950/30',
        border: 'border-red-200/60 dark:border-red-800/40',
        hoverBorder: 'hover:border-red-300 dark:hover:border-red-700',
        dot: 'bg-red-500',
        label: 'High',
        emoji: '🔴',
    },
    medium: {
        bg: 'bg-amber-50 dark:bg-amber-950/30',
        border: 'border-amber-200/60 dark:border-amber-800/40',
        hoverBorder: 'hover:border-amber-300 dark:hover:border-amber-700',
        dot: 'bg-amber-500',
        label: 'Medium',
        emoji: '🟡',
    },
    low: {
        bg: 'bg-emerald-50 dark:bg-emerald-950/30',
        border: 'border-emerald-200/60 dark:border-emerald-800/40',
        hoverBorder: 'hover:border-emerald-300 dark:hover:border-emerald-700',
        dot: 'bg-emerald-500',
        label: 'Low',
        emoji: '🟢',
    },
    none: {
        bg: 'bg-white dark:bg-gray-900',
        border: 'border-gray-200/80 dark:border-gray-800',
        hoverBorder: 'hover:border-gray-300 dark:hover:border-gray-700',
        dot: 'bg-gray-300',
        label: 'None',
        emoji: '',
    },
} as const;

/** Card dimensions (px) */
export const CARD_WIDTH = 320;
export const CARD_HEIGHT = 170;
export const GRID_SNAP = 20;
export const CANVAS_HEIGHT = 500;
