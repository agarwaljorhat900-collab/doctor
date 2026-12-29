import React, { useCallback, useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  CheckCircle2,
  Download,
  FileText,
  FlaskConical,
  Mail,
  MessageCircle,
  Pill,
  Plus,
  Printer,
  Search,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser, SpecialtyId } from '../types/clinic';

interface MedicineItem {
  id: string;
  brandName: string;
  genericName: string;
  strength: string;
  defaultDosage: string;
  defaultDuration: string;
  timing: string;
  isFavourite: boolean;
}

interface RxTemplate {
  id: string;
  name: string;
  diagnosis: string;
  advice: string;
  labTests: string[];
  medicines: Array<{
    brandName: string;
    genericName: string;
    dosage: string;
    duration: string;
    timing: string;
  }>;
}

interface PrescriptionRecord {
  id: string;
  rxNumber: string;
  patientName: string;
  patientPhone: string;
  patientEmail?: string;
  patientAgeSex: string;
  doctorName: string;
  doctorQualification: string;
  clinicAddress: string;
  vitals: { bp: string; pulse: string; temp: string; spo2: string; weight: string };
  diagnosis: string;
  medicines: Array<{
    brandName: string;
    genericName: string;
    dosage: string;
    duration: string;
    timing: string;
  }>;
  labTests: string[];
  advice: string;
  followUpDate: string;
  createdAt: string;
}

interface PrescriptionsViewProps {
  user: AuthUser;
  token: string;
  specialty?: SpecialtyId;
}

function describeDosage(dosage: string): string {
  const clean = dosage.trim();
  const match = clean.match(/^(\d+)-(\d+)-(\d+)(.*)$/);
  if (match) {
    const [, m, a, n, rest] = match;
    return `${clean} (${m} Morning, ${a} Afternoon, ${n} Night${rest ? rest : ''})`;
  }
  return clean;
}

export const PrescriptionsView: React.FC<PrescriptionsViewProps> = ({
  user,
  token,
  specialty = 'dentist',
}) => {
  const [formulary, setFormulary] = useState<MedicineItem[]>([]);
  const [templates, setTemplates] = useState<RxTemplate[]>([]);
  const [history, setHistory] = useState<PrescriptionRecord[]>([]);
  const [recentPatients, setRecentPatients] = useState<
    Array<{ id: string; label: string; name: string; phone: string; email: string; ageSex: string }>
  >([]);
  const [medSearch, setMedSearch] = useState('');
  const [favOnly, setFavOnly] = useState(false);

  // Builder state
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [patientAgeSex, setPatientAgeSex] = useState('');
  const [vitals, setVitals] = useState({
    bp: '118/76 mmHg',
    pulse: '74 bpm',
    temp: '98.4°F',
    spo2: '99%',
    weight: '62 kg',
  });
  const [diagnosis, setDiagnosis] = useState('');
  const [medicines, setMedicines] = useState<PrescriptionRecord['medicines']>([]);
  const [labInput, setLabInput] = useState('');
  const [labTests, setLabTests] = useState<string[]>([]);
  const [advice, setAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  });

  const [savedRx, setSavedRx] = useState<PrescriptionRecord | null>(null);
  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [customMedName, setCustomMedName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canWrite = user.permissions.includes('clinical:write');

  const loadData = useCallback(async () => {
    try {
      const [formRes, rxRes] = await Promise.all([
        apiFetch<{ medicines: MedicineItem[]; templates: RxTemplate[] }>(
          `/prescriptions/formulary?q=${encodeURIComponent(
            medSearch
          )}&favourites=${favOnly}&specialty=${encodeURIComponent(specialty)}`,
          { token }
        ),
        apiFetch<{ prescriptions: PrescriptionRecord[] }>('/prescriptions', { token }),
      ]);
      setFormulary(formRes.medicines);
      setTemplates(formRes.templates);
      setHistory(rxRes.prescriptions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load prescriptions.');
    }
  }, [token, medSearch, favOnly, specialty]);

  useEffect(() => {
    loadData();
    Promise.all([
      apiFetch<{
        patients: Array<{
          id: string;
          mrn: string;
          fullName: string;
          phone: string;
          email?: string;
          age?: number;
          gender?: string;
        }>;
      }>('/patients', { token }).catch(() => ({ patients: [] })),
      apiFetch<{
        patients: Array<{ id: string; patientName: string; patientPhone: string; invoiceNumber: string }>;
      }>('/billing/today-patients', { token }).catch(() => ({ patients: [] })),
    ]).then(([patRes, todayRes]) => {
      const seen = new Set<string>();
      const list: Array<{
        id: string;
        label: string;
        name: string;
        phone: string;
        email: string;
        ageSex: string;
      }> = [];
      for (const t of todayRes.patients) {
        const key = `${t.patientName.toLowerCase()}|${t.patientPhone}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          id: `today-${t.id}`,
          label: `Today (${t.invoiceNumber}): ${t.patientName} · ${t.patientPhone}`,
          name: t.patientName,
          phone: t.patientPhone,
          email: '',
          ageSex: 'Adult',
        });
      }
      for (const p of patRes.patients) {
        const key = `${p.fullName.toLowerCase()}|${p.phone}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          id: `pat-${p.id}`,
          label: `${p.mrn}: ${p.fullName} · ${p.phone}`,
          name: p.fullName,
          phone: p.phone,
          email: p.email || '',
          ageSex: `${p.age ?? 30}${p.gender ? p.gender[0] : ''}`,
        });
      }
      setRecentPatients(list);
    });
  }, [loadData, token]);

  const applyTemplate = (tpl: RxTemplate) => {
    setDiagnosis(tpl.diagnosis);
    setAdvice(tpl.advice);
    setLabTests(tpl.labTests);
    setMedicines(tpl.medicines);
    setFeedback(`Loaded template "${tpl.name}".`);
  };

  const addMedicineFromFormulary = (m: MedicineItem) => {
    setMedicines((prev) => [
      ...prev,
      {
        brandName: m.brandName,
        genericName: `${m.genericName} (${m.strength})`,
        dosage: m.defaultDosage,
        duration: m.defaultDuration,
        timing: m.timing,
      },
    ]);
  };

  const toggleFavourite = async (id: string) => {
    await apiFetch(`/prescriptions/formulary/${id}/favourite`, { method: 'PATCH', token });
    loadData();
  };

  const handleAiSuggestMedicines = async () => {
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        suggestions: Array<{
          brandName: string;
          genericName: string;
          dosage: string;
          duration: string;
          timing: string;
        }>;
      }>('/prescriptions/ai-suggest', {
        method: 'POST',
        token,
        body: JSON.stringify({ query: aiQuery.trim() }),
      });
      setMedicines((prev) => [
        ...prev,
        ...res.suggestions.map((s) => ({
          brandName: s.brandName,
          genericName: s.genericName,
          dosage: s.dosage,
          duration: s.duration,
          timing: s.timing,
        })),
      ]);
      setFeedback(`AI added ${res.suggestions.length} medicine(s) for "${aiQuery.trim()}".`);
      setAiQuery('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI suggestion failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddAnyMedicine = () => {
    if (!customMedName.trim()) return;
    setMedicines((prev) => [
      ...prev,
      {
        brandName: customMedName.trim(),
        genericName: 'Custom Medicine',
        dosage: '1-0-1',
        duration: '5 days',
        timing: 'After food',
      },
    ]);
    setCustomMedName('');
  };

  const handleSaveRx = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ prescription: PrescriptionRecord; message: string }>(
        '/prescriptions',
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            patientName,
            patientPhone,
            patientEmail,
            patientAgeSex,
            vitals,
            diagnosis,
            medicines,
            labTests,
            advice,
            followUpDate,
          }),
        }
      );
      setSavedRx(res.prescription);
      setFeedback(res.message);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save prescription.');
    }
  };

  const downloadPdf = (rx: PrescriptionRecord) => {
    const doc = new jsPDF();
    // Clinic Logo Badge
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(14, 12, 12, 12, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.text('Rx', 17.5, 20);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(17);
    doc.text('Aurelia Health & Dental Studio', 30, 18);
    doc.setFontSize(10);
    doc.text(`${rx.doctorName} | ${rx.doctorQualification}`, 30, 24);
    doc.text(rx.clinicAddress, 14, 31);
    doc.line(14, 35, 196, 35);

    doc.setFontSize(11);
    doc.text(`Rx #: ${rx.rxNumber}`, 14, 42);
    doc.text(`Date: ${new Date(rx.createdAt).toLocaleDateString()}`, 150, 42);
    doc.text(`Patient: ${rx.patientName} (${rx.patientAgeSex}) · ${rx.patientPhone}`, 14, 49);
    doc.text(
      `Vitals: BP ${rx.vitals.bp} | Pulse ${rx.vitals.pulse} | Temp ${rx.vitals.temp} | SpO2 ${rx.vitals.spo2}`,
      14,
      56
    );
    doc.text(`Diagnosis: ${rx.diagnosis}`, 14, 64);

    let y = 74;
    doc.setFontSize(12);
    doc.text('Rx — Prescribed Medicines', 14, y);
    y += 7;
    doc.setFontSize(10);
    rx.medicines.forEach((m, idx) => {
      doc.text(
        `${idx + 1}. ${m.brandName} (${m.genericName}) — ${describeDosage(m.dosage)} · ${m.duration} · ${m.timing}`,
        14,
        y,
        { maxWidth: 180 }
      );
      y += 8;
    });

    if (rx.labTests.length > 0) {
      y += 4;
      doc.text(`Lab Tests Advised: ${rx.labTests.join(', ')}`, 14, y);
      y += 7;
    }
    if (rx.advice) {
      y += 2;
      doc.text(`Advice: ${rx.advice}`, 14, y, { maxWidth: 180 });
      y += 10;
    }
    if (rx.followUpDate) {
      doc.text(`Follow-up Date: ${rx.followUpDate}`, 14, y + 4);
      y += 12;
    }

    // Doctor Signature block
    const sigY = Math.max(y + 12, 250);
    doc.line(135, sigY, 195, sigY);
    doc.setFontSize(10);
    doc.text(`Dr. Signature — ${rx.doctorName}`, 135, sigY + 6, { maxWidth: 62 });
    doc.save(`${rx.rxNumber}_${rx.patientName.replace(/\s+/g, '_')}.pdf`);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium mb-1">
            <FileText className="h-3.5 w-3.5" /> Phase 11 · e-Prescription Studio
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Prescription Builder &amp; PDF Generator
          </h1>
        </div>

        {/* Templates Quick Bar */}
        <div className="flex flex-wrap gap-1.5">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
            >
              Template: {tpl.name}
            </button>
          ))}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Medicine Search & Favourites */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Pill className="h-4 w-4 text-emerald-600" /> Search &amp; Favourite Medicines
            </span>
            <button
              type="button"
              onClick={() => setFavOnly((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                favOnly ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Star className="h-3 w-3 fill-current" /> Favourites
            </button>
          </div>

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={medSearch}
              onChange={(e) => setMedSearch(e.target.value)}
              placeholder="Search brand or generic..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-8 pr-3 py-2 text-xs"
            />
          </div>

          {/* AI Medicine Suggester + Add Any Medicine */}
          <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/70 p-3 space-y-2">
            <div className="text-[11px] font-semibold text-indigo-900 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" /> AI Medicine Finder (Any Medicine / Symptom)
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                placeholder="e.g. toothache, swelling, Ketorol DT..."
                className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={aiLoading}
                onClick={handleAiSuggestMedicines}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium cursor-pointer shrink-0"
              >
                {aiLoading ? '...' : 'AI Add'}
              </button>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={customMedName}
                onChange={(e) => setCustomMedName(e.target.value)}
                placeholder="Or type ANY medicine name..."
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleAddAnyMedicine}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer shrink-0"
              >
                + Add
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {formulary.map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {m.brandName}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {m.genericName} · {m.strength}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleFavourite(m.id)}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      m.isFavourite ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                    }`}
                  >
                    <Star className="h-3.5 w-3.5 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() => addMedicineFromFormulary(m)}
                    className="p-1.5 rounded-lg bg-slate-900 text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Prescription Builder Form */}
        <form
          onSubmit={handleSaveRx}
          className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-2xs"
        >
          {recentPatients.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                Recent Patient:
              </span>
              <select
                defaultValue=""
                onChange={(e) => {
                  const chosen = recentPatients.find((p) => p.id === e.target.value);
                  if (chosen) {
                    setPatientName(chosen.name);
                    setPatientPhone(chosen.phone);
                    if (chosen.email) setPatientEmail(chosen.email);
                    setPatientAgeSex(chosen.ageSex);
                  }
                }}
                className="flex-1 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs text-slate-800 focus:outline-none"
              >
                <option value="">Select a recent / today&apos;s patient to prescribe...</option>
                {recentPatients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Patient Name"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="tel"
              required
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              placeholder="Phone"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="email"
              value={patientEmail}
              onChange={(e) => setPatientEmail(e.target.value)}
              placeholder="Email"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              value={patientAgeSex}
              onChange={(e) => setPatientAgeSex(e.target.value)}
              placeholder="Age/Sex"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>

          {/* Vitals */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            {(['bp', 'pulse', 'temp', 'spo2', 'weight'] as const).map((k) => (
              <div key={k}>
                <label className="block text-[10px] uppercase text-slate-400 mb-0.5">{k}</label>
                <input
                  type="text"
                  value={vitals[k]}
                  onChange={(e) => setVitals({ ...vitals, [k]: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
            ))}
          </div>

          <input
            type="text"
            required
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            placeholder="Clinical Diagnosis *"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium"
          />

          {/* Medicines Table */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800">
                Prescribed Medicines ({medicines.length})
              </div>
              <div className="text-[11px] text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                Dosage Guide: <strong>1-0-1</strong> = 1 Morning · 0 Afternoon · 1 Night
              </div>
            </div>
            {medicines.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                Click + on any medicine from the left formulary or select a Template above.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <div className="col-span-4">Medicine</div>
                  <div className="col-span-3">Dosage (M-A-N)</div>
                  <div className="col-span-2">Duration</div>
                  <div className="col-span-2">Timing</div>
                  <div className="col-span-1"></div>
                </div>
                {medicines.map((m, idx) => (
                  <div
                    key={`${m.brandName}-${idx}`}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-xl text-xs"
                  >
                    <div className="sm:col-span-4">
                      <div className="font-semibold text-slate-900">{m.brandName}</div>
                      <div className="text-[10px] text-emerald-700">{describeDosage(m.dosage)}</div>
                    </div>
                    <input
                      type="text"
                      value={m.dosage}
                      onChange={(e) => {
                        const next = [...medicines];
                        next[idx] = { ...m, dosage: e.target.value };
                        setMedicines(next);
                      }}
                      placeholder="1-0-1"
                      className="sm:col-span-3 rounded-lg border border-slate-200 bg-white px-2 py-1"
                    />
                    <input
                      type="text"
                      value={m.duration}
                      onChange={(e) => {
                        const next = [...medicines];
                        next[idx] = { ...m, duration: e.target.value };
                        setMedicines(next);
                      }}
                      placeholder="5 days"
                      className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1"
                    />
                    <input
                      type="text"
                      value={m.timing}
                      onChange={(e) => {
                        const next = [...medicines];
                        next[idx] = { ...m, timing: e.target.value };
                        setMedicines(next);
                      }}
                      placeholder="After food"
                      className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => setMedicines(medicines.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Remove medicine"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Lab Tests */}
          <div className="space-y-1.5">
            <div className="flex gap-2">
              <input
                type="text"
                value={labInput}
                onChange={(e) => setLabInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (!labInput.trim()) return;
                    setLabTests([...labTests, labInput.trim()]);
                    setLabInput('');
                  }
                }}
                placeholder="Add Lab Test (e.g., CBC, HbA1c, Dental OPG X-Ray)"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!labInput.trim()) return;
                  setLabTests([...labTests, labInput.trim()]);
                  setLabInput('');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-medium cursor-pointer"
              >
                <FlaskConical className="h-3.5 w-3.5 inline mr-1" /> Add Test
              </button>
            </div>
            {labTests.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {labTests.map((t, idx) => (
                  <span
                    key={`${t}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200/70 text-[11px] font-medium"
                  >
                    <span>{t}</span>
                    <button
                      type="button"
                      onClick={() => setLabTests(labTests.filter((_, i) => i !== idx))}
                      className="text-sky-600 hover:text-rose-600 font-bold leading-none cursor-pointer"
                      aria-label={`Remove ${t}`}
                      title="Remove lab test"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <textarea
              rows={2}
              value={advice}
              onChange={(e) => setAdvice(e.target.value)}
              placeholder="Clinical Advice & Diet Instructions"
              className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2"
            />
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-1">
                Follow-Up Date
              </label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>

          {canWrite && (
            <button
              type="submit"
              disabled={medicines.length === 0}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              Generate e-Prescription &amp; PDF
            </button>
          )}
        </form>
      </div>

      {/* Patient Delivery Actions (Download, WhatsApp, Gmail, Print) */}
      {(savedRx || history[0]) && (() => {
        const activeRx = savedRx ?? history[0];
        const cleanDigits = activeRx.patientPhone.replace(/\D/g, '');
        const fullWa = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
        const targetEmail =
          activeRx.patientEmail ||
          `${activeRx.patientName.toLowerCase().replace(/\s+/g, '.')}@patient.mail`;
        const rxSummaryText = [
          `*e-Prescription (${activeRx.rxNumber})*`,
          `Doctor: ${activeRx.doctorName}`,
          `Patient: ${activeRx.patientName} (${activeRx.patientAgeSex})`,
          `Diagnosis: ${activeRx.diagnosis}`,
          '',
          '*Medicines:*',
          ...activeRx.medicines.map(
            (m, i) =>
              `${i + 1}. ${m.brandName} — ${describeDosage(m.dosage)} · ${m.duration} (${m.timing})`
          ),
          activeRx.labTests.length > 0 ? `\n*Lab Tests:* ${activeRx.labTests.join(', ')}` : '',
          activeRx.advice ? `*Advice:* ${activeRx.advice}` : '',
          activeRx.followUpDate ? `*Follow-up Date:* ${activeRx.followUpDate}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        return (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
            <div>
              <div className="text-xs font-semibold text-emerald-700">
                {activeRx.rxNumber} · {activeRx.patientPhone}
              </div>
              <div className="text-sm font-semibold text-slate-900">
                {activeRx.patientName} — {activeRx.diagnosis}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadPdf(activeRx)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Download PDF
              </button>
              <a
                href={`https://wa.me/${fullWa}?text=${encodeURIComponent(rxSummaryText)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  apiFetch<{ message: string }>(`/prescriptions/${activeRx.id}/send-whatsapp`, {
                    method: 'POST',
                    token,
                  })
                    .then((res) => setFeedback(res.message))
                    .catch(() => setFeedback(`WhatsApp opened for ${activeRx.patientPhone}.`));
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5" /> Send on WhatsApp
              </a>
              <a
                href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
                  targetEmail
                )}&su=${encodeURIComponent(
                  `Digital Prescription (${activeRx.rxNumber}) — ${activeRx.doctorName}`
                )}&body=${encodeURIComponent(rxSummaryText)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  apiFetch<{ message: string }>(`/prescriptions/${activeRx.id}/send-email`, {
                    method: 'POST',
                    token,
                  })
                    .then((res) => setFeedback(res.message))
                    .catch(() => setFeedback(`Gmail opened for ${targetEmail}.`));
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium cursor-pointer"
              >
                <Mail className="h-3.5 w-3.5" /> Send by Gmail
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-medium cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
