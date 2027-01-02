import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateIST, formatTime12h, normalizeIndianPhone } from '../lib/istTime';
import type { AuthUser } from '../types/clinic';

type ViewMode = 'month' | 'week' | 'day';
type AppointmentStatus =
  | 'pending_approval'
  | 'approved'
  | 'completed'
  | 'rejected'
  | 'rescheduled'
  | 'cancelled';

interface CalendarAppointment {
  id: string;
  bookingId: string;
  patientName: string;
  patientPhone?: string;
  specialty: string;
  appointmentDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string;
  status: AppointmentStatus;
  visitType: 'in_person' | 'video';
}

interface CalendarBlock {
  id: string;
  date: string;
  type: 'clinic_holiday' | 'doctor_leave';
  title: string;
  note: string;
}

interface CalendarViewProps {
  user: AuthUser;
  token: string;
}

const COLOR_CODES: Record<AppointmentStatus, string> = {
  approved: 'bg-blue-50 text-blue-900 border-blue-200',
  pending_approval: 'bg-amber-50 text-amber-900 border-amber-200',
  rescheduled: 'bg-sky-50 text-sky-900 border-sky-200',
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  cancelled: 'bg-slate-100 text-slate-500 border-slate-300 line-through',
};

const TIME_GRID = [
  '10:00',
  '10:20',
  '10:40',
  '11:00',
  '11:20',
  '12:00',
  '16:00',
  '16:20',
  '16:40',
  '17:00',
  '18:00',
  '19:00',
];

function toYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const CalendarView: React.FC<CalendarViewProps> = ({ user, token }) => {
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [appointments, setAppointments] = useState<CalendarAppointment[]>([]);
  const [blocks, setBlocks] = useState<CalendarBlock[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [selectedAptIds, setSelectedAptIds] = useState<string[]>([]);

  // Holiday / Doctor Leave form
  const [blockDate, setBlockDate] = useState(() => toYMD(new Date(Date.now() + 86400_000 * 3)));
  const [blockType, setBlockType] = useState<'clinic_holiday' | 'doctor_leave'>('doctor_leave');
  const [blockTitle, setBlockTitle] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canManage = user.permissions.includes('appointments:manage');

  const loadData = useCallback(async () => {
    try {
      const [aptRes, blkRes] = await Promise.all([
        apiFetch<{ appointments: CalendarAppointment[] }>('/appointments', { token }),
        apiFetch<{ blocks: CalendarBlock[] }>('/appointments/calendar-blocks', { token }),
      ]);
      setAppointments(aptRes.appointments);
      setBlocks(blkRes.blocks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load calendar data.');
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDropOnSlot = async (targetDate: string, targetTime?: string) => {
    if (!draggingId || !canManage) return;
    const apt = appointments.find((a) => a.id === draggingId);
    setDraggingId(null);
    if (!apt) return;

    const finalTime = targetTime || apt.startTime;
    setError(null);
    setFeedback(null);

    try {
      const res = await apiFetch<{ message: string }>(`/appointments/${apt.id}/reschedule`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          appointmentDate: targetDate,
          startTime: finalTime,
        }),
      });
      setFeedback(`Moved ${apt.bookingId} (${apt.patientName}) → ${formatDateIST(targetDate)} at ${formatTime12h(finalTime)} IST. ${res.message}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Double booking or holiday conflict prevented.');
    }
  };

  const handleApproveAndQueue = async (apt: CalendarAppointment) => {
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>(`/appointments/${apt.id}/approve`, {
        method: 'POST',
        token,
      });
      setFeedback(res.message);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not approve appointment.');
    }
  };

  const handleDeleteAppointment = async (apt: CalendarAppointment) => {
    if (
      !window.confirm(
        `Delete appointment ${apt.bookingId} for ${apt.patientName} (${apt.appointmentDate} ${formatTime12h(
          apt.startTime
        )}) and free this slot?`
      )
    ) {
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>(`/appointments/${apt.id}`, {
        method: 'DELETE',
        token,
      });
      setFeedback(res.message);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete appointment.');
    }
  };

  const handleBulkDeleteAppointments = async () => {
    if (selectedAptIds.length === 0) return;
    if (
      !window.confirm(
        `Move ${selectedAptIds.length} selected appointment(s) to the Recycle Bin and free their slots?`
      )
    ) {
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/appointments/bulk-delete', {
        method: 'POST',
        token,
        body: JSON.stringify({ ids: selectedAptIds }),
      });
      setSelectedAptIds([]);
      setFeedback(res.message);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk delete failed.');
    }
  };

  const handleSendToWalkin = async (apt: CalendarAppointment) => {
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/walkin-queue', {
        method: 'POST',
        token,
        body: JSON.stringify({
          patientName: apt.patientName,
          patientPhone: apt.patientPhone || '+91 0000000000',
          specialty: apt.specialty,
          visitReason: `${apt.specialty} (${apt.bookingId})`,
          priority: 'normal',
        }),
      });
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add to walk-in queue.');
    }
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTitle.trim()) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ blocks: CalendarBlock[]; message: string }>(
        '/appointments/calendar-blocks',
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            date: blockDate,
            type: blockType,
            title: blockTitle.trim(),
          }),
        }
      );
      setBlocks(res.blocks);
      setBlockTitle('');
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add holiday/leave.');
    }
  };

  const handleRemoveBlock = async (id: string) => {
    const res = await apiFetch<{ blocks: CalendarBlock[]; message: string }>(
      `/appointments/calendar-blocks/${id}`,
      { method: 'DELETE', token }
    );
    setBlocks(res.blocks);
    setFeedback(res.message);
  };

  // Date helpers
  const shiftAnchor = (dir: -1 | 1) => {
    const next = new Date(anchorDate);
    if (viewMode === 'month') next.setMonth(next.getMonth() + dir);
    else if (viewMode === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setAnchorDate(next);
  };

  const getMonthDays = (): Date[] => {
    const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const startOffset = first.getDay();
    const start = new Date(first);
    start.setDate(first.getDate() - startOffset);
    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  };

  const getWeekDays = (): Date[] => {
    const start = new Date(anchorDate);
    start.setDate(anchorDate.getDate() - anchorDate.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  };

  const activeDayStr = toYMD(anchorDate);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium mb-1">
            <CalendarIcon className="h-3.5 w-3.5" /> Phase 7 · Drag &amp; Drop Calendar
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Calendar, Holidays &amp; Doctor Leave
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Drag &amp; drop appointments to reschedule with automatic double-booking prevention.
          </p>
        </div>

        {/* View Switcher & Nav */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
            {(['month', 'week', 'day'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition cursor-pointer ${
                  viewMode === m ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
            <button
              type="button"
              onClick={() => shiftAnchor(-1)}
              className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(new Date())}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftAnchor(1)}
              className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Color Code Legend */}
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="font-semibold text-slate-500 mr-1">Color Codes:</span>
        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
          Approved
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
          Pending Approval
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900 border border-sky-300">
          Rescheduled
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
          Clinic Holiday / Rejected
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-900 border border-violet-300">
          Doctor Leave
        </span>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* CALENDAR VIEWS */}
      {viewMode === 'month' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="px-5 py-3 border-b border-slate-100 text-sm font-semibold text-slate-900">
            {anchorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </div>
          <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 text-center py-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {getMonthDays().map((d) => {
              const ymd = toYMD(d);
              const dayApts = appointments.filter((a) => a.appointmentDate === ymd);
              const block = blocks.find((b) => b.date === ymd);
              const isCurrentMonth = d.getMonth() === anchorDate.getMonth();

              return (
                <div
                  key={ymd}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnSlot(ymd)}
                  className={`min-h-[108px] p-2 space-y-1 transition ${
                    block
                      ? block.type === 'doctor_leave'
                        ? 'bg-violet-50/60'
                        : 'bg-rose-50/60'
                      : isCurrentMonth
                      ? 'bg-white'
                      : 'bg-slate-50/50 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold">{d.getDate()}</span>
                    {block && (
                      <span
                        className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${
                          block.type === 'doctor_leave'
                            ? 'bg-violet-200 text-violet-900'
                            : 'bg-rose-200 text-rose-900'
                        }`}
                      >
                        {block.type === 'doctor_leave' ? 'Leave' : 'Holiday'}
                      </span>
                    )}
                  </div>
                  {block && (
                    <div className="text-[10px] text-slate-600 truncate">{block.title}</div>
                  )}
                  <div className="space-y-1">
                    {dayApts.map((apt) => (
                      <div
                        key={apt.id}
                        draggable={canManage && apt.status !== 'cancelled' && apt.status !== 'rejected'}
                        onDragStart={() => setDraggingId(apt.id)}
                        className={`px-1.5 py-1 rounded-lg border text-[10px] font-medium truncate cursor-grab active:cursor-grabbing ${
                          COLOR_CODES[apt.status]
                        }`}
                        title={`${apt.bookingId} · ${apt.patientName} (${apt.startTime})`}
                      >
                        {apt.startTime} {apt.patientName}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'week' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto shadow-2xs">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-8 border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-700">
              <div className="p-3 text-slate-400">Time</div>
              {getWeekDays().map((d) => {
                const ymd = toYMD(d);
                const block = blocks.find((b) => b.date === ymd);
                return (
                  <div key={ymd} className="p-2.5 text-center border-l border-slate-100">
                    <div>{d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}</div>
                    {block && (
                      <span
                        className={`inline-block mt-0.5 text-[9px] px-1.5 py-0.5 rounded ${
                          block.type === 'doctor_leave'
                            ? 'bg-violet-100 text-violet-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {block.type === 'doctor_leave' ? 'Doctor Leave' : 'Holiday'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {TIME_GRID.map((slot) => (
              <div key={slot} className="grid grid-cols-8 border-b border-slate-100 text-xs">
                <div className="p-2.5 font-mono-code text-[11px] text-slate-400 bg-slate-50/40">
                  {slot}
                </div>
                {getWeekDays().map((d) => {
                  const ymd = toYMD(d);
                  const block = blocks.find((b) => b.date === ymd);
                  const match = appointments.find(
                    (a) => a.appointmentDate === ymd && a.startTime === slot
                  );
                  return (
                    <div
                      key={`${ymd}-${slot}`}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropOnSlot(ymd, slot)}
                      className={`p-1.5 border-l border-slate-100 min-h-[46px] ${
                        block ? 'bg-rose-50/30' : 'hover:bg-slate-50'
                      }`}
                    >
                      {match && (
                        <div
                          draggable={canManage}
                          onDragStart={() => setDraggingId(match.id)}
                          className={`p-1.5 rounded-lg border text-[10px] font-medium flex items-center gap-1 cursor-grab ${
                            COLOR_CODES[match.status]
                          }`}
                        >
                          <GripVertical className="h-3 w-3 shrink-0 opacity-60" />
                          <span className="truncate">{match.patientName}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {viewMode === 'day' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              Daily Schedule — {formatDateIST(activeDayStr)} (IST)
            </span>
            <div className="flex items-center gap-2">
              {(user.role === 'doctor' || user.role === 'admin') && selectedAptIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBulkDeleteAppointments}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" /> Delete Selected ({selectedAptIds.length})
                </button>
              )}
              {blocks.find((b) => b.date === activeDayStr) && (
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-rose-100 text-rose-800">
                  Blocked: {blocks.find((b) => b.date === activeDayStr)?.title}
                </span>
              )}
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {TIME_GRID.map((slot) => {
              const apt = appointments.find(
                (a) => a.appointmentDate === activeDayStr && a.startTime === slot
              );
              return (
                <div
                  key={slot}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnSlot(activeDayStr, slot)}
                  className="px-5 py-3 flex items-center gap-4 hover:bg-slate-50/60"
                >
                  <span className="font-mono-code text-xs text-slate-500 w-24 shrink-0">
                    {formatTime12h(slot)}
                  </span>
                  {apt ? (
                    <div
                      draggable={canManage}
                      onDragStart={() => setDraggingId(apt.id)}
                      className={`flex-1 px-3 py-2 rounded-xl border text-xs font-medium flex flex-wrap items-center justify-between gap-2 cursor-grab ${
                        COLOR_CODES[apt.status]
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {(user.role === 'doctor' || user.role === 'admin') && (
                          <input
                            type="checkbox"
                            checked={selectedAptIds.includes(apt.id)}
                            onChange={(e) =>
                              setSelectedAptIds((prev) =>
                                e.target.checked
                                  ? [...prev, apt.id]
                                  : prev.filter((id) => id !== apt.id)
                              )
                            }
                            className="cursor-pointer"
                          />
                        )}
                        <span>
                          {apt.bookingId} · <strong>{apt.patientName}</strong>
                          {apt.patientPhone ? ` (${normalizeIndianPhone(apt.patientPhone)})` : ''} · {apt.specialty}
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        {canManage && apt.status === 'pending_approval' && (
                          <button
                            type="button"
                            onClick={() => handleApproveAndQueue(apt)}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-medium cursor-pointer"
                          >
                            Approve &amp; Queue
                          </button>
                        )}
                        {canManage && (apt.status === 'approved' || apt.status === 'rescheduled') && (
                          <button
                            type="button"
                            onClick={() => handleSendToWalkin(apt)}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 text-[11px] font-medium cursor-pointer"
                          >
                            Send to Walk-In
                          </button>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleDeleteAppointment(apt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-medium cursor-pointer"
                            title="Delete appointment and free slot"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        )}
                        <span className="capitalize">{apt.status.replace('_', ' ')}</span>
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">Available slot (drop here to move)</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* HOLIDAY & DOCTOR LEAVE MANAGEMENT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {canManage && (
          <form
            onSubmit={handleAddBlock}
            className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3.5 shadow-2xs"
          >
            <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <CalendarOff className="h-4 w-4 text-rose-500" />
              <span>Add Clinic Holiday or Doctor Leave</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBlockType('doctor_leave')}
                className={`py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                  blockType === 'doctor_leave'
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Doctor Leave
              </button>
              <button
                type="button"
                onClick={() => setBlockType('clinic_holiday')}
                className={`py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                  blockType === 'clinic_holiday'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Clinic Holiday
              </button>
            </div>
            <input
              type="date"
              required
              value={blockDate}
              onChange={(e) => setBlockDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={blockTitle}
              onChange={(e) => setBlockTitle(e.target.value)}
              placeholder="Title (e.g., Diwali Holiday or Medical Conference)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Block Date on Calendar</span>
            </button>
          </form>
        )}

        <div
          className={`${
            canManage ? 'lg:col-span-7' : 'lg:col-span-12'
          } bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs`}
        >
          <div className="text-sm font-semibold text-slate-900">
            Active Holidays &amp; Doctor Leave
          </div>
          <div className="divide-y divide-slate-100">
            {blocks.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      b.type === 'doctor_leave'
                        ? 'bg-violet-100 text-violet-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {b.type === 'doctor_leave' ? 'Doctor Leave' : 'Clinic Holiday'}
                  </span>
                  <span className="font-mono-code text-slate-700">{b.date}</span>
                  <span className="font-medium text-slate-900">{b.title}</span>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleRemoveBlock(b.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
