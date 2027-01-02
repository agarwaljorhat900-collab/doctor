import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Calendar,
  CheckCircle2,
  Download,
  Droplets,
  FileText,
  HeartPulse,
  History,
  IdCard,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Pill,
  Plus,
  Search,
  Shield,
  Stethoscope,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  exportBundleToExcel,
  exportBundleToPdf,
  exportBundleToWord,
  type ExportAppointment,
  type ExportInvoice,
} from '../lib/exportUtils';
import { getTodayIST } from '../lib/istTime';
import { SPECIALTIES, type AuthUser, type SpecialtyId } from '../types/clinic';

interface PatientVisit {
  id: string;
  visitDate: string;
  doctorName: string;
  chiefComplaint: string;
  diagnosis: string;
  vitals: string;
  prescriptionSummary: string;
}

interface PatientReport {
  id: string;
  title: string;
  category: string;
  fileName: string;
  fileSizeKb: number;
  fileUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

interface TimelineEvent {
  id: string;
  eventType: string;
  title: string;
  description: string;
  actorName: string;
  actorRole: string;
  createdAt: string;
}

interface PatientRecord {
  id: string;
  mrn: string;
  fullName: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  dob: string;
  phone: string;
  email: string;
  address: string;
  occupation: string;
  bloodGroup: string;
  emergencyContact: {
    name: string;
    phone: string;
    relation: string;
  };
  medicalHistory: string;
  allergies: string[];
  chronicDiseases: string[];
  currentMedicines: string[];
  insurance: {
    provider: string;
    policyNumber: string;
    validTill: string;
  };
  abhaId: string;
  notes: string;
  previousVisits: PatientVisit[];
  uploadedReports: PatientReport[];
  timeline: TimelineEvent[];
}

interface PatientsViewProps {
  user: AuthUser;
  token: string;
  specialty?: SpecialtyId;
}

const EMPTY_FORM = {
  fullName: '',
  age: 30,
  gender: 'Female' as 'Male' | 'Female' | 'Other',
  dob: '1996-01-01',
  phone: '',
  email: '',
  address: '',
  occupation: '',
  bloodGroup: 'O+',
  emergencyContact: { name: '', phone: '', relation: '' },
  medicalHistory: '',
  allergiesText: '',
  chronicText: '',
  medicinesText: '',
  insurance: { provider: '', policyNumber: '', validTill: '' },
  abhaId: '',
  notes: '',
};

export const PatientsView: React.FC<PatientsViewProps> = ({
  user,
  token,
  specialty = 'dentist',
}) => {
  const specConfig = SPECIALTIES[specialty];
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [selected, setSelected] = useState<PatientRecord | null>(null);
  const [query, setQuery] = useState('');
  const [profileTab, setProfileTab] = useState<'timeline' | 'visits' | 'reports' | 'edit'>(
    'timeline'
  );
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_FORM);
  const [editForm, setEditForm] = useState(EMPTY_FORM);

  // Interaction note, visit, and report composers
  const [noteText, setNoteText] = useState('');
  const [visitDate, setVisitDate] = useState(() => getTodayIST());
  const [visitComplaint, setVisitComplaint] = useState('');
  const [visitDiagnosis, setVisitDiagnosis] = useState('');
  const [visitVitals, setVisitVitals] = useState('');
  const [visitSummary, setVisitSummary] = useState('');
  const [reportTitle, setReportTitle] = useState('');
  const [reportCategory, setReportCategory] = useState('Lab Report');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [issuedTempPassword, setIssuedTempPassword] = useState<{
    patientName: string;
    mrn: string;
    tempPassword: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedPatientIds, setSelectedPatientIds] = useState<string[]>([]);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportScope, setExportScope] = useState<'selected' | 'all'>('all');
  const [exportStartDate, setExportStartDate] = useState('');
  const [exportEndDate, setExportEndDate] = useState('');
  const [exporting, setExporting] = useState(false);

  const canWrite = user.permissions.includes('patients:write');
  const canResetPortalPassword = user.role === 'doctor' || user.role === 'admin';

  const handleBulkDeletePatients = async () => {
    if (selectedPatientIds.length === 0) return;
    if (
      !window.confirm(
        `Move ${selectedPatientIds.length} selected patient(s) to the Recycle Bin and remove their portal access?`
      )
    ) {
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/patients/bulk-delete', {
        method: 'POST',
        token,
        body: JSON.stringify({ ids: selectedPatientIds }),
      });
      setSelectedPatientIds([]);
      setFeedback(res.message);
      await loadPatients(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk delete failed.');
    }
  };

  const handleRunExport = async (format: 'excel' | 'pdf' | 'word') => {
    setExporting(true);
    setError(null);
    try {
      const [aptRes, billRes] = await Promise.all([
        apiFetch<{ appointments: ExportAppointment[] }>('/appointments', { token }),
        apiFetch<{ invoices: ExportInvoice[] }>('/billing', { token }),
      ]);
      const targetPatients =
        exportScope === 'selected' && selected ? [selected] : patients;
      const phoneDigits = new Set(
        targetPatients.map((p) => p.phone.replace(/\D/g, '').slice(-10)).filter(Boolean)
      );
      const nameSet = new Set(targetPatients.map((p) => p.fullName.trim().toLowerCase()));
      const matchesTarget = (name: string, phone: string) => {
        if (exportScope === 'all') return true;
        const p10 = (phone || '').replace(/\D/g, '').slice(-10);
        return (p10 && phoneDigits.has(p10)) || nameSet.has(name.trim().toLowerCase());
      };

      const bundle = {
        scopeLabel:
          exportScope === 'selected' && selected
            ? `${selected.fullName} (${selected.mrn})`
            : 'All Patients',
        startDate: exportStartDate || undefined,
        endDate: exportEndDate || undefined,
        patients: targetPatients,
        appointments: (aptRes.appointments || []).filter((a) =>
          matchesTarget(a.patientName, a.patientPhone)
        ),
        invoices: (billRes.invoices || []).filter((i) =>
          matchesTarget(i.patientName, i.patientPhone)
        ),
      };

      if (format === 'excel') exportBundleToExcel(bundle);
      else if (format === 'pdf') exportBundleToPdf(bundle);
      else exportBundleToWord(bundle);

      setFeedback(`Exported ${bundle.scopeLabel} to ${format.toUpperCase()}.`);
      setShowExportModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleDeletePatient = async (patient: PatientRecord) => {
    if (
      !window.confirm(
        `Delete patient ${patient.fullName} (${patient.mrn}) and remove their portal access?\n\nIf they have existing bills or prescriptions, the patient will be archived instead of permanently deleted.`
      )
    ) {
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ action: 'deleted' | 'archived'; message: string }>(
        `/patients/${patient.id}`,
        {
          method: 'DELETE',
          token,
        }
      );
      setFeedback(res.message);
      setIssuedTempPassword(null);
      await loadPatients(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete patient.');
    }
  };

  const handleIssueTempPassword = async (patientId: string) => {
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        patientName: string;
        mrn: string;
        tempPassword: string;
        message: string;
      }>('/patient-portal/admin-reset-password', {
        method: 'POST',
        token,
        body: JSON.stringify({ patientId }),
      });
      setIssuedTempPassword({
        patientName: res.patientName,
        mrn: res.mrn,
        tempPassword: res.tempPassword,
      });
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not issue temporary password.');
    }
  };

  const syncEditForm = (p: PatientRecord) => {
    setEditForm({
      fullName: p.fullName,
      age: p.age,
      gender: p.gender,
      dob: p.dob,
      phone: p.phone,
      email: p.email,
      address: p.address,
      occupation: p.occupation,
      bloodGroup: p.bloodGroup,
      emergencyContact: { ...p.emergencyContact },
      medicalHistory: p.medicalHistory,
      allergiesText: p.allergies.join(', '),
      chronicText: p.chronicDiseases.join(', '),
      medicinesText: p.currentMedicines.join(', '),
      insurance: { ...p.insurance },
      abhaId: p.abhaId,
      notes: p.notes,
    });
  };

  const loadPatients = useCallback(
    async (search = '') => {
      try {
        const res = await apiFetch<{ patients: PatientRecord[] }>(
          `/patients${search ? `?q=${encodeURIComponent(search)}` : ''}`,
          { token }
        );
        setPatients(res.patients);
        setSelected((prev) => {
          const match = prev ? res.patients.find((p) => p.id === prev.id) : res.patients[0];
          const target = match ?? res.patients[0] ?? null;
          if (target) syncEditForm(target);
          return target;
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load patients.');
      }
    },
    [token]
  );

  useEffect(() => {
    loadPatients(query);
  }, [loadPatients, query]);

  const toList = (csv: string) =>
    csv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ patient: PatientRecord; message: string }>('/patients', {
        method: 'POST',
        token,
        body: JSON.stringify({
          fullName: createForm.fullName,
          age: Number(createForm.age),
          gender: createForm.gender,
          dob: createForm.dob,
          phone: createForm.phone,
          email: createForm.email,
          address: createForm.address,
          occupation: createForm.occupation,
          bloodGroup: createForm.bloodGroup,
          emergencyContact: createForm.emergencyContact,
          medicalHistory: createForm.medicalHistory,
          allergies: toList(createForm.allergiesText),
          chronicDiseases: toList(createForm.chronicText),
          currentMedicines: toList(createForm.medicinesText),
          insurance: createForm.insurance,
          abhaId: createForm.abhaId,
          notes: createForm.notes,
        }),
      });
      setShowCreateModal(false);
      setCreateForm(EMPTY_FORM);
      setFeedback(res.message);
      await loadPatients(query);
      setSelected(res.patient);
      syncEditForm(res.patient);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register patient.');
    }
  };

  const handleUpdatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError(null);
    try {
      const res = await apiFetch<{ patient: PatientRecord; message: string }>(
        `/patients/${selected.id}`,
        {
          method: 'PUT',
          token,
          body: JSON.stringify({
            fullName: editForm.fullName,
            age: Number(editForm.age),
            gender: editForm.gender,
            dob: editForm.dob,
            phone: editForm.phone,
            email: editForm.email,
            address: editForm.address,
            occupation: editForm.occupation,
            bloodGroup: editForm.bloodGroup,
            emergencyContact: editForm.emergencyContact,
            medicalHistory: editForm.medicalHistory,
            allergies: toList(editForm.allergiesText),
            chronicDiseases: toList(editForm.chronicText),
            currentMedicines: toList(editForm.medicinesText),
            insurance: editForm.insurance,
            abhaId: editForm.abhaId,
            notes: editForm.notes,
          }),
        }
      );
      setSelected(res.patient);
      setFeedback(res.message);
      setProfileTab('timeline');
      loadPatients(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !noteText.trim()) return;
    const res = await apiFetch<{ patient: PatientRecord; message: string }>(
      `/patients/${selected.id}/notes`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({
          title: 'Interaction Note',
          description: noteText.trim(),
        }),
      }
    );
    setSelected(res.patient);
    setNoteText('');
    setFeedback(res.message);
  };

  const handleAddVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !visitComplaint.trim()) return;
    const res = await apiFetch<{ patient: PatientRecord; message: string }>(
      `/patients/${selected.id}/visits`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({
          visitDate,
          doctorName: user.fullName,
          chiefComplaint: visitComplaint,
          diagnosis: visitDiagnosis,
          vitals: visitVitals,
          prescriptionSummary: visitSummary,
        }),
      }
    );
    setSelected(res.patient);
    setVisitComplaint('');
    setVisitDiagnosis('');
    setVisitVitals('');
    setVisitSummary('');
    setFeedback(res.message);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selected) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('File size exceeds 5 MB limit.');
      return;
    }
    if (!/\.(pdf|png|jpg|jpeg)$/i.test(file.name)) {
      setError('Only PDF, PNG, and JPG medical reports are allowed.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '#';
      const res = await apiFetch<{ patient: PatientRecord; message: string }>(
        `/patients/${selected.id}/reports`,
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            title: reportTitle.trim() || file.name.replace(/\.[^/.]+$/, ''),
            category: reportCategory,
            fileName: file.name,
            fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
            fileUrl: dataUrl,
          }),
        }
      );
      setSelected(res.patient);
      setReportTitle('');
      setFeedback(res.message);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-medium mb-1">
            <HeartPulse className="h-3.5 w-3.5" /> {specConfig.shortLabel} · Patient Directory &amp; EHR
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Patient Directory &amp; Complete EHR
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Specialty fields: {specConfig.clinicalFields.map((f) => f.label).join(' · ')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canResetPortalPassword && (
            <button
              type="button"
              onClick={() => {
                setExportScope(selected ? 'selected' : 'all');
                setShowExportModal(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-medium transition cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Export Excel / PDF / Word</span>
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition shadow-xs cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>Register Patient</span>
            </button>
          )}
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

      {/* Split Layout: Patient List + 360° Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Directory */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="p-3 border-b border-slate-100 space-y-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, phone, MRN, ABHA..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-8 pr-3 py-2 text-xs focus:bg-white focus:outline-none"
              />
            </div>
            {canResetPortalPassword && patients.length > 0 && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      patients.length > 0 &&
                      patients.every((p) => selectedPatientIds.includes(p.id))
                    }
                    onChange={(e) =>
                      setSelectedPatientIds(
                        e.target.checked ? patients.map((p) => p.id) : []
                      )
                    }
                  />
                  <span>Select All</span>
                </label>
                {selectedPatientIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkDeletePatients}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-medium cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> Delete ({selectedPatientIds.length})
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="divide-y divide-slate-100 max-h-[65vh] overflow-y-auto">
            {patients.map((p) => {
              const active = selected?.id === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    setSelected(p);
                    syncEditForm(p);
                  }}
                  className={`w-full text-left p-3.5 transition cursor-pointer flex items-start gap-2.5 ${
                    active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'
                  }`}
                >
                  {canResetPortalPassword && (
                    <input
                      type="checkbox"
                      checked={selectedPatientIds.includes(p.id)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setSelectedPatientIds((prev) =>
                          e.target.checked
                            ? [...prev, p.id]
                            : prev.filter((id) => id !== p.id)
                        )
                      }
                      className="mt-1 cursor-pointer"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold truncate">{p.fullName}</span>
                      <span
                        className={`font-mono-code text-[10px] px-1.5 py-0.5 rounded ${
                          active ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {p.mrn}
                      </span>
                    </div>
                    <div
                      className={`text-xs mt-0.5 ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {p.age}y · {p.gender} · {p.bloodGroup} · {p.phone}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 360° Patient Profile */}
        <div className="lg:col-span-8 space-y-5">
          {!selected ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-xs text-slate-500">
              Select a patient to view their complete profile and interaction timeline.
            </div>
          ) : (
            <>
              {/* Summary Header Card */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-semibold text-slate-900">
                        {selected.fullName}
                      </h2>
                      <span className="font-mono-code text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {selected.mrn}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                        <Droplets className="h-3 w-3" /> {selected.bloodGroup}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        {selected.age} yrs · {selected.gender} · DOB: {selected.dob}
                      </span>
                      {selected.occupation && (
                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="h-3 w-3" /> {selected.occupation}
                        </span>
                      )}
                      {selected.abhaId && (
                        <span className="inline-flex items-center gap-1 font-mono-code text-emerald-700">
                          <IdCard className="h-3 w-3" /> ABHA: {selected.abhaId}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canResetPortalPassword && (
                      <button
                        type="button"
                        onClick={() => handleIssueTempPassword(selected.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-medium cursor-pointer"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>Issue Portal Temp Password</span>
                      </button>
                    )}
                    {(user.role === 'doctor' || user.role === 'admin') && (
                      <button
                        type="button"
                        onClick={() => handleDeletePatient(selected)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-medium cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete / Archive</span>
                      </button>
                    )}
                  </div>
                </div>

                {issuedTempPassword && issuedTempPassword.mrn === selected.mrn && (
                  <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      One-time temporary password for <strong>{issuedTempPassword.patientName}</strong> ({issuedTempPassword.mrn}):{' '}
                      <code className="font-mono-code bg-white px-2 py-0.5 rounded border border-blue-200 font-bold">
                        {issuedTempPassword.tempPassword}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIssuedTempPassword(null)}
                      className="text-blue-700 hover:underline cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* Contact, Emergency & Insurance Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-800">Contact</div>
                    <div className="text-slate-600 flex items-center gap-1.5">
                      <Phone className="h-3 w-3 text-emerald-600" /> {selected.phone}
                    </div>
                    {selected.email && (
                      <div className="text-slate-600 flex items-center gap-1.5 truncate">
                        <Mail className="h-3 w-3 text-slate-400" /> {selected.email}
                      </div>
                    )}
                    {selected.address && (
                      <div className="text-slate-500 flex items-start gap-1.5">
                        <MapPin className="h-3 w-3 text-slate-400 mt-0.5 shrink-0" />
                        <span>{selected.address}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-slate-800">Emergency Contact</div>
                    <div className="text-slate-700">
                      {selected.emergencyContact.name || 'Not set'}{' '}
                      {selected.emergencyContact.relation
                        ? `(${selected.emergencyContact.relation})`
                        : ''}
                    </div>
                    <div className="text-slate-500">{selected.emergencyContact.phone}</div>
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-slate-800 flex items-center gap-1">
                      <Shield className="h-3.5 w-3.5 text-sky-600" /> Insurance
                    </div>
                    <div className="text-slate-700">
                      {selected.insurance.provider || 'Self-Pay / Uninsured'}
                    </div>
                    {selected.insurance.policyNumber && (
                      <div className="text-slate-500 font-mono-code text-[11px]">
                        {selected.insurance.policyNumber} (Exp: {selected.insurance.validTill})
                      </div>
                    )}
                  </div>
                </div>

                {/* Allergies, Chronic Diseases, Current Medicines, Medical History & Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div className="space-y-2">
                    <div>
                      <span className="font-semibold text-rose-700 inline-flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5" /> Allergies:
                      </span>{' '}
                      {selected.allergies.length > 0 ? (
                        <span className="text-rose-700 font-medium">
                          {selected.allergies.join(', ')}
                        </span>
                      ) : (
                        <span className="text-slate-400">None reported</span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        <Activity className="h-3.5 w-3.5 text-amber-600" /> Chronic Diseases:
                      </span>{' '}
                      <span className="text-slate-600">
                        {selected.chronicDiseases.join(', ') || 'None'}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        <Pill className="h-3.5 w-3.5 text-emerald-600" /> Current Medicines:
                      </span>{' '}
                      <span className="text-slate-600">
                        {selected.currentMedicines.join(', ') || 'None'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div>
                      <span className="font-semibold text-slate-800">Medical History: </span>
                      <span className="text-slate-600">
                        {selected.medicalHistory || 'No prior history recorded.'}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Notes: </span>
                      <span className="text-slate-600">{selected.notes || '—'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Profile Sub-Tabs */}
              <div className="flex flex-wrap gap-1.5 border-b border-slate-200/80 pb-2">
                {[
                  { id: 'timeline', label: `Patient Timeline (${selected.timeline.length})`, icon: History },
                  { id: 'visits', label: `Previous Visits (${selected.previousVisits.length})`, icon: Stethoscope },
                  { id: 'reports', label: `Uploaded Reports (${selected.uploadedReports.length})`, icon: FileText },
                  ...(canWrite ? [{ id: 'edit', label: 'Edit Full Profile', icon: Calendar }] : []),
                ].map((t) => {
                  const Icon = t.icon;
                  const active = profileTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setProfileTab(t.id as 'timeline' | 'visits' | 'reports' | 'edit')
                      }
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* SUB-TAB 1: PATIENT TIMELINE */}
              {profileTab === 'timeline' && (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs">
                  <form onSubmit={handleAddNote} className="flex gap-2">
                    <input
                      type="text"
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Log a patient interaction, phone call, or clinical note..."
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
                    >
                      Log Interaction
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100">
                    {selected.timeline.map((ev) => (
                      <div key={ev.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-code text-[10px] uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {ev.eventType}
                            </span>
                            <span className="text-xs font-semibold text-slate-900">
                              {ev.title}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">{ev.description}</p>
                          <div className="text-[11px] text-slate-400">
                            By {ev.actorName} ({ev.actorRole})
                          </div>
                        </div>
                        <span className="font-mono-code text-[10px] text-slate-400 shrink-0">
                          {new Date(ev.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUB-TAB 2: PREVIOUS VISITS */}
              {profileTab === 'visits' && (
                <div className="space-y-4">
                  {canWrite && (
                    <form
                      onSubmit={handleAddVisit}
                      className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-2xs"
                    >
                      <div className="text-xs font-semibold text-slate-900">Log New Visit</div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="date"
                          required
                          value={visitDate}
                          onChange={(e) => setVisitDate(e.target.value)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          required
                          value={visitComplaint}
                          onChange={(e) => setVisitComplaint(e.target.value)}
                          placeholder="Chief Complaint"
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={visitDiagnosis}
                          onChange={(e) => setVisitDiagnosis(e.target.value)}
                          placeholder="Diagnosis"
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={visitVitals}
                          onChange={(e) => setVisitVitals(e.target.value)}
                          placeholder="Vitals (e.g., BP 120/80 · HR 72)"
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={visitSummary}
                          onChange={(e) => setVisitSummary(e.target.value)}
                          placeholder="Prescription / Plan Summary"
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                      </div>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Visit
                      </button>
                    </form>
                  )}

                  <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 shadow-2xs">
                    {selected.previousVisits.map((v) => (
                      <div key={v.id} className="p-4 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">{v.chiefComplaint}</span>
                          <span className="font-mono-code text-slate-500">{v.visitDate}</span>
                        </div>
                        <div className="text-xs text-emerald-700 font-medium">
                          {v.doctorName} · Dx: {v.diagnosis || '—'}
                        </div>
                        {v.vitals && <div className="text-[11px] text-slate-500">{v.vitals}</div>}
                        {v.prescriptionSummary && (
                          <div className="text-xs text-slate-600 pt-1">{v.prescriptionSummary}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUB-TAB 3: UPLOADED REPORTS */}
              {profileTab === 'reports' && (
                <div className="space-y-4">
                  {canWrite && (
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-2xs">
                      <input
                        type="text"
                        value={reportTitle}
                        onChange={(e) => setReportTitle(e.target.value)}
                        placeholder="Report Title (e.g., CBC & Lipid Panel)"
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                      <select
                        value={reportCategory}
                        onChange={(e) => setReportCategory(e.target.value)}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      >
                        <option>Lab Report</option>
                        <option>Radiology</option>
                        <option>Prescription</option>
                        <option>Discharge Summary</option>
                      </select>
                      <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer shrink-0">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload File</span>
                        <input
                          type="file"
                          className="hidden"
                          accept=".pdf,.png,.jpg,.jpeg"
                          onChange={handleFileUpload}
                        />
                      </label>
                    </div>
                  )}

                  <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 shadow-2xs">
                    {selected.uploadedReports.map((r) => (
                      <div key={r.id} className="p-4 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-slate-900">{r.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {r.category} · {r.fileName} ({r.fileSizeKb} KB) · Uploaded by{' '}
                            {r.uploadedBy}
                          </div>
                        </div>
                        {r.fileUrl !== '#' && (
                          <a
                            href={r.fileUrl}
                            download={r.fileName}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Download
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUB-TAB 4: EDIT FULL PROFILE */}
              {profileTab === 'edit' && canWrite && (
                <form
                  onSubmit={handleUpdatePatient}
                  className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <input
                      type="text"
                      required
                      value={editForm.fullName}
                      onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                      placeholder="Full Name"
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                    <input
                      type="number"
                      required
                      value={editForm.age}
                      onChange={(e) => setEditForm({ ...editForm, age: Number(e.target.value) })}
                      placeholder="Age"
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                    <input
                      type="text"
                      required
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      placeholder="Phone"
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={editForm.occupation}
                      onChange={(e) => setEditForm({ ...editForm, occupation: e.target.value })}
                      placeholder="Occupation"
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={editForm.abhaId}
                      onChange={(e) => setEditForm({ ...editForm, abhaId: e.target.value })}
                      placeholder="ABHA ID"
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={editForm.bloodGroup}
                      onChange={(e) => setEditForm({ ...editForm, bloodGroup: e.target.value })}
                      placeholder="Blood Group"
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <input
                      type="text"
                      value={editForm.allergiesText}
                      onChange={(e) =>
                        setEditForm({ ...editForm, allergiesText: e.target.value })
                      }
                      placeholder="Allergies (comma separated)"
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={editForm.chronicText}
                      onChange={(e) => setEditForm({ ...editForm, chronicText: e.target.value })}
                      placeholder="Chronic Diseases (comma separated)"
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={editForm.medicinesText}
                      onChange={(e) =>
                        setEditForm({ ...editForm, medicinesText: e.target.value })
                      }
                      placeholder="Current Medicines (comma separated)"
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={editForm.medicalHistory}
                    onChange={(e) =>
                      setEditForm({ ...editForm, medicalHistory: e.target.value })
                    }
                    placeholder="Medical History"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <textarea
                    rows={2}
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    placeholder="Clinical / Front-desk Notes"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
                  >
                    Save Profile Changes
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>

      {/* REGISTER PATIENT MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={handleCreatePatient}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-4 shadow-2xl animate-scale-in"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Register New Patient Profile
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Full Name *"
                value={createForm.fullName}
                onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="number"
                required
                placeholder="Age *"
                value={createForm.age}
                onChange={(e) =>
                  setCreateForm({ ...createForm, age: Number(e.target.value) })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <select
                value={createForm.gender}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    gender: e.target.value as 'Male' | 'Female' | 'Other',
                  })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>

              <input
                type="date"
                required
                value={createForm.dob}
                onChange={(e) => setCreateForm({ ...createForm, dob: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="tel"
                required
                placeholder="Phone *"
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="email"
                placeholder="Email"
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2"
              />

              <input
                type="text"
                placeholder="Address"
                value={createForm.address}
                onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="text"
                placeholder="Occupation"
                value={createForm.occupation}
                onChange={(e) => setCreateForm({ ...createForm, occupation: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2"
              />

              <input
                type="text"
                placeholder="Blood Group (e.g. O+)"
                value={createForm.bloodGroup}
                onChange={(e) => setCreateForm({ ...createForm, bloodGroup: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="text"
                placeholder="ABHA ID (e.g. 91-xxxx-xxxx-xxxx)"
                value={createForm.abhaId}
                onChange={(e) => setCreateForm({ ...createForm, abhaId: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                placeholder="Emergency Contact Name"
                value={createForm.emergencyContact.name}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    emergencyContact: { ...createForm.emergencyContact, name: e.target.value },
                  })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="tel"
                placeholder="Emergency Contact Phone"
                value={createForm.emergencyContact.phone}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    emergencyContact: { ...createForm.emergencyContact, phone: e.target.value },
                  })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="text"
                placeholder="Relation"
                value={createForm.emergencyContact.relation}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    emergencyContact: {
                      ...createForm.emergencyContact,
                      relation: e.target.value,
                    },
                  })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                placeholder="Insurance Provider"
                value={createForm.insurance.provider}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    insurance: { ...createForm.insurance, provider: e.target.value },
                  })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="text"
                placeholder="Policy Number"
                value={createForm.insurance.policyNumber}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    insurance: { ...createForm.insurance, policyNumber: e.target.value },
                  })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="date"
                value={createForm.insurance.validTill}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    insurance: { ...createForm.insurance, validTill: e.target.value },
                  })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                placeholder="Allergies (comma separated)"
                value={createForm.allergiesText}
                onChange={(e) =>
                  setCreateForm({ ...createForm, allergiesText: e.target.value })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="text"
                placeholder="Chronic Diseases (comma separated)"
                value={createForm.chronicText}
                onChange={(e) =>
                  setCreateForm({ ...createForm, chronicText: e.target.value })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="text"
                placeholder="Current Medicines (comma separated)"
                value={createForm.medicinesText}
                onChange={(e) =>
                  setCreateForm({ ...createForm, medicinesText: e.target.value })
                }
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>

            <textarea
              rows={2}
              placeholder="Medical History"
              value={createForm.medicalHistory}
              onChange={(e) =>
                setCreateForm({ ...createForm, medicalHistory: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              placeholder="Notes"
              value={createForm.notes}
              onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
            >
              Create Patient Profile
            </button>
          </form>
        </div>
      )}

      {/* EXPORT MODAL (EXCEL / PDF / WORD) */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Export Patient Details, History, Appointments &amp; Bills
                </h2>
                <p className="text-xs text-slate-500">Choose scope and optional IST date range</p>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-medium text-slate-700">Export Scope</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!selected}
                  onClick={() => setExportScope('selected')}
                  className={`py-2 px-3 rounded-xl border font-medium cursor-pointer disabled:opacity-40 ${
                    exportScope === 'selected'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {selected ? `Only ${selected.fullName}` : 'No patient selected'}
                </button>
                <button
                  type="button"
                  onClick={() => setExportScope('all')}
                  className={`py-2 px-3 rounded-xl border font-medium cursor-pointer ${
                    exportScope === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  All Patients ({patients.length})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">From Date (IST)</label>
                <input
                  type="date"
                  value={exportStartDate}
                  onChange={(e) => setExportStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">To Date (IST)</label>
                <input
                  type="date"
                  value={exportEndDate}
                  onChange={(e) => setExportEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleRunExport('excel')}
                className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                Excel (.xlsx)
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleRunExport('pdf')}
                className="py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                PDF (.pdf)
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleRunExport('word')}
                className="py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                Word (.doc)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
