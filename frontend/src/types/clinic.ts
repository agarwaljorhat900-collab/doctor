export type SpecialtyId =
  | 'general_physician'
  | 'dentist'
  | 'physiotherapist'
  | 'psychologist'
  | 'dermatologist'
  | 'pediatrician'
  | 'hospital_multispecialty';

export type UserRole = 'admin' | 'doctor' | 'receptionist' | 'assistant';

export type Permission =
  | 'clinic:manage'
  | 'users:manage'
  | 'roles:view'
  | 'patients:read'
  | 'patients:write'
  | 'vitals:write'
  | 'appointments:read'
  | 'appointments:manage'
  | 'clinical:write'
  | 'billing:read'
  | 'billing:manage'
  | 'audit:read'
  | 'audit:read_self';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  specialtyTitle: string;
  twoFactorEnabled: boolean;
  passwordUpdatedAt: string;
  permissions: Permission[];
}

export interface SessionInfo {
  id: string;
  deviceLabel: string;
  ipAddress: string;
  rememberMe: boolean;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface LoginHistoryEntry {
  id: string;
  userId: string | null;
  email: string;
  role: UserRole | null;
  status: 'success' | 'failed' | 'otp_required';
  method: 'password' | 'otp' | 'two_factor';
  ipAddress: string;
  deviceLabel: string;
  failureReason?: string;
  createdAt: string;
}

export interface ActivityLogEntry {
  id: string;
  userId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  resource: string;
  details: string;
  ipAddress: string;
  createdAt: string;
}

export interface SpecialtyConfig {
  id: SpecialtyId;
  label: string;
  shortLabel: string;
  tagline: string;
  accentBg: string;
  accentText: string;
  primaryAction: string;
  secondaryAction: string;
  sampleVisitTitle: string;
}

export const SPECIALTIES: Record<SpecialtyId, SpecialtyConfig> = {
  general_physician: {
    id: 'general_physician',
    label: 'General Physician & Clinic',
    shortLabel: 'General Practice',
    tagline: 'OPD queue, vitals, e-prescriptions & chronic care follow-ups',
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
    primaryAction: 'New OPD Consultation',
    secondaryAction: 'Quick Vitals & Rx',
    sampleVisitTitle: 'Annual Metabolic Review',
  },
  dentist: {
    id: 'dentist',
    label: 'Dental Studio & Implantology',
    shortLabel: 'Dentistry',
    tagline: 'Odontogram charting, treatment plans, chair scheduling & recalls',
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-700',
    primaryAction: 'New Dental Chair Slot',
    secondaryAction: 'Open Odontogram',
    sampleVisitTitle: 'Root Canal & Crown Prep',
  },
  physiotherapist: {
    id: 'physiotherapist',
    label: 'Physiotherapy & Rehab',
    shortLabel: 'Physiotherapy',
    tagline: 'Session packages, ROM assessments & exercise home plans',
    accentBg: 'bg-indigo-50',
    accentText: 'text-indigo-700',
    primaryAction: 'Schedule Rehab Session',
    secondaryAction: 'Log ROM Progress',
    sampleVisitTitle: 'ACL Post-Op Mobility (6/12)',
  },
  psychologist: {
    id: 'psychologist',
    label: 'Psychology & Behavioral Health',
    shortLabel: 'Psychology',
    tagline: 'Confidential session notes, intake scales & recurring tele-therapy',
    accentBg: 'bg-violet-50',
    accentText: 'text-violet-700',
    primaryAction: 'Book Therapy Session',
    secondaryAction: 'Confidential SOAP Note',
    sampleVisitTitle: 'CBT Follow-Up (50 min)',
  },
  dermatologist: {
    id: 'dermatologist',
    label: 'Dermatology & Aesthetics',
    shortLabel: 'Dermatology',
    tagline: 'Before/after photo logs, procedure consent & skincare regimens',
    accentBg: 'bg-rose-50',
    accentText: 'text-rose-700',
    primaryAction: 'New Skin Consult',
    secondaryAction: 'Procedure & Consent',
    sampleVisitTitle: 'Laser Toning & Regimen',
  },
  pediatrician: {
    id: 'pediatrician',
    label: 'Pediatrics & Child Care',
    shortLabel: 'Pediatrics',
    tagline: 'Growth percentiles, immunization schedules & parent WhatsApp alerts',
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-700',
    primaryAction: 'Well-Child Visit',
    secondaryAction: 'Vaccine Due Tracker',
    sampleVisitTitle: '18-Month Growth & DTaP',
  },
  hospital_multispecialty: {
    id: 'hospital_multispecialty',
    label: 'Multi-Specialty Hospital',
    shortLabel: 'Hospital',
    tagline: 'Multi-doctor departments, front-desk triage & unified billing',
    accentBg: 'bg-slate-100',
    accentText: 'text-slate-800',
    primaryAction: 'Register Patient',
    secondaryAction: 'Department Queue',
    sampleVisitTitle: 'Cardiology Referral Consult',
  },
};

export interface Clinic {
  id: string;
  name: string;
  slug: string;
  specialty: SpecialtyId;
  city?: string;
  timezone: string;
  currency: string;
  role: string;
}

export interface CertificateItem {
  id: string;
  title: string;
  issuer: string;
  year: string;
}

export interface AwardItem {
  id: string;
  title: string;
  organization: string;
  year: string;
}

export interface WorkingHourRow {
  day: string;
  isOpen: boolean;
  morning: string;
  evening: string;
}

export interface HolidayItem {
  id: string;
  date: string;
  title: string;
  note: string;
}

export interface ClinicImageItem {
  id: string;
  title: string;
  category: string;
  url: string;
}

export interface DoctorProfile {
  doctorName: string;
  qualification: string;
  experienceYears: number;
  bio: string;
  certificates: CertificateItem[];
  awards: AwardItem[];
  languagesSpoken: string[];
  consultationFee: number;
  followUpFee?: number;
  emergencyFee?: number;
  procedureFeeNote?: string;
  upiId?: string;
  upiPayeeName?: string;
  currency: string;
  specializations: string[];
  workingHours: WorkingHourRow[];
  holidaySchedule: HolidayItem[];
  clinicAddress: string;
  parkingInfo: string;
  contactPhone: string;
  whatsappNumber: string;
  contactEmail: string;
  googleMapsUrl: string;
  googleMapsEmbedUrl: string;
  emergencyNumber: string;
  profilePictureUrl: string;
  clinicImages: ClinicImageItem[];
  videoIntroUrl: string;
}

export type NavSectionId =
  | 'overview'
  | 'doctor_portal'
  | 'doctor_profile'
  | 'patients'
  | 'schedule'
  | 'calendar'
  | 'walkin_queue'
  | 'prescriptions'
  | 'billing'
  | 'reports'
  | 'enquiries'
  | 'reception_desk'
  | 'admin_console'
  | 'automations'
  | 'crm_automation'
  | 'india_abdm'
  | 'future_labs'
  | 'sms'
  | 'email'
  | 'security'
  | 'settings';
