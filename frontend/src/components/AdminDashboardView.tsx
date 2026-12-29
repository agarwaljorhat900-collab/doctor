import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  Database,
  HardDriveDownload,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

interface AdminOverview {
  counts: {
    doctors: number;
    receptionists: number;
    patients: number;
    monthlyRevenue: number;
    branches: number;
  };
  branches: Array<{
    id: string;
    name: string;
    city: string;
    doctors: number;
    receptionists: number;
    status: string;
  }>;
  backups: Array<{
    id: string;
    label: string;
    sizeMb: number;
    status: string;
    createdAt: string;
  }>;
  securityLogs: Array<{
    id: string;
    action: string;
    actorName: string;
    actorRole: string;
    details: string;
    createdAt: string;
  }>;
  systemHealth: {
    apiStatus: string;
    postgresRls: string;
    storageUsage: string;
    latencyMs: number;
  };
  automationStatus: Array<{
    channel: string;
    status: string;
    sentToday: number;
  }>;
}

interface AdminDashboardViewProps {
  token: string;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ token }) => {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await apiFetch<AdminOverview>('/reports/admin-overview', { token });
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Admin governance requires Admin role access.'
      );
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleTriggerBackup = async () => {
    setFeedback(null);
    const res = await apiFetch<{ message: string }>('/reports/admin-backup', {
      method: 'POST',
      token,
    });
    setFeedback(res.message);
    await loadData();
  };

  if (error) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-xs text-rose-700">
        {error}
      </div>
    );
  }

  if (!data) {
    return <div className="py-12 text-center text-xs text-slate-500">Loading Admin Governance...</div>;
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-medium mb-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Phase 15 · Enterprise Admin
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Admin Governance &amp; System Health
          </h1>
        </div>
        <button
          type="button"
          onClick={handleTriggerBackup}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
        >
          <HardDriveDownload className="h-4 w-4" /> Run Database Backup
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Top 5 Entity Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Doctors', val: data.counts.doctors },
          { label: 'Receptionists', val: data.counts.receptionists },
          { label: 'Patients', val: data.counts.patients.toLocaleString() },
          { label: 'Monthly Revenue', val: `₹${data.counts.monthlyRevenue.toLocaleString()}` },
          { label: 'Branches', val: data.counts.branches },
        ].map((c) => (
          <div key={c.label} className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
            <div className="text-xs text-slate-500">{c.label}</div>
            <div className="text-2xl font-semibold text-slate-900 mt-1">{c.val}</div>
          </div>
        ))}
      </div>

      {/* Branches, System Health & Automation Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-emerald-600" /> Clinic Branches
          </h2>
          <div className="divide-y divide-slate-100">
            {data.branches.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{b.name}</div>
                  <div className="text-slate-500">
                    {b.city} · {b.doctors} Doctors · {b.receptionists} Reception
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-medium">
                  {b.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-600" /> System Health
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">API Uptime</span>
              <span className="font-medium text-emerald-700">{data.systemHealth.apiStatus}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">PostgreSQL RLS</span>
              <span className="font-medium text-slate-900">{data.systemHealth.postgresRls}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Storage Usage</span>
              <span className="font-mono-code text-slate-900">{data.systemHealth.storageUsage}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500">API Latency</span>
              <span className="font-mono-code text-emerald-700">{data.systemHealth.latencyMs} ms</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-600" /> Automation Status
          </h2>
          <div className="divide-y divide-slate-100">
            {data.automationStatus.map((a) => (
              <div key={a.channel} className="py-2 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-slate-900">{a.channel}</div>
                  <div className="text-[11px] text-slate-500">{a.sentToday} dispatched today</div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-medium">
                  {a.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Database Backups & Security Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-600" /> Database Backups
          </h2>
          <div className="divide-y divide-slate-100">
            {data.backups.map((bk) => (
              <div key={bk.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-slate-900">{bk.label}</div>
                  <div className="text-[11px] text-slate-500">
                    {bk.sizeMb} MB · {new Date(bk.createdAt).toLocaleString()}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-medium">
                  {bk.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900">Security &amp; Audit Logs</h2>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {data.securityLogs.map((l) => (
              <div key={l.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div>
                  <span className="font-mono-code text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 mr-2">
                    {l.action}
                  </span>
                  <span className="font-medium text-slate-900">{l.actorName}</span>
                  <div className="text-slate-600 mt-0.5">{l.details}</div>
                </div>
                <span className="font-mono-code text-[10px] text-slate-400 shrink-0">
                  {new Date(l.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Hospital Settings, Departments & Staff Management */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Hospital Settings &amp; Departments</h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Hospital Name</span>
              <span className="font-medium text-slate-900">Aurelia Health &amp; Dental Studio</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Active Departments</span>
              <span className="font-medium text-slate-900">Dental, Diagnostics, Pharmacy</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">GSTIN / ABDM</span>
              <span className="font-mono-code text-slate-900">29AABCA1234F1Z5 · Enabled</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500">Data Retention</span>
              <span className="font-medium text-emerald-700">7-Day Auto Purge Active</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Staff Management &amp; Role-Based Permissions
          </h2>
          <div className="divide-y divide-slate-100 text-xs">
            {[
              { name: 'Dr. Arjun Mehta', role: 'Doctor', perms: 'Full Clinical, Rx, Billing, Profile, Reports & Admin' },
              { name: 'Priya Nair', role: 'Assistant / Receptionist', perms: 'Timetable, Appointments, Auto WhatsApp & Walk-In Queue' },
              { name: 'Kavitha R.', role: 'Nurse', perms: 'Vitals Intake, Patient Prep & Queue Coordination' },
              { name: 'Suresh Menon', role: 'Pharmacist', perms: 'Medicine Stock, Low Stock/Expiry Alerts, Purchase & Sales' },
              { name: 'Deepak Joshi', role: 'Lab Technician', perms: 'Test Booking, Sample Status & Lab Report Upload' },
            ].map((s) => (
              <div key={s.name} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900">{s.name}</div>
                  <div className="text-[11px] text-slate-500">{s.perms}</div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium self-start sm:self-center shrink-0">
                  {s.role}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
