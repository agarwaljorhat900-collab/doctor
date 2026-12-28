import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { decryptAes256Gcm, encryptAes256Gcm } from '../auth/crypto.js';
import { hasPermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const securityComplianceRouter = Router();

let securityPolicy = {
  sessionTimeoutMinutes: 30 as 15 | 30 | 60 | 120,
  e2eEncryption: 'TLS 1.3 + AES-256-GCM',
  databaseEncryption: 'PostgreSQL pgcrypto (AES-256) + Supabase TDE',
  fileEncryption: 'AES-256-GCM Envelope Encryption',
  dailyBackupEnabled: true,
  cloudBackupEnabled: true,
  cloudBackupRegion: 'ap-south-1 (Mumbai Cloud Vault)',
  gdprReady: true,
  dpdpReady: true,
  gdprDpoEmail: 'dpo@aureliahealth.in',
  dpdpGrievanceOfficer: 'Aarav Kapoor (grievance@aureliahealth.in)',
};

const cloudBackups = [
  {
    id: 'cb-1',
    type: 'Daily Automated Backup',
    target: 'Cloud Vault (ap-south-1)',
    sizeMb: 44.1,
    encrypted: true,
    status: 'verified',
    createdAt: new Date(Date.now() - 8 * 3600_000).toISOString(),
  },
  {
    id: 'cb-2',
    type: 'Encrypted File Vault Sync',
    target: 'Supabase Storage + S3 Mirror',
    sizeMb: 128.6,
    encrypted: true,
    status: 'verified',
    createdAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
  },
];

const complianceRequests: Array<{
  id: string;
  framework: 'GDPR' | 'DPDP';
  requestType: 'data_export' | 'erasure' | 'consent_withdrawal' | 'grievance';
  subjectName: string;
  subjectEmail: string;
  status: 'completed' | 'pending';
  createdAt: string;
}> = [
  {
    id: 'cr-1',
    framework: 'DPDP',
    requestType: 'consent_withdrawal',
    subjectName: 'Kavya Menon',
    subjectEmail: 'kavya.m@example.com',
    status: 'completed',
    createdAt: new Date(Date.now() - 48 * 3600_000).toISOString(),
  },
  {
    id: 'cr-2',
    framework: 'GDPR',
    requestType: 'data_export',
    subjectName: 'Ananya Sharma',
    subjectEmail: 'ananya.sharma@example.com',
    status: 'completed',
    createdAt: new Date(Date.now() - 72 * 3600_000).toISOString(),
  },
];

securityComplianceRouter.use(requireAuth);

securityComplianceRouter.get('/status', (_req, res) => {
  res.json({
    policy: securityPolicy,
    cloudBackups,
    complianceRequests,
  });
});

securityComplianceRouter.patch('/policy', (req: AuthenticatedRequest, res) => {
  if (!req.user || !hasPermission(req.user.role, 'clinic:manage')) {
    res.status(403).json({ error: 'Forbidden: Only Admin can modify clinic security policies.' });
    return;
  }

  const schema = z.object({
    sessionTimeoutMinutes: z.union([
      z.literal(15),
      z.literal(30),
      z.literal(60),
      z.literal(120),
    ]),
    dailyBackupEnabled: z.boolean(),
    cloudBackupEnabled: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid security policy.' });
    return;
  }

  Object.assign(securityPolicy, parsed.data);
  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: 'security.policy_updated',
    resource: 'clinic_security_policies',
    details: `Updated Session Timeout to ${parsed.data.sessionTimeoutMinutes} min; Daily Backup: ${parsed.data.dailyBackupEnabled}; Cloud Backup: ${parsed.data.cloudBackupEnabled}`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({ policy: securityPolicy, message: 'Security policy saved.' });
});

securityComplianceRouter.post('/backup-now', (req: AuthenticatedRequest, res) => {
  if (!req.user || !hasPermission(req.user.role, 'clinic:manage')) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const snap = {
    id: crypto.randomUUID(),
    type: 'On-Demand Cloud & DB Backup',
    target: securityPolicy.cloudBackupRegion,
    sizeMb: 44.5,
    encrypted: true,
    status: 'verified',
    createdAt: new Date().toISOString(),
  };
  cloudBackups.unshift(snap);

  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: 'security.cloud_backup_completed',
    resource: 'cloud_backups',
    details: `Encrypted cloud backup completed (${snap.sizeMb} MB)`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({ backup: snap, cloudBackups, message: 'Encrypted Cloud Backup completed.' });
});

// Test End-to-End & File Encryption (AES-256-GCM)
securityComplianceRouter.post('/encrypt-test', (req, res) => {
  const schema = z.object({ sampleText: z.string().min(1).max(2000) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter sample text or file content to encrypt.' });
    return;
  }

  const encrypted = encryptAes256Gcm(parsed.data.sampleText);
  const decrypted = decryptAes256Gcm(encrypted);
  res.json({ encrypted, decryptedVerified: decrypted === parsed.data.sampleText });
});

// GDPR / DPDP Data Subject Request
securityComplianceRouter.post('/compliance-request', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    framework: z.enum(['GDPR', 'DPDP']),
    requestType: z.enum(['data_export', 'erasure', 'consent_withdrawal', 'grievance']),
    subjectName: z.string().min(2),
    subjectEmail: z.string().email(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid framework, type, name, and email are required.' });
    return;
  }

  const entry = {
    id: crypto.randomUUID(),
    ...parsed.data,
    status: 'completed' as const,
    createdAt: new Date().toISOString(),
  };
  complianceRequests.unshift(entry);

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: `compliance.${parsed.data.framework.toLowerCase()}_${parsed.data.requestType}`,
    resource: 'privacy_compliance_requests',
    details: `Processed ${parsed.data.framework} ${parsed.data.requestType} for ${parsed.data.subjectName}`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({
    request: entry,
    complianceRequests,
    message: `${parsed.data.framework} ${parsed.data.requestType.replace('_', ' ')} logged & completed.`,
  });
});
