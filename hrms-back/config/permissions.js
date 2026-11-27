module.exports = {
    CATEGORIES: {
        USERS: 'User Management',
        DEPARTMENTS: 'Department & Designation Management',
        REPORTS: 'Reporting & Analytics',
        SUBSCRIPTION: 'Subscription & Billing',
        OPERATIONS: 'HR Operations',
        SYSTEM: 'System Settings'
    },
    PERMISSIONS: {
        'users:create_admin': { label: 'Create Admin Users', category: 'USERS' },
        'users:update_admin': { label: 'Update Admin Users', category: 'USERS' },
        'users:disable_admin': { label: 'Disable Admin Users', category: 'USERS' },
        'users:create_hr': { label: 'Create HR Users', category: 'USERS' },
        'users:update_hr': { label: 'Update HR Users', category: 'USERS' },
        'users:disable_hr': { label: 'Disable HR Users', category: 'USERS' },
        'users:create_employee': { label: 'Create Employee Users', category: 'USERS' },
        'users:update_employee': { label: 'Update Employee Users', category: 'USERS' },
        'users:disable_employee': { label: 'Disable Employee Users', category: 'USERS' },
        
        'departments:create': { label: 'Create Departments', category: 'DEPARTMENTS' },
        'departments:update': { label: 'Update Departments', category: 'DEPARTMENTS' },
        'departments:delete': { label: 'Delete Departments', category: 'DEPARTMENTS' },
        'designations:create': { label: 'Create Designations', category: 'DEPARTMENTS' },
        'designations:update': { label: 'Update Designations', category: 'DEPARTMENTS' },
        'designations:delete': { label: 'Delete Designations', category: 'DEPARTMENTS' },
        
        'reports:organization': { label: 'View Organization Reports', category: 'REPORTS' },
        'reports:attendance': { label: 'View Attendance Reports', category: 'REPORTS' },
        'reports:leave': { label: 'View Leave Reports', category: 'REPORTS' },
        'reports:operational': { label: 'View Operational Reports', category: 'REPORTS' },
        'reports:hr': { label: 'View HR Reports', category: 'REPORTS' },
        'audit_logs:view': { label: 'View Audit Logs', category: 'REPORTS' },
        
        'subscription:manage': { label: 'Manage Subscription', category: 'SUBSCRIPTION' },
        'billing:access': { label: 'Access Billing & Invoices', category: 'SUBSCRIPTION' },
        'plans:upgrade': { label: 'Upgrade Subscription Plan', category: 'SUBSCRIPTION' },
        'plans:renew': { label: 'Renew Subscription Plan', category: 'SUBSCRIPTION' },
        
        'attendance:manage': { label: 'Manage Attendance', category: 'OPERATIONS' },
        'leave_policies:manage': { label: 'Manage Leave Policies', category: 'OPERATIONS' },
        'announcements:manage': { label: 'Manage Announcements', category: 'OPERATIONS' },
        'documents:manage': { label: 'Manage Documents', category: 'OPERATIONS' },
        'onboarding:manage': { label: 'Manage Employee Onboarding', category: 'OPERATIONS' },
        'documents:upload_all': { label: 'Upload Employee Documents', category: 'OPERATIONS' },
        'leave:approve_reject': { label: 'Approve or Reject Leave Requests', category: 'OPERATIONS' },
        'attendance:approve_corrections': { label: 'Approve Attendance Corrections', category: 'OPERATIONS' },
        
        'settings:manage': { label: 'Manage Organization Settings', category: 'SYSTEM' },
        'organization:deactivate': { label: 'Deactivate Organization Workspace', category: 'SYSTEM' }
    }
};
