import React, { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  Bell,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Mail,
  MessageCircle,
  QrCode,
  Receipt,
  RefreshCw,
  Settings2,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiFetch } from '../lib/api';
import type { AuthUser } from '../types/clinic';

type AppointmentStatus =
  | 'pending_approval'
  | 'approved'
  | 'completed'
  | 'rejected'
  | 'rescheduled'
  | 'cancelled';

interface CrmAppointment {
  id: string;
  bookingId: string;
  patientName: string;
  patientPhone: string;
  patientEmail?: string;
  specialty: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  visitType: 'in_person' | 'video';
  status: AppointmentStatus;
  notes?: string;
  rejectionReason?: string;
}

interface DoctorNotification {
  id: string;
  appointmentId: string;
  bookingId: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

interface DispatchRecord {
  id: string;
  bookingId: string;
  channel: 'whatsapp' | 'sms' | 'email';
  recipient: string;
  provider: string;
  messagePreview: string;
  createdAt: string;
}

interface DayWorkingHours {
  dayIndex: number;
  dayName: string;
  isOpen: boolean;
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
}

interface SchedulingSettings {
  appointmentDurationMinutes: 10 | 15 | 20 | 30;
  weeklyHours: DayWorkingHours[];
  preVisitInstructions: string;
}

interface AppointmentBill {
  id: string;
  invoiceNumber: string;
  patientName: string;
  patientPhone: string;
  items: Array<{ description: string; qty: number; unitPrice: number }>;
  subtotal: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  status: string;
}

interface AppointmentsViewProps {
  user: AuthUser;
  token: string;
}

const STATUS_BADGES: Record<AppointmentStatus, string> = {
  pending_approval: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-slate-900 text-white border-slate-900',
  rescheduled: 'bg-sky-50 text-sky-700 border-sky-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  completed: 'Completed',
  rescheduled: 'Rescheduled',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export const AppointmentsView: React.FC<AppointmentsViewProps> = ({ user, token }) => {
  const [tab, setTab] = useState<'queue' | 'settings' | 'dispatches'>('queue');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [appointments, setAppointments] = useState<CrmAppointment[]>([]);
  const [notifications, setNotifications] = useState<DoctorNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dispatches, setDispatches] = useState<DispatchRecord[]>([]);
  const [settings, setSettings] = useState<SchedulingSettings | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState<string | null>(null);
  const [lastSmsUrl, setLastSmsUrl] = useState<string | null>(null);
  const [lastMailtoUrl, setLastMailtoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Checkup & Payment modal (removes from Appointments only after checkup + payment complete)
  const [checkoutTarget, setCheckoutTarget] = useState<{
    apt: CrmAppointment;
    bill: AppointmentBill;
  } | null>(null);
  const [payMethod, setPayMethod] = useState<'upi' | 'cash'>('upi');
  const [upiPaidConfirmed, setUpiPaidConfirmed] = useState(false);

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<CrmAppointment | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('');
  const [availableSlots, setAvailableSlots] = useState<
    Array<{ startTime: string; label: string }>
  >([]);

  const canManage = user.permissions.includes('appointments:manage');

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch<{
        appointments: CrmAppointment[];
        notifications: DoctorNotification[];
        unreadCount: number;
        dispatches: DispatchRecord[];
        settings: SchedulingSettings;
      }>('/appointments', { token });
      setAppointments(res.appointments);
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
      setDispatches(res.dispatches);
      setSettings(res.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load appointments.');
    }
  }, [token]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!rescheduleTarget || !newDate) return;
    apiFetch<{ slots: Array<{ startTime: string; label: string }> }>(
      `/appointments/slots?date=${newDate}`
    )
      .then((res) => {
        setAvailableSlots(res.slots);
        if (res.slots[0]) setNewStartTime(res.slots[0].startTime);
      })
      .catch(() => setAvailableSlots([]));
  }, [rescheduleTarget, newDate]);

  const handleStartCheckout = async (apt: CrmAppointment) => {
    setBusyId(apt.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ bill: AppointmentBill }>(`/appointments/${apt.id}/bill`, {
        method: 'POST',
        token,
      });
      setPayMethod('upi');
      setUpiPaidConfirmed(false);
      setCheckoutTarget({ apt, bill: res.bill });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open checkup bill.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteCheckout = async (method: 'upi' | 'cash') => {
    if (!checkoutTarget) return;
    setBusyId(checkoutTarget.apt.id);
    setError(null);
    try {
      await apiFetch(`/billing/invoices/${checkoutTarget.bill.id}/pay`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          method,
          amount: checkoutTarget.bill.totalAmount,
        }),
      });
      const res = await apiFetch<{ message: string }>(
        `/appointments/${checkoutTarget.apt.id}/complete`,
        {
          method: 'POST',
          token,
        }
      );
      setFeedback(
        `${res.message} Payment (₹${checkoutTarget.bill.totalAmount} via ${method.toUpperCase()}) stored in Today's Patients & Billing.`
      );
      setCheckoutTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete checkup & payment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAction = async (
    id: string,
    action: 'approve' | 'reject' | 'cancel' | 'complete',
    body?: Record<string, unknown>
  ) => {
    setBusyId(id);
    setFeedback(null);
    setError(null);
    try {
      const res = await apiFetch<{
        message: string;
        dispatches?: Array<{ channel: string; recipient: string; messagePreview: string }>;
      }>(`/appointments/${id}/${action}`, {
        method: 'POST',
        token,
        body: JSON.stringify(body ?? {}),
      });
      setFeedback(res.message);
      const wa = res.dispatches?.find((d) => d.channel === 'whatsapp');
      if (wa) {
        const cleanNum = wa.recipient.replace(/\D/g, '');
        const fullNum = cleanNum.length === 10 ? `91${cleanNum}` : cleanNum;
        setLastWhatsappUrl(
          `https://wa.me/${fullNum}?text=${encodeURIComponent(wa.messagePreview)}`
        );
      } else {
        setLastWhatsappUrl(null);
      }

      const sms = res.dispatches?.find((d) => d.channel === 'sms');
      if (sms) {
        const cleanNum = sms.recipient.replace(/\D/g, '');
        const fullPhone = cleanNum.length === 10 ? `+91${cleanNum}` : `+${cleanNum}`;
        setLastSmsUrl(
          `sms:${fullPhone}?body=${encodeURIComponent(sms.messagePreview)}`
        );
      } else {
        setLastSmsUrl(null);
      }

      const mail = res.dispatches?.find((d) => d.channel === 'email');
      if (mail) {
        setLastMailtoUrl(
          `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
            mail.recipient
          )}&su=${encodeURIComponent('Clinic Appointment Update')}&body=${encodeURIComponent(
            mail.messagePreview
          )}`
        );
      } else {
        setLastMailtoUrl(null);
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !newDate || !newStartTime) return;
    setBusyId(rescheduleTarget.id);
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>(
        `/appointments/${rescheduleTarget.id}/reschedule`,
        {
          method: 'POST',
          token,
          body: JSON.stringify({ appointmentDate: newDate, startTime: newStartTime }),
        }
      );
      setFeedback(res.message);
      setRescheduleTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reschedule failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string; settings: SchedulingSettings }>(
        '/appointments/settings',
        {
          method: 'PUT',
          token,
          body: JSON.stringify(settings),
        }
      );
      setSettings(res.settings);
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save settings.');
    }
  };

  const filteredAppointments =
    statusFilter === 'all'
      ? appointments.filter((a) => a.status !== 'completed')
      : appointments.filter((a) => a.status === statusFilter);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium mb-1">
            <CalendarClock className="h-3.5 w-3.5" /> Phase 4 · Core Appointment CRM
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Appointment Management &amp; Slot Engine
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Approve, reject, reschedule, or cancel requests; configure working hours &amp; slot durations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                await apiFetch('/appointments/notifications/read-all', {
                  method: 'POST',
                  token,
                });
                loadAll();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium cursor-pointer"
            >
              <Bell className="h-3.5 w-3.5 text-amber-600" />
              <span>{unreadCount} Pending Notification(s)</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadAll}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Doctor Notifications Strip */}
      {notifications.some((n) => !n.isRead) && (
        <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-4 space-y-1.5">
          <div className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
            <Bell className="h-3.5 w-3.5 text-amber-600" /> Doctor Alerts
          </div>
          {notifications
            .filter((n) => !n.isRead)
            .slice(0, 3)
            .map((n) => (
              <div key={n.id} className="text-xs text-amber-800">
                <strong>{n.bookingId}:</strong> {n.message}
              </div>
            ))}
        </div>
      )}

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {lastWhatsappUrl && (
              <a
                href={lastWhatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" /> Send WhatsApp
              </a>
            )}
            {lastSmsUrl && (
              <a
                href={lastSmsUrl}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-sky-600 text-white font-medium hover:bg-sky-700"
              >
                <Smartphone className="h-3.5 w-3.5" /> Send Message
              </a>
            )}
            {lastMailtoUrl && (
              <a
                href={lastMailtoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-violet-600 text-white font-medium hover:bg-violet-700"
              >
                <Mail className="h-3.5 w-3.5" /> Send Gmail
              </a>
            )}
          </div>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Primary Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200/80 pb-2">
        {[
          { id: 'queue', label: `Appointments (${appointments.length})`, icon: Calendar },
          { id: 'settings', label: 'Working Hours & Duration', icon: Settings2 },
          {
            id: 'dispatches',
            label: `Sent WhatsApp, Gmail & Message (${dispatches.length})`,
            icon: MessageCircle,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'queue' | 'settings' | 'dispatches')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: APPOINTMENT QUEUE */}
      {tab === 'queue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'Active' },
              { id: 'pending_approval', label: 'Pending Approval' },
              { id: 'approved', label: 'Approved' },
              { id: 'completed', label: 'Completed' },
              { id: 'rescheduled', label: 'Rescheduled' },
              { id: 'rejected', label: 'Rejected' },
              { id: 'cancelled', label: 'Cancelled' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 shadow-2xs">
            {filteredAppointments.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No appointments match this filter.
              </div>
            ) : (
              filteredAppointments.map((apt) => (
                <div
                  key={apt.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50 transition"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {apt.patientName}
                      </span>
                      <span className="font-mono-code text-[10px] text-slate-400">
                        #{apt.bookingId}
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                          STATUS_BADGES[apt.status]
                        }`}
                      >
                        {STATUS_LABELS[apt.status]}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      {apt.specialty} · <strong>{apt.appointmentDate}</strong> ({apt.startTime} –{' '}
                      {apt.endTime}, {apt.durationMinutes} min) ·{' '}
                      {apt.visitType === 'video' ? 'Video Consult' : 'In-Clinic'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Phone: {apt.patientPhone}
                      {apt.patientEmail ? ` · Email: ${apt.patientEmail}` : ''}
                      {apt.notes ? ` · Note: ${apt.notes}` : ''}
                    </div>
                  </div>

                  {canManage &&
                    apt.status !== 'cancelled' &&
                    apt.status !== 'rejected' &&
                    apt.status !== 'completed' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {apt.status !== 'approved' && (
                        <button
                          type="button"
                          disabled={busyId === apt.id}
                          onClick={() => handleAction(apt.id, 'approve')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve &amp; Notify</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === apt.id}
                        onClick={() => {
                          setRescheduleTarget(apt);
                          setNewDate(apt.appointmentDate);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>Reschedule</span>
                      </button>
                      {(apt.status === 'approved' || apt.status === 'rescheduled') && (
                        <button
                          type="button"
                          disabled={busyId === apt.id}
                          onClick={() => handleStartCheckout(apt)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Complete Checkup &amp; Pay</span>
                        </button>
                      )}
                      {apt.status === 'pending_approval' && (
                        <button
                          type="button"
                          disabled={busyId === apt.id}
                          onClick={() => handleAction(apt.id, 'reject')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 text-xs font-medium cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === apt.id}
                        onClick={() => handleAction(apt.id, 'cancel')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                      >
                        <span>Cancel</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: WORKING HOURS & DURATION SETTINGS */}
      {tab === 'settings' && settings && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-6 shadow-2xs"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Appointment Duration</h2>
              <p className="text-xs text-slate-500">
                Slots are automatically generated within working hours using this duration.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {([10, 15, 20, 30] as const).map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    onClick={() =>
                      setSettings({ ...settings, appointmentDurationMinutes: dur })
                    }
                    className={`py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      settings.appointmentDurationMinutes === dur
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {dur} min
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Instructions Before Visit (Included in WhatsApp / SMS / Email)
              </h2>
              <textarea
                rows={3}
                value={settings.preVisitInstructions}
                onChange={(e) =>
                  setSettings({ ...settings, preVisitInstructions: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Weekly Working Hours (Patients cannot book outside these windows)
            </h2>
            <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl px-4">
              {settings.weeklyHours.map((wh, idx) => (
                <div
                  key={wh.dayIndex}
                  className="py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs"
                >
                  <label className="sm:col-span-3 flex items-center gap-2 font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={wh.isOpen}
                      onChange={(e) => {
                        const next = [...settings.weeklyHours];
                        next[idx] = { ...wh, isOpen: e.target.checked };
                        setSettings({ ...settings, weeklyHours: next });
                      }}
                    />
                    <span>{wh.dayName}</span>
                  </label>
                  <div className="sm:col-span-4 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">AM:</span>
                    <input
                      type="time"
                      disabled={!wh.isOpen}
                      value={wh.morningStart}
                      onChange={(e) => {
                        const next = [...settings.weeklyHours];
                        next[idx] = { ...wh, morningStart: e.target.value };
                        setSettings({ ...settings, weeklyHours: next });
                      }}
                      className="rounded-lg border border-slate-200 px-2 py-1"
                    />
                    <span>–</span>
                    <input
                      type="time"
                      disabled={!wh.isOpen}
                      value={wh.morningEnd}
                      onChange={(e) => {
                        const next = [...settings.weeklyHours];
                        next[idx] = { ...wh, morningEnd: e.target.value };
                        setSettings({ ...settings, weeklyHours: next });
                      }}
                      className="rounded-lg border border-slate-200 px-2 py-1"
                    />
                  </div>
                  <div className="sm:col-span-5 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">PM:</span>
                    <input
                      type="time"
                      disabled={!wh.isOpen}
                      value={wh.eveningStart}
                      onChange={(e) => {
                        const next = [...settings.weeklyHours];
                        next[idx] = { ...wh, eveningStart: e.target.value };
                        setSettings({ ...settings, weeklyHours: next });
                      }}
                      className="rounded-lg border border-slate-200 px-2 py-1"
                    />
                    <span>–</span>
                    <input
                      type="time"
                      disabled={!wh.isOpen}
                      value={wh.eveningEnd}
                      onChange={(e) => {
                        const next = [...settings.weeklyHours];
                        next[idx] = { ...wh, eveningEnd: e.target.value };
                        setSettings({ ...settings, weeklyHours: next });
                      }}
                      className="rounded-lg border border-slate-200 px-2 py-1"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
          >
            Save Working Hours &amp; Duration
          </button>
        </form>
      )}

      {/* TAB 3: SENT WHATSAPP, GMAIL & MESSAGE (ONE WHITE BAR PER PATIENT/APPOINTMENT) */}
      {tab === 'dispatches' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 shadow-2xs">
          {dispatches.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Approve, reschedule, or cancel any appointment to see its WhatsApp, Gmail &amp; Message bar here.
            </div>
          ) : (
            (() => {
              const grouped = new Map<
                string,
                {
                  bookingId: string;
                  whatsapp?: DispatchRecord;
                  sms?: DispatchRecord;
                  email?: DispatchRecord;
                  createdAt: string;
                }
              >();

              for (const d of dispatches) {
                const cur = grouped.get(d.bookingId) ?? {
                  bookingId: d.bookingId,
                  createdAt: d.createdAt,
                };
                if (d.channel === 'whatsapp' && !cur.whatsapp) cur.whatsapp = d;
                if (d.channel === 'sms' && !cur.sms) cur.sms = d;
                if (d.channel === 'email' && !cur.email) cur.email = d;
                grouped.set(d.bookingId, cur);
              }

              return Array.from(grouped.values()).map((grp) => {
                const apt = appointments.find((a) => a.bookingId === grp.bookingId);
                const waDigits = (grp.whatsapp?.recipient || apt?.patientPhone || '').replace(
                  /\D/g,
                  ''
                );
                const fullWa = waDigits.length === 10 ? `91${waDigits}` : waDigits;
                const smsDigits = (grp.sms?.recipient || apt?.patientPhone || '').replace(
                  /\D/g,
                  ''
                );
                const fullSms = smsDigits.length === 10 ? `+91${smsDigits}` : `+${smsDigits}`;

                return (
                  <div
                    key={grp.bookingId}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50 transition"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {apt?.patientName || 'Patient'}
                        </span>
                        <span className="font-mono-code text-[10px] text-slate-400">
                          #{grp.bookingId}
                        </span>
                        {apt && (
                          <span
                            className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                              STATUS_BADGES[apt.status]
                            }`}
                          >
                            {STATUS_LABELS[apt.status]}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600">
                        {apt
                          ? `${apt.specialty} · ${apt.appointmentDate} (${apt.startTime} – ${apt.endTime})`
                          : `Dispatched ${new Date(grp.createdAt).toLocaleString()}`}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {grp.whatsapp?.messagePreview.split('\n').join(' · ') ||
                          grp.sms?.messagePreview}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {grp.whatsapp && (
                        <a
                          href={`https://wa.me/${fullWa}?text=${encodeURIComponent(
                            grp.whatsapp.messagePreview
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Send WhatsApp</span>
                        </a>
                      )}
                      {grp.email && (
                        <a
                          href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
                            grp.email.recipient
                          )}&su=${encodeURIComponent(
                            `Appointment Update (${grp.bookingId})`
                          )}&body=${encodeURIComponent(grp.email.messagePreview)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-600 text-white text-xs font-medium hover:bg-violet-700"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span>Send Gmail</span>
                        </a>
                      )}
                      {grp.sms && (
                        <a
                          href={`sms:${fullSms}?body=${encodeURIComponent(
                            grp.sms.messagePreview
                          )}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-medium hover:bg-sky-700"
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          <span>Send Message</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              });
            })()
          )}
        </div>
      )}

      {/* RESCHEDULE MODAL */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]"
          onClick={() => setRescheduleTarget(null)}
        >
          <form
            onSubmit={handleRescheduleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-scale-in"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Reschedule {rescheduleTarget.bookingId} ({rescheduleTarget.patientName})
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">New Date</label>
              <input
                type="date"
                required
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Available Working-Hour Slot
              </label>
              {availableSlots.length === 0 ? (
                <div className="text-xs text-rose-600">No open slots on this date.</div>
              ) : (
                <select
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  {availableSlots.map((s) => (
                    <option key={s.startTime} value={s.startTime}>
                      {s.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <button
              type="submit"
              disabled={availableSlots.length === 0}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              Confirm Reschedule
            </button>
          </form>
        </div>
      )}

      {/* CHECKUP & PAYMENT MODAL (Cash & UPI QR only — removes from Appointments on Complete) */}
      {checkoutTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
          onClick={() => setCheckoutTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-scale-in"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Checkup &amp; Payment — {checkoutTarget.bill.invoiceNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5">
              <div className="font-semibold text-slate-900">
                {checkoutTarget.apt.patientName} ({checkoutTarget.apt.patientPhone})
              </div>
              <div className="text-slate-600">
                {checkoutTarget.bill.items[0]?.description} — ₹{checkoutTarget.bill.subtotal}
              </div>
              <div className="text-slate-500">
                GST ({checkoutTarget.bill.gstRate}%): ₹{checkoutTarget.bill.gstAmount}
              </div>
              <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between font-semibold text-slate-900 text-sm">
                <span>Total Payable</span>
                <span>₹{checkoutTarget.bill.totalAmount}</span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPayMethod('upi')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                    payMethod === 'upi'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5" /> UPI (QR)
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod('cash')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                    payMethod === 'cash'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Banknote className="h-3.5 w-3.5" /> Cash
                </button>
              </div>

              {payMethod === 'upi' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col items-center gap-3">
                  <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                    <QRCodeSVG
                      value={`upi://pay?pa=aureliahealth@okaxis&pn=${encodeURIComponent(
                        'Aurelia Dental Studio'
                      )}&am=${checkoutTarget.bill.totalAmount}&cu=INR&tn=${encodeURIComponent(
                        checkoutTarget.bill.invoiceNumber
                      )}`}
                      size={140}
                    />
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-semibold text-slate-900">
                      Scan UPI QR to pay ₹{checkoutTarget.bill.totalAmount}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      aureliahealth@okaxis · GPay / PhonePe / Paytm
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUpiPaidConfirmed((prev) => !prev)}
                    className={`w-full py-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                      upiPaidConfirmed
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {upiPaidConfirmed ? '✓ Payment Done (Confirmed)' : 'Mark Payment Done'}
                  </button>
                  <button
                    type="button"
                    disabled={!upiPaidConfirmed || busyId === checkoutTarget.apt.id}
                    onClick={() => handleCompleteCheckout('upi')}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed transition"
                  >
                    Complete Checkup &amp; Payment
                  </button>
                </div>
              )}

              {payMethod === 'cash' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="text-xs text-slate-600 text-center">
                    Collect <span className="font-semibold text-slate-900">₹{checkoutTarget.bill.totalAmount}</span> in cash from {checkoutTarget.apt.patientName}.
                  </div>
                  <button
                    type="button"
                    disabled={busyId === checkoutTarget.apt.id}
                    onClick={() => handleCompleteCheckout('cash')}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer transition"
                  >
                    Patient Paid (Cash) — Complete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
