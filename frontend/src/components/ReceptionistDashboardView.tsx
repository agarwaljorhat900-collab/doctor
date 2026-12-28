import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  Search,
  Ticket,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { NavSectionId } from '../types/clinic';

interface ReceptionistDashboardViewProps {
  token: string;
  onNavigate: (section: NavSectionId) => void;
}

interface QuickPatient {
  id: string;
  mrn: string;
  fullName: string;
  phone: string;
  age: number;
  gender: string;
}

export const ReceptionistDashboardView: React.FC<ReceptionistDashboardViewProps> = ({
  token,
  onNavigate,
}) => {
  const [summary, setSummary] = useState<{
    todayAppointments: number;
    todayWalkins: number;
    pendingApprovals: number;
    pendingBills: number;
    pendingBillsAmount: number;
    nowServingToken: string;
    waitingCount: number;
  } | null>(null);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<QuickPatient[]>([]);

  // Quick Registration form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState(28);
  const [gender, setGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    const res = await apiFetch<NonNullable<typeof summary>>('/reports/reception-summary', {
      token,
    });
    setSummary(res);
  }, [token]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    apiFetch<{ patients: QuickPatient[] }>(
      `/patients${search ? `?q=${encodeURIComponent(search)}` : ''}`,
      { token }
    )
      .then((res) => setSearchResults(res.patients.slice(0, 5)))
      .catch(() => setSearchResults([]));
  }, [search, token]);

  const handleQuickRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await apiFetch<{ message: string }>('/patients', {
      method: 'POST',
      token,
      body: JSON.stringify({
        fullName,
        age: Number(age),
        gender,
        dob: '1998-01-01',
        phone,
        email: '',
        address: '',
        occupation: '',
        bloodGroup: 'O+',
        emergencyContact: { name: '', phone: '', relation: '' },
        medicalHistory: '',
        allergies: [],
        chronicDiseases: [],
        currentMedicines: [],
        insurance: { provider: '', policyNumber: '', validTill: '' },
        abhaId: '',
        notes: 'Quick registered at Front Desk',
      }),
    });
    setFeedback(res.message);
    setFullName('');
    setPhone('');
    setSearch('');
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[11px] font-medium mb-1">
          <Users className="h-3.5 w-3.5" /> Phase 14 · Front Desk Operations
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Receptionist Command Center
        </h1>
      </div>

      {/* 5 Front-Desk KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className="text-left bg-white rounded-2xl border border-slate-200/80 p-4 hover:border-slate-300 transition cursor-pointer"
        >
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-emerald-600" /> Today&apos;s Appointments
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-1">
            {summary?.todayAppointments ?? 0}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('walkin_queue')}
          className="text-left bg-white rounded-2xl border border-slate-200/80 p-4 hover:border-slate-300 transition cursor-pointer"
        >
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Ticket className="h-3.5 w-3.5 text-sky-600" /> Today&apos;s Walk-ins
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-1">
            {summary?.todayWalkins ?? 0}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className="text-left bg-white rounded-2xl border border-slate-200/80 p-4 hover:border-slate-300 transition cursor-pointer"
        >
          <div className="text-xs text-slate-500">Pending Approvals</div>
          <div className="text-2xl font-semibold text-amber-700 mt-1">
            {summary?.pendingApprovals ?? 0}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('billing')}
          className="text-left bg-white rounded-2xl border border-slate-200/80 p-4 hover:border-slate-300 transition cursor-pointer"
        >
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <CreditCard className="h-3.5 w-3.5 text-rose-500" /> Pending Bills
          </div>
          <div className="text-2xl font-semibold text-rose-700 mt-1">
            {summary?.pendingBills ?? 0}
          </div>
          <div className="text-[11px] text-slate-500">
            ₹{(summary?.pendingBillsAmount ?? 0).toLocaleString()} due
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('walkin_queue')}
          className="text-left bg-slate-900 text-white rounded-2xl p-4 cursor-pointer"
        >
          <div className="text-xs text-slate-300">Queue Status</div>
          <div className="text-2xl font-semibold font-mono-code mt-1">
            {summary?.nowServingToken ?? 'T-001'}
          </div>
          <div className="text-[11px] text-emerald-400">
            {summary?.waitingCount ?? 0} waiting
          </div>
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Split: Patient Search & Quick Registration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Instant Patient Search</h2>
            <button
              type="button"
              onClick={() => onNavigate('patients')}
              className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
            >
              Open Full Directory →
            </button>
          </div>
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient by name, phone, or MRN..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <div className="divide-y divide-slate-100">
            {searchResults.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{p.fullName}</span>
                  <span className="text-slate-500 ml-2">
                    Age: <strong>{p.age} yrs</strong> · {p.gender} · {p.phone}
                  </span>
                </div>
                <span className="font-mono-code text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  {p.mrn}
                </span>
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleQuickRegister}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3.5 shadow-2xs"
        >
          <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-emerald-600" />
            <span>Quick Patient Registration</span>
          </div>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full Name *"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone / WhatsApp *"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Age (Years) *
              </label>
              <input
                type="number"
                min={0}
                max={130}
                required
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                placeholder="Age (Years)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Gender *
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Female' | 'Male' | 'Other')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
          >
            Register &amp; Generate MRN
          </button>
        </form>
      </div>
    </div>
  );
};
