import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  MessageCircle,
  Save,
  Send,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser } from '../types/clinic';

interface WhatsAppTemplate {
  eventKey: string;
  title: string;
  category: 'appointment' | 'clinical' | 'engagement' | 'billing';
  bodyTemplate: string;
  isEnabled: boolean;
  updatedAt: string;
}

interface WhatsAppDispatchLog {
  id: string;
  eventTitle: string;
  recipientName: string;
  recipientPhone: string;
  renderedMessage: string;
  status: string;
  provider: string;
  providerMessageId: string;
  createdAt: string;
}

interface WhatsAppAutomationViewProps {
  user: AuthUser;
  token: string;
}

const VARIABLE_CHIPS = [
  '{{patientName}}',
  '{{doctorName}}',
  '{{appointmentTime}}',
  '{{bookingId}}',
  '{{clinicAddress}}',
  '{{mapsLink}}',
  '{{instructions}}',
  '{{amount}}',
];

export const WhatsAppAutomationView: React.FC<WhatsAppAutomationViewProps> = ({
  user,
  token,
}) => {
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [logs, setLogs] = useState<WhatsAppDispatchLog[]>([]);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string>('appointment_confirmation');
  const [draftBody, setDraftBody] = useState('');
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
      const res = await apiFetch<{
        templates: WhatsAppTemplate[];
        logs: WhatsAppDispatchLog[];
        cloudApiConnected: boolean;
      }>('/whatsapp/templates', { token });
      setTemplates(res.templates);
      setLogs(res.logs);
      setCloudConnected(res.cloudApiConnected);

      const current =
        res.templates.find((t) => t.eventKey === selectedKey) ?? res.templates[0];
      if (current) {
        setSelectedKey(current.eventKey);
        setDraftBody(current.bodyTemplate);
        setDraftEnabled(current.isEnabled);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load WhatsApp templates.');
    }
  }, [token, selectedKey]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const activeTemplate = templates.find((t) => t.eventKey === selectedKey);

  const handleSelect = (tpl: WhatsAppTemplate) => {
    setSelectedKey(tpl.eventKey);
    setDraftBody(tpl.bodyTemplate);
    setDraftEnabled(tpl.isEnabled);
    setFeedback(null);
    setError(null);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTemplate || !canEdit) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ template: WhatsAppTemplate; message: string }>(
        `/whatsapp/templates/${activeTemplate.eventKey}`,
        {
          method: 'PUT',
          token,
          body: JSON.stringify({
            bodyTemplate: draftBody,
            isEnabled: draftEnabled,
          }),
        }
      );
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const handleTriggerTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTemplate) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/whatsapp/trigger', {
        method: 'POST',
        token,
        body: JSON.stringify({
          eventKey: activeTemplate.eventKey,
          recipientName: testName,
          recipientPhone: testPhone,
        }),
      });
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Trigger failed.');
    }
  };

  const livePreview = draftBody
    .replace(/\{\{patientName\}\}/g, testName || 'Ananya Sharma')
    .replace(/\{\{doctorName\}\}/g, 'Dr. Arjun Mehta, MD')
    .replace(/\{\{appointmentTime\}\}/g, 'Tomorrow at 10:00 AM')
    .replace(/\{\{bookingId\}\}/g, 'APT-482101')
    .replace(/\{\{clinicAddress\}\}/g, '42, 100 Feet Rd, Indiranagar')
    .replace(/\{\{mapsLink\}\}/g, 'https://maps.google.com/?q=Indiranagar')
    .replace(/\{\{instructions\}\}/g, 'Arrive 10 min early')
    .replace(/\{\{amount\}\}/g, 'INR 800');

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium mb-1">
            <MessageCircle className="h-3.5 w-3.5" /> Phase 8 · WhatsApp Cloud API
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            WhatsApp Automation &amp; Custom Templates
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Customize all 12 automated patient notifications and preview live WhatsApp messages.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border ${
            cloudConnected
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
          <span>{cloudConnected ? 'WhatsApp Cloud API Live' : 'Cloud API Sandbox Ready'}</span>
        </span>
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

      {/* Split Layout: 12 Triggers + Template Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 12 Automation Triggers */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden shadow-2xs">
          <div className="px-4 py-3 bg-slate-50 text-xs font-semibold text-slate-700">
            12 Automated Workflows
          </div>
          {templates.map((tpl) => {
            const active = tpl.eventKey === selectedKey;
            return (
              <button
                key={tpl.eventKey}
                type="button"
                onClick={() => handleSelect(tpl)}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition cursor-pointer ${
                  active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{tpl.title}</div>
                  <div
                    className={`text-[10px] capitalize ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {tpl.category}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                    tpl.isEnabled
                      ? active
                        ? 'bg-emerald-500 text-white'
                        : 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {tpl.isEnabled ? 'Active' : 'Paused'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Editor, Live Preview & Test Trigger */}
        <div className="lg:col-span-8 space-y-5">
          {activeTemplate && (
            <form
              onSubmit={handleSaveTemplate}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-2xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {activeTemplate.title}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Customize message copy and toggle automatic dispatch.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draftEnabled}
                    onChange={(e) => setDraftEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>Auto-Send Enabled</span>
                </label>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-medium text-slate-500">
                  Click a variable to insert into template:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {VARIABLE_CHIPS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setDraftBody((prev) => `${prev} ${v}`)}
                      className="font-mono-code text-[10px] px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={4}
                disabled={!canEdit}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs leading-relaxed focus:bg-white focus:outline-none"
              />

              {/* WhatsApp Bubble Preview */}
              <div className="rounded-xl bg-[#EFEAE2] p-4 border border-slate-200/70">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Live WhatsApp Preview
                </div>
                <div className="bg-white rounded-xl rounded-tl-none p-3 text-xs text-slate-800 shadow-2xs max-w-lg leading-relaxed">
                  {livePreview}
                </div>
              </div>

              {canEdit && (
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Template</span>
                </button>
              )}
            </form>
          )}

          {/* Trigger Test / Send Now */}
          <form
            onSubmit={handleTriggerTest}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs"
          >
            <div className="text-sm font-semibold text-slate-900">
              Send / Test &ldquo;{activeTemplate?.title}&rdquo; Now
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                placeholder="Patient Name"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="tel"
                required
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="WhatsApp Number"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send WhatsApp</span>
              </button>
            </div>
          </form>

          {/* Delivery Logs */}
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
            <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-semibold text-slate-900">
              WhatsApp Delivery Logs ({logs.length})
            </div>
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {logs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No WhatsApp messages dispatched yet. Send a test above to verify.
                </div>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="p-4 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {l.eventTitle} → {l.recipientName} ({l.recipientPhone})
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-medium">
                        {l.status} · {l.provider}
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
