import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileText,
  MessageCircle,
  Phone,
  Pill,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getTodayIST, isSameDayIST } from '../lib/istTime';
import type { Clinic, NavSectionId } from '../types/clinic';
import { DashboardSkeleton, EmptyStateCard } from './UiPrimitives';

interface DashboardViewProps {
  clinic: Clinic;
  user: { fullName: string };
  token: string;
  onNavigate: (section: NavSectionId) => void;
}

interface AppointmentSummary {
  id: string;
  bookingId: string;
  patientName: string;
  patientPhone: string;
  appointmentDate: string;
  startTime: string;
  specialty: string;
  status: string;
}

interface PatientSummary {
  id: string;
  mrn: string;
  fullName: string;
  phone: string;
  createdAt: string;
}

interface InvoiceSummary {
  id: string;
  invoiceNumber: string;
  patientName: string;
  totalAmount: number;
  paidAmount: number;
  status: string;
}

interface LowStockItem {
  id: string;
  name: string;
  batchNo: string;
  stockQty: number;
  minStockAlert: number;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  clinic,
  user,
  token,
  onNavigate,
}) => {
  const [loading, setLoading] = useState(true);
  const [todayAppointments, setTodayAppointments] = useState<AppointmentSummary[]>([]);
  const [upcomingAppointments, setUpcomingAppointments] = useState<AppointmentSummary[]>([]);
  const [notifications, setNotifications] = useState<
    Array<{ id: string; title: string; message: string; isRead: boolean }>
  >([]);
  const [recentPatients, setRecentPatients] = useState<PatientSummary[]>([]);
  const [newPatientsCount, setNewPatientsCount] = useState(0);
  const [patientsTodayCount, setPatientsTodayCount] = useState(0);
  const [revenueToday, setRevenueToday] = useState(0);
  const [pendingBills, setPendingBills] = useState<InvoiceSummary[]>([]);
  const [lowStockMeds, setLowStockMeds] = useState<LowStockItem[]>([]);
  const [doneTasks, setDoneTasks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setLoading(true);
    const todayStr = getTodayIST();

    Promise.all([
      apiFetch<{
        appointments: AppointmentSummary[];
        notifications?: Array<{ id: string; title: string; message: string; isRead: boolean }>;
      }>('/appointments', { token }).catch(() => ({ appointments: [], notifications: [] })),
      apiFetch<{ patients: PatientSummary[] }>('/patients', { token }).catch(() => ({
        patients: [],
      })),
      apiFetch<{
        invoices: InvoiceSummary[];
        summary: { dailyCollection: number };
      }>('/billing', { token }).catch(() => ({
        invoices: [],
        summary: { dailyCollection: 0 },
      })),
      apiFetch<{ count: number }>('/billing/today-patients', { token }).catch(() => ({ count: 0 })),
      apiFetch<{ alerts: { lowStock: LowStockItem[] } }>('/pharmacy', { token }).catch(() => ({
        alerts: { lowStock: [] },
      })),
    ])
      .then(([aptRes, patRes, billRes, todayPatRes, pharmRes]) => {
        const activeApts = aptRes.appointments.filter(
          (a) => a.status !== 'completed' && a.status !== 'cancelled' && a.status !== 'rejected'
        );
        setTodayAppointments(activeApts.filter((a) => a.appointmentDate === todayStr));
        setUpcomingAppointments(activeApts.slice(0, 5));
        setNotifications((aptRes.notifications || []).slice(0, 5));

        setRecentPatients(patRes.patients.slice(0, 5));
        const newToday = patRes.patients.filter((p) => isSameDayIST(p.createdAt, todayStr)).length;
        setNewPatientsCount(newToday);
        setPatientsTodayCount(todayPatRes.count + activeApts.filter((a) => a.appointmentDate === todayStr).length);

        setRevenueToday(billRes.summary.dailyCollection || 0);
        setPendingBills(
          billRes.invoices.filter((i) => i.status === 'pending' || i.status === 'partial')
        );
        setLowStockMeds(pharmRes.alerts.lowStock || []);
      })
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return <DashboardSkeleton />;
  }

  const tasks = [
    ...(upcomingAppointments.some((a) => a.status === 'pending_approval')
      ? [
          {
            id: 'task-approvals',
            label: `Review ${
              upcomingAppointments.filter((a) => a.status === 'pending_approval').length
            } pending appointment request(s)`,
            target: 'schedule' as NavSectionId,
          },
        ]
      : []),
    ...(pendingBills.length > 0
      ? [
          {
            id: 'task-bills',
            label: `Collect ${pendingBills.length} pending invoice(s)`,
            target: 'billing' as NavSectionId,
          },
        ]
      : []),
    ...(lowStockMeds.length > 0
      ? [
          {
            id: 'task-stock',
            label: `Reorder ${lowStockMeds.length} low-stock medicine(s)`,
            target: 'pharmacy' as NavSectionId,
          },
        ]
      : []),
    {
      id: 'task-rx',
      label: 'Review today’s prescriptions & lab reports',
      target: 'prescriptions' as NavSectionId,
    },
  ];

  const openWa = (phone: string, name: string) => {
    const clean = phone.replace(/\D/g, '');
    const num = clean.length === 10 ? `91${clean}` : clean;
    window.open(
      `https://wa.me/${num}?text=${encodeURIComponent(`Hello ${name}, this is ${clinic.name}.`)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div className="space-y-7 animate-fade-up">
      {/* Executive Clinical Header + Mobile Quick Actions */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-medium mb-2">
            <span>{clinic.name}</span>
            <span>·</span>
            <span>Clinical Command Center</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Welcome back, {user.fullName}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Live hospital overview: appointments, patients, revenue, low-stock alerts, tasks &amp; notifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('schedule')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <CalendarClock className="h-3.5 w-3.5 text-blue-600" />
            <span>Appointments</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('patients')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Users className="h-3.5 w-3.5 text-blue-600" />
            <span>Patients</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('prescriptions')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-blue-600" />
            <span>Write Rx</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('future_labs')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium shadow-xs cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>AI Clinical Tools</span>
          </button>
        </div>
      </div>

      {/* 6 Core KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          {
            label: "Today's Appointments",
            value: String(todayAppointments.length),
            sub: `${upcomingAppointments.length} total upcoming`,
            icon: CalendarClock,
            target: 'schedule' as NavSectionId,
          },
          {
            label: 'Patients Today',
            value: String(patientsTodayCount),
            sub: 'OPD + Appointments',
            icon: Users,
            target: 'walkin_queue' as NavSectionId,
          },
          {
            label: 'New Patients',
            value: String(newPatientsCount),
            sub: 'Registered today',
            icon: UserPlus,
            target: 'patients' as NavSectionId,
          },
          {
            label: 'Revenue Today',
            value: `₹${revenueToday.toLocaleString()}`,
            sub: 'Paid collections',
            icon: Wallet,
            target: 'billing' as NavSectionId,
          },
          {
            label: 'Pending Bills',
            value: String(pendingBills.length),
            sub: `₹${pendingBills
              .reduce((s, b) => s + Math.max(0, b.totalAmount - b.paidAmount), 0)
              .toLocaleString()} due`,
            icon: CreditCard,
            target: 'billing' as NavSectionId,
          },
          {
            label: 'Medicine Low Stock',
            value: String(lowStockMeds.length),
            sub: lowStockMeds.length > 0 ? 'Reorder needed' : 'Stock healthy',
            icon: Pill,
            target: 'pharmacy' as NavSectionId,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigate(kpi.target)}
              className="text-left bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] hover:border-blue-300 transition cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">{kpi.label}</span>
                <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-3 text-xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {kpi.value}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Upcoming Appointments & Recent Patients (with Mobile Call / WhatsApp) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Upcoming Appointments</h2>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              <span>View All</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {upcomingAppointments.length === 0 ? (
            <EmptyStateCard
              title="No upcoming appointments"
              description="New patient appointment requests and confirmed visits will appear here."
              actionLabel="Open Appointments"
              onAction={() => onNavigate('schedule')}
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingAppointments.map((apt) => (
                <div
                  key={apt.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-blue-50/30"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {apt.patientName}{' '}
                      <span className="font-mono-code text-[10px] text-slate-400">
                        {apt.bookingId}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {apt.appointmentDate} · {apt.startTime} · {apt.specialty}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={`tel:${apt.patientPhone}`}
                      className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                      title="Call Patient"
                    >
                      <Phone className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => openWa(apt.patientPhone, apt.patientName)}
                      className="p-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                      title="WhatsApp Patient"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Patients</h2>
            <button
              type="button"
              onClick={() => onNavigate('patients')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              <span>Patients &amp; EMR</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {recentPatients.length === 0 ? (
            <EmptyStateCard
              title="No recent patients"
              description="Patients added via registration, appointments, or walk-in queue appear here."
              actionLabel="Add Patient"
              onAction={() => onNavigate('patients')}
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentPatients.map((p) => (
                <div
                  key={p.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-blue-50/30"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {p.fullName}{' '}
                      <span className="font-mono-code text-[10px] text-blue-600">{p.mrn}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">{p.phone}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={`tel:${p.phone}`}
                      className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                      title="Call Patient"
                    >
                      <Phone className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => openWa(p.phone, p.fullName)}
                      className="p-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                      title="WhatsApp Patient"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('prescriptions')}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Rx
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Today's Tasks, Notifications & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Today&apos;s Tasks</h2>
            <span className="text-[11px] text-slate-500">{tasks.length} items</span>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {tasks.map((t) => (
              <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(doneTasks[t.id])}
                    onChange={(e) =>
                      setDoneTasks((prev) => ({ ...prev, [t.id]: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span
                    className={
                      doneTasks[t.id] ? 'line-through text-slate-400' : 'text-slate-800 font-medium'
                    }
                  >
                    {t.label}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => onNavigate(t.target)}
                  className="text-blue-600 hover:underline font-medium shrink-0 cursor-pointer"
                >
                  Open →
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Bell className="h-4 w-4 text-blue-600" /> Notifications &amp; Stock Alerts
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('pharmacy')}
              className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
            >
              Pharmacy →
            </button>
          </div>
          <div className="space-y-2 text-xs">
            {lowStockMeds.map((m) => (
              <div
                key={m.id}
                className="p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 flex items-center gap-2"
              >
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                <span>
                  Low stock: <strong>{m.name}</strong> ({m.stockQty} left, min {m.minStockAlert})
                </span>
              </div>
            ))}
            {notifications.map((n) => (
              <div
                key={n.id}
                className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/70 text-slate-800 flex items-start gap-2"
              >
                <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">{n.title}</div>
                  <div className="text-[11px] text-slate-600">{n.message}</div>
                </div>
              </div>
            ))}
            {lowStockMeds.length === 0 && notifications.length === 0 && (
              <div className="p-4 text-center text-slate-400">
                All clinical notifications and medicine stocks are clear.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
