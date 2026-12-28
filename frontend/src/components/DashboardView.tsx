import React from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  Clock,
  FileText,
  Plus,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { SPECIALTIES, type Clinic, type NavSectionId } from '../types/clinic';

interface DashboardViewProps {
  clinic: Clinic;
  user: { fullName: string };
  onNavigate: (section: NavSectionId) => void;
}

const PRACTICE_QUEUE = [
  {
    token: 'T-002',
    patient: 'Vikramaditya Rao',
    ageSex: '59M',
    time: '10:00 AM',
    status: 'With Doctor',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  },
  {
    token: 'T-003',
    patient: 'Kavya Menon',
    ageSex: '28F',
    time: '10:20 AM',
    status: 'Waiting (~15m)',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200/70',
  },
  {
    token: 'APT-482101',
    patient: 'Ananya Sharma',
    ageSex: '32F',
    time: '11:00 AM',
    status: 'Pending Approval',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200/70',
  },
  {
    token: 'APT-482102',
    patient: 'Rohan Kulkarni',
    ageSex: '45M',
    time: '04:20 PM',
    status: 'Approved · WhatsApp',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200/70',
  },
];

const WEEKLY_REVENUE_BARS = [
  { day: 'Mon', amount: 21400, pct: 82 },
  { day: 'Tue', amount: 19800, pct: 76 },
  { day: 'Wed', amount: 23200, pct: 92 },
  { day: 'Thu', amount: 18900, pct: 71 },
  { day: 'Fri', amount: 22600, pct: 89 },
  { day: 'Sat', amount: 12500, pct: 52 },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  clinic,
  user,
  onNavigate,
}) => {
  const spec = SPECIALTIES[clinic.specialty];

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium ${spec.accentBg} ${spec.accentText}`}
            >
              {spec.label}
            </span>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs text-slate-500">{clinic.city || 'Mumbai (ap-south-1)'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Welcome back, {user.fullName}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{spec.tagline}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('prescriptions')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition shadow-2xs cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-slate-500" />
            <span>{spec.secondaryAction}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('schedule')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition shadow-xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{spec.primaryAction}</span>
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Today's Appointments",
            value: '18',
            delta: '+12% vs last wk',
            icon: CalendarClock,
            tone: 'text-emerald-600 bg-emerald-50',
            target: 'schedule' as NavSectionId,
          },
          {
            label: 'Active Patients',
            value: '1,284',
            delta: '+42 this month',
            icon: Users,
            tone: 'text-sky-600 bg-sky-50',
            target: 'patients' as NavSectionId,
          },
          {
            label: 'Avg. Wait Time',
            value: '08 min',
            delta: '2m faster',
            icon: Clock,
            tone: 'text-indigo-600 bg-indigo-50',
            target: 'walkin_queue' as NavSectionId,
          },
          {
            label: 'Monthly Collections',
            value: '₹4.82L',
            delta: '+18.4% MoM',
            icon: Wallet,
            tone: 'text-violet-600 bg-violet-50',
            target: 'billing' as NavSectionId,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigate(kpi.target)}
              className="text-left bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)] hover:border-slate-300/80 transition cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                <span className={`p-2 rounded-xl ${kpi.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <span className="text-2xl font-semibold tracking-tight text-slate-900">
                  {kpi.value}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  <TrendingUp className="h-3 w-3" />
                  {kpi.delta}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Split: Responsive Queue Table + Weekly Revenue Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Responsive Table */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(0,0,0,0.02)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Today&apos;s Practice Queue
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live appointments &amp; walk-in tokens
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <span>Full Calendar</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-5 font-medium">Token</th>
                  <th className="py-2.5 px-3 font-medium">Patient</th>
                  <th className="py-2.5 px-3 font-medium hidden sm:table-cell">Time</th>
                  <th className="py-2.5 px-5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PRACTICE_QUEUE.map((row) => (
                  <tr
                    key={row.token}
                    onClick={() => onNavigate('schedule')}
                    className="hover:bg-slate-50/70 transition cursor-pointer"
                  >
                    <td className="py-3 px-5 font-mono-code text-[11px] font-semibold text-slate-700">
                      {row.token}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900">
                        {row.patient}{' '}
                        <span className="text-slate-400 font-normal">· {row.ageSex}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">{spec.sampleVisitTitle}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-500 hidden sm:table-cell">{row.time}</td>
                    <td className="py-3 px-5 text-right">
                      <span
                        className={`inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${row.badgeClass}`}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Beautiful SVG Bar Chart: Weekly Revenue */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)] flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Weekly Collections</h2>
              <p className="text-xs text-slate-500">₹1,18,400 across 134 consultations</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
            >
              Reports →
            </button>
          </div>

          <div className="h-44 flex items-end justify-between gap-3 pt-4 px-2">
            {WEEKLY_REVENUE_BARS.map((bar) => (
              <div key={bar.day} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <span className="text-[10px] font-mono-code text-slate-500">
                  ₹{(bar.amount / 1000).toFixed(1)}k
                </span>
                <div className="w-full max-w-[32px] bg-slate-100 rounded-t-xl h-28 flex items-end overflow-hidden">
                  <div
                    className="w-full bg-emerald-600 rounded-t-xl transition-all duration-500"
                    style={{ height: `${bar.pct}%` }}
                  />
                </div>
                <span className="text-[11px] font-medium text-slate-600">{bar.day}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('crm_automation')}
              className="py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-left font-medium text-slate-800 transition cursor-pointer"
            >
              15 CRM Automations Active →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('india_abdm')}
              className="py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-left font-medium text-emerald-800 transition cursor-pointer"
            >
              ABDM &amp; UPI QR Ready →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
