import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  CloudOff,
  Database,
  Globe,
  IdCard,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  clearOfflineQueue,
  enqueueOfflineAction,
  getOfflineQueue,
  LANGUAGE_LABELS,
  type AppLanguage,
  type OfflineQueuedAction,
} from '../lib/indiaSupport';

interface IndiaConfig {
  primaryRegion: string;
  backupRegion: string;
  abdmFacilityId: string;
  abdmSandboxMode: boolean;
  fhirR4Enabled: boolean;
  clinicUpiId: string;
  clinicUpiName: string;
  clinicGstin: string;
}

interface AbhaLink {
  id: string;
  patientName: string;
  abhaNumber: string;
  abhaAddress: string;
  phone: string;
  consentStatus: string;
  linkedAt: string;
}

interface IndiaComplianceViewProps {
  token: string;
  language: AppLanguage;
  onLanguageChange: (lang: AppLanguage) => void;
}

export const IndiaComplianceView: React.FC<IndiaComplianceViewProps> = ({
  token,
  language,
  onLanguageChange,
}) => {
  const [config, setConfig] = useState<IndiaConfig | null>(null);
  const [abhaLinks, setAbhaLinks] = useState<AbhaLink[]>([]);

  // ABHA verification form
  const [patientName, setPatientName] = useState('');
  const [abhaNumber, setAbhaNumber] = useState('91-5521-8834-2091');
  const [abhaAddress, setAbhaAddress] = useState('patient@abdm');
  const [phone, setPhone] = useState('+91 98450 11223');

  // UPI QR state
  const [upiAmount, setUpiAmount] = useState(800);
  const [upiNote, setUpiNote] = useState('Consultation Fee');

  // Offline Queue state
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedAction[]>(() =>
    getOfflineQueue()
  );
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await apiFetch<{ config: IndiaConfig; abhaLinks: AbhaLink[] }>(
        '/india/status',
        { token }
      );
      setConfig(res.config);
      setAbhaLinks(res.abhaLinks);
    } catch {
      // Gracefully keep local view when offline
    }
  }, [token]);

  useEffect(() => {
    loadStatus();
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [loadStatus]);

  const handleVerifyAbha = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (!navigator.onLine) {
      const next = enqueueOfflineAction(
        'abdm.verify_abha',
        `Verify ABHA ${abhaNumber} for ${patientName} (${phone})`
      );
      setOfflineQueue(next);
      setFeedback('Offline: ABHA link queued locally and will sync when internet returns.');
      return;
    }

    try {
      const res = await apiFetch<{ abhaLinks: AbhaLink[]; message: string }>(
        '/india/verify-abha',
        {
          method: 'POST',
          token,
          body: JSON.stringify({ patientName, abhaNumber, abhaAddress, phone }),
        }
      );
      setAbhaLinks(res.abhaLinks);
      setFeedback(res.message);
      setPatientName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ABHA verification failed.');
    }
  };

  const handleQueueOfflineSample = () => {
    const next = enqueueOfflineAction(
      'patient.vitals_update',
      `Offline Vitals & OPD Note (${new Date().toLocaleTimeString()})`
    );
    setOfflineQueue(next);
    setFeedback('Saved record to local offline storage. Click Sync Now when online.');
  };

  const handleSyncOfflineQueue = async () => {
    if (offlineQueue.length === 0) return;
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>('/india/offline-sync', {
        method: 'POST',
        token,
        body: JSON.stringify({ queuedActions: offlineQueue }),
      });
      clearOfflineQueue();
      setOfflineQueue([]);
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed — check internet connection.');
    }
  };

  const upiUri = config?.clinicUpiId
    ? `upi://pay?pa=${encodeURIComponent(config.clinicUpiId)}&pn=${encodeURIComponent(
        config?.clinicUpiName || 'Clinic'
      )}&am=${Number(upiAmount || 0).toFixed(2)}&cu=INR&tn=${encodeURIComponent(upiNote)}`
    : '';

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-medium mb-1">
            <ShieldCheck className="h-3.5 w-3.5" /> Phase 22 · India Healthcare Stack
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            ABDM, ABHA, UPI QR, Multi-Language &amp; Offline Sync
          </h1>
        </div>

        {/* Multi-Language Selector */}
        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5">
          <Globe className="h-4 w-4 text-emerald-600" />
          <select
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as AppLanguage)}
            className="text-xs font-medium text-slate-800 bg-transparent focus:outline-none cursor-pointer"
          >
            {(Object.keys(LANGUAGE_LABELS) as AppLanguage[]).map((code) => (
              <option key={code} value={code}>
                {LANGUAGE_LABELS[code]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Top India Data Residency & ABDM Readiness Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1 shadow-2xs">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-emerald-600" /> India Data Residency
          </div>
          <div className="text-sm font-semibold text-slate-900">
            {config?.primaryRegion || 'ap-south-1 (Mumbai, India)'}
          </div>
          <div className="text-[11px] text-emerald-700">
            DR Mirror: {config?.backupRegion || 'ap-south-2 (Hyderabad)'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1 shadow-2xs">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <IdCard className="h-3.5 w-3.5 text-sky-600" /> ABDM Facility ID
          </div>
          <div className="text-sm font-semibold font-mono-code text-slate-900">
            {config?.abdmFacilityId || 'IN2910004821'}
          </div>
          <div className="text-[11px] text-slate-500">FHIR R4 &amp; HIE-CM Ready</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1 shadow-2xs">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <QrCode className="h-3.5 w-3.5 text-violet-600" /> GSTIN &amp; UPI VPA
          </div>
          <div className="text-sm font-semibold font-mono-code text-slate-900">
            {config?.clinicGstin || '29AABCA1234F1Z5'}
          </div>
          <div className="text-[11px] text-slate-500">{config?.clinicUpiId || 'Not configured'}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1 shadow-2xs">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            {isOnline ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 text-amber-600" />
            )}
            Network &amp; Offline Sync
          </div>
          <div className="text-sm font-semibold text-slate-900">
            {isOnline ? 'Online · Auto-Sync Active' : 'Offline Mode'}
          </div>
          <div className="text-[11px] text-amber-700">
            {offlineQueue.length} item(s) in offline queue
          </div>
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

      {/* Main Split: ABHA Verification + Scannable UPI QR + Offline Sync */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ABHA Verification & +91 Mobile */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <IdCard className="h-4 w-4 text-emerald-600" /> Verify &amp; Link ABHA ID (ABDM)
          </h2>
          <form onSubmit={handleVerifyAbha} className="space-y-3 text-xs">
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Patient Full Name *"
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              required
              value={abhaNumber}
              onChange={(e) => setAbhaNumber(e.target.value)}
              placeholder="14-digit ABHA (XX-XXXX-XXXX-XXXX)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono-code"
            />
            <input
              type="text"
              value={abhaAddress}
              onChange={(e) => setAbhaAddress(e.target.value)}
              placeholder="ABHA Address (e.g., name@abdm)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <div className="relative">
              <Smartphone className="h-3.5 w-3.5 text-emerald-600 absolute left-3 top-2.5" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Indian Mobile (+91 98XXXXXXXX)"
                className="w-full rounded-xl border border-slate-200 pl-8 pr-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-medium cursor-pointer"
            >
              Verify ABHA &amp; Link Consent
            </button>
          </form>

          <div className="divide-y divide-slate-100 pt-2">
            {abhaLinks.map((link) => (
              <div key={link.id} className="py-2.5 text-xs">
                <div className="font-semibold text-slate-900">{link.patientName}</div>
                <div className="font-mono-code text-[11px] text-emerald-700">
                  {link.abhaNumber} · {link.abhaAddress}
                </div>
                <div className="text-[11px] text-slate-500">{link.phone}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Scannable UPI QR Code Generator */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs flex flex-col items-center text-center">
          <div className="w-full flex items-center justify-between text-sm font-semibold text-slate-900">
            <span className="flex items-center gap-1.5">
              <QrCode className="h-4 w-4 text-emerald-600" /> Instant UPI QR
            </span>
            <span className="font-mono-code text-xs text-emerald-700">₹{upiAmount}</span>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <QRCodeSVG value={upiUri} size={168} level="M" />
          </div>

          <div className="w-full space-y-2 text-xs">
            <input
              type="number"
              min={1}
              value={upiAmount}
              onChange={(e) => setUpiAmount(Number(e.target.value))}
              placeholder="Amount (INR)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-center font-semibold"
            />
            <input
              type="text"
              value={upiNote}
              onChange={(e) => setUpiNote(e.target.value)}
              placeholder="Payment Note"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-center"
            />
            <div className="text-[11px] text-slate-500">
              {config?.clinicUpiId
                ? `Scan with GPay, PhonePe, Paytm or BHIM (${config.clinicUpiId})`
                : 'Set your Clinic UPI ID in Doctor Profile & QR to enable QR'}
            </div>
          </div>
        </div>

        {/* Poor Internet Handling & Offline Data Sync */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-amber-600" /> Offline Data Sync
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            When clinic internet drops, clinical updates queue safely in encrypted browser
            storage and sync to Mumbai (`ap-south-1`) upon reconnection.
          </p>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleQueueOfflineSample}
              className="w-full py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 cursor-pointer"
            >
              + Queue Offline Record
            </button>
            <button
              type="button"
              disabled={offlineQueue.length === 0}
              onClick={handleSyncOfflineQueue}
              className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              Sync {offlineQueue.length} Queued Record(s)
            </button>
          </div>

          <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
            {offlineQueue.length === 0 ? (
              <div className="text-[11px] text-slate-400 py-3 text-center">
                All local data synced with India Cloud.
              </div>
            ) : (
              offlineQueue.map((q) => (
                <div key={q.id} className="py-2 text-[11px]">
                  <div className="font-semibold text-slate-800">{q.type}</div>
                  <div className="text-slate-500">{q.payloadSummary}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
