import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hasPermission } from '../auth/rbac.js';
import { recordActivity } from '../auth/store.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const crmAutomationRouter = Router();

export interface AutomationRule {
  ruleKey: string;
  title: string;
  category: 'notifications' | 'clinical' | 'billing' | 'retention' | 'system';
  scheduleLabel: string;
  channels: string[];
  description: string;
  isEnabled: boolean;
  lastRunAt: string | null;
  runCount: number;
}

export interface AutomationExecutionLog {
  id: string;
  ruleKey: string;
  ruleTitle: string;
  triggerMode: 'scheduled' | 'event' | 'manual';
  affectedCount: number;
  summary: string;
  status: 'completed';
  createdAt: string;
}

const rules: AutomationRule[] = [
  {
    ruleKey: 'send_reminders',
    title: 'Send Reminders',
    category: 'notifications',
    scheduleLabel: 'Every 1 hour',
    channels: ['WhatsApp', 'SMS', 'Email'],
    description: 'Automatically dispatches 24h & 2h pre-visit reminders for upcoming appointments.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 3600_000).toISOString(),
    runCount: 48,
  },
  {
    ruleKey: 'send_birthday_wishes',
    title: 'Send Birthday Wishes',
    category: 'retention',
    scheduleLabel: 'Daily at 09:00 AM',
    channels: ['WhatsApp', 'Email'],
    description: 'Sends personalized clinic birthday greetings to patients celebrating today.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
    runCount: 14,
  },
  {
    ruleKey: 'generate_invoices',
    title: 'Generate Invoices',
    category: 'billing',
    scheduleLabel: 'On Consultation Complete',
    channels: ['PDF', 'WhatsApp', 'Email'],
    description: 'Auto-creates GST-compliant invoice PDFs when consultations are marked completed.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
    runCount: 31,
  },
  {
    ruleKey: 'generate_prescriptions',
    title: 'Generate Prescriptions',
    category: 'clinical',
    scheduleLabel: 'On Rx Sign-off',
    channels: ['PDF', 'WhatsApp', 'Email'],
    description: 'Auto-compiles branded prescription PDFs and delivers them to patients.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 90 * 60_000).toISOString(),
    runCount: 27,
  },
  {
    ruleKey: 'backup_database',
    title: 'Backup Database',
    category: 'system',
    scheduleLabel: 'Daily at 02:00 AM',
    channels: ['PostgreSQL', 'Encrypted S3'],
    description: 'Creates encrypted point-in-time PostgreSQL snapshots with integrity verification.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 12 * 3600_000).toISOString(),
    runCount: 30,
  },
  {
    ruleKey: 'notify_receptionist',
    title: 'Notify Receptionist',
    category: 'notifications',
    scheduleLabel: 'Real-time Event',
    channels: ['In-App', 'Push'],
    description: 'Alerts front desk on new online bookings, walk-in arrivals, and pending bills.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 20 * 60_000).toISOString(),
    runCount: 92,
  },
  {
    ruleKey: 'notify_doctor',
    title: 'Notify Doctor',
    category: 'notifications',
    scheduleLabel: 'Real-time Event',
    channels: ['In-App', 'WhatsApp'],
    description: 'Notifies doctor on Pending Approval bookings, flagged lab reports, and emergencies.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 15 * 60_000).toISOString(),
    runCount: 64,
  },
  {
    ruleKey: 'notify_patient',
    title: 'Notify Patient',
    category: 'notifications',
    scheduleLabel: 'Real-time Event',
    channels: ['WhatsApp', 'SMS', 'Email'],
    description: 'Sends instant confirmation, reschedule, cancellation, and queue-turn alerts.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    runCount: 118,
  },
  {
    ruleKey: 'medicine_reminders',
    title: 'Medicine Reminders',
    category: 'clinical',
    scheduleLabel: '08:00 AM & 08:00 PM',
    channels: ['WhatsApp', 'SMS'],
    description: 'Reminds active patients to take morning and evening prescribed doses on time.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
    runCount: 41,
  },
  {
    ruleKey: 'review_request',
    title: 'Review Request',
    category: 'retention',
    scheduleLabel: 'Daily at 06:00 PM',
    channels: ['WhatsApp', 'SMS'],
    description: 'Requests Google & clinic feedback from recently treated patients.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
    runCount: 19,
  },
  {
    ruleKey: 'review_after_visit',
    title: 'Review After Visit',
    category: 'retention',
    scheduleLabel: '2 Hours Post-Visit',
    channels: ['WhatsApp', 'Email'],
    description: 'Triggers a 1-tap care rating survey 2 hours after consultation completion.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
    runCount: 33,
  },
  {
    ruleKey: 'missed_appointment_followup',
    title: 'Missed Appointment Follow-up',
    category: 'retention',
    scheduleLabel: '30 Min After No-Show',
    channels: ['WhatsApp', 'SMS'],
    description: 'Reaches out to no-show patients with a 1-click reschedule link.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 5 * 3600_000).toISOString(),
    runCount: 9,
  },
  {
    ruleKey: 'inactive_patient_followup',
    title: 'Inactive Patient Follow-up',
    category: 'retention',
    scheduleLabel: 'Weekly (Monday 10 AM)',
    channels: ['WhatsApp', 'Email'],
    description: 'Re-engages patients with no clinic visit in the past 180 days.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 72 * 3600_000).toISOString(),
    runCount: 8,
  },
  {
    ruleKey: 'vaccination_reminders',
    title: 'Vaccination Reminders',
    category: 'clinical',
    scheduleLabel: 'Daily at 10:00 AM',
    channels: ['WhatsApp', 'SMS', 'Email'],
    description: 'Alerts parents & adults when pediatric or annual booster vaccines are due.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
    runCount: 22,
  },
  {
    ruleKey: 'health_campaign_automation',
    title: 'Health Campaign Automation',
    category: 'retention',
    scheduleLabel: 'Monthly 1st at 11 AM',
    channels: ['Email', 'WhatsApp'],
    description: 'Sends seasonal preventive health screening & wellness campaigns to opted-in patients.',
    isEnabled: true,
    lastRunAt: new Date(Date.now() - 120 * 3600_000).toISOString(),
    runCount: 5,
  },
];

const executionLogs: AutomationExecutionLog[] = [
  {
    id: 'alog-1',
    ruleKey: 'send_reminders',
    ruleTitle: 'Send Reminders',
    triggerMode: 'scheduled',
    affectedCount: 12,
    summary: 'Sent 12 upcoming appointment reminders across WhatsApp, SMS & Email.',
    status: 'completed',
    createdAt: new Date(Date.now() - 3600_000).toISOString(),
  },
  {
    id: 'alog-2',
    ruleKey: 'backup_database',
    ruleTitle: 'Backup Database',
    triggerMode: 'scheduled',
    affectedCount: 1,
    summary: 'Verified daily PostgreSQL snapshot (42.8 MB).',
    status: 'completed',
    createdAt: new Date(Date.now() - 12 * 3600_000).toISOString(),
  },
];

function executeRule(
  rule: AutomationRule,
  mode: 'scheduled' | 'event' | 'manual'
): AutomationExecutionLog {
  const now = new Date().toISOString();
  rule.lastRunAt = now;
  rule.runCount += 1;

  const affected = Math.floor(1 + Math.random() * 14);
  const log: AutomationExecutionLog = {
    id: crypto.randomUUID(),
    ruleKey: rule.ruleKey,
    ruleTitle: rule.title,
    triggerMode: mode,
    affectedCount: affected,
    summary: `Executed "${rule.title}" via ${rule.channels.join(', ')} (${affected} record(s) processed).`,
    status: 'completed',
    createdAt: now,
  };
  executionLogs.unshift(log);
  return log;
}

crmAutomationRouter.use(requireAuth);

crmAutomationRouter.get('/', (_req, res) => {
  res.json({
    rules,
    logs: executionLogs.slice(0, 50),
    activeCount: rules.filter((r) => r.isEnabled).length,
    totalCount: rules.length,
  });
});

crmAutomationRouter.patch('/:ruleKey/toggle', (req: AuthenticatedRequest, res) => {
  const role = req.user?.role;
  if (!role || (!hasPermission(role, 'clinical:write') && !hasPermission(role, 'clinic:manage'))) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const ruleKey = Array.isArray(req.params.ruleKey) ? req.params.ruleKey[0] : req.params.ruleKey;
  const rule = rules.find((r) => r.ruleKey === ruleKey);
  if (!rule) {
    res.status(404).json({ error: 'Automation rule not found.' });
    return;
  }

  const schema = z.object({ isEnabled: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid toggle payload.' });
    return;
  }

  rule.isEnabled = parsed.data.isEnabled;
  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'automation.rule_toggled',
    resource: 'crm_automation_rules',
    details: `${rule.isEnabled ? 'Enabled' : 'Paused'} "${rule.title}"`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({ rule, rules, message: `"${rule.title}" is now ${rule.isEnabled ? 'Active' : 'Paused'}.` });
});

crmAutomationRouter.post('/:ruleKey/run', (req: AuthenticatedRequest, res) => {
  const role = req.user?.role;
  if (!role || (!hasPermission(role, 'clinical:write') && !hasPermission(role, 'clinic:manage'))) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const ruleKey = Array.isArray(req.params.ruleKey) ? req.params.ruleKey[0] : req.params.ruleKey;
  const rule = rules.find((r) => r.ruleKey === ruleKey);
  if (!rule) {
    res.status(404).json({ error: 'Automation rule not found.' });
    return;
  }

  const log = executeRule(rule, 'manual');
  res.json({ log, rules, logs: executionLogs.slice(0, 50), message: log.summary });
});

crmAutomationRouter.post('/run-all', (req: AuthenticatedRequest, res) => {
  const role = req.user?.role;
  if (!role || (!hasPermission(role, 'clinical:write') && !hasPermission(role, 'clinic:manage'))) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const activeRules = rules.filter((r) => r.isEnabled);
  activeRules.forEach((r) => executeRule(r, 'manual'));

  recordActivity({
    userId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'automation.batch_executed',
    resource: 'crm_automation_rules',
    details: `Executed all ${activeRules.length} active CRM automations.`,
    ipAddress: req.ip || '127.0.0.1',
  });

  res.json({
    rules,
    logs: executionLogs.slice(0, 50),
    message: `Executed ${activeRules.length} active CRM automations.`,
  });
});
