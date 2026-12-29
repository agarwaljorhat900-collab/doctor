import React, { useCallback, useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  CheckCircle2,
  Download,
  FlaskConical,
  MessageCircle,
  Plus,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

type LabSampleStatus = 'booked' | 'sample_collected' | 'processing' | 'report_ready';

interface LabTestOrder {
  id: string;
  orderNumber: string;
  patientName: string;
  patientPhone: string;
  testName: string;
  sampleType: string;
  fee: number;
  status: LabSampleStatus;
  findings: string;
  reportFileName: string;
  bookedAt: string;
}

interface LaboratoryViewProps {
  token: string;
}

export const LaboratoryView: React.FC<LaboratoryViewProps> = ({ token }) => {
  const [orders, setOrders] = useState<LabTestOrder[]>([]);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [testName, setTestName] = useState('');
  const [sampleType, setSampleType] = useState('Blood / Imaging');
  const [fee, setFee] = useState(650);
  const [uploadTarget, setUploadTarget] = useState<LabTestOrder | null>(null);
  const [findings, setFindings] = useState('');
  const [reportFileName, setReportFileName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    try {
      const res = await apiFetch<{ orders: LabTestOrder[] }>('/laboratory', { token });
      setOrders(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load laboratory orders.');
    }
  }, [token]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ orders: LabTestOrder[]; message: string }>('/laboratory/book', {
        method: 'POST',
        token,
        body: JSON.stringify({ patientName, patientPhone, testName, sampleType, fee: Number(fee) }),
      });
      setOrders(res.orders);
      setFeedback(res.message);
      setPatientName('');
      setPatientPhone('');
      setTestName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to book test.');
    }
  };

  const handleStatus = async (id: string, status: LabSampleStatus) => {
    const res = await apiFetch<{ orders: LabTestOrder[]; message: string }>(
      `/laboratory/${id}/status`,
      {
        method: 'PATCH',
        token,
        body: JSON.stringify({ status }),
      }
    );
    setOrders(res.orders);
    setFeedback(res.message);
  };

  const handleUploadReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTarget) return;
    const res = await apiFetch<{ orders: LabTestOrder[]; message: string }>(
      `/laboratory/${uploadTarget.id}/status`,
      {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          status: 'report_ready',
          findings,
          reportFileName: reportFileName || `${uploadTarget.orderNumber}_report.pdf`,
        }),
      }
    );
    setOrders(res.orders);
    setFeedback(res.message);
    setUploadTarget(null);
  };

  const downloadReportPdf = (o: LabTestOrder) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Aurelia Diagnostics & Laboratory Report', 14, 18);
    doc.setFontSize(11);
    doc.text(`Order #: ${o.orderNumber}`, 14, 30);
    doc.text(`Patient: ${o.patientName} (${o.patientPhone})`, 14, 37);
    doc.text(`Test: ${o.testName} · Sample: ${o.sampleType}`, 14, 44);
    doc.text(`Status: ${o.status.replace('_', ' ').toUpperCase()}`, 14, 51);
    doc.text('Clinical Findings:', 14, 62);
    doc.text(o.findings || 'Normal study / within reference range.', 14, 69, { maxWidth: 180 });
    doc.save(`${o.orderNumber}_Lab_Report.pdf`);
  };

  const openWhatsAppReport = (o: LabTestOrder) => {
    const clean = o.patientPhone.replace(/\D/g, '');
    const num = clean.length === 10 ? `91${clean}` : clean;
    const text = `Hello ${o.patientName}, your lab report for ${o.testName} (${o.orderNumber}) is ready. Findings: ${o.findings || 'Available at clinic / PDF attached'}.`;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[11px] font-medium mb-1">
          <FlaskConical className="h-3.5 w-3.5" /> Laboratory &amp; Diagnostics
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Test Booking, Sample Tracking &amp; Lab Reports
        </h1>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleBook}
          className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 text-xs"
        >
          <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-sky-600" /> Book Lab / Imaging Test
          </div>
          <input
            type="text"
            required
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            placeholder="Patient Name *"
            className="w-full rounded-xl border border-slate-200 px-3 py-2"
          />
          <input
            type="tel"
            required
            value={patientPhone}
            onChange={(e) => setPatientPhone(e.target.value)}
            placeholder="Mobile Number *"
            className="w-full rounded-xl border border-slate-200 px-3 py-2"
          />
          <input
            type="text"
            required
            value={testName}
            onChange={(e) => setTestName(e.target.value)}
            placeholder="Test Name (e.g. CBC, HbA1c, X-Ray, MRI) *"
            className="w-full rounded-xl border border-slate-200 px-3 py-2"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={sampleType}
              onChange={(e) => setSampleType(e.target.value)}
              placeholder="Sample Type"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="number"
              min={0}
              value={fee}
              onChange={(e) => setFee(Number(e.target.value))}
              placeholder="Fee (₹)"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-medium cursor-pointer"
          >
            Book Test
          </button>
        </form>

        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
          {orders.map((o) => (
            <div
              key={o.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-semibold text-slate-900">
                  {o.orderNumber} · {o.testName}
                </div>
                <div className="text-[11px] text-slate-500">
                  {o.patientName} ({o.patientPhone}) · {o.sampleType} · ₹{o.fee}
                </div>
                {o.findings && (
                  <div className="text-[11px] text-emerald-700 mt-0.5">Findings: {o.findings}</div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={o.status}
                  onChange={(e) => handleStatus(o.id, e.target.value as LabSampleStatus)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] bg-slate-50"
                >
                  <option value="booked">Booked</option>
                  <option value="sample_collected">Sample Collected</option>
                  <option value="processing">Processing</option>
                  <option value="report_ready">Report Ready</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setUploadTarget(o);
                    setFindings(o.findings);
                    setReportFileName(o.reportFileName);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 text-sky-700 font-medium cursor-pointer"
                >
                  <Upload className="h-3 w-3" /> Upload
                </button>
                <button
                  type="button"
                  onClick={() => downloadReportPdf(o)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-medium cursor-pointer"
                >
                  <Download className="h-3 w-3" /> PDF
                </button>
                <button
                  type="button"
                  onClick={() => openWhatsAppReport(o)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-medium cursor-pointer"
                >
                  <MessageCircle className="h-3 w-3" /> WhatsApp
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {uploadTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
          onClick={() => setUploadTarget(null)}
        >
          <form
            onSubmit={handleUploadReport}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 text-xs shadow-xl"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              Upload Lab Report — {uploadTarget.orderNumber}
            </h3>
            <input
              type="text"
              value={reportFileName}
              onChange={(e) => setReportFileName(e.target.value)}
              placeholder="Report File Name (e.g. report_scan.pdf)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <textarea
              rows={3}
              required
              value={findings}
              onChange={(e) => setFindings(e.target.value)}
              placeholder="Report Findings / Summary *"
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-medium cursor-pointer"
            >
              Save Report &amp; Mark Ready
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
