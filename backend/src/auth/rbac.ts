import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.js';

export type UserRole = 'admin' | 'doctor' | 'receptionist' | 'assistant';

export type Permission =
  | 'clinic:manage'
  | 'users:manage'
  | 'roles:view'
  | 'patients:read'
  | 'patients:write'
  | 'vitals:write'
  | 'appointments:read'
  | 'appointments:manage'
  | 'clinical:write'
  | 'billing:read'
  | 'billing:manage'
  | 'audit:read'
  | 'audit:read_self';

export const ROLE_DEFINITIONS: Record<
  UserRole,
  {
    label: string;
    description: string;
    permissions: Permission[];
  }
> = {
  admin: {
    label: 'Admin',
    description: 'Full clinic governance, staff roles, billing, and security audit access.',
    permissions: [
      'clinic:manage',
      'users:manage',
      'roles:view',
      'patients:read',
      'patients:write',
      'vitals:write',
      'appointments:read',
      'appointments:manage',
      'clinical:write',
      'billing:read',
      'billing:manage',
      'audit:read',
      'audit:read_self',
    ],
  },
  doctor: {
    label: 'Doctor',
    description: 'Full clinic access: patient EHR, prescriptions, walk-in queue, billing, profile, QR & settings.',
    permissions: [
      'clinic:manage',
      'users:manage',
      'roles:view',
      'patients:read',
      'patients:write',
      'vitals:write',
      'appointments:read',
      'appointments:manage',
      'clinical:write',
      'billing:read',
      'billing:manage',
      'audit:read',
      'audit:read_self',
    ],
  },
  receptionist: {
    label: 'Receptionist',
    description: 'Front-desk registration, appointment booking, queue check-in, and billing.',
    permissions: [
      'patients:read',
      'patients:write',
      'appointments:read',
      'appointments:manage',
      'billing:read',
      'billing:manage',
      'audit:read_self',
    ],
  },
  assistant: {
    label: 'Assistant',
    description: 'Check doctor timetable, approve/cancel/reschedule appointments with auto-messages, and manage walk-in queue.',
    permissions: [
      'patients:read',
      'appointments:read',
      'appointments:manage',
      'billing:read',
      'billing:manage',
      'audit:read_self',
    ],
  },
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_DEFINITIONS[role]?.permissions.includes(permission) ?? false;
}

export function requirePermission(permission: Permission) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const role = req.user?.role;
    if (!role || !hasPermission(role, permission)) {
      res.status(403).json({
        error: `Forbidden: '${permission}' permission required for this action.`,
      });
      return;
    }
    next();
  };
}
