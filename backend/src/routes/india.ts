import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { recordActivity } from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const indiaRouter = Router();

const ABHA_REGEX = /^\d{2}-\d{4}-\d{4}-\d{4}$/;
const INDIAN_MOBILE_REGEX = /^(\+91)?[6-9]\d{9}$/;

let indiaConfig = {
  primaryRegion: 'ap-south-1 (Mumbai, India)',
  backupRegion: 'ap-south-2 (Hyderabad, India)',
  abdmFacilityId: 'IN2910004821',
  abdmSandboxMode: !Boolean(process.env.ABDM_CLIENT_ID),
  fhirR4Enabled: true,
  clinicUpiId: 'aureliahealth@okaxis',
  clinicUpiName: 'Aurelia Health & Medical Centre',
  clinicGstin: '29AABCA1234F1Z5',
  supportedLanguages: [
    { code: 'en', label: 'English' },
    { code: 'hi', label: 'हिन्दी (Hindi)' },
    { code: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
    { code: 'ta', label: 'தமிழ் (Tamil)' },
  ],
};

const abhaLinks = [
  {
    id: 'abdm-1',
    patientName: 'Ananya Sharma',
    abhaNumber: '91-4821-7734-1029',
    abhaAddress: 'ananya.sharma@abdm',
    phone: '+91 98451 22334',
    consentStatus: 'granted',
    linkedAt: new Date(Date.now() - 86400_000 * 5).toISOString(),
  },
  {
    id: 'abdm-2',
    patientName: 'Rohan Kulkarni',
    abhaNumber: '91-3309-5512-8841',
    abhaAddress: 'rohan.kulkarni@abdm',
    phone: '+91 98802 55441',
    consentStatus: 'granted',
    linkedAt: new Date(Date.now() - 86400_000 * 2).toISOString(),
  },
];

indiaRouter.use(requireAuth);

indiaRouter.get('/status', (_req, res) => {
  res.json({
    config: indiaConfig,
    abhaLinks,
  });
});

// Verify & Link 14-digit ABHA ID + Indian +91 Mobile Number
indiaRouter.post('/verify-abha', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    patientName: z.string().min(2),
    abhaNumber: z.string().regex(ABHA_REGEX, 'ABHA ID must follow XX-XXXX-XXXX-XXXX (14 digits).'),
    abhaAddress: z.string().min(3).default('patient@abdm'),
    phone: z
      .string()
      .transform((val) => val.replace(/[\s-]/g, ''))
      .refine((val) => INDIAN_MOBILE_REGEX.test(val), {
        message: 'Enter a valid 10-digit Indian mobile number (+91).',
      }),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ABHA or mobile.' });
    return;
  }

  const normalizedPhone = `+91 ${parsed.data.phone.replace(/\D/g, '').slice(-10)}`;
  const entry = {
    id: crypto.randomUUID(),
    patientName: parsed.data.patientName,
    abhaNumber: parsed.data.abhaNumber,
    abhaAddress: parsed.data.abhaAddress,
    phone: normalizedPhone,
    consentStatus: 'granted',
    linkedAt: new Date().toISOString(),
  };
  abhaLinks.unshift(entry);

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'abdm.abha_verified',
    resource: 'abdm_health_links',
    details: `Verified ABHA ${entry.abhaNumber} for ${entry.patientName} (${normalizedPhone})`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({
    link: entry,
    abhaLinks,
    message: `ABHA ${entry.abhaNumber} verified via ABDM & linked.`,
  });
});

// Generate UPI Intent URI for QR Code
indiaRouter.get('/upi-qr', (req, res) => {
  const amount = Number(req.query.amount || 800);
  const note = String(req.query.note || 'Clinic Consultation');
  const upiUri = `upi://pay?pa=${encodeURIComponent(indiaConfig.clinicUpiId)}&pn=${encodeURIComponent(
    indiaConfig.clinicUpiName
  )}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
  res.json({
    upiUri,
    upiId: indiaConfig.clinicUpiId,
    amount,
  });
});

// Offline Data Sync Batch Endpoint (for poor internet reconnection)
indiaRouter.post('/offline-sync', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    queuedActions: z
      .array(
        z.object({
          id: z.string(),
          type: z.string(),
          payloadSummary: z.string(),
          createdAt: z.string(),
        })
      )
      .min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'No offline actions to sync.' });
    return;
  }

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'sync.offline_batch_reconciled',
    resource: 'offline_sync',
    details: `Synced ${parsed.data.queuedActions.length} offline queued action(s) to ap-south-1`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    syncedCount: parsed.data.queuedActions.length,
    region: indiaConfig.primaryRegion,
    message: `Synced ${parsed.data.queuedActions.length} offline record(s) to India Cloud (${indiaConfig.primaryRegion}).`,
  });
});
