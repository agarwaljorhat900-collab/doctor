import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CreditCard,
  FileText,
  Globe,
  Inbox,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Stethoscope,
  Ticket,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { NavSectionId } from '../types/clinic';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (section: NavSectionId) => void;
}

const COMMANDS: Array<{
  id: NavSectionId;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Practice Overview', hint: 'KPIs, queue & daily pulse', icon: LayoutDashboard },
  { id: 'doctor_portal', label: 'Doctor Portal', hint: 'Today Patients, Labs, Internal Notes & Follow-ups', icon: Stethoscope },
  { id: 'reception_desk', label: 'Receptionist Dashboard', hint: 'Front-desk operations & quick registration', icon: Users },
  { id: 'admin_console', label: 'Admin Dashboard', hint: 'Branches, Backups & System Health', icon: ShieldCheck },
  { id: 'doctor_profile', label: 'Doctor Profile & Media', hint: 'Credentials, Fees, Video & Hours', icon: Stethoscope },
  { id: 'patients', label: 'Patients & EHR Directory', hint: '360° patient profiles & timeline', icon: Users },
  { id: 'schedule', label: 'Appointments & Approvals', hint: 'Slots, Approvals & Reminders', icon: Calendar },
  { id: 'calendar', label: 'Calendar (Month / Week / Day)', hint: 'Drag & Drop, Leave & Holidays', icon: Calendar },
  { id: 'walkin_queue', label: 'Walk-In Queue & Tokens', hint: 'Token Generator & TV Display', icon: Ticket },
  { id: 'enquiries', label: 'Enquiry & Lead Management', hint: 'Website, WhatsApp, Social & Google Leads', icon: Inbox },
  { id: 'prescriptions', label: 'e-Prescriptions & PDF', hint: 'Medicine search, PDF, Print & WhatsApp', icon: FileText },
  { id: 'billing', label: 'Billing & GST Invoices', hint: 'UPI, Cash, Card, NetBanking & Refunds', icon: CreditCard },
  { id: 'reports', label: 'Doctor Reports & Exports', hint: 'Daily/Weekly/Monthly/Yearly PDF & Excel', icon: FileText },
  { id: 'automations', label: 'WhatsApp Automation', hint: '12 customizable templates', icon: MessageSquare },
  { id: 'sms', label: 'SMS Automation', hint: '7 automatic SMS workflows', icon: Smartphone },
  { id: 'email', label: 'Email Automation', hint: '7 branded email templates', icon: Mail },
  { id: 'crm_automation', label: 'Auto Workflows', hint: 'Reminders, Birthdays, Backups, Vaccines & Campaigns', icon: Zap },
  { id: 'india_abdm', label: 'India Stack (ABDM, ABHA, UPI QR & Sync)', hint: '+91, Multi-language & Mumbai Data Residency', icon: Globe },
  { id: 'future_labs', label: 'AI & Telehealth', hint: 'Video, Voice Notes, Lab/Pharmacy & AI Assistant', icon: Sparkles },
  { id: 'security', label: 'Security, Sessions & Roles', hint: '2FA, RBAC, Login History & Activity Logs', icon: ShieldCheck },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) setQuery('');
  }, [isOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      } else if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filtered = COMMANDS.filter(
    (c) =>
      c.label.toLowerCase().includes(query.toLowerCase()) ||
      c.hint.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-slate-900/25 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module, patient workflow, or setting..."
            className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No matching commands found.
            </div>
          ) : (
            filtered.map((cmd) => {
              const Icon = cmd.icon;
              return (
                <button
                  key={cmd.id}
                  onClick={() => {
                    onNavigate(cmd.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left hover:bg-slate-50 transition cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <span className="p-2 rounded-lg bg-slate-100/80 text-slate-600 group-hover:bg-white group-hover:shadow-xs transition">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-sm font-medium text-slate-900">{cmd.label}</div>
                      <div className="text-[11px] text-slate-500">{cmd.hint}</div>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono-code">↵</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
