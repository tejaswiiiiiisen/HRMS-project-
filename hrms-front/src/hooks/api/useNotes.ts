import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/services/apiClient';
import { ENDPOINTS } from '@/constants/endpoints';

// ── Types ──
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

export interface CreateNotePayload {
    title: string;
    description?: string;
    priority?: 'high' | 'medium' | 'low' | null;
    pinned?: boolean;
}

export interface UpdateNotePayload {
    title?: string;
    description?: string;
    priority?: 'high' | 'medium' | 'low' | null;
    pinned?: boolean;
}

// ── Hooks ──

/** Fetch all notes for the authenticated user */
export function useNotes() {
    return useQuery<Note[]>({
        queryKey: ['notes'],
        queryFn: async () => {
            const res = await apiClient.get(ENDPOINTS.NOTES.BASE);
            return res.data?.data || [];
        },
        staleTime: 2 * 60 * 1000, // 2 minutes
    });
}

/** Create a new note */
export function useCreateNote() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (data: CreateNotePayload) => {
            const res = await apiClient.post(ENDPOINTS.NOTES.BASE, data);
            return res.data?.data as Note;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['notes'] });
        },
    });
}

/** Update a note (content, priority, pin) */
export function useUpdateNote() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, data }: { id: string; data: UpdateNotePayload }) => {
            const res = await apiClient.put(ENDPOINTS.NOTES.BY_ID(id), data);
            return res.data?.data as Note;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['notes'] });
        },
    });
}

/** Update note position (x, y) — called after drag end */
export function useUpdateNotePosition() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, x, y }: { id: string; x: number; y: number }) => {
            const res = await apiClient.patch(ENDPOINTS.NOTES.POSITION(id), { x, y });
            return res.data?.data as Note;
        },
        // Optimistic: don't refetch all notes on position change, update cache directly
        onMutate: async ({ id, x, y }) => {
            await queryClient.cancelQueries({ queryKey: ['notes'] });
            const previousNotes = queryClient.getQueryData<Note[]>(['notes']);
            queryClient.setQueryData<Note[]>(['notes'], (old) =>
                old?.map((n) => (n._id === id ? { ...n, x, y } : n)) ?? []
            );
            return { previousNotes };
        },
        onError: (_err, _vars, context) => {
            if (context?.previousNotes) {
                queryClient.setQueryData(['notes'], context.previousNotes);
            }
        },
    });
}

/** Delete a note */
export function useDeleteNote() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) => {
            await apiClient.delete(ENDPOINTS.NOTES.BY_ID(id));
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['notes'] });
        },
    });
}

/** Auto-arrange all notes into a grid */
export function useAutoArrangeNotes() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => {
            const res = await apiClient.post(ENDPOINTS.NOTES.ARRANGE);
            return res.data?.data as Note[];
        },
        onSuccess: (data) => {
            // Directly replace cache with the rearranged data from server
            queryClient.setQueryData(['notes'], data);
        },
    });
}
