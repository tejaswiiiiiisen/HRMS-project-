import React from 'react';
import { usePermission } from '@/hooks/usePermission';
import UnderConstruction from '@/components/layout/UnderConstruction';

interface PermissionGuardProps {
    permission?: string;
    allowedRoles?: string[];
    children: React.ReactNode;
    fallback?: React.ReactNode;
}

export default function PermissionGuard({ 
    permission, 
    allowedRoles, 
    children, 
    fallback 
}: PermissionGuardProps) {
    const { hasPermission, hasAnyRole } = usePermission();

    let isAuthorized = true;

    if (permission && !hasPermission(permission)) {
        isAuthorized = false;
    }

    if (allowedRoles && !hasAnyRole(...allowedRoles)) {
        isAuthorized = false;
    }

    if (!isAuthorized) {
        return (
            <>
                {fallback || (
                    <UnderConstruction 
                        title="Access Denied" 
                        description="You do not have the necessary permissions to access this module." 
                    />
                )}
            </>
        );
    }

    return <>{children}</>;
}
