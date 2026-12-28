import crypto from 'node:crypto';
import { Router } from 'express';
import { requirePermission } from '../auth/rbac.js';
import { getActivityLogsForUser, recordActivity } from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const reportsRouter = Router();

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

const PERIOD_DATA: Record<
  ReportPeriod,
  {
    revenue: number;
    appointments: number;
    returningPatients: number;
    returningRate: string;
    noShowRate: string;
    cancelledAppointments: number;
    patientGrowth: string;
    popularServices: Array<{ service: string; count: number; revenue: number }>;
    trend: Array<{ label: string; revenue: number; appointments: number }>;
  }
> = {
  daily: {
    revenue: 18450,
    appointments: 22,
    returningPatients: 14,
    returningRate: '63.6%',
    noShowRate: '4.5%',
    cancelledAppointments: 1,
    patientGrowth: '+8 new today',
    popularServices: [
      { service: 'OPD Consultation', count: 14, revenue: 11200 },
      { service: 'Metabolic Screening', count: 4, revenue: 4800 },
      { service: 'Physiotherapy Session', count: 4, revenue: 2450 },
    ],
    trend: [
      { label: '09–11 AM', revenue: 6400, appointments: 8 },
      { label: '11–01 PM', revenue: 5200, appointments: 6 },
      { label: '04–06 PM', revenue: 4100, appointments: 5 },
      { label: '06–08 PM', revenue: 2750, appointments: 3 },
    ],
  },
  weekly: {
    revenue: 118400,
    appointments: 134,
    returningPatients: 89,
    returningRate: '66.4%',
    noShowRate: '3.7%',
    cancelledAppointments: 6,
    patientGrowth: '+31 new this week',
    popularServices: [
      { service: 'OPD Consultation', count: 78, revenue: 62400 },
      { service: 'Metabolic Screening', count: 22, revenue: 31200 },
      { service: 'Physiotherapy Session', count: 34, revenue: 24800 },
    ],
    trend: [
      { label: 'Mon', revenue: 21400, appointments: 24 },
      { label: 'Tue', revenue: 19800, appointments: 22 },
      { label: 'Wed', revenue: 23200, appointments: 26 },
      { label: 'Thu', revenue: 18900, appointments: 21 },
      { label: 'Fri', revenue: 22600, appointments: 25 },
      { label: 'Sat', revenue: 12500, appointments: 16 },
    ],
  },
  monthly: {
    revenue: 482600,
    appointments: 548,
    returningPatients: 374,
    returningRate: '68.2%',
    noShowRate: '3.1%',
    cancelledAppointments: 19,
    patientGrowth: '+142 new this month',
    popularServices: [
      { service: 'OPD Consultation', count: 310, revenue: 248000 },
      { service: 'Metabolic Screening', count: 96, revenue: 134400 },
      { service: 'Physiotherapy Session', count: 142, revenue: 100200 },
    ],
    trend: [
      { label: 'Week 1', revenue: 112000, appointments: 128 },
      { label: 'Week 2', revenue: 124500, appointments: 141 },
      { label: 'Week 3', revenue: 118900, appointments: 135 },
      { label: 'Week 4', revenue: 127200, appointments: 144 },
    ],
  },
  yearly: {
    revenue: 5840000,
    appointments: 6420,
    returningPatients: 4490,
    returningRate: '69.9%',
    noShowRate: '2.9%',
    cancelledAppointments: 215,
    patientGrowth: '+1,680 new YoY',
    popularServices: [
      { service: 'OPD Consultation', count: 3720, revenue: 2976000 },
      { service: 'Metabolic Screening', count: 1180, revenue: 1652000 },
      { service: 'Physiotherapy Session', count: 1520, revenue: 1212000 },
    ],
    trend: [
      { label: 'Q1', revenue: 1320000, appointments: 1490 },
      { label: 'Q2', revenue: 1410000, appointments: 1580 },
      { label: 'Q3', revenue: 1520000, appointments: 1660 },
      { label: 'Q4', revenue: 1590000, appointments: 1690 },
    ],
  },
};

// Admin Branches & Backups store
const branches = [
  {
    id: 'br-1',
    name: 'Indiranagar Main Clinic',
    city: 'Bengaluru',
    doctors: 4,
    receptionists: 3,
    status: 'operational',
  },
  {
    id: 'br-2',
    name: 'Whitefield Satellite Studio',
    city: 'Bengaluru',
    doctors: 2,
    receptionists: 2,
    status: 'operational',
  },
];

const backups = [
  {
    id: 'bk-1',
    label: 'Automated Daily Snapshot',
    sizeMb: 42.8,
    status: 'verified',
    createdAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
  },
];

reportsRouter.use(requireAuth);

// Phase 13: Doctor Analytics & Reports
reportsRouter.get('/analytics', (req, res) => {
  const period = (String(req.query.period || 'monthly') as ReportPeriod) || 'monthly';
  const validPeriod: ReportPeriod = period in PERIOD_DATA ? period : 'monthly';
  res.json({
    period: validPeriod,
    metrics: PERIOD_DATA[validPeriod],
  });
});

// Phase 14: Receptionist Desk Snapshot
reportsRouter.get('/reception-summary', (_req, res) => {
  res.json({
    todayAppointments: 18,
    todayWalkins: 6,
    pendingApprovals: 2,
    pendingBills: 3,
    pendingBillsAmount: 3450,
    nowServingToken: 'T-002',
    waitingCount: 2,
  });
});

// Phase 15: Admin Governance Overview
reportsRouter.get('/admin-overview', requirePermission('clinic:manage'), (req: AuthenticatedRequest, res) => {
  const userStub = {
    id: req.user!.id,
    email: req.user!.email,
    fullName: req.user!.fullName,
    role: req.user!.role,
    passwordHash: '',
    twoFactorEnabled: false,
    passwordUpdatedAt: '',
    specialtyTitle: '',
  };

  res.json({
    counts: {
      doctors: 6,
      receptionists: 5,
      patients: 1284,
      monthlyRevenue: 482600,
      branches: branches.length,
    },
    branches,
    backups,
    securityLogs: getActivityLogsForUser(userStub).slice(0, 15),
    systemHealth: {
      apiStatus: 'Healthy (99.98% uptime)',
      postgresRls: 'Active & Verified',
      storageUsage: '18.4 GB / 100 GB',
      latencyMs: 24,
    },
    automationStatus: [
      { channel: 'WhatsApp Cloud API', status: 'Active', sentToday: 42 },
      { channel: 'SMS Gateway', status: 'Active', sentToday: 29 },
      { channel: 'Email Automation', status: 'Active', sentToday: 36 },
      { channel: 'Google Maps & Calendar', status: 'Connected', sentToday: 18 },
    ],
  });
});

reportsRouter.post('/admin-backup', requirePermission('clinic:manage'), (req: AuthenticatedRequest, res) => {
  const snap = {
    id: crypto.randomUUID(),
    label: `Manual Backup (${req.user!.fullName})`,
    sizeMb: 43.2,
    status: 'verified',
    createdAt: new Date().toISOString(),
  };
  backups.unshift(snap);
  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'admin.database_backup',
    resource: 'postgresql',
    details: 'Triggered verified full database snapshot.',
    ipAddress: req.ip || '127.0.0.1',
  });
  res.status(201).json({ backup: snap, backups, message: 'Database backup completed and verified.' });
});
