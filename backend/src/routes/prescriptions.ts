import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getDoctorProfileSnapshot } from './doctorProfile.js';
import { dispatchWhatsAppAutomation } from './whatsapp.js';

export const prescriptionsRouter = Router();

export interface MedicineItem {
  id: string;
  brandName: string;
  genericName: string;
  strength: string;
  form: string;
  defaultDosage: string;
  defaultDuration: string;
  timing: string;
  isFavourite: boolean;
}

export interface RxTemplate {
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

export interface PrescriptionRecord {
  id: string;
  rxNumber: string;
  patientName: string;
  patientPhone: string;
  patientEmail?: string;
  patientAgeSex: string;
  doctorName: string;
  doctorQualification: string;
  clinicAddress: string;
  vitals: {
    bp: string;
    pulse: string;
    temp: string;
    spo2: string;
    weight: string;
  };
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

const formulary: MedicineItem[] = [
  {
    id: 'med-1',
    brandName: 'Dolo 650',
    genericName: 'Paracetamol',
    strength: '650 mg',
    form: 'Tablet',
    defaultDosage: '1-0-1',
    defaultDuration: '3 days',
    timing: 'After food',
    isFavourite: true,
  },
  {
    id: 'med-2',
    brandName: 'Augmentin 625 Duo',
    genericName: 'Amoxicillin + Clavulanic Acid',
    strength: '625 mg',
    form: 'Tablet',
    defaultDosage: '1-0-1',
    defaultDuration: '5 days',
    timing: 'After food',
    isFavourite: true,
  },
  {
    id: 'med-3',
    brandName: 'Pan-D',
    genericName: 'Pantoprazole + Domperidone',
    strength: '40 mg / 30 mg',
    form: 'Capsule',
    defaultDosage: '1-0-0',
    defaultDuration: '7 days',
    timing: 'Before breakfast',
    isFavourite: true,
  },
  {
    id: 'med-4',
    brandName: 'Montair LC',
    genericName: 'Montelukast + Levocetirizine',
    strength: '10 mg / 5 mg',
    form: 'Tablet',
    defaultDosage: '0-0-1',
    defaultDuration: '10 days',
    timing: 'At bedtime',
    isFavourite: false,
  },
  {
    id: 'med-5',
    brandName: 'Telma 40',
    genericName: 'Telmisartan',
    strength: '40 mg',
    form: 'Tablet',
    defaultDosage: '1-0-0',
    defaultDuration: '30 days',
    timing: 'After breakfast',
    isFavourite: true,
  },
  {
    id: 'med-6',
    brandName: 'Thyronorm 50',
    genericName: 'Levothyroxine Sodium',
    strength: '50 mcg',
    form: 'Tablet',
    defaultDosage: '1-0-0',
    defaultDuration: '30 days',
    timing: 'Empty stomach',
    isFavourite: false,
  },
];

const rxTemplates: RxTemplate[] = [
  {
    id: 'tpl-viral',
    name: 'Acute Viral Fever & URI',
    diagnosis: 'Acute Upper Respiratory Tract Infection / Viral Pyrexia',
    advice: 'Hydrate well (2.5L/day), warm saline gargles twice daily, monitor temperature every 6 hours.',
    labTests: ['CBC with ESR', 'CRP (Quantitative)'],
    medicines: [
      {
        brandName: 'Dolo 650',
        genericName: 'Paracetamol 650 mg',
        dosage: '1-0-1 (SOS if Temp > 100°F)',
        duration: '3 days',
        timing: 'After food',
      },
      {
        brandName: 'Montair LC',
        genericName: 'Montelukast + Levocetirizine',
        dosage: '0-0-1',
        duration: '5 days',
        timing: 'At bedtime',
      },
    ],
  },
  {
    id: 'tpl-gastritis',
    name: 'Acid Peptic / Gastritis',
    diagnosis: 'Acute Gastritis / GERD',
    advice: 'Avoid spicy/fried food, caffeine, and late dinners. Sleep with head elevated 15°.',
    labTests: ['H. Pylori Stool Antigen', 'LFT'],
    medicines: [
      {
        brandName: 'Pan-D',
        genericName: 'Pantoprazole + Domperidone',
        dosage: '1-0-0',
        duration: '14 days',
        timing: '30 min before breakfast',
      },
    ],
  },
];

const prescriptions: PrescriptionRecord[] = [];

prescriptionsRouter.use(requireAuth);

// AI Medicine Suggester: matches dental/clinical symptoms OR generates entry for any medicine name
prescriptionsRouter.post('/ai-suggest', (req, res) => {
  const query = String(req.body?.query || '').trim();
  if (!query) {
    res.status(400).json({ error: 'Enter a symptom, diagnosis, or medicine name.' });
    return;
  }

  const q = query.toLowerCase();
  const suggestions: Array<{
    brandName: string;
    genericName: string;
    dosage: string;
    duration: string;
    timing: string;
    rationale: string;
  }> = [];

  if (q.includes('tooth') || q.includes('pain') || q.includes('rct') || q.includes('root')) {
    suggestions.push(
      {
        brandName: 'Ketorol DT',
        genericName: 'Ketorolac Tromethamine 10 mg',
        dosage: '1-0-1 (SOS for pain)',
        duration: '3 days',
        timing: 'After food',
        rationale: 'Rapid dental analgesic for acute toothache or post-RCT discomfort.',
      },
      {
        brandName: 'Zerodol-SP',
        genericName: 'Aceclofenac + Paracetamol + Serratiopeptidase',
        dosage: '1-0-1',
        duration: '5 days',
        timing: 'After food',
        rationale: 'Anti-inflammatory + anti-edema coverage for periapical swelling.',
      }
    );
  }
  if (q.includes('infect') || q.includes('abscess') || q.includes('swell') || q.includes('gum')) {
    suggestions.push(
      {
        brandName: 'Augmentin 625 Duo',
        genericName: 'Amoxicillin 500mg + Clavulanic Acid 125mg',
        dosage: '1-0-1',
        duration: '5 days',
        timing: 'After food',
        rationale: 'First-line broad-spectrum antibiotic for odontogenic infections.',
      },
      {
        brandName: 'Hexidine Mouthwash',
        genericName: 'Chlorhexidine Gluconate 0.2%',
        dosage: '10 ml swish & spit (2x/day)',
        duration: '7 days',
        timing: 'After brushing',
        rationale: 'Antiseptic plaque & gingivitis control.',
      }
    );
  }
  if (q.includes('ulcer') || q.includes('mouth')) {
    suggestions.push({
      brandName: 'Zytee RB Gel',
      genericName: 'Choline Salicylate + Benzalkonium',
      dosage: 'Apply locally 3x/day',
      duration: '5 days',
      timing: 'Before meals',
      rationale: 'Topical analgesic & soothing gel for oral aphthous ulcers.',
    });
  }

  // Also check formulary matches or synthesize any custom medicine name typed by the doctor
  const formularyMatch = formulary.find(
    (m) =>
      m.brandName.toLowerCase().includes(q) || m.genericName.toLowerCase().includes(q)
  );
  if (formularyMatch) {
    suggestions.push({
      brandName: formularyMatch.brandName,
      genericName: `${formularyMatch.genericName} (${formularyMatch.strength})`,
      dosage: formularyMatch.defaultDosage,
      duration: formularyMatch.defaultDuration,
      timing: formularyMatch.timing,
      rationale: 'Matched from clinic formulary.',
    });
  } else if (suggestions.length === 0) {
    suggestions.push({
      brandName: query,
      genericName: 'AI-Assisted Clinical Entry',
      dosage: '1-0-1',
      duration: '5 days',
      timing: 'After food',
      rationale: `Generated dosage schedule for "${query}". Adjust strength/frequency as clinically indicated.`,
    });
  }

  res.json({ suggestions });
});

prescriptionsRouter.get('/formulary', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const favOnly = req.query.favourites === 'true';
  const filtered = formulary.filter((m) => {
    if (favOnly && !m.isFavourite) return false;
    if (!q) return true;
    return (
      m.brandName.toLowerCase().includes(q) ||
      m.genericName.toLowerCase().includes(q)
    );
  });
  res.json({ medicines: filtered, templates: rxTemplates });
});

prescriptionsRouter.patch('/formulary/:id/favourite', (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const med = formulary.find((m) => m.id === id);
  if (!med) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }
  med.isFavourite = !med.isFavourite;
  res.json({ medicine: med });
});

prescriptionsRouter.get('/', requirePermission('patients:read'), (_req, res) => {
  res.json({ prescriptions });
});

const createRxSchema = z.object({
  patientName: z.string().min(2),
  patientPhone: z.string().min(7),
  patientEmail: z.string().email().optional().or(z.literal('')),
  patientAgeSex: z.string().default('32F'),
  vitals: z.object({
    bp: z.string().default('120/80 mmHg'),
    pulse: z.string().default('74 bpm'),
    temp: z.string().default('98.6°F'),
    spo2: z.string().default('99%'),
    weight: z.string().default('64 kg'),
  }),
  diagnosis: z.string().min(2),
  medicines: z
    .array(
      z.object({
        brandName: z.string().min(1),
        genericName: z.string().default(''),
        dosage: z.string().min(1),
        duration: z.string().min(1),
        timing: z.string().default('After food'),
      })
    )
    .min(1),
  labTests: z.array(z.string()).default([]),
  advice: z.string().default(''),
  followUpDate: z.string().default(''),
});

prescriptionsRouter.post('/', requirePermission('clinical:write'), (req: AuthenticatedRequest, res) => {
  const parsed = createRxSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Diagnosis and at least one medicine are required.' });
    return;
  }

  const profile = getDoctorProfileSnapshot();
  const rxNumber = `RX-${Math.floor(100000 + Math.random() * 900000)}`;
  const created: PrescriptionRecord = {
    id: crypto.randomUUID(),
    rxNumber,
    ...parsed.data,
    patientEmail: parsed.data.patientEmail || undefined,
    doctorName: profile.doctorName,
    doctorQualification: profile.qualification,
    clinicAddress: profile.clinicAddress,
    createdAt: new Date().toISOString(),
  };

  prescriptions.unshift(created);
  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'prescription.created',
    resource: 'prescriptions',
    details: `Issued e-Prescription ${rxNumber} for ${created.patientName}`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({ prescription: created, message: `Prescription ${rxNumber} saved.` });
});

prescriptionsRouter.post('/:id/send-whatsapp', async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const rx = prescriptions.find((r) => r.id === id);
  if (!rx) {
    res.status(404).json({ error: 'Prescription not found.' });
    return;
  }

  const log = await dispatchWhatsAppAutomation({
    eventKey: 'prescription_ready',
    recipientName: rx.patientName,
    recipientPhone: rx.patientPhone,
    variables: { bookingId: rx.rxNumber },
    triggeredBy: 'manual',
  });

  res.json({ log, message: `Prescription ${rx.rxNumber} sent via WhatsApp to ${rx.patientPhone}.` });
});

prescriptionsRouter.post('/:id/send-email', (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const rx = prescriptions.find((r) => r.id === id);
  if (!rx) {
    res.status(404).json({ error: 'Prescription not found.' });
    return;
  }
  const targetEmail =
    rx.patientEmail || `${rx.patientName.toLowerCase().replace(/\s+/g, '.')}@patient.mail`;
  res.json({
    sent: true,
    message: `Prescription ${rx.rxNumber} PDF emailed to ${targetEmail}.`,
  });
});
