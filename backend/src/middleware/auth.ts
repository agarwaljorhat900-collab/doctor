import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../auth/rbac.js';
import { findUserByEmail, validateSessionToken } from '../auth/store.js';
import { env } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    clinicId?: string;
    isDemo: boolean;
  };
  sessionId?: string;
  accessToken?: string;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  // 1. Validate CuraOS session token (issued by /api/v1/auth/login or /verify-otp)
  if (token.startsWith('cura_')) {
    const valid = validateSessionToken(token);
    if (!valid) {
      res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
      return;
    }
    req.user = {
      id: valid.user.id,
      email: valid.user.email,
      fullName: valid.user.fullName,
      role: valid.user.role,
      isDemo: !env.isSupabaseConfigured,
    };
    req.sessionId = valid.session.id;
    req.accessToken = token;
    next();
    return;
  }

  // 2. Supabase JWT verification + server-controlled role lookup (never trust user_metadata)
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user || !data.user.email) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  // Look up role from server-controlled clinic_members table first
  let resolvedRole: UserRole | null = null;
  let resolvedName: string | null = null;
  let resolvedClinicId: string | undefined;

  const { data: member } = await supabase
    .from('clinic_members')
    .select('role, full_name, clinic_id, is_active')
    .eq('user_id', data.user.id)
    .eq('is_active', true)
    .maybeSingle();

  if (member && member.role) {
    const r = String(member.role);
    resolvedRole =
      r === 'owner' || r === 'admin'
        ? 'admin'
        : r === 'doctor' || r === 'receptionist' || r === 'assistant'
        ? (r as UserRole)
        : null;
    resolvedName = member.full_name ? String(member.full_name) : null;
    resolvedClinicId = member.clinic_id ? String(member.clinic_id) : undefined;
  }

  if (!resolvedRole) {
    const serverUser = findUserByEmail(data.user.email);
    if (serverUser) {
      resolvedRole = serverUser.role;
      resolvedName = serverUser.fullName;
    }
  }

  if (!resolvedRole) {
    res.status(403).json({
      error: 'Forbidden: Your account is not assigned an active staff role in this clinic.',
    });
    return;
  }

  req.user = {
    id: data.user.id,
    email: data.user.email,
    fullName: resolvedName || data.user.email,
    role: resolvedRole,
    clinicId: resolvedClinicId,
    isDemo: false,
  };
  req.accessToken = token;
  next();
}
