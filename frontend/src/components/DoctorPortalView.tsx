import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  CheckCircle2,
  FileText,
  FlaskConical,
  Lock,
  MessageCircle,
  Plus,
  Stethoscope,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser, NavSectionId } from '../types/clinic';

interface DoctorPortalData {
  todaysPatients: Array<{
    token: string;
    patientName: string;
    mrn: string;
    ageSex: string;
    time: string;
    complaint: string;
    status: string;
  }>;
  revenue: {
    today: number;
    thisWeek: number;
    thisMonth: number;
    pendingDues: number;
  };
  analytics: {
    returningRate: string;
    noShowRate: string;
    avgConsultMinutes: number;
    patientGrowth: string;
  };
  labReports: Array<{
    id: string;
    patientName: string;
    mrn: string;
    title: string;
    uploadedAt: string;
    flagged: boolean;
    reviewed: boolean;
  }>;
  internalNotes: Array<{
    id: string;
    patientName: string;
    mrn: string;
    note: string;
    author: string;
    createdAt: string;
  }>;
  followUps: Array<{
    id: string;
    patientName: string;
    patientPhone: string;
    mrn: string;
    reason: string;
    dueDate: string;
    status: 'due' | 'reminded' | 'completed';
  }>;
}

interface DoctorPortalViewProps {
  user: AuthUser;
  token: string;
  onNavigate: (section: NavSectionId) => void;
}

export const DoctorPortalView: React.FC<DoctorPortalViewProps> = ({
  user,
  token,
  onNavigate,
}) => {
  const [data, setData] = useState<DoctorPortalData | null>(null);
  const [upcoming, setUpcoming] = useState<
    Array<{
      id: string;
      bookingId: string;
      patientName: string;
      appointmentDate: string;
      startTime: string;
      status: string;
    }>
  >([]);
  const [notePatient, setNotePatient] = useState('Ananya Sharma');
  const [noteText, setNoteText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [portalRes, aptRes] = await Promise.all([
        apiFetch<DoctorPortalData>('/doctor-portal/overview', { token }),
        apiFetch<{ appointments: typeof upcoming }>('/appointments', { token }),
      ]);
      setData(portalRes);
      setUpcoming(aptRes.appointments.slice(0, 5));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Doctor Portal access restricted.');
    }
  }, [token]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    const res = await apiFetch<{ internalNotes: DoctorPortalData['internalNotes'] }>(
      '/doctor-portal/internal-notes',
      {
        method: 'POST',
        token,
        body: JSON.stringify({
          patientName: notePatient,
          mrn: 'MRN-1001',
          note: noteText.trim(),
        }),
      }
    );
    setData((prev) => (prev ? { ...prev, internalNotes: res.internalNotes } : prev));
    setNoteText('');
    setFeedback('Private internal clinical note saved (hidden from Patient Portal).');
  };

  const handleMarkReviewed = async (id: string) => {
    const res = await apiFetch<{ labReports: DoctorPortalData['labReports'] }>(
      `/doctor-portal/lab-reports/${id}/review`,
      { method: 'PATCH', token }
    );
    setData((prev) => (prev ? { ...prev, labReports: res.labReports } : prev));
  };

  const handleSendFollowUp = async (id: string, patientName: string, phone: string) => {
    await apiFetch('/whatsapp/trigger', {
      method: 'POST',
      token,
      body: JSON.stringify({
        eventKey: 'follow_up_reminder',
        recipientName: patientName,
        recipientPhone: phone,
      }),
    });
    const res = await apiFetch<{ followUps: DoctorPortalData['followUps'] }>(
      `/doctor-portal/follow-ups/${id}`,
      {
        method: 'PATCH',
        token,
        body: JSON.stringify({ status: 'reminded' }),
      }
    );
    setData((prev) => (prev ? { ...prev, followUps: res.followUps } : prev));
    setFeedback(`Follow-up reminder sent to ${patientName} via WhatsApp.`);
  };

  if (error) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-xs text-rose-700">
        {error}
      </div>
    );
  }

  if (!data) {
    return <div className="py-12 text-center text-xs text-slate-500">Loading Doctor Portal...</div>;
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-medium mb-1">
            <Stethoscope className="h-3.5 w-3.5 text-emerald-400" /> Phase 17 · Doctor Command Portal
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Welcome, {user.fullName}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Full clinical control: today&apos;s patients, labs, private notes, revenue, analytics &amp; follow-ups.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('prescriptions')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" /> Write Rx
          </button>
          <button
            type="button"
            onClick={() => onNavigate('patients')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <Users className="h-3.5 w-3.5" /> Patient History
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <BarChart3 className="h-3.5 w-3.5" /> Full Analytics
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Revenue & Analytics KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Wallet className="h-3.5 w-3.5 text-emerald-600" /> Today&apos;s Revenue
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-1">
            ₹{data.revenue.today.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500">
            Month: ₹{data.revenue.thisMonth.toLocaleString()}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-sky-600" /> Returning Patients
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-1">
            {data.analytics.returningRate}
          </div>
          <div className="text-[11px] text-emerald-700">{data.analytics.patientGrowth}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="text-xs text-slate-500">No-Show Rate</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1">
            {data.analytics.noShowRate}
          </div>
          <div className="text-[11px] text-slate-500">
            Avg {data.analytics.avgConsultMinutes} min/consult
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="text-xs text-slate-500">Pending Dues</div>
          <div className="text-2xl font-semibold text-amber-700 mt-1">
            ₹{data.revenue.pendingDues.toLocaleString()}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="text-[11px] font-medium text-emerald-700 hover:underline cursor-pointer"
          >
            View Billing →
          </button>
        </div>
      </div>

      {/* Today's Patients & Upcoming Appointments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Today&apos;s Patients</span>
            <button
              type="button"
              onClick={() => onNavigate('walkin_queue')}
              className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
            >
              Open Queue →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.todaysPatients.map((p) => (
              <div key={p.token} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">
                    {p.token} · {p.patientName}{' '}
                    <span className="text-slate-400 font-normal">({p.ageSex})</span>
                  </div>
                  <div className="text-slate-500">
                    {p.complaint} · {p.time}
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium shrink-0">
                  {p.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-emerald-600" /> Upcoming Appointments
            </span>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
            >
              Manage →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {upcoming.map((a) => (
              <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{a.patientName}</div>
                  <div className="text-slate-500">
                    {a.appointmentDate} · {a.startTime} ({a.bookingId})
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {a.status === 'pending_approval' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch<{ message: string }>(
                          `/appointments/${a.id}/approve`,
                          { method: 'POST', token }
                        );
                        setFeedback(res.message);
                        loadAll();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Approve
                    </button>
                  )}
                  {a.status !== 'cancelled' && a.status !== 'rejected' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch<{ message: string }>(
                          `/appointments/${a.id}/cancel`,
                          { method: 'POST', token }
                        );
                        setFeedback(res.message);
                        loadAll();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">
                    {a.status.replace('_', ' ')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Lab Reports, Internal Notes (Doctor Only), & Patient Follow-Ups */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Lab Reports */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-sky-600" /> Lab Reports
          </h2>
          <div className="divide-y divide-slate-100">
            {data.labReports.map((r) => (
              <div key={r.id} className="py-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{r.patientName}</span>
                  {r.flagged && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-semibold">
                      Flagged
                    </span>
                  )}
                </div>
                <div className="text-slate-600">
                  {r.title} ({r.uploadedAt})
                </div>
                {!r.reviewed ? (
                  <button
                    type="button"
                    onClick={() => handleMarkReviewed(r.id)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium cursor-pointer"
                  >
                    Mark Reviewed
                  </button>
                ) : (
                  <span className="text-[11px] text-emerald-700 font-medium">✓ Reviewed</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Private Internal Notes */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Lock className="h-4 w-4 text-amber-600" /> Internal Notes (Doctor Only)
          </h2>
          <form onSubmit={handleAddInternalNote} className="space-y-2">
            <input
              type="text"
              value={notePatient}
              onChange={(e) => setNotePatient(e.target.value)}
              placeholder="Patient Name"
              className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            />
            <div className="flex gap-1.5">
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Private clinical observation..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="p-2 rounded-xl bg-slate-900 text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
          <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
            {data.internalNotes.map((n) => (
              <div key={n.id} className="py-2.5 text-xs space-y-0.5">
                <div className="font-semibold text-slate-900">
                  {n.patientName} ({n.mrn})
                </div>
                <p className="text-slate-600">{n.note}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Patient Follow-ups */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-emerald-600" /> Patient Follow-up
          </h2>
          <div className="divide-y divide-slate-100">
            {data.followUps.map((f) => (
              <div key={f.id} className="py-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{f.patientName}</span>
                  <span className="font-mono-code text-[11px] text-slate-500">{f.dueDate}</span>
                </div>
                <div className="text-slate-600">{f.reason}</div>
                {f.status === 'due' ? (
                  <button
                    type="button"
                    onClick={() => handleSendFollowUp(f.id, f.patientName, f.patientPhone)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-medium cursor-pointer"
                  >
                    <MessageCircle className="h-3 w-3" /> Send Follow-up Reminder
                  </button>
                ) : (
                  <span className="text-[11px] text-emerald-700 font-medium capitalize">
                    ✓ {f.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
