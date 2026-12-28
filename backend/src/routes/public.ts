import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { addPublicWebsiteEnquiry } from './enquiries.js';

export const publicRouter = Router();

const appointmentRequestSchema = z.object({
  patientName: z.string().min(2, 'Please enter your full name.'),
  phone: z.string().min(7, 'Please enter a valid phone number.'),
  email: z.string().email().optional().or(z.literal('')),
  specialty: z.string().min(2),
  preferredDate: z.string().min(4),
  preferredSlot: z.string().min(2),
  visitType: z.enum(['in_person', 'video']).default('in_person'),
  notes: z.string().max(500).optional(),
});

const contactMessageSchema = z.object({
  name: z.string().min(2, 'Name is required.'),
  phone: z.string().min(7, 'Phone number is required.'),
  email: z.string().email().optional().or(z.literal('')),
  subject: z.string().min(2).max(120),
  message: z.string().min(5, 'Please enter your message.').max(1000),
});

interface PublicBooking {
  id: string;
  bookingRef: string;
  patientName: string;
  phone: string;
  email?: string;
  specialty: string;
  preferredDate: string;
  preferredSlot: string;
  visitType: 'in_person' | 'video';
  notes?: string;
  status: 'confirmed';
  createdAt: string;
}

const publicBookings: PublicBooking[] = [];
const contactMessages: Array<{ id: string; createdAt: string; name: string; subject: string }> = [];

publicRouter.post('/appointments', (req, res) => {
  const parsed = appointmentRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid appointment details.',
    });
    return;
  }

  const bookingRef = `CURA-${Math.floor(100000 + Math.random() * 900000)}`;
  const booking: PublicBooking = {
    id: crypto.randomUUID(),
    bookingRef,
    ...parsed.data,
    status: 'confirmed',
    createdAt: new Date().toISOString(),
  };

  publicBookings.unshift(booking);
  res.status(201).json({
    booking,
    message: `Appointment confirmed (${bookingRef}) for ${booking.preferredDate} at ${booking.preferredSlot}.`,
  });
});

publicRouter.post('/contact', (req, res) => {
  const parsed = contactMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid contact inquiry.',
    });
    return;
  }

  const entry = {
    id: crypto.randomUUID(),
    name: parsed.data.name,
    subject: parsed.data.subject,
    createdAt: new Date().toISOString(),
  };
  contactMessages.unshift(entry);
  addPublicWebsiteEnquiry({
    name: parsed.data.name,
    phone: parsed.data.phone,
    email: parsed.data.email || undefined,
    subject: parsed.data.subject,
    message: parsed.data.message,
  });

  res.status(201).json({
    received: true,
    ticketId: entry.id.slice(0, 8).toUpperCase(),
    message: 'Thank you! Our front-desk coordinator will reach out shortly.',
  });
});
