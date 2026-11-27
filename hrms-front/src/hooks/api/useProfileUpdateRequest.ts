import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/services/apiClient';
import { ENDPOINTS } from '@/constants/endpoints';

export interface ProfileUpdateRequest {
    _id: string;
    user: string | { _id: string; name: string; email: string; role: string; profile?: { avatar?: string } };
    organizationId: string;
    requestedChanges: {
        name?: string;
        profile?: {
            personal?: {
                phone?: string;
                phoneCountryCode?: string;
                alternatePhone?: string;
                fathersName?: string;
                dob?: string;
                address?: {
                    addressLine1?: string;
                    addressLine2?: string;
                    country?: string;
                    countryCode?: string;
                    state?: string;
                    stateCode?: string;
                    city?: string;
                    district?: string;
                    postalCode?: string;
                    landmark?: string;
                };
            };
            financial?: {
                bankDetails?: {
                    bankName?: string;
                    accountName?: string;
                    accountNumber?: string;
                    ifscCode?: string;
                    branch?: string;
                    accountType?: string;
                    cancelledCheque?: string;
                    status?: 'Verified' | 'Pending' | 'Rejected';
                };
            };
        };
    };
    status: 'Pending' | 'Approved' | 'Rejected';
    rejectionReason?: string;
    reviewedBy?: string | { _id: string; name: string; role: string } | null;
    reviewedAt?: string | null;
    createdAt: string;
    updatedAt: string;
}

export function useMyProfileUpdateRequests() {
    return useQuery<ProfileUpdateRequest[]>({
        queryKey: ['profileUpdateRequest', 'me'],
        queryFn: async () => {
            const res = await apiClient.get(ENDPOINTS.PROFILE_UPDATE_REQUEST.ME);
            return res.data?.data || [];
        },
        staleTime: 30 * 1000,
    });
}

export function useSubmitProfileUpdateRequest() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (requestedChanges: any) => {
            const res = await apiClient.post(ENDPOINTS.PROFILE_UPDATE_REQUEST.BASE, { requestedChanges });
            return res.data?.data as ProfileUpdateRequest;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['profileUpdateRequest', 'me'] });
        },
    });
}

export function useAllProfileUpdateRequests() {
    return useQuery<ProfileUpdateRequest[]>({
        queryKey: ['profileUpdateRequest', 'all'],
        queryFn: async () => {
            const res = await apiClient.get(ENDPOINTS.PROFILE_UPDATE_REQUEST.BASE);
            return res.data?.data || [];
        },
        staleTime: 30 * 1000,
    });
}

export function useReviewProfileUpdateRequest() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, status, rejectionReason }: { id: string; status: 'Approved' | 'Rejected'; rejectionReason?: string }) => {
            const res = await apiClient.patch(ENDPOINTS.PROFILE_UPDATE_REQUEST.REVIEW(id), { status, rejectionReason });
            return res.data?.data as ProfileUpdateRequest;
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: ['profileUpdateRequest', 'all'] });
            queryClient.invalidateQueries({ queryKey: ['profileUpdateRequest', 'me'] });
            queryClient.invalidateQueries({ queryKey: ['employees'] });
        },
    });
}
