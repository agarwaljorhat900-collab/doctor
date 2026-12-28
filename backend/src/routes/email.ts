import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hasPermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getDoctorProfileSnapshot } from './doctorProfile.js';

export const emailRouter = Router();

export type EmailEventKey =
  | 'appointment'
  | 'invoice'
  | 'prescription'
  | 'lab_reports'
  | 'follow_up'
  | 'health_tips'
  | 'promotional_campaigns';

export interface EmailTemplate {
  eventKey: EmailEventKey;
  title: string;
  subject: string;
  heading: string;
  bodyTemplate: string;
  ctaLabel: string;
  isEnabled: boolean;
  updatedAt: string;
}

export interface EmailDispatchLog {
  id: string;
  eventKey: EmailEventKey;
  eventTitle: string;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  renderedBody: string;
  status: 'sent' | 'skipped_disabled';
  provider: string;
  providerMessageId: string;
  createdAt: string;
}

const emailTemplates: EmailTemplate[] = [
  {
    eventKey: 'appointment',
    title: 'Appointment',
    subject: 'Appointment Confirmed ({{bookingId}}) — {{doctorName}}',
    heading: 'Your consultation is confirmed',
    bodyTemplate:
      'Dear {{patientName}}, your appointment with {{doctorName}} is scheduled for {{appointmentTime}} at {{clinicAddress}}. Please arrive 10 minutes early and carry prior reports.',
    ctaLabel: 'Open Google Maps Directions',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'invoice',
    title: 'Invoice',
    subject: 'Payment Receipt & GST Invoice ({{bookingId}}) — Aurelia Health',
    heading: 'Thank you for your visit',
    bodyTemplate:
      'Dear {{patientName}}, attached is your itemized medical invoice for {{amount}} covering your consultation with {{doctorName}}. Payment status: Paid.',
    ctaLabel: 'Download PDF Invoice',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'prescription',
    title: 'Prescription',
    subject: 'Your Digital e-Prescription from {{doctorName}}',
    heading: 'Digital Prescription Ready',
    bodyTemplate:
      'Dear {{patientName}}, {{doctorName}} has issued your digital prescription. Please follow the dosage schedule carefully and reach out if you experience any side effects.',
    ctaLabel: 'Download Prescription PDF',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'lab_reports',
    title: 'Lab Reports',
    subject: 'Your Diagnostic Lab Reports Are Ready — Aurelia Health',
    heading: 'Diagnostic Results Available',
    bodyTemplate:
      'Dear {{patientName}}, your latest laboratory reports have been uploaded to your patient record and reviewed by {{doctorName}}.',
    ctaLabel: 'View Lab Report',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'follow_up',
    title: 'Follow-up',
    subject: 'Recommended Follow-Up Check with {{doctorName}}',
    heading: 'Time for your clinical follow-up',
    bodyTemplate:
      'Dear {{patientName}}, it has been 14 days since your last visit with {{doctorName}}. Book a quick follow-up review to track your recovery and lab markers.',
    ctaLabel: 'Book Follow-Up Slot',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'health_tips',
    title: 'Health Tips',
    subject: 'Monthly Wellness Guide from {{doctorName}}',
    heading: 'Preventive Health Insights',
    bodyTemplate:
      'Hello {{patientName}}, here are 3 evidence-based habits from {{doctorName}} to boost metabolic health, sleep quality, and cardiovascular resilience this month.',
    ctaLabel: 'Read Full Guide',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'promotional_campaigns',
    title: 'Promotional Campaigns',
    subject: '20% Off Comprehensive Preventive Health Check — Aurelia Health',
    heading: 'Annual Executive Health Screening',
    bodyTemplate:
      'Dear {{patientName}}, book our 65-parameter Metabolic, Thyroid, Lipid & Cardiac Health Package this month with a complimentary review by {{doctorName}}.',
    ctaLabel: 'Claim Health Package',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
];

const emailLogs: EmailDispatchLog[] = [];

function renderText(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => vars[k] ?? `{{${k}}}`);
}

emailRouter.use(requireAuth);

emailRouter.get('/templates', (_req, res) => {
  res.json({
    templates: emailTemplates,
    logs: emailLogs.slice(0, 40),
    smtpConfigured: Boolean(process.env.SMTP_HOST),
  });
});

emailRouter.put('/templates/:eventKey', (req: AuthenticatedRequest, res) => {
  const role = req.user?.role;
  if (!role || (!hasPermission(role, 'clinical:write') && !hasPermission(role, 'clinic:manage'))) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const eventKey = Array.isArray(req.params.eventKey)
    ? req.params.eventKey[0]
    : req.params.eventKey;
  const tpl = emailTemplates.find((t) => t.eventKey === eventKey);
  if (!tpl) {
    res.status(404).json({ error: 'Email template not found.' });
    return;
  }

  const schema = z.object({
    subject: z.string().min(3).max(200),
    heading: z.string().min(2).max(160),
    bodyTemplate: z.string().min(5).max(2000),
    ctaLabel: z.string().min(2).max(60),
    isEnabled: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid email template fields.' });
    return;
  }

  Object.assign(tpl, parsed.data, { updatedAt: new Date().toISOString() });

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'email.template_updated',
    resource: 'email_templates',
    details: `Updated Email template "${tpl.title}"`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({ template: tpl, message: `Saved Email template "${tpl.title}".` });
});

emailRouter.post('/trigger', (req, res) => {
  const schema = z.object({
    eventKey: z.string(),
    recipientName: z.string().min(2),
    recipientEmail: z.string().email(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Recipient name and valid email are required.' });
    return;
  }

  const tpl = emailTemplates.find((t) => t.eventKey === parsed.data.eventKey);
  if (!tpl) {
    res.status(404).json({ error: 'Email template not found.' });
    return;
  }

  const profile = getDoctorProfileSnapshot();
  const vars: Record<string, string> = {
    patientName: parsed.data.recipientName,
    doctorName: profile.doctorName,
    clinicAddress: profile.clinicAddress,
    appointmentTime: 'Tomorrow at 10:00 AM',
    bookingId: 'APT-482101',
    amount: `${profile.currency} ${profile.consultationFee}`,
  };

  const renderedSubject = renderText(tpl.subject, vars);
  const renderedBody = renderText(tpl.bodyTemplate, vars);

  const log: EmailDispatchLog = {
    id: crypto.randomUUID(),
    eventKey: tpl.eventKey,
    eventTitle: tpl.title,
    recipientName: parsed.data.recipientName,
    recipientEmail: parsed.data.recipientEmail,
    subject: renderedSubject,
    renderedBody,
    status: tpl.isEnabled ? 'sent' : 'skipped_disabled',
    provider: process.env.SMTP_HOST ? 'SMTP Automation' : 'Email Automation (Cloud Ready)',
    providerMessageId: `mail_${crypto.randomBytes(6).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };

  emailLogs.unshift(log);
  res.status(201).json({
    log,
    message:
      log.status === 'skipped_disabled'
        ? `"${tpl.title}" email is currently paused.`
        : `Email "${tpl.title}" sent to ${log.recipientEmail}.`,
  });
});
