import { useAppSelector } from '@/store/hooks';

export const usePermission = () => {
    const { user } = useAppSelector((state) => state.auth);

    const hasPermission = (permissionKey: string): boolean => {
        if (!user) return false;
        
        const userRole = user.role?.toLowerCase();
        
        // Super Admin bypasses all checks and automatically has all permissions
        if (userRole === 'superadmin') return true;

        // Custom/Seeded permissions list loaded in the user object
        const permissions = user.permissions || [];
        return permissions.includes(permissionKey);
    };

    const hasAnyRole = (...roles: string[]): boolean => {
        if (!user) return false;
        const userRole = user.role?.toLowerCase();
        return roles.map(r => r.toLowerCase()).includes(userRole);
    };

    return {
        hasPermission,
        hasAnyRole,
        role: user?.role?.toLowerCase() || 'employee',
        user
    };
};
