import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const enquiriesRouter = Router();

export type LeadSource =
  | 'website'
  | 'whatsapp'
  | 'phone'
  | 'walk_in'
  | 'facebook'
  | 'instagram'
  | 'google';

export type LeadStatus = 'new' | 'interested' | 'follow_up' | 'converted' | 'lost';

export interface EnquiryRecord {
  id: string;
  leadCode: string;
  name: string;
  phone: string;
  email?: string;
  subject: string;
  message: string;
  leadSource: LeadSource;
  leadStatus: LeadStatus;
  assignedTo: string;
  nextFollowUp?: string;
  createdAt: string;
  updatedAt: string;
}

const enquiries: EnquiryRecord[] = [];

export function addPublicWebsiteEnquiry(params: {
  name: string;
  phone: string;
  email?: string;
  subject: string;
  message: string;
}): EnquiryRecord {
  const now = new Date().toISOString();
  const created: EnquiryRecord = {
    id: crypto.randomUUID(),
    leadCode: `ENQ-${1001 + enquiries.length}`,
    name: params.name,
    phone: params.phone,
    email: params.email || undefined,
    subject: params.subject,
    message: params.message,
    leadSource: 'website',
    leadStatus: 'new',
    assignedTo: 'Front Desk',
    createdAt: now,
    updatedAt: now,
  };
  enquiries.unshift(created);
  return created;
}

// Strict Staff/Doctor-only access (Patients cannot access)
enquiriesRouter.use(requireAuth, requirePermission('patients:read'));

enquiriesRouter.get('/', (req, res) => {
  const source = String(req.query.source || 'all');
  const status = String(req.query.status || 'all');

  const filtered = enquiries.filter((e) => {
    if (source !== 'all' && e.leadSource !== source) return false;
    if (status !== 'all' && e.leadStatus !== status) return false;
    return true;
  });

  const summary = {
    total: enquiries.length,
    new: enquiries.filter((e) => e.leadStatus === 'new').length,
    interested: enquiries.filter((e) => e.leadStatus === 'interested').length,
    follow_up: enquiries.filter((e) => e.leadStatus === 'follow_up').length,
    converted: enquiries.filter((e) => e.leadStatus === 'converted').length,
    lost: enquiries.filter((e) => e.leadStatus === 'lost').length,
  };

  res.json({ enquiries: filtered, summary });
});

const createEnquirySchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(7),
  email: z.string().email().optional().or(z.literal('')),
  subject: z.string().min(2),
  message: z.string().max(1000).default(''),
  leadSource: z.enum([
    'website',
    'whatsapp',
    'phone',
    'walk_in',
    'facebook',
    'instagram',
    'google',
  ]),
  leadStatus: z.enum(['new', 'interested', 'follow_up', 'converted', 'lost']).default('new'),
  nextFollowUp: z.string().optional(),
});

enquiriesRouter.post('/', (req: AuthenticatedRequest, res) => {
  const parsed = createEnquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter valid enquiry details.' });
    return;
  }

  const now = new Date().toISOString();
  const created: EnquiryRecord = {
    id: crypto.randomUUID(),
    leadCode: `ENQ-${1001 + enquiries.length}`,
    ...parsed.data,
    email: parsed.data.email || undefined,
    assignedTo: req.user!.fullName,
    createdAt: now,
    updatedAt: now,
  };
  enquiries.unshift(created);

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'enquiry.created',
    resource: 'enquiries',
    details: `Logged ${created.leadSource} enquiry ${created.leadCode} (${created.name})`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.status(201).json({ enquiry: created, message: `Enquiry ${created.leadCode} logged.` });
});

enquiriesRouter.patch('/:id/status', (req: AuthenticatedRequest, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const item = enquiries.find((e) => e.id === id);
  if (!item) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }

  const schema = z.object({
    leadStatus: z.enum(['new', 'interested', 'follow_up', 'converted', 'lost']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid lead status.' });
    return;
  }

  item.leadStatus = parsed.data.leadStatus;
  item.updatedAt = new Date().toISOString();

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'enquiry.status_updated',
    resource: 'enquiries',
    details: `Updated ${item.leadCode} status to ${item.leadStatus}`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({ enquiry: item, message: `${item.leadCode} marked as ${item.leadStatus.replace('_', ' ')}.` });
});
