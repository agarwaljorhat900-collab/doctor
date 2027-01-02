import crypto from 'node:crypto';
import { DEFAULT_CLINIC_ID, syncToSupabase } from '../config/db.js';
import { readLocalStore, writeLocalStore } from '../config/localStore.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { getAppointmentsSnapshot } from '../routes/appointments.js';
import { getDoctorProfileSnapshot } from '../routes/doctorProfile.js';

export type ReminderOffsetType = '24h' | '2h';

export interface ScheduledWhatsAppReminder {
  id: string;
  appointmentId: string;
  bookingId: string;
  patientName: string;
  patientPhone: string;
  reminderType: ReminderOffsetType;
  scheduledFor: string; // ISO timestamp
  status: 'pending' | 'sent' | 'failed';
  sentAt: string | null;
  providerMessageId: string | null;
  errorMessage: string | null;
  createdAt: string;
}

const reminders: ScheduledWhatsAppReminder[] = readLocalStore<ScheduledWhatsAppReminder[]>(
  'whatsapp_reminders',
  []
);

function persistReminders(): void {
  writeLocalStore<ScheduledWhatsAppReminder[]>('whatsapp_reminders', reminders);
}

function toVisitTimestampMs(appointmentDate: string, startTime: string): number {
  // Interpret clinic appointment date & time strictly in Asia/Kolkata (+05:30)
  return Date.parse(`${appointmentDate}T${startTime}:00+05:30`);
}

function normalizeWaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export async function scheduleRemindersForAppointment(params: {
  appointmentId: string;
  bookingId: string;
  patientName: string;
  patientPhone: string;
  appointmentDate: string;
  startTime: string;
}): Promise<void> {
  const visitMs = toVisitTimestampMs(params.appointmentDate, params.startTime);
  if (Number.isNaN(visitMs)) return;

  const offsets: Array<{ type: ReminderOffsetType; ms: number }> = [
    { type: '24h', ms: 24 * 60 * 60 * 1000 },
    { type: '2h', ms: 2 * 60 * 60 * 1000 },
  ];

  for (const off of offsets) {
    const existing = reminders.find(
      (r) => r.appointmentId === params.appointmentId && r.reminderType === off.type
    );
    const scheduledFor = new Date(visitMs - off.ms).toISOString();

    if (existing) {
      if (existing.status === 'sent') continue; // Never re-send an already sent reminder
      existing.scheduledFor = scheduledFor;
      existing.patientName = params.patientName;
      existing.patientPhone = params.patientPhone;
      existing.status = 'pending';
      existing.errorMessage = null;
      await syncReminderToSupabase(existing);
    } else {
      const created: ScheduledWhatsAppReminder = {
        id: crypto.randomUUID(),
        appointmentId: params.appointmentId,
        bookingId: params.bookingId,
        patientName: params.patientName,
        patientPhone: params.patientPhone,
        reminderType: off.type,
        scheduledFor,
        status: 'pending',
        sentAt: null,
        providerMessageId: null,
        errorMessage: null,
        createdAt: new Date().toISOString(),
      };
      reminders.unshift(created);
      await syncReminderToSupabase(created);
    }
  }
  persistReminders();
}

async function syncReminderToSupabase(r: ScheduledWhatsAppReminder): Promise<void> {
  try {
    await syncToSupabase(
      'whatsapp_reminders',
      {
        id: r.id,
        clinic_id: DEFAULT_CLINIC_ID,
        appointment_id: r.appointmentId,
        reminder_type: r.reminderType,
        scheduled_for: r.scheduledFor,
        status: r.status,
        sent_at: r.sentAt,
        error_message: r.errorMessage,
      },
      { upsert: true, onConflict: 'appointment_id,reminder_type' }
    );
  } catch {
    // Local store still retains the reminder; Supabase table may need migration 0025 applied
  }
}

export async function hydrateRemindersFromSupabase(): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  const { data } = await supabase
    .from('whatsapp_reminders')
    .select('*')
    .eq('clinic_id', DEFAULT_CLINIC_ID);
  if (!data) return;

  const apts = getAppointmentsSnapshot();
  for (const row of data) {
    const exists = reminders.find(
      (r) =>
        r.appointmentId === String(row.appointment_id) &&
        r.reminderType === String(row.reminder_type)
    );
    if (!exists) {
      const apt = apts.find((a) => a.id === String(row.appointment_id));
      reminders.push({
        id: String(row.id),
        appointmentId: String(row.appointment_id),
        bookingId: apt?.bookingId ?? '',
        patientName: apt?.patientName ?? 'Patient',
        patientPhone: apt?.patientPhone ?? '',
        reminderType: row.reminder_type as ReminderOffsetType,
        scheduledFor: String(row.scheduled_for),
        status: row.status as ScheduledWhatsAppReminder['status'],
        sentAt: row.sent_at ? String(row.sent_at) : null,
        providerMessageId: null,
        errorMessage: row.error_message ? String(row.error_message) : null,
        createdAt: new Date().toISOString(),
      });
    }
  }
  persistReminders();
}

async function sendApprovedWhatsAppTemplate(params: {
  phone: string;
  patientName: string;
  doctorName: string;
  bookingId: string;
  appointmentTime: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const waToken = process.env.WHATSAPP_TOKEN;
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME || 'appointment_reminder';

  if (!waToken || !waPhoneId) {
    return {
      ok: false,
      error: 'WhatsApp Cloud API credentials (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID) not configured.',
    };
  }

  try {
    const resp = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${waToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: normalizeWaPhone(params.phone),
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'en' },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: params.patientName },
                { type: 'text', text: params.doctorName },
                { type: 'text', text: params.appointmentTime },
                { type: 'text', text: params.bookingId },
              ],
            },
          ],
        },
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return { ok: false, error: `WhatsApp API ${resp.status}: ${errText || resp.statusText}` };
    }

    const json = (await resp.json()) as { messages?: Array<{ id: string }> };
    return { ok: true, messageId: json.messages?.[0]?.id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'WhatsApp network error' };
  }
}

export async function processDueWhatsAppReminders(): Promise<{
  processed: number;
  sent: number;
  failed: number;
}> {
  const nowMs = Date.now();
  const apts = getAppointmentsSnapshot();
  const profile = getDoctorProfileSnapshot();
  let processed = 0;
  let sent = 0;
  let failed = 0;

  for (const r of reminders) {
    if (r.status === 'sent') continue;
    const dueMs = Date.parse(r.scheduledFor);
    if (Number.isNaN(dueMs) || dueMs > nowMs) continue;

    const apt = apts.find((a) => a.id === r.appointmentId);
    if (!apt || (apt.status !== 'approved' && apt.status !== 'rescheduled')) continue;

    processed += 1;
    const result = await sendApprovedWhatsAppTemplate({
      phone: apt.patientPhone,
      patientName: apt.patientName,
      doctorName: profile.doctorName,
      bookingId: apt.bookingId,
      appointmentTime: `${apt.appointmentDate} at ${apt.startTime} IST`,
    });

    if (result.ok) {
      r.status = 'sent';
      r.sentAt = new Date().toISOString();
      r.providerMessageId = result.messageId ?? null;
      r.errorMessage = null;
      sent += 1;
    } else {
      r.status = 'failed';
      r.errorMessage = result.error ?? 'Delivery failed';
      failed += 1;
    }
    await syncReminderToSupabase(r);
  }

  if (processed > 0) persistReminders();
  return { processed, sent, failed };
}

export function listScheduledReminders(): ScheduledWhatsAppReminder[] {
  return reminders;
}

export function startWhatsAppReminderScheduler(): void {
  void hydrateRemindersFromSupabase().then(() => processDueWhatsAppReminders());
  setInterval(() => {
    void processDueWhatsAppReminders();
  }, 60_000);
}
