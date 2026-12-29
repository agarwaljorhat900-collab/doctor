import React, { useCallback, useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Activity,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  LogOut,
  Mail,
  MessageCircle,
  Plus,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { SPECIALIZATIONS } from '../data/landingData';
import { apiFetch } from '../lib/api';

interface PatientProfile {
  id: string;
  mrn: string;
  fullName: string;
  phone: string;
  email: string;
  age: number;
  gender: string;
  dob: string;
  address: string;
  bloodGroup: string;
  abhaId: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
}

interface PortalAppointment {
  id: string;
  bookingId: string;
  specialty: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  visitType: 'in_person' | 'video';
  status: 'pending_approval' | 'approved' | 'rescheduled' | 'cancelled' | 'completed';
  doctorName: string;
}

interface PortalPrescription {
  id: string;
  rxNumber: string;
  date: string;
  doctorName: string;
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
}

interface PortalInvoice {
  id: string;
  invoiceNumber: string;
  date: string;
  description: string;
  subtotal: number;
  discount: number;
  gstAmount: number;
  totalAmount: number;
  status: string;
  paymentMethod: string;
}

interface PatientPortalViewProps {
  onBackToWebsite: () => void;
}

type PortalTab =
  | 'appointments'
  | 'messages'
  | 'prescriptions'
  | 'invoices'
  | 'profile';

interface PortalDispatchMessage {
  id: string;
  bookingId: string;
  channel: 'whatsapp' | 'sms' | 'email';
  recipient: string;
  messagePreview: string;
  createdAt: string;
}

export const PatientPortalView: React.FC<PatientPortalViewProps> = ({
  onBackToWebsite,
}) => {
  const [token, setToken] = useState<string | null>(() =>
    sessionStorage.getItem('curaos_patient_token')
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [tab, setTab] = useState<PortalTab>('appointments');

  const [patient, setPatient] = useState<PatientProfile | null>(null);
  const [appointments, setAppointments] = useState<PortalAppointment[]>([]);
  const [prescriptions, setPrescriptions] = useState<PortalPrescription[]>([]);
  const [invoices, setInvoices] = useState<PortalInvoice[]>([]);
  const [messages, setMessages] = useState<PortalDispatchMessage[]>([]);

  // Book / Reschedule state
  const [bookSpecialty, setBookSpecialty] = useState(SPECIALIZATIONS[0].title);
  const [bookDate, setBookDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [bookSlot, setBookSlot] = useState('');
  const [bookVisitType, setBookVisitType] = useState<'in_person' | 'video'>('in_person');
  const [slots, setSlots] = useState<Array<{ startTime: string; label: string; booked?: boolean }>>([]);
  const [slotsReason, setSlotsReason] = useState<string | null>(null);

  const [rescheduleTarget, setRescheduleTarget] = useState<PortalAppointment | null>(null);
  const [reschedDate, setReschedDate] = useState('');
  const [reschedSlot, setReschedSlot] = useState('');
  const [reschedSlots, setReschedSlots] = useState<Array<{ startTime: string; label: string; booked?: boolean }>>([]);

  // Profile edit state
  const [profileDraft, setProfileDraft] = useState<PatientProfile | null>(null);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPortalBundle = useCallback(async (authToken: string) => {
    try {
      const res = await apiFetch<{
        patient: PatientProfile;
        appointments: PortalAppointment[];
        prescriptions: PortalPrescription[];
        invoices: PortalInvoice[];
        messages: PortalDispatchMessage[];
      }>('/patient-portal/me', { token: authToken });
      setPatient(res.patient);
      setProfileDraft(res.patient);
      setAppointments(res.appointments);
      setPrescriptions(res.prescriptions);
      setInvoices(res.invoices);
      setMessages(res.messages ?? []);
    } catch {
      sessionStorage.removeItem('curaos_patient_token');
      setToken(null);
    }
  }, []);

  useEffect(() => {
    if (token) loadPortalBundle(token);
  }, [token, loadPortalBundle]);

  useEffect(() => {
    if (!bookDate) return;
    apiFetch<{
      isOpen: boolean;
      slots: Array<{ startTime: string; label: string; booked?: boolean }>;
      reason?: string;
    }>(`/appointments/slots?date=${bookDate}`)
      .then((res) => {
        setSlots(res.isOpen ? res.slots : []);
        setSlotsReason(res.isOpen ? null : res.reason ?? 'Clinic closed.');
        const firstOpen = res.slots.find((s) => !s.booked);
        setBookSlot(firstOpen?.startTime ?? '');
      })
      .catch(() => setSlots([]));
  }, [bookDate]);

  useEffect(() => {
    if (!rescheduleTarget || !reschedDate) return;
    apiFetch<{ isOpen: boolean; slots: Array<{ startTime: string; label: string; booked?: boolean }> }>(
      `/appointments/slots?date=${reschedDate}`
    )
      .then((res) => {
        setReschedSlots(res.isOpen ? res.slots : []);
        const firstOpen = res.slots.find((s) => !s.booked);
        setReschedSlot(firstOpen?.startTime ?? '');
      })
      .catch(() => setReschedSlots([]));
  }, [rescheduleTarget, reschedDate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        token: string;
        mustChangePassword?: boolean;
        message: string;
      }>('/patient-portal/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      sessionStorage.setItem('curaos_patient_token', res.token);
      setMustChangePassword(Boolean(res.mustChangePassword));
      setPassword('');
      setConfirmPassword('');
      setToken(res.token);
      if (res.mustChangePassword) setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid credentials.');
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    try {
      const res = await apiFetch<{ token: string; message: string }>('/patient-portal/signup', {
        method: 'POST',
        body: JSON.stringify({
          fullName: signupName,
          phone: signupPhone,
          email: signupEmail,
          password,
          confirmPassword,
        }),
      });
      sessionStorage.setItem('curaos_patient_token', res.token);
      setMustChangePassword(false);
      setPassword('');
      setConfirmPassword('');
      setToken(res.token);
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed.');
    }
  };

  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    try {
      const res = await apiFetch<{ message: string }>('/patient-portal/set-password', {
        method: 'POST',
        token,
        body: JSON.stringify({ password, confirmPassword }),
      });
      setMustChangePassword(false);
      setPassword('');
      setConfirmPassword('');
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password.');
    }
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !bookSlot) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ appointments: PortalAppointment[]; message: string }>(
        '/patient-portal/appointments',
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            specialty: bookSpecialty,
            appointmentDate: bookDate,
            startTime: bookSlot,
            visitType: bookVisitType,
          }),
        }
      );
      setAppointments(res.appointments);
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed.');
    }
  };

  const handleCancel = async (id: string) => {
    if (!token) return;
    const res = await apiFetch<{ appointments: PortalAppointment[]; message: string }>(
      `/patient-portal/appointments/${id}/cancel`,
      { method: 'POST', token }
    );
    setAppointments(res.appointments);
    setFeedback(res.message);
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !rescheduleTarget || !reschedSlot) return;
    setError(null);
    try {
      const res = await apiFetch<{ appointments: PortalAppointment[]; message: string }>(
        `/patient-portal/appointments/${rescheduleTarget.id}/reschedule`,
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            appointmentDate: reschedDate,
            startTime: reschedSlot,
          }),
        }
      );
      setAppointments(res.appointments);
      setFeedback(res.message);
      setRescheduleTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reschedule failed.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !profileDraft) return;
    const res = await apiFetch<{ patient: PatientProfile; message: string }>(
      '/patient-portal/profile',
      {
        method: 'PUT',
        token,
        body: JSON.stringify({
          fullName: profileDraft.fullName,
          phone: profileDraft.phone,
          email: profileDraft.email,
          address: profileDraft.address,
          emergencyContactName: profileDraft.emergencyContactName,
          emergencyContactPhone: profileDraft.emergencyContactPhone,
        }),
      }
    );
    setPatient(res.patient);
    setFeedback(res.message);
  };

  const downloadRxPdf = (rx: PortalPrescription) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Aurelia Health — Digital Prescription', 14, 18);
    doc.setFontSize(10);
    doc.text(`${rx.rxNumber} · Date: ${rx.date}`, 14, 27);
    doc.text(`Doctor: ${rx.doctorName}`, 14, 33);
    doc.text(`Patient: ${patient?.fullName} (${patient?.mrn})`, 14, 39);
    doc.text(`Diagnosis: ${rx.diagnosis}`, 14, 47);
    let y = 58;
    rx.medicines.forEach((m, i) => {
      doc.text(`${i + 1}. ${m.brandName} (${m.genericName}) — ${m.dosage} · ${m.duration} · ${m.timing}`, 14, y);
      y += 7;
    });
    doc.text(`Advice: ${rx.advice}`, 14, y + 6, { maxWidth: 180 });
    doc.save(`${rx.rxNumber}.pdf`);
  };

  const downloadInvoicePdf = (inv: PortalInvoice) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Aurelia Health — Tax Invoice', 14, 18);
    doc.setFontSize(11);
    doc.text(`Invoice #: ${inv.invoiceNumber} · Date: ${inv.date}`, 14, 28);
    doc.text(`Patient: ${patient?.fullName} (${patient?.mrn})`, 14, 35);
    doc.text(`Service: ${inv.description}`, 14, 46);
    doc.text(`Subtotal: INR ${inv.subtotal} | Discount: INR ${inv.discount} | GST: INR ${inv.gstAmount}`, 14, 56);
    doc.text(`Total Paid (${inv.paymentMethod}): INR ${inv.totalAmount}`, 14, 65);
    doc.save(`${inv.invoiceNumber}.pdf`);
  };

  // Unauthenticated Patient Login / Sign Up View (Password-based, no OTP)
  if (!token) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-lg space-y-5 animate-scale-in">
          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Clinic Website
          </button>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-[11px] font-medium">
              <ShieldCheck className="h-3.5 w-3.5" /> Patient Self-Service Portal
            </div>
            <h1 className="text-2xl font-semibold text-slate-900">
              {authMode === 'login' && 'Patient Portal Sign In'}
              {authMode === 'signup' && 'Create Patient Account'}
              {authMode === 'forgot' && 'Forgot Password'}
            </h1>
            <p className="text-xs text-slate-500">
              View your own appointments, prescriptions, lab reports &amp; invoices.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
                authMode === 'login' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
                authMode === 'signup' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {feedback && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
              {feedback}
            </div>
          )}

          {authMode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mobile Number or Patient ID (MRN)
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. 9845011223 or MRN-1001"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => setAuthMode('forgot')}
                    className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-3.5 pr-10 py-2.5 text-sm focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer"
              >
                Sign In to Patient Portal
              </button>
            </form>
          )}

          {authMode === 'signup' && (
            <form onSubmit={handleSignup} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={signupName}
                  onChange={(e) => setSignupName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={signupPhone}
                  onChange={(e) => setSignupPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Create Password (min 8 chars) *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-3.5 pr-10 py-2.5 text-sm focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm Password *
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer"
              >
                Create Password &amp; Sign Up
              </button>
            </form>
          )}

          {authMode === 'forgot' && (
            <div className="space-y-4 text-xs text-slate-600">
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 space-y-2 text-blue-900">
                <div className="font-semibold flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 text-blue-600" /> Doctor / Clinic Reset Required
                </div>
                <p className="leading-relaxed">
                  For patient data safety, only your clinic&apos;s <strong>Doctor</strong> or
                  authorized <strong>Admin</strong> can issue a one-time temporary password after
                  verifying your identity at the clinic or by phone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-medium cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // First-Login Forced Password Setup Screen (when logged in with a clinic temp password)
  if (mustChangePassword) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4">
        <form
          onSubmit={handleSetNewPassword}
          className="max-w-md w-full bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-lg space-y-4"
        >
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-[11px] font-medium">
            <KeyRound className="h-3.5 w-3.5" /> First-Login Security Setup
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Create Your New Password</h1>
          <p className="text-xs text-slate-500">
            You signed in with a one-time temporary password. Create and confirm a permanent password to continue.
          </p>
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              New Password (min 8 chars)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Confirm New Password
            </label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer"
          >
            Save New Password &amp; Enter Portal
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
              <Activity className="h-4 w-4" />
            </div>
            <span className="font-display font-semibold text-sm">Aurelia Patient Portal</span>
            {patient && (
              <span className="hidden sm:inline font-mono-code text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                {patient.mrn}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-700 hidden sm:inline">
              {patient?.fullName}
            </span>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem('curaos_patient_token');
                setToken(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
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

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200/80 pb-2">
          {[
            { id: 'appointments', label: 'Appointments', icon: Calendar },
            { id: 'messages', label: `Confirmations & Alerts (${messages.length})`, icon: MessageCircle },
            { id: 'prescriptions', label: 'Prescriptions', icon: FileText },
            { id: 'invoices', label: 'Invoices', icon: CreditCard },
            { id: 'profile', label: 'My Profile', icon: User },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as PortalTab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                  tab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: BOOK, RESCHEDULE, CANCEL & APPOINTMENT HISTORY */}
        {tab === 'appointments' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleBook}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3.5 shadow-2xs"
            >
              <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Plus className="h-4 w-4 text-emerald-600" /> Book New Appointment
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['in_person', 'video'] as const).map((vt) => (
                  <button
                    key={vt}
                    type="button"
                    onClick={() => setBookVisitType(vt)}
                    className={`py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                      bookVisitType === vt
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {vt === 'in_person' ? 'In-Clinic' : 'Video Consult'}
                  </button>
                ))}
              </div>
              <select
                value={bookSpecialty}
                onChange={(e) => setBookSpecialty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {SPECIALIZATIONS.map((s) => (
                  <option key={s.id} value={s.title}>
                    {s.title}
                  </option>
                ))}
              </select>
              <input
                type="date"
                min={new Date().toISOString().split('T')[0]}
                value={bookDate}
                onChange={(e) => setBookDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              {slots.length === 0 ? (
                <div className="text-xs text-rose-600 bg-rose-50 rounded-xl p-2.5">
                  {slotsReason || 'No slots available on this date.'}
                </div>
              ) : (
                <select
                  value={bookSlot}
                  onChange={(e) => setBookSlot(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  {slots.map((s) => (
                    <option key={s.startTime} value={s.startTime} disabled={s.booked}>
                      {s.label}{s.booked ? ' (Booked — Unavailable)' : ''}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="submit"
                disabled={!bookSlot}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                Request Appointment
              </button>
            </form>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 shadow-2xs">
              <div className="px-5 py-3.5 text-sm font-semibold text-slate-900">
                Your Appointment History ({appointments.length})
              </div>
              {appointments.map((apt) => (
                <div
                  key={apt.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-code font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {apt.bookingId}
                      </span>
                      <span className="font-semibold text-slate-900">{apt.doctorName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-medium capitalize">
                        {apt.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-slate-600">
                      {apt.specialty} · {apt.appointmentDate} ({apt.startTime} – {apt.endTime})
                    </div>
                  </div>
                  {apt.status !== 'cancelled' && apt.status !== 'completed' && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(apt);
                          setReschedDate(apt.appointmentDate);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
                      >
                        <Clock className="h-3 w-3" /> Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(apt.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 1B: CONFIRMATION & CANCELLATION MESSAGES */}
        {tab === 'messages' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 shadow-2xs">
            <div className="px-5 py-3.5 text-sm font-semibold text-slate-900">
              WhatsApp, SMS &amp; Email Confirmations ({messages.length})
            </div>
            {messages.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No confirmation or cancellation messages yet. Once the doctor approves or updates
                your appointment, the notification will appear here.
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      {m.channel === 'whatsapp' ? (
                        <MessageCircle className="h-4 w-4 text-emerald-600" />
                      ) : m.channel === 'sms' ? (
                        <Smartphone className="h-4 w-4 text-sky-600" />
                      ) : (
                        <Mail className="h-4 w-4 text-violet-600" />
                      )}
                      <span className="font-semibold uppercase text-slate-900">{m.channel}</span>
                      <span className="font-mono-code px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {m.bookingId}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono-code">
                      {new Date(m.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <pre className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 whitespace-pre-wrap font-sans border border-slate-200/60">
                    {m.messagePreview}
                  </pre>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: VIEW PRESCRIPTIONS */}
        {tab === 'prescriptions' && (
          <div className="space-y-4">
            {prescriptions.map((rx) => (
              <div
                key={rx.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-mono-code text-emerald-700">
                      {rx.rxNumber} · {rx.date}
                    </div>
                    <div className="text-sm font-semibold text-slate-900">
                      {rx.diagnosis} ({rx.doctorName})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadRxPdf(rx)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Download PDF
                  </button>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {rx.medicines.map((m) => (
                    <div key={m.brandName} className="py-2 flex justify-between">
                      <span className="font-medium text-slate-900">
                        {m.brandName} ({m.genericName})
                      </span>
                      <span className="text-slate-600">
                        {m.dosage} · {m.duration} · {m.timing}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3">
                  <strong>Advice:</strong> {rx.advice} · <strong>Follow-up:</strong> {rx.followUpDate}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 4: DOWNLOAD INVOICES */}
        {tab === 'invoices' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 shadow-2xs">
            {invoices.map((inv) => (
              <div key={inv.id} className="p-5 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-slate-900">
                    {inv.invoiceNumber} — ₹{inv.totalAmount}
                  </div>
                  <div className="text-xs text-slate-500">
                    {inv.description} · {inv.date} · Paid via {inv.paymentMethod}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => downloadInvoicePdf(inv)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer shrink-0"
                >
                  <Download className="h-3.5 w-3.5" /> Download Invoice
                </button>
              </div>
            ))}
          </div>
        )}

        {/* TAB 5: PROFILE MANAGEMENT */}
        {tab === 'profile' && profileDraft && (
          <form
            onSubmit={handleSaveProfile}
            className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4 max-w-2xl shadow-2xs"
          >
            <h2 className="text-base font-semibold text-slate-900">Manage Your Profile</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                value={profileDraft.fullName}
                onChange={(e) => setProfileDraft({ ...profileDraft, fullName: e.target.value })}
                placeholder="Full Name"
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="tel"
                required
                value={profileDraft.phone}
                onChange={(e) => setProfileDraft({ ...profileDraft, phone: e.target.value })}
                placeholder="Phone"
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="email"
                required
                value={profileDraft.email}
                onChange={(e) => setProfileDraft({ ...profileDraft, email: e.target.value })}
                placeholder="Email"
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="text"
                value={profileDraft.address}
                onChange={(e) => setProfileDraft({ ...profileDraft, address: e.target.value })}
                placeholder="Address"
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="text"
                value={profileDraft.emergencyContactName}
                onChange={(e) =>
                  setProfileDraft({ ...profileDraft, emergencyContactName: e.target.value })
                }
                placeholder="Emergency Contact Name"
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="tel"
                value={profileDraft.emergencyContactPhone}
                onChange={(e) =>
                  setProfileDraft({ ...profileDraft, emergencyContactPhone: e.target.value })
                }
                placeholder="Emergency Contact Phone"
                className="rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
            >
              Save Profile
            </button>
          </form>
        )}
      </main>

      {/* RESCHEDULE MODAL */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]"
          onClick={() => setRescheduleTarget(null)}
        >
          <form
            onSubmit={handleRescheduleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Reschedule {rescheduleTarget.bookingId}</h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="p-1 text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="date"
              min={new Date().toISOString().split('T')[0]}
              value={reschedDate}
              onChange={(e) => setReschedDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <select
              value={reschedSlot}
              onChange={(e) => setReschedSlot(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              {reschedSlots.map((s) => (
                <option key={s.startTime} value={s.startTime} disabled={s.booked}>
                  {s.label}{s.booked ? ' (Booked — Unavailable)' : ''}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!reschedSlot}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              Confirm Reschedule
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
