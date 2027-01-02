import React, { useCallback, useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { QRCodeSVG } from 'qrcode.react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  Download,
  Monitor,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Stethoscope,
  Ticket,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser } from '../types/clinic';

type WalkinStatus = 'waiting' | 'with_doctor' | 'completed' | 'cancelled';

interface WalkinItem {
  id: string;
  tokenNumber: number;
  tokenCode: string;
  patientName: string;
  patientPhone: string;
  specialty: string;
  visitReason: string;
  priority: 'normal' | 'urgent';
  status: WalkinStatus;
  checkedInAt: string;
  estimatedWaitMinutes: number;
}

interface QueueSnapshot {
  items: WalkinItem[];
  nowServing: WalkinItem | null;
  counts: {
    waiting: number;
    with_doctor: number;
    completed: number;
    cancelled: number;
  };
  avgConsultMinutes: number;
}

interface WalkInQueueViewProps {
  user: AuthUser;
  token: string;
}

const STATUS_BADGES: Record<WalkinStatus, string> = {
  waiting: 'bg-amber-50 text-amber-800 border-amber-200',
  with_doctor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-slate-100 text-slate-700 border-slate-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

const STATUS_LABELS: Record<WalkinStatus, string> = {
  waiting: 'Waiting',
  with_doctor: 'With Doctor',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

interface CompletedBill {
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

interface TodayNotedPatient {
  id: string;
  invoiceNumber: string;
  patientName: string;
  patientPhone: string;
  service: string;
  totalAmount: number;
  paidAmount: number;
  paymentMethod: string;
  referenceNo: string;
  status: string;
  notedAt: string;
}

export const WalkInQueueView: React.FC<WalkInQueueViewProps> = ({ user, token }) => {
  const [snapshot, setSnapshot] = useState<QueueSnapshot | null>(null);
  const [todayPatients, setTodayPatients] = useState<TodayNotedPatient[]>([]);
  const [todayTotal, setTodayTotal] = useState(0);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [visitReason, setVisitReason] = useState('');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [statusFilter, setStatusFilter] = useState<'all' | WalkinStatus>('all');
  const [displayMode, setDisplayMode] = useState(false);
  const [activeBill, setActiveBill] = useState<CompletedBill | null>(null);
  const [activeBillQueueId, setActiveBillQueueId] = useState<string | null>(null);
  const [billPayMethod, setBillPayMethod] = useState<'cash' | 'upi'>('upi');
  const [upiPaidConfirmed, setUpiPaidConfirmed] = useState(false);
  const [payingBill, setPayingBill] = useState(false);
  const [selectedQueueIds, setSelectedQueueIds] = useState<string[]>([]);
  const [clinicUpi, setClinicUpi] = useState<{
    upiId: string;
    payeeName: string;
    qrImageUrl: string;
  }>({
    upiId: '',
    payeeName: '',
    qrImageUrl: '',
  });
  const [quickChoices, setQuickChoices] = useState<
    Array<{ id: string; label: string; name: string; phone: string; reason: string }>
  >([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canManage = user.permissions.includes('appointments:manage');

  const loadQueue = useCallback(async () => {
    try {
      const res = await apiFetch<QueueSnapshot>('/walkin-queue', { token });
      setSnapshot(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load walk-in queue.');
    }
  }, [token]);

  const loadTodayPatients = useCallback(async () => {
    try {
      const res = await apiFetch<{ patients: TodayNotedPatient[]; totalCollected: number }>(
        '/billing/today-patients',
        { token }
      );
      setTodayPatients(res.patients);
      setTodayTotal(res.totalCollected);
    } catch {
      // ignore if billing:read permission is not present
    }
  }, [token]);

  useEffect(() => {
    loadQueue();
    loadTodayPatients();
    apiFetch<{
      profile: {
        upiId?: string;
        upiPayeeName?: string;
        upiQrImageUrl?: string;
        doctorName?: string;
      };
    }>(
      '/doctor-profile',
      { token }
    )
      .then((res) => {
        if (res.profile) {
          setClinicUpi({
            upiId: res.profile.upiId || '',
            payeeName: res.profile.upiPayeeName || res.profile.doctorName || '',
            qrImageUrl: res.profile.upiQrImageUrl || '',
          });
        }
      })
      .catch(() => {});

    Promise.all([
      apiFetch<{
        appointments: Array<{
          id: string;
          bookingId: string;
          patientName: string;
          patientPhone: string;
          notes?: string;
          specialty: string;
          status: string;
        }>;
      }>('/appointments', { token }).catch(() => ({ appointments: [] })),
      apiFetch<{
        patients: Array<{ id: string; mrn: string; fullName: string; phone: string; notes?: string }>;
      }>('/patients', { token }).catch(() => ({ patients: [] })),
    ]).then(([aptRes, patRes]) => {
      const fromApts = aptRes.appointments
        .filter((a) => a.status === 'approved' || a.status === 'pending_approval' || a.status === 'rescheduled')
        .map((a) => ({
          id: `apt-${a.id}`,
          label: `Booked (${a.bookingId}): ${a.patientName} · ${a.patientPhone}`,
          name: a.patientName,
          phone: a.patientPhone,
          reason: a.notes || a.specialty,
        }));
      const fromPats = patRes.patients.map((p) => ({
        id: `pat-${p.id}`,
        label: `Patient (${p.mrn}): ${p.fullName} · ${p.phone}`,
        name: p.fullName,
        phone: p.phone,
        reason: p.notes || 'Follow-up Consultation',
      }));
      setQuickChoices([...fromApts, ...fromPats]);
    });
  }, [loadQueue, loadTodayPatients, token]);

  const handleGenerateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<QueueSnapshot & { message: string }>('/walkin-queue', {
        method: 'POST',
        token,
        body: JSON.stringify({
          patientName,
          patientPhone,
          visitReason: visitReason || 'Walk-in OPD Consultation',
          priority,
        }),
      });
      setSnapshot(res);
      setFeedback(res.message);
      setPatientName('');
      setPatientPhone('');
      setVisitReason('');
      setPriority('normal');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate token.');
    }
  };

  const handleDeleteQueueItem = async (item: WalkinItem) => {
    if (
      !window.confirm(
        `Remove ${item.tokenCode} (${item.patientName}) from the walk-in queue? The patient profile will be kept.`
      )
    ) {
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<QueueSnapshot>(`/walkin-queue/${item.id}?keepAppointment=true`, {
        method: 'DELETE',
        token,
      });
      setSnapshot(res);
      setFeedback(`Removed ${item.tokenCode} (${item.patientName}) from queue. Patient record kept.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove walk-in entry.');
    }
  };

  const handleStatusChange = async (id: string, status: WalkinStatus) => {
    setError(null);
    try {
      const res = await apiFetch<
        QueueSnapshot & {
          message: string;
          completedBill?: CompletedBill | null;
          completedQueueId?: string | null;
        }
      >(
        `/walkin-queue/${id}/status`,
        {
          method: 'PATCH',
          token,
          body: JSON.stringify({ status }),
        }
      );
      setSnapshot(res);
      setFeedback(res.message);
      if (res.completedBill) {
        setBillPayMethod('upi');
        setUpiPaidConfirmed(false);
        setActiveBillQueueId(res.completedQueueId ?? id);
        setActiveBill(res.completedBill);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleCallNext = async () => {
    setError(null);
    try {
      const res = await apiFetch<
        QueueSnapshot & {
          message: string;
          completedBill?: CompletedBill | null;
          completedQueueId?: string | null;
        }
      >(
        '/walkin-queue/call-next',
        {
          method: 'POST',
          token,
        }
      );
      setSnapshot(res);
      setFeedback(res.message);
      if (res.completedBill) {
        setBillPayMethod('upi');
        setUpiPaidConfirmed(false);
        setActiveBillQueueId(res.completedQueueId ?? null);
        setActiveBill(res.completedBill);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not call next patient.');
    }
  };

  const handlePayBill = async (method: 'upi' | 'cash') => {
    if (!activeBill || payingBill) return;
    setPayingBill(true);
    try {
      const paidBill = activeBill;
      const queueIdToRemove = activeBillQueueId;
      const res = await apiFetch<{ invoice: CompletedBill; message: string }>(
        `/billing/invoices/${paidBill.id}/pay`,
        {
          method: 'POST',
          token,
          body: JSON.stringify({ method, amount: paidBill.totalAmount }),
        }
      );
      if (queueIdToRemove) {
        await apiFetch(`/walkin-queue/${queueIdToRemove}`, {
          method: 'DELETE',
          token,
        }).catch(() => {});
      }
      setActiveBill(null);
      setActiveBillQueueId(null);
      setUpiPaidConfirmed(false);
      await loadQueue();
      await loadTodayPatients();
      setFeedback(`Payment confirmed & removed from queue: ${res.message}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setPayingBill(false);
    }
  };

  const handleBulkDeleteQueue = async () => {
    if (selectedQueueIds.length === 0) return;
    if (
      !window.confirm(
        `Move ${selectedQueueIds.length} selected walk-in queue entry(s) to the Recycle Bin? Patient profiles will be kept.`
      )
    ) {
      return;
    }
    setError(null);
    try {
      const res = await apiFetch<QueueSnapshot & { message: string }>('/walkin-queue/bulk-delete', {
        method: 'POST',
        token,
        body: JSON.stringify({ ids: selectedQueueIds }),
      });
      setSnapshot(res);
      setSelectedQueueIds([]);
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk delete failed.');
    }
  };

  const downloadBillPdf = (bill: CompletedBill) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Aurelia Dental Studio — Visit Bill & GST Invoice', 14, 18);
    doc.setFontSize(11);
    doc.text(`Invoice #: ${bill.invoiceNumber}`, 14, 30);
    doc.text(`Patient: ${bill.patientName} (${bill.patientPhone})`, 14, 37);
    doc.text(
      `Service: ${bill.items[0]?.description || 'Dental Consultation'} — INR ${bill.subtotal}`,
      14,
      47
    );
    doc.text(`GST (${bill.gstRate}%): INR ${bill.gstAmount}`, 14, 54);
    doc.text(`Total: INR ${bill.totalAmount} · Status: ${bill.status.toUpperCase()}`, 14, 62);
    doc.save(`${bill.invoiceNumber}.pdf`);
  };

  const items = snapshot?.items ?? [];
  const filteredItems =
    statusFilter === 'all' ? items : items.filter((i) => i.status === statusFilter);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium mb-1">
            <Ticket className="h-3.5 w-3.5" /> Phase 6 · Walk-In Queue &amp; Tokens
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Walk-In Patient Queue
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Generate tokens, manage waiting room flow, and broadcast live Lobby TV display.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDisplayMode(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Monitor className="h-4 w-4 text-emerald-600" />
            <span>Display Queue (TV Mode)</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={handleCallNext}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer shadow-xs"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Call Next Patient</span>
            </button>
          )}

          <button
            type="button"
            onClick={loadQueue}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh queue"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-1">
          <div className="text-[11px] text-slate-300">Now Serving</div>
          <div className="text-2xl font-semibold font-mono-code">
            {snapshot?.nowServing ? snapshot.nowServing.tokenCode : '—'}
          </div>
          <div className="text-xs text-emerald-400 truncate">
            {snapshot?.nowServing ? snapshot.nowServing.patientName : 'Cabin Free'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1">
          <div className="text-[11px] text-slate-500">Waiting in Queue</div>
          <div className="text-2xl font-semibold text-slate-900">
            {snapshot?.counts.waiting ?? 0}
          </div>
          <div className="text-xs text-amber-700">
            Est. {((snapshot?.counts.waiting ?? 0) * (snapshot?.avgConsultMinutes ?? 15))} min total
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1">
          <div className="text-[11px] text-slate-500">With Doctor</div>
          <div className="text-2xl font-semibold text-slate-900">
            {snapshot?.counts.with_doctor ?? 0}
          </div>
          <div className="text-xs text-emerald-700">Active Consultation</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1">
          <div className="text-[11px] text-slate-500">Completed Today</div>
          <div className="text-2xl font-semibold text-slate-900">
            {snapshot?.counts.completed ?? 0}
          </div>
          <div className="text-xs text-slate-500">Avg {snapshot?.avgConsultMinutes ?? 15} min/visit</div>
        </div>
      </div>

      {/* Main Split: Walk-In Form + Queue Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create Walk-In & Generate Token */}
        {canManage && (
          <form
            onSubmit={handleGenerateToken}
            className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3.5 shadow-2xs"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-emerald-600" />
              <span>New Walk-In &amp; Token</span>
            </div>

            {quickChoices.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  const chosen = quickChoices.find((c) => c.id === e.target.value);
                  if (chosen) {
                    setPatientName(chosen.name);
                    setPatientPhone(chosen.phone);
                    setVisitReason(chosen.reason);
                  }
                }}
                className="w-full rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs text-slate-800 focus:outline-none"
              >
                <option value="">Quick-fill from Booked Appointment / Patient...</option>
                {quickChoices.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Patient Full Name *"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs focus:bg-white focus:outline-none"
            />

            <input
              type="tel"
              required
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              placeholder="Mobile Number *"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs focus:bg-white focus:outline-none"
            />

            <input
              type="text"
              value={visitReason}
              onChange={(e) => setVisitReason(e.target.value)}
              placeholder="Reason for visit (optional)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs focus:bg-white focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-2">
              {(['normal', 'urgent'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`py-2 rounded-xl border text-xs font-medium capitalize cursor-pointer ${
                    priority === p
                      ? p === 'urgent'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {p} Priority
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
            >
              <Ticket className="h-4 w-4" />
              <span>Generate Walk-In Token</span>
            </button>
          </form>
        )}

        {/* Queue List */}
        <div
          className={`${
            canManage ? 'lg:col-span-8' : 'lg:col-span-12'
          } bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs`}
        >
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'waiting', 'with_doctor', 'completed', 'cancelled'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-xl text-xs font-medium cursor-pointer ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {st === 'all' ? 'All' : STATUS_LABELS[st]}
                </button>
              ))}
            </div>
            {(user.role === 'doctor' || user.role === 'admin') && filteredItems.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      filteredItems.length > 0 &&
                      filteredItems.every((i) => selectedQueueIds.includes(i.id))
                    }
                    onChange={(e) =>
                      setSelectedQueueIds(
                        e.target.checked ? filteredItems.map((i) => i.id) : []
                      )
                    }
                  />
                  <span>Select All</span>
                </label>
                {selectedQueueIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkDeleteQueue}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> Delete ({selectedQueueIds.length})
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {filteredItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No walk-in patients in this view yet. Add a walk-in patient on the left to generate a token.
              </div>
            ) : (
              filteredItems.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  {(user.role === 'doctor' || user.role === 'admin') && (
                    <input
                      type="checkbox"
                      checked={selectedQueueIds.includes(item.id)}
                      onChange={(e) =>
                        setSelectedQueueIds((prev) =>
                          e.target.checked
                            ? [...prev, item.id]
                            : prev.filter((id) => id !== item.id)
                        )
                      }
                      className="mt-2 cursor-pointer"
                    />
                  )}
                  <span className="font-mono-code text-xs font-semibold px-2.5 py-1.5 rounded-xl bg-slate-900 text-white shrink-0">
                    {item.tokenCode}
                  </span>
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {item.patientName}
                      </span>
                      {item.priority === 'urgent' && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                          URGENT
                        </span>
                      )}
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                          STATUS_BADGES[item.status]
                        }`}
                      >
                        {STATUS_LABELS[item.status]}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.visitReason} · {item.patientPhone}
                    </div>
                    {item.status === 'waiting' && (
                      <div className="text-[11px] font-medium text-amber-700 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>
                          Estimated Wait:{' '}
                          {item.estimatedWaitMinutes === 0
                            ? 'Next in line'
                            : `~${item.estimatedWaitMinutes} min`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {item.status !== 'completed' && item.status !== 'cancelled' && (
                      <>
                        {item.status === 'waiting' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(item.id, 'with_doctor')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                          >
                            <Stethoscope className="h-3 w-3" /> With Doctor
                          </button>
                        )}
                        {item.status === 'with_doctor' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(item.id, 'completed')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer"
                          >
                            <UserCheck className="h-3 w-3" /> Complete
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleStatusChange(item.id, 'cancelled')}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteQueueItem(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-medium cursor-pointer"
                      title="Remove from walk-in queue (keeps patient record)"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>
                )}
              </div>
            ))
            )}
          </div>
        </div>
      </div>

      {/* TODAY'S PATIENTS — AUTOMATICALLY NOTED ON PAYMENT COMPLETE */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Today&apos;s Patients — Completed &amp; Paid ({todayPatients.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Automatically noted with patient details, invoice number, and payment mode when Complete is clicked.
            </p>
          </div>
          <div className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
            Today&apos;s Collection: ₹{todayTotal.toLocaleString()}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-2.5">Patient</th>
                <th className="px-4 py-2.5">Service / Visit</th>
                <th className="px-4 py-2.5">Invoice #</th>
                <th className="px-4 py-2.5">Mode &amp; Ref</th>
                <th className="px-4 py-2.5">Paid</th>
                <th className="px-4 py-2.5">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {todayPatients.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    No paid visits noted yet today. Complete a patient payment to log it here.
                  </td>
                </tr>
              ) : (
                todayPatients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{p.patientName}</div>
                      <div className="text-[11px] text-slate-500">{p.patientPhone}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.service}</td>
                    <td className="px-4 py-3 font-mono-code font-medium text-slate-900">
                      {p.invoiceNumber}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold uppercase text-[10px]">
                        {p.paymentMethod}
                      </span>
                      <div className="text-[10px] text-slate-400 font-mono-code mt-0.5">
                        {p.referenceNo}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-emerald-700">
                      ₹{p.paidAmount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(p.notedAt).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* AUTO-GENERATED PATIENT VISIT BILL MODAL (Cash & UPI with QR + Complete) */}
      {activeBill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
          onClick={() => setActiveBill(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-scale-in max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Patient Visit Bill · Today&apos;s Patients
                </span>
                <h3 className="text-base font-semibold text-slate-900">
                  {activeBill.invoiceNumber} — {activeBill.patientName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveBill(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">{activeBill.items[0]?.description}</span>
                <span className="font-semibold text-slate-900">₹{activeBill.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">GST ({activeBill.gstRate}%)</span>
                <span>₹{activeBill.gstAmount}</span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-semibold text-slate-900">
                <span>Total Payable</span>
                <span>₹{activeBill.totalAmount}</span>
              </div>
              <div className="text-[11px] font-medium text-emerald-700">
                Status: {activeBill.status.toUpperCase()}
              </div>
            </div>

            {activeBill.status !== 'paid' && (
              <div className="space-y-3">
                <div className="text-xs font-medium text-slate-700">
                  Select Payment Method (Cash or UPI):
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBillPayMethod('upi');
                      setUpiPaidConfirmed(false);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                      billPayMethod === 'upi'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <QrCode className="h-4 w-4" /> UPI (QR)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillPayMethod('cash')}
                    className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                      billPayMethod === 'cash'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Banknote className="h-4 w-4" /> Cash
                  </button>
                </div>

                {billPayMethod === 'upi' ? (
                  <div className="rounded-xl border border-slate-200 p-4 flex flex-col items-center text-center space-y-3 bg-slate-50/50">
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      {clinicUpi.qrImageUrl ? (
                        <img
                          src={clinicUpi.qrImageUrl}
                          alt="Clinic UPI QR"
                          className="h-36 w-36 object-contain"
                        />
                      ) : clinicUpi.upiId ? (
                        <QRCodeSVG
                          value={`upi://pay?pa=${encodeURIComponent(
                            clinicUpi.upiId
                          )}&pn=${encodeURIComponent(
                            clinicUpi.payeeName || 'Clinic'
                          )}&am=${activeBill.totalAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(
                            activeBill.invoiceNumber
                          )}`}
                          size={148}
                          level="M"
                        />
                      ) : (
                        <div className="h-36 w-36 flex items-center justify-center text-xs text-slate-400">
                          Set UPI ID or QR in Doctor Profile
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Scan with GPay / PhonePe / Paytm to pay <strong>₹{activeBill.totalAmount}</strong>
                    </div>
                    <div className="w-full grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setUpiPaidConfirmed(true)}
                        className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                          upiPaidConfirmed
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {upiPaidConfirmed ? '✓ Payment Done' : 'Mark Payment Done'}
                      </button>
                      <button
                        type="button"
                        disabled={!upiPaidConfirmed || payingBill}
                        onClick={async () => {
                          await handlePayBill('upi');
                        }}
                        className="py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {payingBill ? 'Saving…' : 'Complete'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
                    <div className="text-xs text-slate-600">
                      Confirm cash collection of <strong>₹{activeBill.totalAmount}</strong> from{' '}
                      <strong>{activeBill.patientName}</strong>:
                    </div>
                    <button
                      type="button"
                      disabled={payingBill}
                      onClick={async () => {
                        await handlePayBill('cash');
                      }}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                    >
                      {payingBill ? 'Saving…' : 'Patient Paid (Cash) — Complete'}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => downloadBillPdf(activeBill)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Download Bill PDF
              </button>
              <button
                type="button"
                onClick={() => setActiveBill(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LOBBY TV DISPLAY QUEUE MODAL */}
      {displayMode && (
        <div className="fixed inset-0 z-50 bg-slate-950 text-white p-6 sm:p-10 flex flex-col justify-between overflow-y-auto">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <div className="text-xs uppercase tracking-widest text-emerald-400 font-semibold">
                Aurelia Health · Live Queue Display
              </div>
              <h2 className="text-2xl font-semibold">Clinic Waiting Room Board</h2>
            </div>
            <button
              type="button"
              onClick={() => setDisplayMode(false)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 my-auto py-8">
            <div className="lg:col-span-5 rounded-3xl bg-emerald-600 p-8 flex flex-col justify-center items-center text-center space-y-3">
              <span className="text-xs uppercase tracking-widest font-semibold text-emerald-100">
                Now Serving Inside Cabin
              </span>
              <div className="text-6xl sm:text-7xl font-bold font-mono-code">
                {snapshot?.nowServing ? snapshot.nowServing.tokenCode : '—'}
              </div>
              <div className="text-xl font-medium">
                {snapshot?.nowServing ? snapshot.nowServing.patientName : 'Ready for Next Patient'}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white/5 rounded-3xl border border-white/10 p-6 space-y-4">
              <div className="text-sm font-semibold text-slate-200">Up Next in Queue</div>
              <div className="divide-y divide-white/10">
                {items
                  .filter((i) => i.status === 'waiting')
                  .map((w) => (
                    <div key={w.id} className="py-3.5 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <span className="font-mono-code text-lg font-bold text-emerald-400">
                          {w.tokenCode}
                        </span>
                        <span className="text-base font-medium">{w.patientName}</span>
                      </div>
                      <span className="text-sm text-amber-300 font-medium">
                        {w.estimatedWaitMinutes === 0
                          ? 'Next in line'
                          : `Est. ~${w.estimatedWaitMinutes} min`}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-400 text-center">
            Average consultation time: {snapshot?.avgConsultMinutes ?? 15} minutes · Please keep
            your token ready.
          </div>
        </div>
      )}
    </div>
  );
};
