import { Router } from 'express';
import { z } from 'zod';
import { createScopedSupabaseClient } from '../config/supabase.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const clinicsRouter = Router();

const createClinicSchema = z.object({
  name: z.string().min(2).max(120),
  specialty: z.enum([
    'general_physician',
    'dentist',
    'physiotherapist',
    'psychologist',
    'dermatologist',
    'pediatrician',
    'hospital_multispecialty',
    'other',
  ]),
  phone: z.string().min(6).max(24).optional(),
  city: z.string().max(80).optional(),
  timezone: z.string().default('Asia/Kolkata'),
  currency: z.string().default('INR'),
});

// In-memory store for local demo mode (when Supabase env vars are not yet set)
const demoClinics = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Aurelia Health & Wellness Clinic',
    slug: 'aurelia-health',
    specialty: 'general_physician',
    city: 'Bengaluru',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    role: 'owner',
  },
];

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
    const created = {
      id: crypto.randomUUID(),
      ...parsed.data,
      slug,
      city: parsed.data.city ?? 'Bengaluru',
      role: 'owner',
    };
    demoClinics.push(created);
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
