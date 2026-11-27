"use client";
import React, { useEffect } from "react";
import { useAppSelector } from "@/store/hooks";
import { useRouter } from "next/navigation";
import RecruitmentPage from "@/components/recruitment/RecruitmentPage";

export default function Page() {
    const { user, isAuthenticated } = useAppSelector((state) => state.auth);
    const router = useRouter();
    
    // Strict RBAC Enforcement — only Admin and HR can access recruitment
    const role = user?.role?.toLowerCase() || 'employee';
    const isManagerial = role === 'admin' || role === 'hr' || role === 'superadmin';

    useEffect(() => {
        if (isAuthenticated && !isManagerial) {
            router.replace('/dashboard?error=unauthorized');
        }
    }, [isAuthenticated, isManagerial, router]);

    if (!isAuthenticated || !isManagerial) {
        return null;
    }

    return <RecruitmentPage />;
}
