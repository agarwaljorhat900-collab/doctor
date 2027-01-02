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
  services: string[];
  clinicalFields: Array<{ key: string; label: string; placeholder: string }>;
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
    services: [
      'General OPD Consultation',
      'Fever & Viral Infection Care',
      'Diabetes & Hypertension Review',
      'ECG & Preventive Health Check',
    ],
    clinicalFields: [
      { key: 'systemicExam', label: 'Systemic Examination', placeholder: 'CVS / RS / Abdomen findings' },
      { key: 'chronicPlan', label: 'Chronic Care Plan', placeholder: 'HbA1c / BP target & lifestyle advice' },
    ],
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
    services: [
      'Painless Root Canal (Endodontics)',
      'Dental Implants & Crowns',
      'Ultrasonic Scaling & Gum Care',
      'Invisible Aligners & Smile Design',
      'Wisdom Tooth Extraction',
    ],
    clinicalFields: [
      { key: 'toothFdi', label: 'Tooth Number (FDI)', placeholder: 'e.g. #46, #11, #36' },
      { key: 'xrayFinding', label: 'IOPA / OPG X-Ray Finding', placeholder: 'Periapical radiolucency / Bone level' },
    ],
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
    services: [
      'Orthopedic & Spine Rehab',
      'Sports Injury Physiotherapy',
      'Post-Op Mobility Session',
      'Electrotherapy & Dry Needling',
    ],
    clinicalFields: [
      { key: 'romScore', label: 'Range of Motion (ROM)', placeholder: 'e.g. Flexion 110° / Extension 0°' },
      { key: 'vasPain', label: 'Pain VAS Score (0–10)', placeholder: 'e.g. 4/10 on weight bearing' },
    ],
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
    services: [
      'Individual CBT Therapy (50 min)',
      'Anxiety & Stress Counseling',
      'Adolescent Behavioral Consult',
      'Tele-Therapy Follow-Up',
    ],
    clinicalFields: [
      { key: 'intakeScale', label: 'PHQ-9 / GAD-7 Score', placeholder: 'e.g. GAD-7: 9 (Mild)' },
      { key: 'therapyGoal', label: 'Session Focus', placeholder: 'Cognitive reframing & sleep hygiene' },
    ],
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
    services: [
      'Clinical Dermatology Consult',
      'Acne & Scar Treatment',
      'Laser Toning / Peel Session',
      'Hair & Scalp Trichology',
    ],
    clinicalFields: [
      { key: 'skinType', label: 'Fitzpatrick Skin Type', placeholder: 'e.g. Type IV, oily/combination' },
      { key: 'lesionSite', label: 'Lesion / Area Mapping', placeholder: 'Malar cheeks / Scalp vertex' },
    ],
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
    services: [
      'Well-Child Growth Check',
      'Pediatric Immunization / Vaccine',
      'Pediatric Fever & Cough OPD',
      'Newborn Nutrition Consult',
    ],
    clinicalFields: [
      { key: 'growthPct', label: 'Height / Weight Percentile', placeholder: 'e.g. 50th percentile (11.2 kg)' },
      { key: 'vaccineDue', label: 'Immunization Given / Due', placeholder: 'e.g. DTaP Booster' },
    ],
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
    services: [
      'General Medicine OPD',
      'Dental & Oral Surgery',
      'Physiotherapy & Rehab',
      'Diagnostics & Lab Panel',
    ],
    clinicalFields: [
      { key: 'department', label: 'Department / Unit', placeholder: 'e.g. Internal Medicine / Dental' },
      { key: 'referralNote', label: 'Triage / Referral Note', placeholder: 'Cross-department consult summary' },
    ],
  },
};

export interface Clinic {
  id: string;
  name: string;
  slug: string;
  specialty: SpecialtyId;
  specialtyLocked?: boolean;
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
  upiQrImageUrl?: string;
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
  | 'pharmacy'
  | 'laboratory'
  | 'billing'
  | 'recycle_bin'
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
