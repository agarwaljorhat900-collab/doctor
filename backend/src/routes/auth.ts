import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { ROLE_DEFINITIONS, requirePermission } from '../auth/rbac.js';
import {
  createOtpChallenge,
  createSession,
  findUserByEmail,
  getActivityLogsForUser,
  getLoginHistoryForUser,
  INITIAL_ADMIN_EMAIL,
  listUserSessions,
  parseDeviceLabel,
  recordActivity,
  recordLoginAttempt,
  registerStaffUser,
  revokeOtherSessions,
  revokeSessionById,
  serializeUser,
  toggleUserTwoFactor,
  updateUserPassword,
  verifyOtpChallenge,
  verifyPassword,
} from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  rememberMe: z.boolean().default(false),
});

const requestOtpSchema = z.object({
  email: z.string().email(),
  purpose: z.enum(['login_otp', 'forgot_password', 'two_factor']).default('login_otp'),
});

const verifyOtpSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6),
  purpose: z.enum(['login_otp', 'two_factor']).default('login_otp'),
  rememberMe: z.boolean().default(false),
});

const resetPasswordSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6),
  newPassword: z.string().min(8, 'Password must be at least 8 characters.'),
});

function getClientMeta(req: AuthenticatedRequest) {
  const ipAddress =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.ip ||
    '127.0.0.1';
  const deviceLabel = parseDeviceLabel(req.headers['user-agent']);
  return { ipAddress, deviceLabel };
}

// 1. Email + Password Login (Supabase Auth first, with server-controlled role lookup)
authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }

  const { email, password, rememberMe } = parsed.data;
  const { ipAddress, deviceLabel } = getClientMeta(req);
  const user = findUserByEmail(email);

  // Try Supabase Auth when configured
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error && data.session && data.user) {
      if (!user) {
        res.status(403).json({
          error: 'Your account does not have an assigned staff role in this clinic.',
        });
        return;
      }
      recordLoginAttempt({
        userId: user.id,
        email: user.email,
        role: user.role,
        status: 'success',
        method: 'password',
        ipAddress,
        deviceLabel,
      });
      recordActivity({
        userId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'auth.login_supabase',
        resource: 'session',
        details: `Signed in via Supabase Auth (${deviceLabel})`,
        ipAddress,
      });
      res.json({
        token: data.session.access_token,
        sessionId: data.user.id,
        user: serializeUser(user),
      });
      return;
    }
  }

  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    recordLoginAttempt({
      userId: user?.id ?? null,
      email,
      role: user?.role ?? null,
      status: 'failed',
      method: 'password',
      ipAddress,
      deviceLabel,
      failureReason: !user?.passwordHash ? 'Password not yet set via invite link' : 'Invalid credentials',
    });
    res.status(401).json({
      error:
        user && !user.passwordHash
          ? 'Please set your password first using the private Supabase invite/reset link.'
          : 'Invalid email or password.',
    });
    return;
  }

  if (user.twoFactorEnabled) {
    createOtpChallenge(user.email, 'two_factor');
    recordLoginAttempt({
      userId: user.id,
      email: user.email,
      role: user.role,
      status: 'otp_required',
      method: 'two_factor',
      ipAddress,
      deviceLabel,
    });
    res.json({
      requiresTwoFactor: true,
      email: user.email,
      purpose: 'two_factor',
    });
    return;
  }

  const { token, session } = createSession({ user, rememberMe, ipAddress, deviceLabel });
  recordLoginAttempt({
    userId: user.id,
    email: user.email,
    role: user.role,
    status: 'success',
    method: 'password',
    ipAddress,
    deviceLabel,
  });
  recordActivity({
    userId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'auth.login',
    resource: 'session',
    details: `Signed in via password (${deviceLabel}, Remember Me: ${rememberMe ? 'On' : 'Off'})`,
    ipAddress,
  });

  res.json({
    token,
    sessionId: session.id,
    user: serializeUser(user),
  });
});

// 2. Request OTP (for passwordless OTP login or Forgot Password)
authRouter.post('/request-otp', (req, res) => {
  const parsed = requestOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email is required.' });
    return;
  }

  const { email, purpose } = parsed.data;
  const user = findUserByEmail(email);

  // Always return 200 to prevent account enumeration, while only issuing OTP if user exists
  if (!user) {
    res.json({
      sent: true,
      message: 'If an account exists for that email, a 6-digit verification code has been sent.',
    });
    return;
  }

  createOtpChallenge(user.email, purpose);
  const { ipAddress } = getClientMeta(req);
  recordActivity({
    userId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: `auth.otp_requested_${purpose}`,
    resource: 'otp_challenge',
    details: `Requested 6-digit OTP for ${purpose.replace('_', ' ')}`,
    ipAddress,
  });

  res.json({
    sent: true,
    message: 'A 6-digit verification code has been sent to your registered email.',
  });
});

// 3. Verify OTP (Login OTP or 2FA)
authRouter.post('/verify-otp', (req, res) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide your email and 6-digit code.' });
    return;
  }

  const { email, code, purpose, rememberMe } = parsed.data;
  const { ipAddress, deviceLabel } = getClientMeta(req);
  const user = findUserByEmail(email);

  if (!user) {
    res.status(401).json({ error: 'Invalid verification code.' });
    return;
  }

  const check = verifyOtpChallenge({ email, purpose, code });
  if (!check.ok) {
    recordLoginAttempt({
      userId: user.id,
      email: user.email,
      role: user.role,
      status: 'failed',
      method: purpose === 'two_factor' ? 'two_factor' : 'otp',
      ipAddress,
      deviceLabel,
      failureReason: check.error,
    });
    res.status(401).json({ error: check.error });
    return;
  }

  const { token, session } = createSession({ user, rememberMe, ipAddress, deviceLabel });
  recordLoginAttempt({
    userId: user.id,
    email: user.email,
    role: user.role,
    status: 'success',
    method: purpose === 'two_factor' ? 'two_factor' : 'otp',
    ipAddress,
    deviceLabel,
  });
  recordActivity({
    userId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: purpose === 'two_factor' ? 'auth.2fa_verified' : 'auth.otp_login',
    resource: 'session',
    details: `Authenticated via ${purpose === 'two_factor' ? '2FA' : 'OTP'} (${deviceLabel})`,
    ipAddress,
  });

  res.json({
    token,
    sessionId: session.id,
    user: serializeUser(user),
  });
});

// 4. Forgot Password & Reset Password
authRouter.post('/forgot-password', (req, res) => {
  const emailSchema = z.object({ email: z.string().email() });
  const parsed = emailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const user = findUserByEmail(parsed.data.email);
  if (!user) {
    res.json({
      sent: true,
      message: 'If an account exists, a password reset OTP has been sent.',
    });
    return;
  }

  createOtpChallenge(user.email, 'forgot_password');
  res.json({
    sent: true,
    message: 'Password reset code sent. Enter the 6-digit OTP to set a new password.',
  });
});

// 4B. Supabase Private Invite / Password Reset Link (no OTP or password in response)
authRouter.post('/request-reset-link', async (req, res) => {
  const emailSchema = z.object({ email: z.string().email() });
  const parsed = emailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const user = findUserByEmail(email);
  const supabase = getSupabaseAdmin();

  if (user && supabase) {
    // Try sending password reset email; if user isn't in Supabase Auth yet, invite them
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: env.FRONTEND_URL,
    });
    if (resetErr) {
      await supabase.auth.admin.inviteUserByEmail(email, {
        redirectTo: env.FRONTEND_URL,
      });
    }
    const { ipAddress } = getClientMeta(req);
    recordActivity({
      userId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'auth.supabase_reset_link_sent',
      resource: 'user_security',
      details: `Dispatched private Supabase invite/reset email to ${email}`,
      ipAddress,
    });
  }

  res.json({
    sent: true,
    message: `If ${INITIAL_ADMIN_EMAIL === email ? 'the admin account' : 'that staff account'} is registered, a private password setup/reset link has been emailed.`,
  });
});

authRouter.post('/reset-password', (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid password reset request.',
    });
    return;
  }

  const { email, code, newPassword } = parsed.data;
  const user = findUserByEmail(email);
  if (!user) {
    res.status(400).json({ error: 'Invalid email or verification code.' });
    return;
  }

  const check = verifyOtpChallenge({ email, purpose: 'forgot_password', code });
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  updateUserPassword(user, newPassword);
  const { ipAddress } = getClientMeta(req);
  recordActivity({
    userId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'auth.password_reset',
    resource: 'user_security',
    details: 'Password updated via OTP reset; all prior sessions revoked.',
    ipAddress,
  });

  res.json({ reset: true, message: 'Password updated successfully. Please sign in.' });
});

// 5. Authenticated Session & Security Endpoints
authRouter.use(requireAuth);

authRouter.get('/me', (req: AuthenticatedRequest, res) => {
  const user = req.user?.email ? findUserByEmail(req.user.email) : undefined;
  if (user) {
    res.json({ user: serializeUser(user), sessionId: req.sessionId ?? null });
    return;
  }
  res.json({ user: req.user, sessionId: req.sessionId ?? null });
});

authRouter.post('/logout', (req: AuthenticatedRequest, res) => {
  if (req.user && req.sessionId) {
    revokeSessionById(req.user.id, req.sessionId);
    const { ipAddress } = getClientMeta(req);
    recordActivity({
      userId: req.user.id,
      actorName: req.user.fullName,
      actorRole: req.user.role,
      action: 'auth.logout',
      resource: 'session',
      details: 'Signed out and revoked current session.',
      ipAddress,
    });
  }
  res.json({ loggedOut: true });
});

authRouter.patch('/2fa', (req: AuthenticatedRequest, res) => {
  const bodySchema = z.object({ enabled: z.boolean() });
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid 2FA toggle payload.' });
    return;
  }

  const user = req.user?.email ? findUserByEmail(req.user.email) : undefined;
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  toggleUserTwoFactor(user, parsed.data.enabled);
  const { ipAddress } = getClientMeta(req);
  recordActivity({
    userId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: parsed.data.enabled ? 'security.2fa_enabled' : 'security.2fa_disabled',
    resource: 'user_security',
    details: `Two-factor authentication ${parsed.data.enabled ? 'enabled' : 'disabled'}`,
    ipAddress,
  });

  res.json({ user: serializeUser(user) });
});

authRouter.get('/sessions', (req: AuthenticatedRequest, res) => {
  const sessions = listUserSessions(req.user!.id, req.sessionId);
  res.json({ sessions });
});

authRouter.delete('/sessions/:id', (req: AuthenticatedRequest, res) => {
  const sessionId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const revoked = revokeSessionById(req.user!.id, sessionId);
  if (!revoked) {
    res.status(404).json({ error: 'Active session not found.' });
    return;
  }
  const { ipAddress } = getClientMeta(req);
  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'security.session_revoked',
    resource: 'session',
    details: `Revoked session ${sessionId.slice(0, 8)}`,
    ipAddress,
  });
  res.json({ revoked: true });
});

authRouter.post('/sessions/revoke-others', (req: AuthenticatedRequest, res) => {
  const count = revokeOtherSessions(req.user!.id, req.sessionId ?? '');
  const { ipAddress } = getClientMeta(req);
  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'security.sessions_revoked_all',
    resource: 'session',
    details: `Revoked ${count} other active session(s)`,
    ipAddress,
  });
  res.json({ revokedCount: count });
});

authRouter.get('/login-history', (req: AuthenticatedRequest, res) => {
  const user = req.user?.email ? findUserByEmail(req.user.email) : undefined;
  const history = user ? getLoginHistoryForUser(user) : [];
  res.json({ history });
});

authRouter.get('/activity-logs', (req: AuthenticatedRequest, res) => {
  const user = req.user?.email ? findUserByEmail(req.user.email) : undefined;
  const logs = user ? getActivityLogsForUser(user) : [];
  res.json({ logs });
});

authRouter.get('/roles', requirePermission('roles:view'), (_req, res) => {
  res.json({ roles: ROLE_DEFINITIONS });
});

// 6. Admin-Only Staff Invite (Open staff signup is disabled; roles stored server-side)
authRouter.post('/staff', requirePermission('users:manage'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    email: z.string().email(),
    fullName: z.string().min(2).max(120),
    role: z.enum(['admin', 'doctor', 'receptionist', 'assistant']),
    specialtyTitle: z.string().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid staff payload.' });
    return;
  }

  const staff = registerStaffUser(parsed.data);
  const supabase = getSupabaseAdmin();
  if (supabase) {
    await supabase.auth.admin
      .inviteUserByEmail(staff.email, { redirectTo: env.FRONTEND_URL })
      .catch(() => {});
  }

  const { ipAddress } = getClientMeta(req);
  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'staff.invited',
    resource: 'staff_roles',
    details: `Assigned role '${staff.role}' to ${staff.email} and dispatched Supabase invite`,
    ipAddress,
  });

  res.status(201).json({
    user: serializeUser(staff),
    message: `Staff member ${staff.fullName} (${staff.role}) invited via Supabase Auth.`,
  });
});
