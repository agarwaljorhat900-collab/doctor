import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hasPermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { getTodayIST, normalizeIndianPhone } from '../config/istTime.js';
import { deleteInSupabase } from '../config/db.js';
import {
  readLocalStore,
  writeLocalStore,
} from '../config/localStore.js';
import { syncAppointmentToSupabase } from '../config/supabaseHydrate.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  sendAppointmentCancellation,
  sendAppointmentConfirmations,
  sendAppointmentRescheduleNotice,
  type DispatchRecord,
} from '../services/notifications.js';
import { scheduleRemindersForAppointment } from '../services/whatsappScheduler.js';
import { getDoctorProfileSnapshot } from './doctorProfile.js';
import { ensurePatientRecord } from './patients.js';
import { moveToRecycleBin } from './recycleBin.js';
import {
  enqueueApprovedAppointment,
  removeQueueEntryForAppointment,
} from './walkinQueue.js';

export const appointmentsRouter = Router();

export type AppointmentDuration = 10 | 15 | 20 | 30;
export type AppointmentStatus =
  | 'pending_approval'
  | 'approved'
  | 'completed'
  | 'rejected'
  | 'rescheduled'
  | 'cancelled';

export interface DayWorkingHours {
  dayIndex: number; // 0 = Sunday .. 6 = Saturday
  dayName: string;
  isOpen: boolean;
  morningStart: string; // HH:mm
  morningEnd: string;   // HH:mm
  eveningStart: string; // HH:mm
  eveningEnd: string;   // HH:mm
}

export interface SchedulingSettings {
  appointmentDurationMinutes: AppointmentDuration;
  weeklyHours: DayWorkingHours[];
  preVisitInstructions: string;
}

export interface CrmAppointment {
  id: string;
  bookingId: string;
  patientName: string;
  patientPhone: string;
  patientEmail?: string;
  specialty: string;
  appointmentDate: string; // YYYY-MM-DD
  startTime: string;       // HH:mm
  endTime: string;         // HH:mm
  durationMinutes: number;
  visitType: 'in_person' | 'video';
  status: AppointmentStatus;
  notes?: string;
  rejectionReason?: string;
  rescheduleNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DoctorNotification {
  id: string;
  appointmentId: string;
  bookingId: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

let schedulingSettings: SchedulingSettings = {
  appointmentDurationMinutes: 20,
  preVisitInstructions:
    'Please arrive 10 minutes before your slot, carry previous prescriptions/lab reports, and bring a valid photo ID.',
  weeklyHours: [
    { dayIndex: 0, dayName: 'Sunday', isOpen: false, morningStart: '10:00', morningEnd: '13:00', eveningStart: '16:00', eveningEnd: '20:00' },
    { dayIndex: 1, dayName: 'Monday', isOpen: true, morningStart: '10:00', morningEnd: '13:00', eveningStart: '16:00', eveningEnd: '20:00' },
    { dayIndex: 2, dayName: 'Tuesday', isOpen: true, morningStart: '10:00', morningEnd: '13:00', eveningStart: '16:00', eveningEnd: '20:00' },
    { dayIndex: 3, dayName: 'Wednesday', isOpen: true, morningStart: '10:00', morningEnd: '13:00', eveningStart: '16:00', eveningEnd: '20:00' },
    { dayIndex: 4, dayName: 'Thursday', isOpen: true, morningStart: '10:00', morningEnd: '13:00', eveningStart: '16:00', eveningEnd: '20:00' },
    { dayIndex: 5, dayName: 'Friday', isOpen: true, morningStart: '10:00', morningEnd: '13:00', eveningStart: '16:00', eveningEnd: '20:00' },
    { dayIndex: 6, dayName: 'Saturday', isOpen: true, morningStart: '10:00', morningEnd: '14:00', eveningStart: '16:30', eveningEnd: '19:00' },
  ],
};

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function toHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
}

function getDayIndex(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

export interface CalendarBlock {
  id: string;
  date: string; // YYYY-MM-DD
  type: 'clinic_holiday' | 'doctor_leave';
  title: string;
  note: string;
}

const calendarBlocks: CalendarBlock[] = [
  {
    id: 'blk-1',
    date: '2027-01-01',
    type: 'clinic_holiday',
    title: "New Year's Day",
    note: 'Clinic closed; 24/7 Emergency Helpline active.',
  },
  {
    id: 'blk-2',
    date: '2027-01-15',
    type: 'doctor_leave',
    title: 'Medical Conference — Dr. Arjun Mehta',
    note: 'Doctor on academic leave.',
  },
];

export function generateAvailableSlotsForDate(dateStr: string): {
  isOpen: boolean;
  dayName: string;
  durationMinutes: number;
  slots: Array<{ startTime: string; endTime: string; label: string; booked: boolean }>;
  reason?: string;
} {
  const profile = getDoctorProfileSnapshot();
  const block = calendarBlocks.find((b) => b.date === dateStr);
  const holiday = profile.holidaySchedule.find((h) => h.date === dateStr);
  const dayIdx = getDayIndex(dateStr);
  const dayCfg = schedulingSettings.weeklyHours.find((d) => d.dayIndex === dayIdx);

  if (block) {
    return {
      isOpen: false,
      dayName: dayCfg?.dayName ?? 'Closed',
      durationMinutes: schedulingSettings.appointmentDurationMinutes,
      slots: [],
      reason:
        block.type === 'doctor_leave'
          ? `Doctor Leave: ${block.title}`
          : `Clinic Holiday: ${block.title}`,
    };
  }

  if (!dayCfg || !dayCfg.isOpen) {
    return {
      isOpen: false,
      dayName: dayCfg?.dayName ?? 'Closed',
      durationMinutes: schedulingSettings.appointmentDurationMinutes,
      slots: [],
      reason: 'Clinic is closed on this day.',
    };
  }

  if (holiday) {
    return {
      isOpen: false,
      dayName: dayCfg.dayName,
      durationMinutes: schedulingSettings.appointmentDurationMinutes,
      slots: [],
      reason: `Closed for holiday: ${holiday.title}`,
    };
  }

  const duration = schedulingSettings.appointmentDurationMinutes;
  const windows: Array<[number, number]> = [];

  if (dayCfg.morningStart && dayCfg.morningEnd) {
    const ms = toMinutes(dayCfg.morningStart);
    const me = toMinutes(dayCfg.morningEnd);
    if (me > ms) windows.push([ms, me]);
  }
  if (dayCfg.eveningStart && dayCfg.eveningEnd) {
    const es = toMinutes(dayCfg.eveningStart);
    const ee = toMinutes(dayCfg.eveningEnd);
    if (ee > es) windows.push([es, ee]);
  }

  const occupiedStartTimes = new Set(
    appointments
      .filter(
        (a) =>
          a.appointmentDate === dateStr &&
          (a.status === 'pending_approval' ||
            a.status === 'approved' ||
            a.status === 'rescheduled')
      )
      .map((a) => a.startTime)
  );

  const slots: Array<{ startTime: string; endTime: string; label: string; booked: boolean }> = [];
  for (const [winStart, winEnd] of windows) {
    for (let t = winStart; t + duration <= winEnd; t += duration) {
      const startTime = toHHMM(t);
      const endTime = toHHMM(t + duration);
      slots.push({
        startTime,
        endTime,
        label: `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`,
        booked: occupiedStartTimes.has(startTime),
      });
    }
  }

  return {
    isOpen: true,
    dayName: dayCfg.dayName,
    durationMinutes: duration,
    slots,
  };
}

interface AppointmentsStoreData {
  appointments: CrmAppointment[];
  doctorNotifications: DoctorNotification[];
  dispatchLogs: DispatchRecord[];
}

const storedApts = readLocalStore<AppointmentsStoreData>('appointments', {
  appointments: [],
  doctorNotifications: [],
  dispatchLogs: [],
});

const appointments: CrmAppointment[] = storedApts.appointments;
const doctorNotifications: DoctorNotification[] = storedApts.doctorNotifications;
const dispatchLogs: DispatchRecord[] = storedApts.dispatchLogs;

function persistAppointments(): void {
  writeLocalStore<AppointmentsStoreData>('appointments', {
    appointments,
    doctorNotifications,
    dispatchLogs,
  });
}

export function getAppointmentsSnapshot(): CrmAppointment[] {
  return appointments;
}

export function getDispatchLogsSnapshot(): DispatchRecord[] {
  return dispatchLogs;
}

export function markAppointmentCompletedById(appointmentId: string): void {
  const apt = appointments.find((a) => a.id === appointmentId);
  if (!apt || apt.status === 'completed') return;
  apt.status = 'completed';
  apt.updatedAt = new Date().toISOString();
  for (const n of doctorNotifications) {
    if (n.appointmentId === apt.id) n.isRead = true;
  }
  persistAppointments();
}

export function createExternalAppointment(params: {
  patientName: string;
  patientPhone: string;
  patientEmail?: string;
  specialty: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  visitType: 'in_person' | 'video';
  notes?: string;
}): CrmAppointment {
  const now = new Date().toISOString();
  const bookingId = `APT-${Math.floor(100000 + Math.random() * 900000)}`;
  const appointment: CrmAppointment = {
    id: crypto.randomUUID(),
    bookingId,
    patientName: params.patientName.trim(),
    patientPhone: normalizeIndianPhone(params.patientPhone),
    patientEmail: params.patientEmail || undefined,
    specialty: params.specialty,
    appointmentDate: params.appointmentDate,
    startTime: params.startTime,
    endTime: params.endTime,
    durationMinutes: params.durationMinutes,
    visitType: params.visitType,
    status: 'pending_approval',
    notes: params.notes,
    createdAt: now,
    updatedAt: now,
  };
  appointments.unshift(appointment);
  doctorNotifications.unshift({
    id: crypto.randomUUID(),
    appointmentId: appointment.id,
    bookingId,
    title: 'New Appointment Pending Approval',
    message: `${appointment.patientName} requested ${appointment.appointmentDate} at ${formatTime12h(
      appointment.startTime
    )}`,
    isRead: false,
    createdAt: now,
  });
  persistAppointments();
  ensurePatientRecord({
    fullName: appointment.patientName,
    phone: appointment.patientPhone,
    email: appointment.patientEmail,
    visitReason: appointment.notes || appointment.specialty,
    source: `Appointment ${appointment.bookingId}`,
  });
  return appointment;
}

// ============================================================================
// Public Scheduling Endpoints (used by Patient Booking Website)
// ============================================================================

appointmentsRouter.get('/settings', (_req, res) => {
  res.json({ settings: schedulingSettings });
});

appointmentsRouter.get('/slots', (req, res) => {
  const dateStr = String(req.query.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required.' });
    return;
  }
  res.json(generateAvailableSlotsForDate(dateStr));
});

const bookSchema = z.object({
  patientName: z.string().min(2, 'Patient name is required.'),
  patientPhone: z.string().min(7, 'Valid phone number is required.'),
  patientEmail: z.string().email().optional().or(z.literal('')),
  specialty: z.string().min(2),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  visitType: z.enum(['in_person', 'video']).default('in_person'),
  notes: z.string().max(500).optional(),
});

appointmentsRouter.post('/book', (req, res) => {
  const parsed = bookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid booking details.',
    });
    return;
  }

  const data = parsed.data;
  const availability = generateAvailableSlotsForDate(data.appointmentDate);

  if (!availability.isOpen) {
    res.status(400).json({
      error: availability.reason || 'Patients cannot book outside working hours.',
    });
    return;
  }

  const matchingSlot = availability.slots.find(
    (s) => s.startTime === data.startTime && !s.booked
  );
  if (!matchingSlot) {
    res.status(409).json({
      error:
        'Selected slot is unavailable or outside doctor working hours. Please pick an open slot.',
    });
    return;
  }

  const now = new Date().toISOString();
  const bookingId = `APT-${Math.floor(100000 + Math.random() * 900000)}`;
  const appointment: CrmAppointment = {
    id: crypto.randomUUID(),
    bookingId,
    patientName: data.patientName,
    patientPhone: data.patientPhone,
    patientEmail: data.patientEmail || undefined,
    specialty: data.specialty,
    appointmentDate: data.appointmentDate,
    startTime: matchingSlot.startTime,
    endTime: matchingSlot.endTime,
    durationMinutes: availability.durationMinutes,
    visitType: data.visitType,
    status: 'pending_approval',
    notes: data.notes,
    createdAt: now,
    updatedAt: now,
  };

  appointments.unshift(appointment);
  doctorNotifications.unshift({
    id: crypto.randomUUID(),
    appointmentId: appointment.id,
    bookingId,
    title: 'New Appointment Pending Approval',
    message: `${appointment.patientName} requested ${appointment.appointmentDate} at ${formatTime12h(
      appointment.startTime
    )}`,
    isRead: false,
    createdAt: now,
  });
  persistAppointments();
  ensurePatientRecord({
    fullName: appointment.patientName,
    phone: appointment.patientPhone,
    email: appointment.patientEmail,
    visitReason: appointment.notes || appointment.specialty,
    source: `Appointment ${appointment.bookingId}`,
  });

  res.status(201).json({
    appointment,
    message: `Booking ${bookingId} submitted and is Pending Approval. You will receive WhatsApp, SMS & Email confirmation once approved.`,
  });
});

// ============================================================================
// Protected CRM Appointment Management Endpoints
// ============================================================================
appointmentsRouter.use(requireAuth);

const offlineBookSchema = z.object({
  patientName: z.string().min(2, 'Patient name is required.'),
  patientPhone: z.string().min(7, 'Valid phone number is required.'),
  patientEmail: z.string().email().optional().or(z.literal('')),
  specialty: z.string().min(2).default('Consultation'),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  bookingChannel: z.enum(['phone', 'walk_in']).default('phone'),
  notes: z.string().max(500).optional(),
});

appointmentsRouter.post('/offline-book', async (req: AuthenticatedRequest, res) => {
  if (!req.user || !hasPermission(req.user.role, 'appointments:manage')) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const parsed = offlineBookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid offline booking details.',
    });
    return;
  }

  const data = parsed.data;
  const availability = generateAvailableSlotsForDate(data.appointmentDate);
  if (!availability.isOpen) {
    res.status(400).json({
      error: availability.reason || 'Cannot book outside clinic working hours.',
    });
    return;
  }

  // Double-booking prevention across all active appointments
  const conflict = appointments.find(
    (a) =>
      a.appointmentDate === data.appointmentDate &&
      a.startTime === data.startTime &&
      (a.status === 'pending_approval' || a.status === 'approved' || a.status === 'rescheduled')
  );
  const matchingSlot = availability.slots.find(
    (s) => s.startTime === data.startTime && !s.booked
  );
  if (conflict || !matchingSlot) {
    res.status(409).json({
      error: conflict
        ? `Double booking prevented: ${formatTime12h(data.startTime)} on ${data.appointmentDate} is already booked (${conflict.patientName}).`
        : 'Selected slot is unavailable or outside working hours.',
    });
    return;
  }

  const now = new Date().toISOString();
  const bookingId = `APT-${Math.floor(100000 + Math.random() * 900000)}`;
  const appointment: CrmAppointment = {
    id: crypto.randomUUID(),
    bookingId,
    patientName: data.patientName.trim(),
    patientPhone: normalizeIndianPhone(data.patientPhone),
    patientEmail: data.patientEmail || undefined,
    specialty: data.specialty,
    appointmentDate: data.appointmentDate,
    startTime: matchingSlot.startTime,
    endTime: matchingSlot.endTime,
    durationMinutes: availability.durationMinutes,
    visitType: 'in_person',
    status: 'approved',
    notes: data.notes || `${data.bookingChannel === 'walk_in' ? 'Walk-In' : 'Phone'} booking`,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await syncAppointmentToSupabase(appointment);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to save offline booking.',
    });
    return;
  }

  appointments.unshift(appointment);
  persistAppointments();

  ensurePatientRecord({
    fullName: appointment.patientName,
    phone: appointment.patientPhone,
    email: appointment.patientEmail,
    visitReason: appointment.notes || appointment.specialty,
    source: `${data.bookingChannel === 'walk_in' ? 'Walk-In' : 'Phone'} Booking ${bookingId}`,
  });

  let queueEntry = null;
  if (data.bookingChannel === 'walk_in' || data.appointmentDate === getTodayIST()) {
    queueEntry = enqueueApprovedAppointment({
      appointmentId: appointment.id,
      patientName: appointment.patientName,
      patientPhone: appointment.patientPhone,
      specialty: appointment.specialty,
      visitReason: appointment.notes || `${appointment.specialty} (${bookingId})`,
    });
  }

  void scheduleRemindersForAppointment({
    appointmentId: appointment.id,
    bookingId: appointment.bookingId,
    patientName: appointment.patientName,
    patientPhone: appointment.patientPhone,
    appointmentDate: appointment.appointmentDate,
    startTime: appointment.startTime,
  });

  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: 'appointment.offline_booked',
    resource: 'crm_appointments',
    details: `Booked ${data.bookingChannel} slot ${bookingId} for ${appointment.patientName} on ${appointment.appointmentDate} at ${formatTime12h(appointment.startTime)}`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({
    appointment,
    queueEntry,
    message: `Booked ${bookingId} for ${appointment.patientName} at ${formatTime12h(
      appointment.startTime
    )}. Slot is now blocked online & visible in Calendar${
      queueEntry ? ` and Walk-In Queue (${queueEntry.tokenCode})` : ''
    }.`,
  });
});

appointmentsRouter.get('/', (req: AuthenticatedRequest, res) => {
  if (!req.user || !hasPermission(req.user.role, 'appointments:read')) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const unreadCount = doctorNotifications.filter((n) => !n.isRead).length;
  res.json({
    appointments,
    notifications: doctorNotifications.slice(0, 20),
    unreadCount,
    dispatches: dispatchLogs.slice(0, 30),
    settings: schedulingSettings,
  });
});

const updateSettingsSchema = z.object({
  appointmentDurationMinutes: z.union([
    z.literal(10),
    z.literal(15),
    z.literal(20),
    z.literal(30),
  ]),
  preVisitInstructions: z.string().min(5).max(500),
  weeklyHours: z.array(
    z.object({
      dayIndex: z.number().int().min(0).max(6),
      dayName: z.string(),
      isOpen: z.boolean(),
      morningStart: z.string(),
      morningEnd: z.string(),
      eveningStart: z.string(),
      eveningEnd: z.string(),
    })
  ),
});

appointmentsRouter.put('/settings', (req: AuthenticatedRequest, res) => {
  if (
    !req.user ||
    (!hasPermission(req.user.role, 'appointments:manage') &&
      !hasPermission(req.user.role, 'clinic:manage'))
  ) {
    res.status(403).json({ error: 'Forbidden: Only Doctor or Admin can update schedule settings.' });
    return;
  }

  const parsed = updateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid scheduling settings.' });
    return;
  }

  schedulingSettings = parsed.data;
  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: 'schedule.settings_updated',
    resource: 'scheduling_settings',
    details: `Set appointment duration to ${parsed.data.appointmentDurationMinutes} min and updated working hours.`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({ settings: schedulingSettings, message: 'Working hours & duration saved.' });
});

appointmentsRouter.post('/:id/approve', async (req: AuthenticatedRequest, res) => {
  if (!req.user || !hasPermission(req.user.role, 'appointments:manage')) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const apt = appointments.find((a) => a.id === id);
  if (!apt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  apt.status = 'approved';
  apt.updatedAt = new Date().toISOString();

  // Mark related notification as read
  for (const n of doctorNotifications) {
    if (n.appointmentId === apt.id) n.isRead = true;
  }

  const profile = getDoctorProfileSnapshot();
  const dispatches = await sendAppointmentConfirmations({
    bookingId: apt.bookingId,
    appointmentId: apt.id,
    patientName: apt.patientName,
    patientPhone: apt.patientPhone,
    patientEmail: apt.patientEmail,
    doctorName: profile.doctorName,
    clinicAddress: profile.clinicAddress,
    appointmentTime: `${apt.appointmentDate} at ${formatTime12h(apt.startTime)} – ${formatTime12h(
      apt.endTime
    )}`,
    googleMapsLink: profile.googleMapsUrl,
    instructionsBeforeVisit: schedulingSettings.preVisitInstructions,
  });

  dispatchLogs.unshift(...dispatches);
  persistAppointments();

  const queueEntry = enqueueApprovedAppointment({
    appointmentId: apt.id,
    patientName: apt.patientName,
    patientPhone: apt.patientPhone,
    specialty: apt.specialty,
    visitReason: apt.notes || `${apt.specialty} (${apt.bookingId})`,
  });

  void scheduleRemindersForAppointment({
    appointmentId: apt.id,
    bookingId: apt.bookingId,
    patientName: apt.patientName,
    patientPhone: apt.patientPhone,
    appointmentDate: apt.appointmentDate,
    startTime: apt.startTime,
  });

  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: 'appointment.approved',
    resource: 'crm_appointments',
    details: `Approved ${apt.bookingId} (${apt.patientName}) and dispatched WhatsApp, SMS & Email confirmations.`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    appointment: apt,
    queueEntry,
    dispatches,
    message: `Approved ${apt.bookingId}. Added to Walk-In Queue (${queueEntry.tokenCode}) & sent confirmations.`,
  });
});

appointmentsRouter.post('/:id/reject', async (req: AuthenticatedRequest, res) => {
  if (!req.user || !hasPermission(req.user.role, 'appointments:manage')) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const apt = appointments.find((a) => a.id === id);
  if (!apt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Slot unavailable';
  apt.status = 'rejected';
  apt.rejectionReason = reason;
  apt.updatedAt = new Date().toISOString();

  for (const n of doctorNotifications) {
    if (n.appointmentId === apt.id) n.isRead = true;
  }

  const profile = getDoctorProfileSnapshot();
  const dispatches = await sendAppointmentCancellation(
    {
      bookingId: apt.bookingId,
      appointmentId: apt.id,
      patientName: apt.patientName,
      patientPhone: apt.patientPhone,
      patientEmail: apt.patientEmail,
      doctorName: profile.doctorName,
      clinicAddress: profile.clinicAddress,
      appointmentTime: `${apt.appointmentDate} at ${formatTime12h(apt.startTime)}`,
      googleMapsLink: profile.googleMapsUrl,
      instructionsBeforeVisit: schedulingSettings.preVisitInstructions,
    },
    reason
  );
  dispatchLogs.unshift(...dispatches);
  removeQueueEntryForAppointment(apt.id, apt.patientPhone);
  persistAppointments();

  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: 'appointment.rejected',
    resource: 'crm_appointments',
    details: `Rejected ${apt.bookingId}: ${reason} (patient notified)`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    appointment: apt,
    dispatches,
    message: `Appointment ${apt.bookingId} rejected. Patient notified via WhatsApp, SMS & Email.`,
  });
});

appointmentsRouter.post('/:id/reschedule', async (req: AuthenticatedRequest, res) => {
  if (!req.user || !hasPermission(req.user.role, 'appointments:manage')) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const apt = appointments.find((a) => a.id === id);
  if (!apt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  const schema = z.object({
    appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    note: z.string().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid new date and start time are required.' });
    return;
  }

  const availability = generateAvailableSlotsForDate(parsed.data.appointmentDate);
  if (!availability.isOpen) {
    res.status(409).json({
      error: availability.reason || 'Cannot reschedule onto a closed day, holiday, or doctor leave.',
    });
    return;
  }

  // Strict Double Booking Prevention
  const conflict = appointments.find(
    (other) =>
      other.id !== apt.id &&
      other.appointmentDate === parsed.data.appointmentDate &&
      other.startTime === parsed.data.startTime &&
      (other.status === 'pending_approval' ||
        other.status === 'approved' ||
        other.status === 'rescheduled')
  );
  if (conflict) {
    res.status(409).json({
      error: `Double booking prevented: ${parsed.data.appointmentDate} at ${formatTime12h(
        parsed.data.startTime
      )} is already booked by ${conflict.patientName}.`,
    });
    return;
  }

  const slot = availability.slots.find(
    (s) => s.startTime === parsed.data.startTime && !s.booked
  );
  if (!slot) {
    res.status(400).json({ error: 'Selected reschedule slot is outside working hours.' });
    return;
  }

  apt.appointmentDate = parsed.data.appointmentDate;
  apt.startTime = slot.startTime;
  apt.endTime = slot.endTime;
  apt.durationMinutes = availability.durationMinutes;
  apt.status = 'rescheduled';
  apt.rescheduleNote = parsed.data.note;
  apt.updatedAt = new Date().toISOString();

  const profile = getDoctorProfileSnapshot();
  const dispatches = await sendAppointmentRescheduleNotice({
    bookingId: apt.bookingId,
    appointmentId: apt.id,
    patientName: apt.patientName,
    patientPhone: apt.patientPhone,
    patientEmail: apt.patientEmail,
    doctorName: profile.doctorName,
    clinicAddress: profile.clinicAddress,
    appointmentTime: `${apt.appointmentDate} at ${formatTime12h(apt.startTime)} – ${formatTime12h(
      apt.endTime
    )}`,
    googleMapsLink: profile.googleMapsUrl,
    instructionsBeforeVisit: schedulingSettings.preVisitInstructions,
  });
  dispatchLogs.unshift(...dispatches);
  persistAppointments();

  void scheduleRemindersForAppointment({
    appointmentId: apt.id,
    bookingId: apt.bookingId,
    patientName: apt.patientName,
    patientPhone: apt.patientPhone,
    appointmentDate: apt.appointmentDate,
    startTime: apt.startTime,
  });

  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: 'appointment.rescheduled',
    resource: 'crm_appointments',
    details: `Rescheduled ${apt.bookingId} to ${apt.appointmentDate} at ${formatTime12h(apt.startTime)} (patient notified)`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    appointment: apt,
    dispatches,
    message: `Appointment ${apt.bookingId} rescheduled. Patient notified via WhatsApp, SMS & Email.`,
  });
});

appointmentsRouter.post('/:id/cancel', async (req: AuthenticatedRequest, res) => {
  if (!req.user || !hasPermission(req.user.role, 'appointments:manage')) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const apt = appointments.find((a) => a.id === id);
  if (!apt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  const reason =
    typeof req.body?.reason === 'string'
      ? req.body.reason
      : 'Cancelled by doctor/clinic';
  apt.status = 'cancelled';
  apt.updatedAt = new Date().toISOString();

  for (const n of doctorNotifications) {
    if (n.appointmentId === apt.id) n.isRead = true;
  }

  const profile = getDoctorProfileSnapshot();
  const dispatches = await sendAppointmentCancellation(
    {
      bookingId: apt.bookingId,
      appointmentId: apt.id,
      patientName: apt.patientName,
      patientPhone: apt.patientPhone,
      patientEmail: apt.patientEmail,
      doctorName: profile.doctorName,
      clinicAddress: profile.clinicAddress,
      appointmentTime: `${apt.appointmentDate} at ${formatTime12h(apt.startTime)}`,
      googleMapsLink: profile.googleMapsUrl,
      instructionsBeforeVisit: schedulingSettings.preVisitInstructions,
    },
    reason
  );
  dispatchLogs.unshift(...dispatches);
  removeQueueEntryForAppointment(apt.id, apt.patientPhone);
  persistAppointments();

  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: 'appointment.cancelled',
    resource: 'crm_appointments',
    details: `Cancelled ${apt.bookingId} (${apt.patientName}) and notified patient via WhatsApp, SMS & Email.`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    appointment: apt,
    dispatches,
    message: `Appointment ${apt.bookingId} cancelled. Patient notified via WhatsApp, SMS & Email.`,
  });
});

appointmentsRouter.post('/:id/complete', (req: AuthenticatedRequest, res) => {
  if (!req.user || !hasPermission(req.user.role, 'appointments:manage')) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const apt = appointments.find((a) => a.id === id);
  if (!apt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  apt.status = 'completed';
  apt.updatedAt = new Date().toISOString();

  for (const n of doctorNotifications) {
    if (n.appointmentId === apt.id) n.isRead = true;
  }
  persistAppointments();

  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: 'appointment.completed',
    resource: 'crm_appointments',
    details: `Marked ${apt.bookingId} (${apt.patientName}) as completed after doctor checkup.`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    appointment: apt,
    message: `Appointment ${apt.bookingId} (${apt.patientName}) marked completed.`,
  });
});

// Delete an appointment -> moves to Recycle Bin & frees its slot
export async function restoreAppointmentFromRecycleBin(payload: unknown): Promise<void> {
  const rec = payload as CrmAppointment;
  if (!rec || !rec.id) return;
  const idx = appointments.findIndex((a) => a.id === rec.id);
  if (idx === -1) {
    appointments.unshift(rec);
  } else {
    appointments[idx] = rec;
  }
  persistAppointments();
  await syncAppointmentToSupabase(rec).catch((e) =>
    console.warn('[Supabase:appointment_restore]', e.message)
  );
}

appointmentsRouter.post('/bulk-delete', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'doctor')) {
    res.status(403).json({ error: 'Only an admin or doctor can bulk-delete appointments.' });
    return;
  }
  const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
  if (ids.length === 0) {
    res.status(400).json({ error: 'Select at least one appointment to delete.' });
    return;
  }
  let deletedCount = 0;
  for (const id of ids) {
    const idx = appointments.findIndex((a) => a.id === id);
    if (idx !== -1) {
      const [removed] = appointments.splice(idx, 1);
      removeQueueEntryForAppointment(removed.id);
      await moveToRecycleBin({
        entityType: 'appointment',
        entityId: removed.id,
        displayName: `${removed.bookingId} · ${removed.patientName}`,
        summary: `${removed.appointmentDate} ${removed.startTime} · ${removed.specialty}`,
        payload: removed,
        deletedBy: req.user.fullName,
        deletedByRole: req.user.role,
      });
      void deleteInSupabase('crm_appointments', { id: removed.id }).catch((e) =>
        console.warn('[Supabase:appointment_delete]', e.message)
      );
      recordActivity({
        userId: req.user.id,
        actorName: req.user.fullName,
        actorRole: req.user.role,
        action: 'appointment.deleted',
        resource: 'crm_appointments',
        details: `Moved appointment ${removed.bookingId} (${removed.patientName}, ${removed.appointmentDate} ${removed.startTime}) to Recycle Bin and freed slot.`,
        ipAddress: req.ip || '127.0.0.1',
      });
      deletedCount += 1;
    }
  }
  persistAppointments();
  res.json({
    deletedCount,
    message: `Moved ${deletedCount} appointment(s) to Recycle Bin.`,
  });
});

appointmentsRouter.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.user || !hasPermission(req.user.role, 'appointments:manage')) {
    res.status(403).json({ error: 'Forbidden: missing appointments:manage permission' });
    return;
  }

  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const idx = appointments.findIndex((a) => a.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  const [removed] = appointments.splice(idx, 1);
  removeQueueEntryForAppointment(removed.id);
  await moveToRecycleBin({
    entityType: 'appointment',
    entityId: removed.id,
    displayName: `${removed.bookingId} · ${removed.patientName}`,
    summary: `${removed.appointmentDate} ${removed.startTime} · ${removed.specialty}`,
    payload: removed,
    deletedBy: req.user.fullName,
    deletedByRole: req.user.role,
  });
  persistAppointments();
  void deleteInSupabase('crm_appointments', { id: removed.id }).catch((e) =>
    console.warn('[Supabase:appointment_delete]', e.message)
  );

  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: 'appointment.deleted',
    resource: 'crm_appointments',
    details: `Moved appointment ${removed.bookingId} (${removed.patientName}, ${removed.appointmentDate} ${removed.startTime}) to Recycle Bin and freed slot.`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    deleted: true,
    id: removed.id,
    bookingId: removed.bookingId,
    message: `Moved ${removed.bookingId} to Recycle Bin and freed slot.`,
  });
});

appointmentsRouter.post('/notifications/read-all', (_req, res) => {
  for (const n of doctorNotifications) {
    n.isRead = true;
  }
  persistAppointments();
  res.json({ ok: true });
});

// ============================================================================
// Calendar Blocks: Clinic Holidays & Doctor Leave
// ============================================================================
appointmentsRouter.get('/calendar-blocks', (_req, res) => {
  res.json({ blocks: calendarBlocks });
});

appointmentsRouter.post('/calendar-blocks', (req: AuthenticatedRequest, res) => {
  if (
    !req.user ||
    (!hasPermission(req.user.role, 'appointments:manage') &&
      !hasPermission(req.user.role, 'clinic:manage'))
  ) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const schema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    type: z.enum(['clinic_holiday', 'doctor_leave']),
    title: z.string().min(2).max(120),
    note: z.string().max(300).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid date, type, and title are required.' });
    return;
  }

  const existing = calendarBlocks.find((b) => b.date === parsed.data.date);
  if (existing) {
    res.status(409).json({
      error: `Date ${parsed.data.date} already has a block (${existing.title}).`,
    });
    return;
  }

  const block: CalendarBlock = { id: crypto.randomUUID(), ...parsed.data };
  calendarBlocks.push(block);

  recordActivity({
    userId: req.user.id,
    actorName: req.user.fullName,
    actorRole: req.user.role,
    action: `calendar.${parsed.data.type}_added`,
    resource: 'calendar_blocks',
    details: `Marked ${block.date} as ${block.type.replace('_', ' ')}: ${block.title}`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({ block, blocks: calendarBlocks, message: `Added ${block.title} on ${block.date}.` });
});

appointmentsRouter.delete('/calendar-blocks/:id', (req: AuthenticatedRequest, res) => {
  if (
    !req.user ||
    (!hasPermission(req.user.role, 'appointments:manage') &&
      !hasPermission(req.user.role, 'clinic:manage'))
  ) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const idx = calendarBlocks.findIndex((b) => b.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Calendar block not found.' });
    return;
  }
  calendarBlocks.splice(idx, 1);
  res.json({ blocks: calendarBlocks, message: 'Calendar block removed.' });
});
