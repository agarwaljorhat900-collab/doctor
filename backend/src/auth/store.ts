import crypto from 'node:crypto';
import {
  generateOtp,
  generateSessionToken,
  hashPassword,
  sha256,
  verifyPassword,
} from './crypto.js';
import { ROLE_DEFINITIONS, type UserRole } from './rbac.js';

export interface StoredUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  passwordHash: string;
  twoFactorEnabled: boolean;
  passwordUpdatedAt: string;
  specialtyTitle: string;
}

export interface StoredSession {
  id: string;
  userId: string;
  tokenHash: string;
  deviceLabel: string;
  ipAddress: string;
  rememberMe: boolean;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface OtpChallenge {
  id: string;
  email: string;
  purpose: 'login_otp' | 'forgot_password' | 'two_factor';
  codeHash: string;
  devPlainCode: string; // Exposed only in non-production responses for local testing
  attempts: number;
  expiresAt: string;
  consumedAt: string | null;
}

export interface LoginHistoryEntry {
  id: string;
  userId: string | null;
  email: string;
  role: UserRole | null;
  status: 'success' | 'failed' | 'otp_required';
  method: 'password' | 'otp' | 'two_factor';
  ipAddress: string;
  deviceLabel: string;
  failureReason?: string;
  createdAt: string;
}

export interface ActivityLogEntry {
  id: string;
  userId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  resource: string;
  details: string;
  ipAddress: string;
  createdAt: string;
}

// Seeded users with scrypt-encrypted passwords (default demo password: "Password@123")
const DEFAULT_SEED_PASSWORD = 'Password@123';

const users: StoredUser[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'admin@curaos.health',
    fullName: 'Aarav Kapoor',
    role: 'admin',
    passwordHash: hashPassword(DEFAULT_SEED_PASSWORD),
    twoFactorEnabled: false,
    passwordUpdatedAt: new Date(Date.now() - 10 * 86400_000).toISOString(),
    specialtyTitle: 'Clinic Administrator',
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    email: 'doctor@curaos.health',
    fullName: 'Dr. Arjun Mehta',
    role: 'doctor',
    passwordHash: hashPassword(DEFAULT_SEED_PASSWORD),
    twoFactorEnabled: false,
    passwordUpdatedAt: new Date(Date.now() - 14 * 86400_000).toISOString(),
    specialtyTitle: 'Senior Consultant Physician',
  },
  {
    id: '00000000-0000-0000-0000-000000000003',
    email: 'receptionist@curaos.health',
    fullName: 'Priya Nair',
    role: 'receptionist',
    passwordHash: hashPassword(DEFAULT_SEED_PASSWORD),
    twoFactorEnabled: false,
    passwordUpdatedAt: new Date(Date.now() - 21 * 86400_000).toISOString(),
    specialtyTitle: 'Front Desk Coordinator',
  },
  {
    id: '00000000-0000-0000-0000-000000000004',
    email: 'assistant@curaos.health',
    fullName: 'Rohan Verma',
    role: 'assistant',
    passwordHash: hashPassword(DEFAULT_SEED_PASSWORD),
    twoFactorEnabled: false,
    passwordUpdatedAt: new Date(Date.now() - 7 * 86400_000).toISOString(),
    specialtyTitle: 'Clinical Nursing Assistant',
  },
  {
    id: '00000000-0000-0000-0000-000000000005',
    email: 'agarwaljorhat.900@gmail.com',
    fullName: 'Dr. Agarwal (Demo Owner)',
    role: 'admin',
    passwordHash: hashPassword(DEFAULT_SEED_PASSWORD),
    twoFactorEnabled: false,
    passwordUpdatedAt: new Date(Date.now() - 1 * 86400_000).toISOString(),
    specialtyTitle: 'Clinic Owner & Admin',
  },
];

const sessions: StoredSession[] = [];
const otpChallenges: OtpChallenge[] = [];
const loginHistory: LoginHistoryEntry[] = [
  {
    id: crypto.randomUUID(),
    userId: '00000000-0000-0000-0000-000000000002',
    email: 'doctor@curaos.health',
    role: 'doctor',
    status: 'success',
    method: 'password',
    ipAddress: '103.21.58.14',
    deviceLabel: 'Chrome on macOS',
    createdAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
  },
  {
    id: crypto.randomUUID(),
    userId: '00000000-0000-0000-0000-000000000003',
    email: 'receptionist@curaos.health',
    role: 'receptionist',
    status: 'success',
    method: 'otp',
    ipAddress: '103.21.58.19',
    deviceLabel: 'Safari on iPadOS',
    createdAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
  },
];

const activityLogs: ActivityLogEntry[] = [
  {
    id: crypto.randomUUID(),
    userId: '00000000-0000-0000-0000-000000000001',
    actorName: 'Aarav Kapoor',
    actorRole: 'admin',
    action: 'rbac.policy_initialized',
    resource: 'role_permissions',
    details: 'Initialized 4 clinical RBAC roles (Admin, Doctor, Receptionist, Assistant)',
    ipAddress: '127.0.0.1',
    createdAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
  },
];

export function parseDeviceLabel(userAgent?: string): string {
  if (!userAgent) return 'Web Browser';
  const browser = userAgent.includes('Edg')
    ? 'Edge'
    : userAgent.includes('Chrome')
    ? 'Chrome'
    : userAgent.includes('Firefox')
    ? 'Firefox'
    : userAgent.includes('Safari')
    ? 'Safari'
    : 'Browser';

  const os = userAgent.includes('Windows')
    ? 'Windows'
    : userAgent.includes('Mac OS')
    ? 'macOS'
    : userAgent.includes('iPhone') || userAgent.includes('iPad')
    ? 'iOS'
    : userAgent.includes('Android')
    ? 'Android'
    : userAgent.includes('Linux')
    ? 'Linux'
    : 'Desktop';

  return `${browser} on ${os}`;
}

export function findUserByEmail(email: string): StoredUser | undefined {
  return users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
}

export function findUserById(id: string): StoredUser | undefined {
  return users.find((u) => u.id === id);
}

export function createSession(params: {
  user: StoredUser;
  rememberMe: boolean;
  ipAddress: string;
  deviceLabel: string;
}): { token: string; session: StoredSession } {
  const token = generateSessionToken();
  const ttlMs = params.rememberMe ? 30 * 86400_000 : 24 * 3600_000;
  const now = Date.now();
  const session: StoredSession = {
    id: crypto.randomUUID(),
    userId: params.user.id,
    tokenHash: sha256(token),
    deviceLabel: params.deviceLabel,
    ipAddress: params.ipAddress,
    rememberMe: params.rememberMe,
    createdAt: new Date(now).toISOString(),
    lastActiveAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString(),
    revokedAt: null,
  };
  sessions.unshift(session);
  return { token, session };
}

export function validateSessionToken(token: string): {
  user: StoredUser;
  session: StoredSession;
} | null {
  const tokenHash = sha256(token);
  const session = sessions.find((s) => s.tokenHash === tokenHash);
  if (!session || session.revokedAt) return null;
  if (new Date(session.expiresAt).getTime() < Date.now()) return null;

  const user = findUserById(session.userId);
  if (!user) return null;

  session.lastActiveAt = new Date().toISOString();
  return { user, session };
}

export function createOtpChallenge(
  email: string,
  purpose: OtpChallenge['purpose']
): OtpChallenge {
  const code = generateOtp();
  const challenge: OtpChallenge = {
    id: crypto.randomUUID(),
    email: email.trim().toLowerCase(),
    purpose,
    codeHash: sha256(code),
    devPlainCode: code,
    attempts: 0,
    expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    consumedAt: null,
  };
  otpChallenges.unshift(challenge);
  return challenge;
}

export function verifyOtpChallenge(params: {
  email: string;
  purpose: OtpChallenge['purpose'];
  code: string;
}): { ok: boolean; error?: string } {
  const challenge = otpChallenges.find(
    (c) =>
      c.email === params.email.trim().toLowerCase() &&
      c.purpose === params.purpose &&
      !c.consumedAt
  );

  if (!challenge) {
    return { ok: false, error: 'No active OTP found. Please request a new code.' };
  }
  if (new Date(challenge.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: 'OTP has expired. Please request a new code.' };
  }
  if (challenge.attempts >= 5) {
    return { ok: false, error: 'Too many failed OTP attempts. Request a new code.' };
  }

  challenge.attempts += 1;
  if (sha256(params.code.trim()) !== challenge.codeHash) {
    return { ok: false, error: 'Invalid verification code.' };
  }

  challenge.consumedAt = new Date().toISOString();
  return { ok: true };
}

export function recordLoginAttempt(entry: Omit<LoginHistoryEntry, 'id' | 'createdAt'>): void {
  loginHistory.unshift({
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
}

export function recordActivity(entry: Omit<ActivityLogEntry, 'id' | 'createdAt'>): void {
  activityLogs.unshift({
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
}

export function listUserSessions(userId: string, currentSessionId?: string) {
  return sessions
    .filter((s) => s.userId === userId && !s.revokedAt)
    .map((s) => ({
      id: s.id,
      deviceLabel: s.deviceLabel,
      ipAddress: s.ipAddress,
      rememberMe: s.rememberMe,
      createdAt: s.createdAt,
      lastActiveAt: s.lastActiveAt,
      expiresAt: s.expiresAt,
      isCurrent: s.id === currentSessionId,
    }));
}

export function revokeSessionById(userId: string, sessionId: string): boolean {
  const target = sessions.find((s) => s.id === sessionId && s.userId === userId && !s.revokedAt);
  if (!target) return false;
  target.revokedAt = new Date().toISOString();
  return true;
}

export function revokeOtherSessions(userId: string, keepSessionId: string): number {
  let count = 0;
  for (const s of sessions) {
    if (s.userId === userId && s.id !== keepSessionId && !s.revokedAt) {
      s.revokedAt = new Date().toISOString();
      count += 1;
    }
  }
  return count;
}

export function updateUserPassword(user: StoredUser, newPassword: string): void {
  user.passwordHash = hashPassword(newPassword);
  user.passwordUpdatedAt = new Date().toISOString();
  // Security best practice: revoke all existing sessions on password reset
  for (const s of sessions) {
    if (s.userId === user.id && !s.revokedAt) {
      s.revokedAt = new Date().toISOString();
    }
  }
}

export function toggleUserTwoFactor(user: StoredUser, enabled: boolean): void {
  user.twoFactorEnabled = enabled;
}

export function getLoginHistoryForUser(user: StoredUser): LoginHistoryEntry[] {
  if (user.role === 'admin') {
    return loginHistory.slice(0, 50);
  }
  return loginHistory.filter((h) => h.userId === user.id).slice(0, 30);
}

export function getActivityLogsForUser(user: StoredUser): ActivityLogEntry[] {
  if (user.role === 'admin') {
    return activityLogs.slice(0, 60);
  }
  return activityLogs.filter((a) => a.userId === user.id).slice(0, 30);
}

export function serializeUser(user: StoredUser) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    specialtyTitle: user.specialtyTitle,
    twoFactorEnabled: user.twoFactorEnabled,
    passwordUpdatedAt: user.passwordUpdatedAt,
    permissions: ROLE_DEFINITIONS[user.role].permissions,
  };
}

export { verifyPassword };
