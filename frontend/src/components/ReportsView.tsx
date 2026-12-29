import React, { useCallback, useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

interface ReportMetrics {
  revenue: number;
  appointments: number;
  returningPatients: number;
  returningRate: string;
  noShowRate: string;
  cancelledAppointments: number;
  patientGrowth: string;
  popularServices: Array<{ service: string; count: number; revenue: number }>;
  trend: Array<{ label: string; revenue: number; appointments: number }>;
}

interface ReportsViewProps {
  token: string;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ token }) => {
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [metrics, setMetrics] = useState<ReportMetrics | null>(null);

  const loadReports = useCallback(async () => {
    const res = await apiFetch<{ period: ReportPeriod; metrics: ReportMetrics }>(
      `/reports/analytics?period=${period}`,
      { token }
    );
    setMetrics(res.metrics);
  }, [period, token]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const exportPdf = () => {
    if (!metrics) return;
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(`Aurelia Health — ${period.toUpperCase()} Clinical Report`, 14, 18);
    doc.setFontSize(11);
    doc.text(`Revenue: INR ${metrics.revenue.toLocaleString()}`, 14, 32);
    doc.text(`Appointments: ${metrics.appointments}`, 14, 39);
    doc.text(`Returning Patients: ${metrics.returningPatients} (${metrics.returningRate})`, 14, 46);
    doc.text(`No-Show Rate: ${metrics.noShowRate}`, 14, 53);
    doc.text(`Cancelled Appointments: ${metrics.cancelledAppointments}`, 14, 60);
    doc.text(`Patient Growth: ${metrics.patientGrowth}`, 14, 67);

    let y = 80;
    doc.setFontSize(12);
    doc.text('Popular Services', 14, y);
    y += 8;
    doc.setFontSize(10);
    metrics.popularServices.forEach((s) => {
      doc.text(`${s.service}: ${s.count} visits — INR ${s.revenue.toLocaleString()}`, 14, y);
      y += 7;
    });
    doc.save(`curaos_${period}_report.pdf`);
  };

  const exportExcelCsv = () => {
    if (!metrics) return;
    const rows = [
      ['Metric', 'Value'],
      ['Period', period],
      ['Revenue (INR)', String(metrics.revenue)],
      ['Appointments', String(metrics.appointments)],
      ['Returning Patients', `${metrics.returningPatients} (${metrics.returningRate})`],
      ['No-Show Rate', metrics.noShowRate],
      ['Cancelled Appointments', String(metrics.cancelledAppointments)],
      ['Patient Growth', metrics.patientGrowth],
      [],
      ['Popular Service', 'Visits', 'Revenue (INR)'],
      ...metrics.popularServices.map((s) => [s.service, String(s.count), String(s.revenue)]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `curaos_${period}_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxTrendRev = Math.max(...(metrics?.trend.map((t) => t.revenue) ?? [1]), 1);

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-medium mb-1">
            <BarChart3 className="h-3.5 w-3.5" /> Phase 13 · Analytics &amp; Exports
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Doctor Reports &amp; Practice Intelligence
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
            {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                  period === p ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={exportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export PDF
          </button>
          <button
            type="button"
            onClick={exportExcelCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
          </button>
        </div>
      </div>

      {metrics && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {[
              { label: 'Revenue', val: `₹${metrics.revenue.toLocaleString()}` },
              { label: 'Appointments', val: String(metrics.appointments) },
              { label: 'Returning Patients', val: `${metrics.returningPatients} (${metrics.returningRate})` },
              { label: 'No-show Rate', val: metrics.noShowRate },
              { label: 'Cancelled', val: String(metrics.cancelledAppointments) },
              { label: 'Patient Growth', val: metrics.patientGrowth },
            ].map((k) => (
              <div
                key={k.label}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs"
              >
                <div className="text-[11px] text-slate-500">{k.label}</div>
                <div className="text-lg font-semibold text-slate-900 mt-1">{k.val}</div>
              </div>
            ))}
          </div>

          {/* Trend & Popular Services */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                  <span className="capitalize">{period} Revenue &amp; Volume</span>
                </h2>
              </div>
              <div className="space-y-3">
                {metrics.trend.map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-700">{row.label}</span>
                      <span className="font-mono-code text-slate-600">
                        ₹{row.revenue.toLocaleString()} · {row.appointments} visits
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-slate-900 transition-all duration-300"
                        style={{ width: `${Math.round((row.revenue / maxTrendRev) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Users className="h-4 w-4 text-indigo-600" /> Popular Services
              </h2>
              <div className="divide-y divide-slate-100">
                {metrics.popularServices.map((s) => (
                  <div key={s.service} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{s.service}</div>
                      <div className="text-slate-500">{s.count} consultations</div>
                    </div>
                    <span className="font-mono-code font-semibold text-emerald-700">
                      ₹{s.revenue.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Medicines & Doctor Performance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Top Prescribed Medicines</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {[
                  { name: 'Augmentin 625 Duo', category: 'Antibiotic', count: 64 },
                  { name: 'Ketorol DT 10mg', category: 'Analgesic', count: 52 },
                  { name: 'Pan-D Capsule', category: 'Gastro-protective', count: 48 },
                  { name: 'Hexidine Mouthwash', category: 'Oral Antiseptic', count: 39 },
                ].map((m) => (
                  <div key={m.name} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">{m.name}</div>
                      <div className="text-[11px] text-slate-500">{m.category}</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                      {m.count} Rx
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Doctor Performance</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {[
                  { label: 'Avg Consultation Duration', value: '15 min' },
                  { label: 'Patient Satisfaction Rating', value: '4.9 / 5.0' },
                  { label: 'Same-Day Appointment Completion', value: '96.4%' },
                  { label: 'Returning Patients', value: `${metrics.returningPatients}` },
                ].map((row) => (
                  <div key={row.label} className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-600">{row.label}</span>
                    <span className="font-semibold text-slate-900">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
