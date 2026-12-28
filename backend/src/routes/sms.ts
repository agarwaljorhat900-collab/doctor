import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hasPermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getDoctorProfileSnapshot } from './doctorProfile.js';

export const smsRouter = Router();

export type SmsEventKey =
  | 'appointment_reminder'
  | 'confirmation'
  | 'cancellation'
  | 'reschedule'
  | 'medicine_reminder'
  | 'feedback_request'
  | 'pending_payment_reminder';

export interface SmsTemplate {
  eventKey: SmsEventKey;
  title: string;
  dltTemplateId: string;
  bodyTemplate: string;
  isEnabled: boolean;
  updatedAt: string;
}

export interface SmsDispatchLog {
  id: string;
  eventKey: SmsEventKey;
  eventTitle: string;
  recipientName: string;
  recipientPhone: string;
  renderedMessage: string;
  segments: number;
  status: 'sent' | 'skipped_disabled';
  provider: string;
  providerMessageId: string;
  createdAt: string;
}

const smsTemplates: SmsTemplate[] = [
  {
    eventKey: 'appointment_reminder',
    title: 'Appointment Reminder',
    dltTemplateId: 'DLT-1107169001',
    bodyTemplate:
      'Reminder: {{patientName}}, your visit with {{doctorName}} is on {{appointmentTime}} ({{bookingId}}). Map: {{mapsLink}} - Aurelia Health',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'confirmation',
    title: 'Confirmation',
    dltTemplateId: 'DLT-1107169002',
    bodyTemplate:
      'Confirmed {{bookingId}}: {{patientName}} with {{doctorName}} on {{appointmentTime}}. Addr: {{clinicAddress}}. Arrive 10m early.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'cancellation',
    title: 'Cancellation',
    dltTemplateId: 'DLT-1107169003',
    bodyTemplate:
      'Cancelled: {{patientName}}, your appointment {{bookingId}} on {{appointmentTime}} is cancelled. Call us to rebook. - Aurelia Health',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'reschedule',
    title: 'Reschedule',
    dltTemplateId: 'DLT-1107169004',
    bodyTemplate:
      'Rescheduled {{bookingId}}: {{patientName}}, new slot with {{doctorName}} is {{appointmentTime}}. Map: {{mapsLink}}',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'medicine_reminder',
    title: 'Medicine Reminder',
    dltTemplateId: 'DLT-1107169005',
    bodyTemplate:
      'Medicine Reminder: {{patientName}}, please take your prescribed dose on time as advised by {{doctorName}}. - Aurelia Health',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'feedback_request',
    title: 'Feedback Request',
    dltTemplateId: 'DLT-1107169006',
    bodyTemplate:
      'Thank you for visiting {{doctorName}}, {{patientName}}! Share your feedback on our care at Aurelia Health.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'pending_payment_reminder',
    title: 'Pending Payment Reminder',
    dltTemplateId: 'DLT-1107169007',
    bodyTemplate:
      'Payment Reminder: {{patientName}}, invoice {{bookingId}} for {{amount}} is pending at Aurelia Health.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
];

const smsLogs: SmsDispatchLog[] = [];

function renderSms(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => vars[k] ?? `{{${k}}}`);
}

export async function dispatchSmsAutomation(params: {
  eventKey: SmsEventKey;
  recipientName: string;
  recipientPhone: string;
  variables?: Record<string, string>;
}): Promise<SmsDispatchLog> {
  const tpl = smsTemplates.find((t) => t.eventKey === params.eventKey);
  const profile = getDoctorProfileSnapshot();
  const vars: Record<string, string> = {
    patientName: params.recipientName,
    doctorName: profile.doctorName,
    clinicAddress: profile.clinicAddress,
    mapsLink: profile.googleMapsUrl,
    appointmentTime: 'Tomorrow 10:00 AM',
    bookingId: 'APT-482101',
    amount: 'INR 800',
    ...params.variables,
  };

  const renderedMessage = tpl ? renderSms(tpl.bodyTemplate, vars) : `Hello ${params.recipientName}`;
  const segments = Math.max(1, Math.ceil(renderedMessage.length / 160));

  const log: SmsDispatchLog = {
    id: crypto.randomUUID(),
    eventKey: params.eventKey,
    eventTitle: tpl?.title ?? params.eventKey,
    recipientName: params.recipientName,
    recipientPhone: params.recipientPhone,
    renderedMessage,
    segments,
    status: tpl && !tpl.isEnabled ? 'skipped_disabled' : 'sent',
    provider: process.env.SMS_PROVIDER_NAME || 'SMS Gateway (Cloud Ready)',
    providerMessageId: `sms_${crypto.randomBytes(6).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };

  smsLogs.unshift(log);
  return log;
}

smsRouter.use(requireAuth);

smsRouter.get('/templates', (_req, res) => {
  res.json({
    templates: smsTemplates,
    logs: smsLogs.slice(0, 40),
    providerConfigured: Boolean(process.env.SMS_API_KEY),
  });
});

smsRouter.put('/templates/:eventKey', (req: AuthenticatedRequest, res) => {
  const role = req.user?.role;
  if (!role || (!hasPermission(role, 'clinical:write') && !hasPermission(role, 'clinic:manage'))) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const eventKey = Array.isArray(req.params.eventKey)
    ? req.params.eventKey[0]
    : req.params.eventKey;
  const tpl = smsTemplates.find((t) => t.eventKey === eventKey);
  if (!tpl) {
    res.status(404).json({ error: 'SMS template not found.' });
    return;
  }

  const schema = z.object({
    bodyTemplate: z.string().min(5).max(480),
    dltTemplateId: z.string().max(60).optional(),
    isEnabled: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid SMS template.' });
    return;
  }

  tpl.bodyTemplate = parsed.data.bodyTemplate;
  if (parsed.data.dltTemplateId !== undefined) tpl.dltTemplateId = parsed.data.dltTemplateId;
  tpl.isEnabled = parsed.data.isEnabled;
  tpl.updatedAt = new Date().toISOString();

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'sms.template_updated',
    resource: 'sms_templates',
    details: `Updated SMS template "${tpl.title}"`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({ template: tpl, message: `Saved SMS template "${tpl.title}".` });
});

smsRouter.post('/trigger', async (req, res) => {
  const schema = z.object({
    eventKey: z.string(),
    recipientName: z.string().min(2),
    recipientPhone: z.string().min(7),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Recipient name and phone are required.' });
    return;
  }

  const log = await dispatchSmsAutomation({
    eventKey: parsed.data.eventKey as SmsEventKey,
    recipientName: parsed.data.recipientName,
    recipientPhone: parsed.data.recipientPhone,
  });

  res.status(201).json({
    log,
    message:
      log.status === 'skipped_disabled'
        ? `"${log.eventTitle}" SMS is currently paused.`
        : `SMS "${log.eventTitle}" sent to ${log.recipientPhone} (${log.segments} segment).`,
  });
});
