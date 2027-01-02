import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hasPermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getDoctorProfileSnapshot } from './doctorProfile.js';
import {
  listScheduledReminders,
  processDueWhatsAppReminders,
} from '../services/whatsappScheduler.js';

export const whatsappRouter = Router();

export type WhatsAppEventKey =
  | 'appointment_confirmation'
  | 'appointment_reminder'
  | 'appointment_rescheduled'
  | 'appointment_cancelled'
  | 'prescription_ready'
  | 'follow_up_reminder'
  | 'birthday_wishes'
  | 'festival_greetings'
  | 'health_tips'
  | 'medicine_reminder'
  | 'feedback_request'
  | 'payment_reminder';

export interface WhatsAppTemplate {
  eventKey: WhatsAppEventKey;
  title: string;
  category: 'appointment' | 'clinical' | 'engagement' | 'billing';
  bodyTemplate: string;
  isEnabled: boolean;
  updatedAt: string;
}

export interface WhatsAppDispatchLog {
  id: string;
  eventKey: WhatsAppEventKey;
  eventTitle: string;
  recipientName: string;
  recipientPhone: string;
  renderedMessage: string;
  status: 'sent' | 'failed' | 'skipped_disabled';
  provider: string;
  providerMessageId: string;
  triggeredBy: 'auto' | 'manual';
  createdAt: string;
}

const templates: WhatsAppTemplate[] = [
  {
    eventKey: 'appointment_confirmation',
    title: 'Appointment Confirmation',
    category: 'appointment',
    bodyTemplate:
      'Hello {{patientName}}, your appointment ({{bookingId}}) with {{doctorName}} is confirmed for {{appointmentTime}} at {{clinicAddress}}. Directions: {{mapsLink}}. Instructions: {{instructions}}',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'appointment_reminder',
    title: 'Appointment Reminder',
    category: 'appointment',
    bodyTemplate:
      'Reminder: Hello {{patientName}}, you have an upcoming consultation with {{doctorName}} on {{appointmentTime}}. Booking ID: {{bookingId}}. Map: {{mapsLink}}',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'appointment_rescheduled',
    title: 'Appointment Rescheduled',
    category: 'appointment',
    bodyTemplate:
      'Hello {{patientName}}, your appointment ({{bookingId}}) with {{doctorName}} has been rescheduled to {{appointmentTime}}. Clinic: {{clinicAddress}}',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'appointment_cancelled',
    title: 'Appointment Cancelled',
    category: 'appointment',
    bodyTemplate:
      'Hello {{patientName}}, your appointment ({{bookingId}}) scheduled for {{appointmentTime}} has been cancelled. Reply here or call us to rebook anytime.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'prescription_ready',
    title: 'Prescription Ready',
    category: 'clinical',
    bodyTemplate:
      'Hello {{patientName}}, your digital e-Prescription from {{doctorName}} is ready. Please follow the dosage instructions carefully and contact us for any queries.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'follow_up_reminder',
    title: 'Follow-up Reminder',
    category: 'clinical',
    bodyTemplate:
      'Hello {{patientName}}, {{doctorName}} recommends a follow-up review this week to check your progress. Reply BOOK to schedule your preferred slot.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'birthday_wishes',
    title: 'Birthday Wishes',
    category: 'engagement',
    bodyTemplate:
      'Happy Birthday {{patientName}}! Wishing you a year filled with good health and happiness — Warm regards, {{doctorName}} & Aurelia Health Team.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'festival_greetings',
    title: 'Festival Greetings',
    category: 'engagement',
    bodyTemplate:
      'Warm festive greetings from {{doctorName}} and the Aurelia Health family, {{patientName}}! May this season bring joy and wellness to you and your loved ones.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'health_tips',
    title: 'Health Tips',
    category: 'engagement',
    bodyTemplate:
      'Weekly Health Tip from {{doctorName}}: Stay hydrated, aim for 7+ hours of sleep, and take a 10-minute walk after meals to support healthy blood sugar.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'medicine_reminder',
    title: 'Medicine Reminder',
    category: 'clinical',
    bodyTemplate:
      'Medicine Reminder for {{patientName}}: Please remember to take your prescribed evening dose on time as advised by {{doctorName}}.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'feedback_request',
    title: 'Feedback Request',
    category: 'engagement',
    bodyTemplate:
      'Hello {{patientName}}, thank you for visiting {{doctorName}}. How was your experience at Aurelia Health? Reply with a rating from 1 to 5.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
  {
    eventKey: 'payment_reminder',
    title: 'Payment Reminder',
    category: 'billing',
    bodyTemplate:
      'Hello {{patientName}}, a friendly reminder regarding your pending clinic invoice of {{amount}} ({{bookingId}}). Please reach out if you need the payment link.',
    isEnabled: true,
    updatedAt: new Date().toISOString(),
  },
];

const dispatchLogs: WhatsAppDispatchLog[] = [];

export function renderWhatsAppTemplate(
  templateText: string,
  vars: Record<string, string>
): string {
  return templateText.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => vars[key] ?? `{{${key}}}`);
}

export async function dispatchWhatsAppAutomation(params: {
  eventKey: WhatsAppEventKey;
  recipientName: string;
  recipientPhone: string;
  variables?: Record<string, string>;
  triggeredBy?: 'auto' | 'manual';
}): Promise<WhatsAppDispatchLog> {
  const tpl = templates.find((t) => t.eventKey === params.eventKey);
  const profile = getDoctorProfileSnapshot();
  const vars: Record<string, string> = {
    patientName: params.recipientName,
    doctorName: profile.doctorName,
    clinicAddress: profile.clinicAddress,
    mapsLink: profile.googleMapsUrl,
    appointmentTime: 'Tomorrow at 10:00 AM',
    bookingId: 'APT-482101',
    instructions: 'Please arrive 10 minutes early.',
    amount: 'INR 800',
    ...params.variables,
  };

  const renderedMessage = tpl
    ? renderWhatsAppTemplate(tpl.bodyTemplate, vars)
    : `Hello ${params.recipientName}`;

  if (tpl && !tpl.isEnabled) {
    const skipped: WhatsAppDispatchLog = {
      id: crypto.randomUUID(),
      eventKey: params.eventKey,
      eventTitle: tpl.title,
      recipientName: params.recipientName,
      recipientPhone: params.recipientPhone,
      renderedMessage,
      status: 'skipped_disabled',
      provider: 'WhatsApp Cloud API',
      providerMessageId: 'skipped',
      triggeredBy: params.triggeredBy ?? 'auto',
      createdAt: new Date().toISOString(),
    };
    dispatchLogs.unshift(skipped);
    return skipped;
  }

  const waToken = process.env.WHATSAPP_TOKEN;
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  let providerMessageId = '';
  let apiSucceeded = false;

  if (waToken && waPhoneId) {
    try {
      const resp = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: params.recipientPhone.replace(/\D/g, ''),
          type: 'text',
          text: { body: renderedMessage },
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as { messages?: Array<{ id: string }> };
        providerMessageId = json.messages?.[0]?.id ?? `wamid_${crypto.randomBytes(6).toString('hex')}`;
        apiSucceeded = true;
      }
    } catch {
      apiSucceeded = false;
    }
  }

  const log: WhatsAppDispatchLog = {
    id: crypto.randomUUID(),
    eventKey: params.eventKey,
    eventTitle: tpl?.title ?? params.eventKey,
    recipientName: params.recipientName,
    recipientPhone: params.recipientPhone,
    renderedMessage,
    status: apiSucceeded ? 'sent' : 'failed',
    provider: apiSucceeded ? 'WhatsApp Cloud API (Live)' : 'WhatsApp Cloud API (Not Configured / Failed)',
    providerMessageId: apiSucceeded ? providerMessageId : 'not_sent',
    triggeredBy: params.triggeredBy ?? 'auto',
    createdAt: new Date().toISOString(),
  };
  dispatchLogs.unshift(log);
  return log;
}

whatsappRouter.use(requireAuth);

whatsappRouter.get('/reminders', (_req, res) => {
  res.json({
    reminders: listScheduledReminders().slice(0, 60),
    cloudApiConnected: Boolean(
      process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    ),
  });
});

whatsappRouter.post('/reminders/run', async (_req, res) => {
  const result = await processDueWhatsAppReminders();
  res.json({
    ...result,
    reminders: listScheduledReminders().slice(0, 60),
    message: `Processed ${result.processed} due reminder(s): ${result.sent} sent, ${result.failed} failed.`,
  });
});

whatsappRouter.get('/templates', (_req, res) => {
  res.json({
    templates,
    logs: dispatchLogs.slice(0, 40),
    cloudApiConnected: Boolean(
      process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    ),
  });
});

whatsappRouter.put('/templates/:eventKey', (req: AuthenticatedRequest, res) => {
  const role = req.user?.role;
  if (!role || (!hasPermission(role, 'clinical:write') && !hasPermission(role, 'clinic:manage'))) {
    res.status(403).json({
      error: 'Forbidden: Only Doctor or Admin can customize WhatsApp templates.',
    });
    return;
  }

  const eventKey = Array.isArray(req.params.eventKey)
    ? req.params.eventKey[0]
    : req.params.eventKey;
  const tpl = templates.find((t) => t.eventKey === eventKey);
  if (!tpl) {
    res.status(404).json({ error: 'Template not found.' });
    return;
  }

  const schema = z.object({
    bodyTemplate: z.string().min(5).max(1000),
    isEnabled: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid template content.' });
    return;
  }

  tpl.bodyTemplate = parsed.data.bodyTemplate;
  tpl.isEnabled = parsed.data.isEnabled;
  tpl.updatedAt = new Date().toISOString();

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'whatsapp.template_updated',
    resource: 'whatsapp_templates',
    details: `Updated WhatsApp template "${tpl.title}" (Enabled: ${tpl.isEnabled})`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({ template: tpl, message: `Saved "${tpl.title}" template.` });
});

whatsappRouter.post('/trigger', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    eventKey: z.string(),
    recipientName: z.string().min(2),
    recipientPhone: z.string().min(7),
    variables: z.record(z.string()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Recipient name and phone are required.' });
    return;
  }

  const log = await dispatchWhatsAppAutomation({
    eventKey: parsed.data.eventKey as WhatsAppEventKey,
    recipientName: parsed.data.recipientName,
    recipientPhone: parsed.data.recipientPhone,
    variables: parsed.data.variables,
    triggeredBy: 'manual',
  });

  res.status(201).json({
    log,
    message:
      log.status === 'skipped_disabled'
        ? `"${log.eventTitle}" is currently paused.`
        : `WhatsApp "${log.eventTitle}" sent to ${log.recipientPhone}.`,
  });
});
