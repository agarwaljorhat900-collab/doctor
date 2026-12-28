import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../auth/rbac.js';
import { validateSessionToken } from '../auth/store.js';
import { env } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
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

  // 1. Validate CuraOS session token (issued by /api/v1/auth/login or /verify-otp)
  if (token && token.startsWith('cura_')) {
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

  // 2. Development fallback for unauthenticated local clinic preview
  if (!env.isSupabaseConfigured && token === 'demo-session-token') {
    req.user = {
      id: '00000000-0000-0000-0000-000000000002',
      email: 'doctor@curaos.health',
      fullName: 'Dr. Arjun Mehta',
      role: 'doctor',
      isDemo: true,
    };
    next();
    return;
  }

  if (!token) {
    res.status(401).json({ error: 'Missing or invalid authorization token.' });
    return;
  }

  // 3. Supabase JWT verification
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  const metaRole = (data.user.user_metadata?.role as UserRole) || 'doctor';
  req.user = {
    id: data.user.id,
    email: data.user.email ?? '',
    fullName: (data.user.user_metadata?.full_name as string) || 'Clinician',
    role: metaRole,
    isDemo: false,
  };
  req.accessToken = token;
  next();
}
