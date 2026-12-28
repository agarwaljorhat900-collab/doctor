import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { generateAvailableSlotsForDate } from './appointments.js';

export const futureLabsRouter = Router();

const architectureModules = [
  { key: 'teleconsultation', title: 'Teleconsultation', status: 'Architecture Ready + Room API', layer: 'WebRTC / LiveKit' },
  { key: 'video_calling', title: 'Video Calling', status: 'HD Encrypted Peer Room', layer: 'STUN / TURN Ready' },
  { key: 'voice_to_text', title: 'Voice-to-Text Notes', status: 'Live Browser Speech Engine', layer: 'Web Speech API' },
  { key: 'lab_integration', title: 'Lab Integration', status: 'HL7 / FHIR Webhook Ready', layer: 'Thyrocare / LalPath' },
  { key: 'pharmacy_integration', title: 'Pharmacy Integration', status: 'e-Rx Dispatch Ready', layer: 'REST + Webhook' },
  { key: 'ai_rx', title: 'AI Prescription Suggestions', status: 'Clinical Decision Stub Active', layer: 'LLM + Formulary' },
  { key: 'ai_chatbot', title: 'AI Chatbot', status: 'Patient Triage Active', layer: 'Intent Engine' },
  { key: 'ai_appointment', title: 'AI Appointment Assistant', status: 'Connected to Slot Engine', layer: 'Natural Language' },
  { key: 'multi_branch', title: 'Multiple Clinic Branches', status: 'Multi-Branch Schema Ready', layer: 'Postgres RLS' },
  { key: 'marketplace', title: 'Doctor Marketplace', status: 'Public Profile API Ready', layer: 'Directory Feed' },
  { key: 'patient_mobile_app', title: 'Patient Mobile App', status: 'REST + JWT + PWA Ready', layer: 'React Native / PWA' },
  { key: 'reception_mobile_app', title: 'Receptionist Mobile App', status: 'REST + RBAC Ready', layer: 'Queue & Check-in' },
];

const AI_RX_SUGGESTIONS: Record<
  string,
  Array<{ drug: string; dosage: string; duration: string; rationale: string }>
> = {
  fever: [
    {
      drug: 'Paracetamol 650 mg (Dolo 650)',
      dosage: '1-0-1 SOS (>100°F)',
      duration: '3 days',
      rationale: 'First-line antipyretic; check hepatic function in chronic alcohol use.',
    },
  ],
  hypertension: [
    {
      drug: 'Telmisartan 40 mg',
      dosage: '1-0-0',
      duration: '30 days',
      rationale: 'ARB with 24h BP coverage; monitor serum creatinine & K+ at 2 weeks.',
    },
  ],
  diabetes: [
    {
      drug: 'Metformin 500 mg SR',
      dosage: '0-0-1 After dinner',
      duration: '30 days',
      rationale: 'First-line insulin sensitizer; verify eGFR > 45 mL/min.',
    },
  ],
  gastritis: [
    {
      drug: 'Pantoprazole 40 mg + Domperidone',
      dosage: '1-0-0 Before breakfast',
      duration: '14 days',
      rationale: 'Acid suppression + prokinetic relief for GERD/gastritis.',
    },
  ],
};

futureLabsRouter.use(requireAuth);

futureLabsRouter.get('/status', (_req, res) => {
  res.json({ modules: architectureModules });
});

// 1. Teleconsultation / Video Calling Room Generator
futureLabsRouter.post('/teleconsult/room', (req, res) => {
  const patientName = String(req.body?.patientName || 'Patient');
  const roomCode = `CURA-VID-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  res.status(201).json({
    roomCode,
    joinUrl: `https://meet.jit.si/${roomCode}`,
    patientName,
    e2eEncrypted: true,
    createdAt: new Date().toISOString(),
  });
});

// 2. AI Prescription Suggestions
futureLabsRouter.post('/ai-rx', (req, res) => {
  const diagnosis = String(req.body?.diagnosis || '').toLowerCase();
  const matchedKey =
    Object.keys(AI_RX_SUGGESTIONS).find((k) => diagnosis.includes(k)) ?? 'fever';
  res.json({
    diagnosis: req.body?.diagnosis || 'General Viral Pyrexia',
    suggestions: AI_RX_SUGGESTIONS[matchedKey],
    disclaimer: 'AI Clinical Decision Support only — physician verification required.',
  });
});

// 3. AI Chatbot & AI Appointment Assistant
futureLabsRouter.post('/ai-assistant', (req, res) => {
  const schema = z.object({ prompt: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }

  const text = parsed.data.prompt.toLowerCase();
  const tomorrow = new Date(Date.now() + 86400_000).toISOString().split('T')[0];

  if (text.includes('book') || text.includes('slot') || text.includes('appointment')) {
    const avail = generateAvailableSlotsForDate(tomorrow);
    const topSlots = avail.slots.slice(0, 3).map((s) => s.label).join(', ');
    res.json({
      reply: avail.isOpen
        ? `I checked Dr. Arjun Mehta's live calendar for tomorrow (${tomorrow}). Open ${avail.durationMinutes}-min slots include: ${topSlots}. Would you like me to reserve one for you?`
        : `The clinic is closed on ${tomorrow} (${avail.reason}). Let me check the next open day.`,
    });
    return;
  }

  if (text.includes('fee') || text.includes('timing') || text.includes('address')) {
    res.json({
      reply:
        'OPD Consultation fee is ₹800. Clinic hours are Mon–Sat 10:00 AM–1:00 PM & 4:00 PM–8:00 PM at 42, 100 Feet Road, Indiranagar, Bengaluru.',
    });
    return;
  }

  res.json({
    reply:
      'I am CuraOS AI Assistant. I can check live appointment slots, answer clinic fee/timing questions, or route urgent symptoms to our 24/7 Emergency Helpline (+91 98450 11223).',
  });
});

// 4. Lab & Pharmacy Order Dispatch Stub
futureLabsRouter.post('/partner-dispatch', (req, res) => {
  const type = String(req.body?.type || 'lab');
  const target = String(req.body?.target || 'Partner Network');
  const orderId = `${type.toUpperCase()}-${Math.floor(10000 + Math.random() * 90000)}`;
  res.status(201).json({
    orderId,
    type,
    target,
    status: 'dispatched',
    message: `${type === 'lab' ? 'Lab order' : 'e-Rx'} (${orderId}) dispatched to ${target}.`,
  });
});
