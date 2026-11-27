import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/services/apiClient';
import { ENDPOINTS } from '@/constants/endpoints';

// ── Types ──
export interface Resignation {
    _id: string;
    user: string | { _id: string; name: string; email: string; role: string };
    reason: string;
    status: 'Pending' | 'Approved' | 'Rejected';
    submittedAt: string;
    lastWorkingDate: string;
    reviewedBy?: { _id: string; name: string; role: string } | null;
    reviewedAt?: string | null;
    adminRemarks?: string;
    createdAt: string;
    updatedAt: string;
}

// ── Hooks ──

/** Fetch the current user's active resignation (if any) */
export function useMyResignation() {
    return useQuery<Resignation | null>({
        queryKey: ['resignation', 'me'],
        queryFn: async () => {
            const res = await apiClient.get(ENDPOINTS.RESIGNATION.ME);
            return res.data?.data || null;
        },
        staleTime: 60 * 1000, // 1 minute
    });
}

/** Submit a resignation request */
export function useSubmitResignation() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (reason: string) => {
            const res = await apiClient.post(ENDPOINTS.RESIGNATION.BASE, { reason });
            return res.data?.data as Resignation;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['resignation', 'me'] });
        },
    });
}
