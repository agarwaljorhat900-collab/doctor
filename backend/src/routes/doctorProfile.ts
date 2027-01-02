import { Router } from 'express';
import { z } from 'zod';
import { hasPermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { syncToSupabase } from '../config/db.js';
import { readLocalStore, writeLocalStore } from '../config/localStore.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const doctorProfileRouter = Router();

const certificateSchema = z.object({
  id: z.string(),
  title: z.string().min(2),
  issuer: z.string().min(2),
  year: z.string().min(2),
});

const awardSchema = z.object({
  id: z.string(),
  title: z.string().min(2),
  organization: z.string().min(2),
  year: z.string().min(2),
});

const workingHourSchema = z.object({
  day: z.string().min(2),
  isOpen: z.boolean(),
  morning: z.string(),
  evening: z.string(),
});

const holidaySchema = z.object({
  id: z.string(),
  date: z.string().min(4),
  title: z.string().min(2),
  note: z.string().optional().default(''),
});

const clinicImageSchema = z.object({
  id: z.string(),
  title: z.string().min(2),
  category: z.string().min(2),
  url: z.string().url(),
});

const updateProfileSchema = z.object({
  doctorName: z.string().min(2).max(120),
  qualification: z.string().min(2).max(200),
  experienceYears: z.coerce.number().int().min(0).max(80),
  bio: z.string().max(1200).default(''),
  certificates: z.array(certificateSchema),
  awards: z.array(awardSchema),
  languagesSpoken: z.array(z.string().min(1)).min(1),
  consultationFee: z.coerce.number().min(0),
  followUpFee: z.coerce.number().min(0).default(300),
  emergencyFee: z.coerce.number().min(0).default(1200),
  procedureFeeNote: z
    .string()
    .max(500)
    .default('Root Canal from ₹3,500 · Ultrasonic Scaling ₹1,200 · Crown & Implant Consult ₹600'),
  upiId: z.string().max(120).optional().default(''),
  upiPayeeName: z.string().max(120).optional().default(''),
  upiQrImageUrl: z.string().max(2_000_000).optional().default(''),
  currency: z.string().default('INR'),
  specializations: z.array(z.string().min(1)).min(1),
  workingHours: z.array(workingHourSchema),
  holidaySchedule: z.array(holidaySchema),
  clinicAddress: z.string().min(5).max(300),
  parkingInfo: z
    .string()
    .max(400)
    .default('Dedicated basement patient parking, wheelchair ramp & elevator access available.'),
  contactPhone: z.string().min(6).max(30).default('+91 80 4123 7890'),
  whatsappNumber: z.string().min(6).max(30).default('+91 98450 11223'),
  contactEmail: z.string().email().default('care@aureliahealth.in'),
  googleMapsUrl: z.string().url(),
  googleMapsEmbedUrl: z.string().url(),
  emergencyNumber: z.string().min(6).max(30),
  profilePictureUrl: z.string().url(),
  clinicImages: z.array(clinicImageSchema),
  videoIntroUrl: z.string().url(),
});

export type DoctorProfilePayload = z.infer<typeof updateProfileSchema>;

let currentDoctorProfile: DoctorProfilePayload = readLocalStore<DoctorProfilePayload>(
  'doctor_profile',
  {
  doctorName: 'Dr. Arjun Mehta, BDS, MDS',
  qualification: 'BDS, MDS (Conservative Dentistry & Endodontics) · Implantologist',
  experienceYears: 15,
  bio: 'Dr. Arjun Mehta leads Aurelia Dental Studio with a focus on painless single-sitting root canals, digital smile design, dental implants, and evidence-based preventive oral care.',
  certificates: [
    {
      id: 'cert-1',
      title: 'Master of Dental Surgery (Endodontics)',
      issuer: 'Manipal College of Dental Sciences',
      year: '2014',
    },
    {
      id: 'cert-2',
      title: 'Fellowship in Oral Implantology & Digital Smile Design',
      issuer: 'International Congress of Oral Implantologists',
      year: '2018',
    },
  ],
  awards: [
    {
      id: 'aw-1',
      title: 'Best Digital Dental Studio — Bengaluru',
      organization: 'Indian Dental Excellence Awards',
      year: '2025',
    },
  ],
  languagesSpoken: ['English', 'Hindi', 'Kannada', 'Gujarati'],
  consultationFee: 600,
  followUpFee: 300,
  emergencyFee: 1200,
  procedureFeeNote: 'Root Canal from ₹3,500 · Ultrasonic Scaling ₹1,200 · Crown & Implant Consult ₹600',
  upiId: '',
  upiPayeeName: '',
  upiQrImageUrl: '',
  currency: 'INR',
  specializations: [
    'Root Canal & Microscope Endodontics',
    'Dental Implants & Crowns',
    'Invisible Aligners & Smile Design',
    'Ultrasonic Scaling & Gum Care',
  ],
  workingHours: [
    { day: 'Monday', isOpen: true, morning: '09:30 AM – 01:30 PM', evening: '04:00 PM – 08:30 PM' },
    { day: 'Tuesday', isOpen: true, morning: '09:30 AM – 01:30 PM', evening: '04:00 PM – 08:30 PM' },
    { day: 'Wednesday', isOpen: true, morning: '09:30 AM – 01:30 PM', evening: '04:00 PM – 08:30 PM' },
    { day: 'Thursday', isOpen: true, morning: '09:30 AM – 01:30 PM', evening: '04:00 PM – 08:30 PM' },
    { day: 'Friday', isOpen: true, morning: '09:30 AM – 01:30 PM', evening: '04:00 PM – 08:30 PM' },
    { day: 'Saturday', isOpen: true, morning: '09:30 AM – 02:30 PM', evening: '04:30 PM – 07:00 PM' },
    { day: 'Sunday', isOpen: false, morning: 'Closed', evening: 'Emergency On-Call Only' },
  ],
  holidaySchedule: [
    {
      id: 'hol-1',
      date: '2027-01-01',
      title: "New Year's Day",
      note: 'OPD closed; 24/7 Emergency Helpline remains active.',
    },
    {
      id: 'hol-2',
      date: '2027-01-26',
      title: 'Republic Day',
      note: 'Morning tele-consults available 10:00 AM – 12:00 PM.',
    },
  ],
  clinicAddress: '42, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038',
  parkingInfo:
    'Complimentary basement patient parking (15 bays), wheelchair ramp, and direct elevator access to all consultation suites.',
  contactPhone: '+91 70029 16522',
  whatsappNumber: '+91 70029 16522',
  contactEmail: 'agarwaljorhat.900@gmail.com',
  googleMapsUrl: 'https://maps.google.com/?q=100+Feet+Road+Indiranagar+Bengaluru',
  googleMapsEmbedUrl: 'https://www.google.com/maps?q=Indiranagar,Bengaluru,Karnataka&output=embed',
  emergencyNumber: '+91 70029 16522',
  profilePictureUrl:
    'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=80',
  clinicImages: [
    {
      id: 'img-1',
      title: 'Consultation Suite',
      category: 'Consultation',
      url: 'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=800&q=80',
    },
    {
      id: 'img-2',
      title: 'Diagnostics & ECG Lab',
      category: 'Diagnostics',
      url: 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=800&q=80',
    },
    {
      id: 'img-3',
      title: 'Dental & Procedure Bay',
      category: 'Dental & Derm',
      url: 'https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?auto=format&fit=crop&w=800&q=80',
    },
    {
      id: 'img-4',
      title: 'Patient Reception Lounge',
      category: 'Lounge',
      url: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=800&q=80',
    },
  ],
  videoIntroUrl: 'https://www.youtube.com/embed/ScMzIvxBSi4',
  }
);

// Public read endpoint for both Landing Website and CRM
export function getDoctorProfileSnapshot(): DoctorProfilePayload {
  return currentDoctorProfile;
}

export async function hydrateDoctorProfileFromSupabase(): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  try {
    const { data, error } = await supabase
      .from('clinic_settings')
      .select('doctor_profile')
      .eq('clinic_id', '11111111-1111-1111-1111-111111111111')
      .maybeSingle();
    if (!error && data?.doctor_profile) {
      currentDoctorProfile = { ...currentDoctorProfile, ...data.doctor_profile };
      writeLocalStore('doctor_profile', currentDoctorProfile);
    }
  } catch {
    // clinic_settings table may not exist yet before migration 0026
  }
}

doctorProfileRouter.get('/', (_req, res) => {
  res.json({ profile: currentDoctorProfile });
});

// Protected update endpoint (Doctor or Admin)
doctorProfileRouter.put('/', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = req.user?.role;
  if (!role || (!hasPermission(role, 'clinical:write') && !hasPermission(role, 'clinic:manage'))) {
    res.status(403).json({
      error: 'Forbidden: Only Doctor or Admin roles can update the Doctor Profile.',
    });
    return;
  }

  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation failed for Doctor Profile.',
      details: parsed.error.flatten(),
    });
    return;
  }

  currentDoctorProfile = parsed.data;
  writeLocalStore('doctor_profile', currentDoctorProfile);
  void syncToSupabase(
    'clinic_settings',
    {
      clinic_id: '11111111-1111-1111-1111-111111111111',
      doctor_profile: currentDoctorProfile,
      updated_at: new Date().toISOString(),
    },
    { upsert: true, onConflict: 'clinic_id' }
  ).catch((e) => console.warn('[Supabase:clinic_settings]', e.message));
  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'doctor_profile.updated',
    resource: 'doctor_profiles',
    details: `Updated Doctor Profile (${parsed.data.doctorName}, Fee: ${parsed.data.currency} ${parsed.data.consultationFee})`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    profile: currentDoctorProfile,
    message: 'Doctor profile saved and published to the clinic website.',
  });
});
