import React, { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, Mail, Save, Send } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser } from '../types/clinic';

interface EmailTemplate {
  eventKey: string;
  title: string;
  subject: string;
  heading: string;
  bodyTemplate: string;
  ctaLabel: string;
  isEnabled: boolean;
}

interface EmailLog {
  id: string;
  eventTitle: string;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  status: string;
  provider: string;
  createdAt: string;
}

interface EmailAutomationViewProps {
  user: AuthUser;
  token: string;
}

export const EmailAutomationView: React.FC<EmailAutomationViewProps> = ({ user, token }) => {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [logs, setLogs] = useState<EmailLog[]>([]);
  const [selectedKey, setSelectedKey] = useState('appointment');
  const [draft, setDraft] = useState<EmailTemplate | null>(null);
  const [testName, setTestName] = useState('Demo Patient');
  const [testEmail, setTestEmail] = useState('agarwaljorhat.900@gmail.com');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canEdit =
    user.permissions.includes('clinical:write') ||
    user.permissions.includes('clinic:manage');

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch<{ templates: EmailTemplate[]; logs: EmailLog[] }>(
        '/email/templates',
        { token }
      );
      setTemplates(res.templates);
      setLogs(res.logs);
      const cur = res.templates.find((t) => t.eventKey === selectedKey) ?? res.templates[0];
      if (cur) {
        setSelectedKey(cur.eventKey);
        setDraft({ ...cur });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load email templates.');
    }
  }, [token, selectedKey]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !canEdit) return;
    setError(null);
    setFeedback(null);
    const res = await apiFetch<{ message: string }>(`/email/templates/${draft.eventKey}`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        subject: draft.subject,
        heading: draft.heading,
        bodyTemplate: draft.bodyTemplate,
        ctaLabel: draft.ctaLabel,
        isEnabled: draft.isEnabled,
      }),
    });
    setFeedback(res.message);
    await loadAll();
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setError(null);
    setFeedback(null);
    const res = await apiFetch<{ message: string }>('/email/trigger', {
      method: 'POST',
      token,
      body: JSON.stringify({
        eventKey: draft.eventKey,
        recipientName: testName,
        recipientEmail: testEmail,
      }),
    });
    setFeedback(res.message);
    await loadAll();
  };

  const renderPreview = (text: string) =>
    text
      .replace(/\{\{patientName\}\}/g, testName || 'Ananya Sharma')
      .replace(/\{\{doctorName\}\}/g, 'Dr. Arjun Mehta, MD')
      .replace(/\{\{appointmentTime\}\}/g, 'Tomorrow at 10:00 AM')
      .replace(/\{\{bookingId\}\}/g, 'APT-482101')
      .replace(/\{\{clinicAddress\}\}/g, '42, 100 Feet Rd, Indiranagar, Bengaluru')
      .replace(/\{\{amount\}\}/g, 'INR 800');

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-50 text-violet-700 text-[11px] font-medium mb-1">
          <Mail className="h-3.5 w-3.5" /> Phase 10 · Branded Email Automation
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Email Templates &amp; Campaigns
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Design &amp; preview branded emails for Appointments, Invoices, Prescriptions, Labs, and Campaigns.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 7 Email Templates */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden shadow-2xs">
          <div className="px-4 py-3 bg-slate-50 text-xs font-semibold text-slate-700">
            7 Branded Email Workflows
          </div>
          {templates.map((tpl) => (
            <button
              key={tpl.eventKey}
              type="button"
              onClick={() => {
                setSelectedKey(tpl.eventKey);
                setDraft({ ...tpl });
              }}
              className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 cursor-pointer ${
                tpl.eventKey === selectedKey ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'
              }`}
            >
              <span className="text-xs font-semibold truncate">{tpl.title}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full ${
                  tpl.isEnabled
                    ? tpl.eventKey === selectedKey
                      ? 'bg-emerald-500 text-white'
                      : 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {tpl.isEnabled ? 'Active' : 'Paused'}
              </span>
            </button>
          ))}
        </div>

        {/* Right: Editor + Branded Preview */}
        <div className="lg:col-span-8 space-y-5">
          {draft && (
            <>
              <form
                onSubmit={handleSave}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3.5 shadow-2xs"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-base font-semibold text-slate-900">{draft.title} Email</h2>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={draft.isEnabled}
                      onChange={(e) => setDraft({ ...draft, isEnabled: e.target.checked })}
                    />
                    <span>Enabled</span>
                  </label>
                </div>

                <input
                  type="text"
                  disabled={!canEdit}
                  value={draft.subject}
                  onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                  placeholder="Email Subject"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={draft.heading}
                    onChange={(e) => setDraft({ ...draft, heading: e.target.value })}
                    placeholder="Email Heading"
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={draft.ctaLabel}
                    onChange={(e) => setDraft({ ...draft, ctaLabel: e.target.value })}
                    placeholder="CTA Button Label"
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>

                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={draft.bodyTemplate}
                  onChange={(e) => setDraft({ ...draft, bodyTemplate: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />

                {canEdit && (
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" /> Save Email Template
                  </button>
                )}
              </form>

              {/* Branded Apple + Stripe Email Preview */}
              <div className="bg-slate-100 rounded-2xl p-5 border border-slate-200/80">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Subject: {renderPreview(draft.subject)}
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-6 max-w-lg mx-auto space-y-4 shadow-sm">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <div className="h-7 w-7 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                      <Activity className="h-4 w-4" />
                    </div>
                    <span className="font-display font-semibold text-xs text-slate-900">
                      Aurelia Health &amp; Medical Centre
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    {renderPreview(draft.heading)}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {renderPreview(draft.bodyTemplate)}
                  </p>
                  <div className="pt-1">
                    <span className="inline-block px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium">
                      {draft.ctaLabel}
                    </span>
                  </div>
                  <div className="pt-3 border-t border-slate-100 text-[10px] text-slate-400">
                    42, 100 Feet Road, Indiranagar, Bengaluru · 24/7 Helpline: +91 98450 11223
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Send Test Email */}
          <form
            onSubmit={handleSendTest}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs"
          >
            <div className="text-sm font-semibold text-slate-900">Send Test Email</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="email"
                required
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" /> Send Email
              </button>
            </div>
          </form>

          {/* Logs */}
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
            <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-semibold text-slate-900">
              Email Delivery Logs ({logs.length})
            </div>
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {logs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No emails dispatched yet. Send a test above to verify.
                </div>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="p-4 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{l.subject}</div>
                      <div className="text-[11px] text-slate-500">
                        To: {l.recipientName} ({l.recipientEmail})
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 text-[10px] font-medium shrink-0">
                      {l.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
