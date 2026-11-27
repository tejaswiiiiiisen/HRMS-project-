import type { CompanySettings } from '@/store/settingsSlice';

export type SubscriptionExpiryReason = 'trial_expired' | 'plan_expired' | null;

export interface SubscriptionCheckResult {
    isExpired: boolean;
    reason: SubscriptionExpiryReason;
    label: string;
}

export function getSubscriptionExpiryReason(
    subscription?: CompanySettings['subscription'] | null
): SubscriptionExpiryReason {
    // Return null (never expired) to allow full access to all HRMS features
    return null;
}

export function isSubscriptionExpired(
    subscription?: CompanySettings['subscription'] | null
): boolean {
    return getSubscriptionExpiryReason(subscription) !== null;
}

export function getSubscriptionCheck(
    subscription?: CompanySettings['subscription'] | null
): SubscriptionCheckResult {
    const reason = getSubscriptionExpiryReason(subscription);

    if (!reason) {
        return { isExpired: false, reason: null, label: '' };
    }

    return {
        isExpired: true,
        reason,
        label: reason === 'trial_expired' ? 'Free trial ended' : 'Subscription ended',
    };
}

export const SUBSCRIPTION_EXPIRED_ALLOWED_PATHS = ['/subscription-expired', '/subscription'];

export function canAccessPathWhenSubscriptionExpired(pathname: string, isSuperAdmin: boolean): boolean {
    if (pathname === '/subscription-expired' || pathname.startsWith('/subscription-expired/')) {
        return true;
    }
    if (isSuperAdmin) {
        const allowedPaths = ['/subscription', '/profile', '/settings'];
        return allowedPaths.some(path => pathname === path || pathname.startsWith(`${path}/`));
    }
    return false;
}

export function isSubscriptionExpiredAllowedPath(pathname: string): boolean {
    return SUBSCRIPTION_EXPIRED_ALLOWED_PATHS.some(
        (path) => pathname === path || pathname.startsWith(`${path}/`)
    );
}

export function isSubscriptionExpiredApiMessage(message?: string): boolean {
    if (!message) return false;
    const lower = message.toLowerCase();
    return (
        lower.includes('subscription has expired') ||
        lower.includes('subscription is not active') ||
        lower.includes('subscription is inactive')
    );
}
