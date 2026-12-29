import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { readLocalStore, writeLocalStore } from '../config/localStore.js';
import { createScopedSupabaseClient } from '../config/supabase.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const clinicsRouter = Router();

const VALID_SPECIALTIES = [
  'general_physician',
  'dentist',
  'physiotherapist',
  'psychologist',
  'dermatologist',
  'pediatrician',
  'hospital_multispecialty',
] as const;

export type ClinicSpecialty = (typeof VALID_SPECIALTIES)[number];

const createClinicSchema = z.object({
  name: z.string().min(2).max(120),
  specialty: z.enum([...VALID_SPECIALTIES, 'other']),
  phone: z.string().min(6).max(24).optional(),
  city: z.string().max(80).optional(),
  timezone: z.string().default('Asia/Kolkata'),
  currency: z.string().default('INR'),
});

interface ClinicRecord {
  id: string;
  name: string;
  slug: string;
  specialty: ClinicSpecialty;
  specialtyLocked?: boolean;
  city: string;
  timezone: string;
  currency: string;
  role: string;
}

const storedClinics = readLocalStore<ClinicRecord[]>('clinics', [
  {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Aurelia Dental Studio',
    slug: 'aurelia-dental',
    specialty: 'dentist',
    specialtyLocked: false,
    city: 'Bengaluru',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    role: 'owner',
  },
]);

const demoClinics: ClinicRecord[] = storedClinics;

export function getActiveClinicSpecialty(): ClinicSpecialty {
  return demoClinics[0]?.specialty ?? 'dentist';
}

clinicsRouter.use(requireAuth);

clinicsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  if (req.user?.isDemo || !req.accessToken) {
    res.json({ clinics: demoClinics, mode: 'demo' });
    return;
  }

  const supabase = createScopedSupabaseClient(req.accessToken);
  if (!supabase) {
    res.status(503).json({ error: 'Database client unavailable.' });
    return;
  }

  const { data, error } = await supabase
    .from('clinic_members')
    .select('role, clinics(*)')
    .eq('user_id', req.user!.id)
    .eq('is_active', true);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const clinics = (data ?? []).map((row: Record<string, unknown>) => ({
    ...(row.clinics as Record<string, unknown>),
    role: row.role,
  }));

  res.json({ clinics, mode: 'supabase' });
});

clinicsRouter.post('/', async (req: AuthenticatedRequest, res) => {
  const parsed = createClinicSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const slug =
    parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') +
    '-' +
    Math.floor(1000 + Math.random() * 9000);

  if (req.user?.isDemo || !req.accessToken) {
    const created: ClinicRecord = {
      id: crypto.randomUUID(),
      ...parsed.data,
      specialty:
        parsed.data.specialty === 'other' ? 'general_physician' : parsed.data.specialty,
      specialtyLocked: true,
      slug,
      city: parsed.data.city ?? 'Bengaluru',
      role: 'owner',
    };
    demoClinics.push(created);
    writeLocalStore('clinics', demoClinics);
    res.status(201).json({ clinic: created, mode: 'demo' });
    return;
  }

  const supabase = createScopedSupabaseClient(req.accessToken);
  if (!supabase) {
    res.status(503).json({ error: 'Database client unavailable.' });
    return;
  }

  const { data: clinic, error: clinicError } = await supabase
    .from('clinics')
    .insert({ ...parsed.data, slug })
    .select()
    .single();

  if (clinicError || !clinic) {
    res.status(500).json({ error: clinicError?.message ?? 'Could not create clinic.' });
    return;
  }

  const { error: memberError } = await supabase.from('clinic_members').insert({
    clinic_id: clinic.id,
    user_id: req.user!.id,
    full_name: req.user!.fullName,
    email: req.user!.email,
    role: 'owner',
  });

  if (memberError) {
    res.status(500).json({ error: memberError.message });
    return;
  }

  res.status(201).json({ clinic: { ...clinic, role: 'owner' }, mode: 'supabase' });
});

clinicsRouter.post('/setup-specialty', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    specialty: z.enum(VALID_SPECIALTIES),
    clinicName: z.string().min(2).max(120).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid clinic specialty is required.' });
    return;
  }

  const target = demoClinics[0];
  if (!target) {
    res.status(404).json({ error: 'Clinic not found.' });
    return;
  }

  if (target.specialtyLocked && target.specialty !== parsed.data.specialty) {
    res.status(409).json({
      error: `Clinic specialty is locked to "${target.specialty}". Each clinic operates under one specialty.`,
      clinic: target,
    });
    return;
  }

  target.specialty = parsed.data.specialty;
  if (parsed.data.clinicName) target.name = parsed.data.clinicName;
  target.specialtyLocked = true;
  writeLocalStore('clinics', demoClinics);

  res.json({
    clinic: target,
    message: `Clinic configured and locked to ${target.specialty}.`,
  });
});
