import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Save, Send, Smartphone } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser } from '../types/clinic';

interface SmsTemplate {
  eventKey: string;
  title: string;
  dltTemplateId: string;
  bodyTemplate: string;
  isEnabled: boolean;
}

interface SmsLog {
  id: string;
  eventTitle: string;
  recipientName: string;
  recipientPhone: string;
  renderedMessage: string;
  segments: number;
  status: string;
  provider: string;
  createdAt: string;
}

interface SmsAutomationViewProps {
  user: AuthUser;
  token: string;
}

export const SmsAutomationView: React.FC<SmsAutomationViewProps> = ({ user, token }) => {
  const [templates, setTemplates] = useState<SmsTemplate[]>([]);
  const [logs, setLogs] = useState<SmsLog[]>([]);
  const [selectedKey, setSelectedKey] = useState('appointment_reminder');
  const [draftBody, setDraftBody] = useState('');
  const [draftDlt, setDraftDlt] = useState('');
  const [draftEnabled, setDraftEnabled] = useState(true);
  const [testName, setTestName] = useState('Demo Patient');
  const [testPhone, setTestPhone] = useState('+91 7002916522');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canEdit =
    user.permissions.includes('clinical:write') ||
    user.permissions.includes('clinic:manage');

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch<{ templates: SmsTemplate[]; logs: SmsLog[] }>(
        '/sms/templates',
        { token }
      );
      setTemplates(res.templates);
      setLogs(res.logs);
      const cur = res.templates.find((t) => t.eventKey === selectedKey) ?? res.templates[0];
      if (cur) {
        setSelectedKey(cur.eventKey);
        setDraftBody(cur.bodyTemplate);
        setDraftDlt(cur.dltTemplateId);
        setDraftEnabled(cur.isEnabled);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load SMS templates.');
    }
  }, [token, selectedKey]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const active = templates.find((t) => t.eventKey === selectedKey);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !canEdit) return;
    setError(null);
    setFeedback(null);
    const res = await apiFetch<{ message: string }>(`/sms/templates/${active.eventKey}`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        bodyTemplate: draftBody,
        dltTemplateId: draftDlt,
        isEnabled: draftEnabled,
      }),
    });
    setFeedback(res.message);
    await loadAll();
  };

  const handleTrigger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    setError(null);
    setFeedback(null);
    const res = await apiFetch<{ message: string }>('/sms/trigger', {
      method: 'POST',
      token,
      body: JSON.stringify({
        eventKey: active.eventKey,
        recipientName: testName,
        recipientPhone: testPhone,
      }),
    });
    setFeedback(res.message);
    await loadAll();
  };

  const segments = Math.max(1, Math.ceil(draftBody.length / 160));

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[11px] font-medium mb-1">
          <Smartphone className="h-3.5 w-3.5" /> Phase 9 · Automatic SMS Gateway
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          SMS Automation &amp; DLT Templates
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure all 7 automatic SMS workflows with character-segment tracking.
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
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden shadow-2xs">
          <div className="px-4 py-3 bg-slate-50 text-xs font-semibold text-slate-700">
            7 Automatic SMS Triggers
          </div>
          {templates.map((tpl) => (
            <button
              key={tpl.eventKey}
              type="button"
              onClick={() => {
                setSelectedKey(tpl.eventKey);
                setDraftBody(tpl.bodyTemplate);
                setDraftDlt(tpl.dltTemplateId);
                setDraftEnabled(tpl.isEnabled);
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

        <div className="lg:col-span-8 space-y-5">
          {active && (
            <form
              onSubmit={handleSave}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{active.title}</h2>
                  <div className="text-[11px] font-mono-code text-slate-500">
                    {draftBody.length} chars · {segments} SMS segment(s)
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draftEnabled}
                    onChange={(e) => setDraftEnabled(e.target.checked)}
                  />
                  <span>Enabled</span>
                </label>
              </div>

              <input
                type="text"
                disabled={!canEdit}
                value={draftDlt}
                onChange={(e) => setDraftDlt(e.target.value)}
                placeholder="DLT Template ID"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-mono-code"
              />

              <textarea
                rows={3}
                disabled={!canEdit}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs"
              />

              {canEdit && (
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" /> Save SMS Template
                </button>
              )}
            </form>
          )}

          <form
            onSubmit={handleTrigger}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs"
          >
            <div className="text-sm font-semibold text-slate-900">Send Test SMS</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="tel"
                required
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" /> Send SMS
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
            <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-semibold text-slate-900">
              SMS Delivery Logs ({logs.length})
            </div>
            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {logs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No SMS dispatched yet. Send a test above to verify.
                </div>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="p-4 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">
                        {l.eventTitle} → {l.recipientPhone}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[10px] font-medium">
                        {l.status} · {l.segments} seg
                      </span>
                    </div>
                    <p className="text-slate-600">{l.renderedMessage}</p>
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
