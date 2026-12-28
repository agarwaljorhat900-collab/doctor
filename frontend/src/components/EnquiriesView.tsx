import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Globe, Inbox, Plus } from 'lucide-react';
import { apiFetch } from '../lib/api';

type LeadSource =
  | 'website'
  | 'whatsapp'
  | 'phone'
  | 'walk_in'
  | 'facebook'
  | 'instagram'
  | 'google';

type LeadStatus = 'new' | 'interested' | 'follow_up' | 'converted' | 'lost';

interface EnquiryRecord {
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
  createdAt: string;
}

interface EnquiriesViewProps {
  token: string;
}

const SOURCE_LABELS: Record<LeadSource, string> = {
  website: 'Website',
  whatsapp: 'WhatsApp',
  phone: 'Phone',
  walk_in: 'Walk-in',
  facebook: 'Facebook',
  instagram: 'Instagram',
  google: 'Google',
};

const STATUS_BADGES: Record<LeadStatus, string> = {
  new: 'bg-sky-50 text-sky-700 border-sky-200',
  interested: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  follow_up: 'bg-amber-50 text-amber-800 border-amber-200',
  converted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  lost: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const EnquiriesView: React.FC<EnquiriesViewProps> = ({ token }) => {
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // New enquiry form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [leadSource, setLeadSource] = useState<LeadSource>('whatsapp');
  const [leadStatus, setLeadStatus] = useState<LeadStatus>('new');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch<{
        enquiries: EnquiryRecord[];
        summary: Record<string, number>;
      }>(`/enquiries?source=${sourceFilter}&status=${statusFilter}`, { token });
      setEnquiries(res.enquiries);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load enquiries.');
    }
  }, [token, sourceFilter, statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/enquiries', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name,
          phone,
          subject,
          message,
          leadSource,
          leadStatus,
        }),
      });
      setFeedback(res.message);
      setName('');
      setPhone('');
      setSubject('');
      setMessage('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create enquiry.');
    }
  };

  const handleStatusChange = async (id: string, nextStatus: LeadStatus) => {
    const res = await apiFetch<{ message: string }>(`/enquiries/${id}/status`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ leadStatus: nextStatus }),
    });
    setFeedback(res.message);
    await loadAll();
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-medium mb-1">
          <Inbox className="h-3.5 w-3.5" /> Phase 18 · Multi-Channel Lead CRM (Staff &amp; Doctor Only)
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Enquiry &amp; Lead Management
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Track Website, WhatsApp, Phone, Walk-in, Facebook, Instagram &amp; Google enquiries through conversion.
        </p>
      </div>

      {/* Funnel Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        {[
          { key: 'total', label: 'Total Leads' },
          { key: 'new', label: 'New' },
          { key: 'interested', label: 'Interested' },
          { key: 'follow_up', label: 'Follow-up' },
          { key: 'converted', label: 'Converted' },
          { key: 'lost', label: 'Lost' },
        ].map((item) => (
          <div key={item.key} className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-2xs">
            <div className="text-[11px] text-slate-500">{item.label}</div>
            <div className="text-xl font-semibold text-slate-900 mt-0.5">
              {summary[item.key] ?? 0}
            </div>
          </div>
        ))}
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
        {/* Log New Enquiry */}
        <form
          onSubmit={handleCreate}
          className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs"
        >
          <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Plus className="h-4 w-4 text-emerald-600" /> Log New Enquiry
          </div>

          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Prospect Name *"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone / WhatsApp *"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={leadSource}
              onChange={(e) => setLeadSource(e.target.value as LeadSource)}
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
            >
              {(Object.keys(SOURCE_LABELS) as LeadSource[]).map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABELS[s]}
                </option>
              ))}
            </select>
            <select
              value={leadStatus}
              onChange={(e) => setLeadStatus(e.target.value as LeadStatus)}
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="new">New</option>
              <option value="interested">Interested</option>
              <option value="follow_up">Follow-up</option>
              <option value="converted">Converted</option>
              <option value="lost">Lost</option>
            </select>
          </div>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Enquiry Topic / Service *"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <textarea
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Notes / Requirements"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
          >
            Save Enquiry Lead
          </button>
        </form>

        {/* Enquiry List & Filters */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              >
                <option value="all">All Lead Sources</option>
                {(Object.keys(SOURCE_LABELS) as LeadSource[]).map((s) => (
                  <option key={s} value={s}>
                    {SOURCE_LABELS[s]}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="new">New</option>
                <option value="interested">Interested</option>
                <option value="follow_up">Follow-up</option>
                <option value="converted">Converted</option>
                <option value="lost">Lost</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {enquiries.map((enq) => (
              <div
                key={enq.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {enq.leadCode}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">{enq.name}</span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      <Globe className="h-3 w-3" /> {SOURCE_LABELS[enq.leadSource]}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${
                        STATUS_BADGES[enq.leadStatus]
                      }`}
                    >
                      {enq.leadStatus.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-800">{enq.subject}</div>
                  <div className="text-xs text-slate-500">
                    {enq.phone} {enq.message ? `· ${enq.message}` : ''}
                  </div>
                </div>

                <select
                  value={enq.leadStatus}
                  onChange={(e) => handleStatusChange(enq.id, e.target.value as LeadStatus)}
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs bg-slate-50 shrink-0 cursor-pointer"
                >
                  <option value="new">New</option>
                  <option value="interested">Interested</option>
                  <option value="follow_up">Follow-up</option>
                  <option value="converted">Converted</option>
                  <option value="lost">Lost</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
