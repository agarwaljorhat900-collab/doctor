import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Play, Sparkles, Zap } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser } from '../types/clinic';

interface AutomationRule {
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

interface AutomationLog {
  id: string;
  ruleTitle: string;
  triggerMode: string;
  affectedCount: number;
  summary: string;
  createdAt: string;
}

interface CrmAutomationViewProps {
  user: AuthUser;
  token: string;
}

export const CrmAutomationView: React.FC<CrmAutomationViewProps> = ({ user, token }) => {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [logs, setLogs] = useState<AutomationLog[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canManage =
    user.permissions.includes('clinical:write') ||
    user.permissions.includes('clinic:manage');

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch<{ rules: AutomationRule[]; logs: AutomationLog[] }>(
        '/crm-automation',
        { token }
      );
      setRules(res.rules);
      setLogs(res.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CRM automations.');
    }
  }, [token]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleToggle = async (rule: AutomationRule) => {
    setError(null);
    const res = await apiFetch<{ rules: AutomationRule[]; message: string }>(
      `/crm-automation/${rule.ruleKey}/toggle`,
      {
        method: 'PATCH',
        token,
        body: JSON.stringify({ isEnabled: !rule.isEnabled }),
      }
    );
    setRules(res.rules);
    setFeedback(res.message);
  };

  const handleRunRule = async (ruleKey: string) => {
    setError(null);
    const res = await apiFetch<{
      rules: AutomationRule[];
      logs: AutomationLog[];
      message: string;
    }>(`/crm-automation/${ruleKey}/run`, {
      method: 'POST',
      token,
    });
    setRules(res.rules);
    setLogs(res.logs);
    setFeedback(res.message);
  };

  const handleRunAll = async () => {
    setError(null);
    const res = await apiFetch<{
      rules: AutomationRule[];
      logs: AutomationLog[];
      message: string;
    }>('/crm-automation/run-all', {
      method: 'POST',
      token,
    });
    setRules(res.rules);
    setLogs(res.logs);
    setFeedback(res.message);
  };

  const filteredRules =
    categoryFilter === 'all' ? rules : rules.filter((r) => r.category === categoryFilter);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium mb-1">
            <Zap className="h-3.5 w-3.5" /> Phase 20 · Autonomous CRM Engine
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            CRM Automation Workflows ({rules.filter((r) => r.isEnabled).length}/{rules.length} Active)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Reminders, birthday wishes, auto-invoices, auto-Rx, database backups, reviews, vaccines &amp; campaigns.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={handleRunAll}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer shadow-xs"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Run All Active Automations
          </button>
        )}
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

      {/* Category Filter */}
      <div className="flex flex-wrap gap-1.5">
        {['all', 'notifications', 'clinical', 'billing', 'retention', 'system'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium capitalize cursor-pointer ${
              categoryFilter === cat
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Rules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredRules.map((rule) => (
          <div
            key={rule.ruleKey}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between space-y-4 shadow-2xs"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {rule.category}
                </span>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleToggle(rule)}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                      rule.isEnabled
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}
                  >
                    {rule.isEnabled ? 'Active' : 'Paused'}
                  </button>
                )}
              </div>

              <h3 className="text-sm font-semibold text-slate-900">{rule.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{rule.description}</p>

              <div className="flex flex-wrap gap-1 pt-1">
                {rule.channels.map((ch) => (
                  <span
                    key={ch}
                    className="text-[10px] font-medium px-2 py-0.5 rounded bg-emerald-50/70 text-emerald-800"
                  >
                    {ch}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500 flex items-center gap-1">
                <Clock className="h-3 w-3" /> {rule.scheduleLabel} · {rule.runCount} runs
              </span>
              {canManage && (
                <button
                  type="button"
                  onClick={() => handleRunRule(rule.ruleKey)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white font-medium cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" /> Run Now
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Execution Logs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-semibold text-slate-900">
          Recent Automation Execution Logs ({logs.length})
        </div>
        <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
          {logs.map((l) => (
            <div key={l.id} className="p-4 flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{l.ruleTitle}</div>
                <div className="text-slate-600">{l.summary}</div>
              </div>
              <span className="font-mono-code text-[10px] text-slate-400 shrink-0">
                {new Date(l.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
