import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser } from '../types/clinic';

type RecycleEntityType = 'patient' | 'appointment' | 'walkin' | 'invoice';

interface RecycleBinItem {
  id: string;
  entityType: RecycleEntityType;
  entityId: string;
  displayName: string;
  summary: string;
  deletedBy: string;
  deletedByRole: string;
  deletedAt: string;
}

interface RecycleBinViewProps {
  user: AuthUser;
  token: string;
}

const TYPE_LABELS: Record<RecycleEntityType, string> = {
  patient: 'Patient',
  appointment: 'Appointment',
  walkin: 'Walk-In Queue',
  invoice: 'Invoice / Bill',
};

export const RecycleBinView: React.FC<RecycleBinViewProps> = ({ user, token }) => {
  const [items, setItems] = useState<RecycleBinItem[]>([]);
  const [filter, setFilter] = useState<'all' | RecycleEntityType>('all');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: RecycleBinItem[] }>('/recycle-bin', { token });
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Recycle Bin.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  if (user.role !== 'doctor' && user.role !== 'admin') {
    return (
      <div className="p-8 bg-white rounded-2xl border border-slate-200 text-sm text-slate-600">
        Only a doctor or admin can access the Recycle Bin.
      </div>
    );
  }

  const handleRestore = async (item: RecycleBinItem) => {
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ items: RecycleBinItem[]; message: string }>(
        `/recycle-bin/${item.id}/restore`,
        { method: 'POST', token }
      );
      setItems(res.items);
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore item.');
    }
  };

  const handlePurge = async (item: RecycleBinItem) => {
    if (!window.confirm(`Permanently delete "${item.displayName}"? This cannot be undone.`)) {
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ items: RecycleBinItem[]; message: string }>(
        `/recycle-bin/${item.id}`,
        { method: 'DELETE', token }
      );
      setItems(res.items);
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not permanently delete item.');
    }
  };

  const visibleItems =
    filter === 'all' ? items : items.filter((i) => i.entityType === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Recycle Bin</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Deleted patients, bills, queue entries, and appointments. Restore any item or purge permanently.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'patient', 'invoice', 'appointment', 'walkin'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                filter === t
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t === 'all' ? `All (${items.length})` : TYPE_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs divide-y divide-slate-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading Recycle Bin…</div>
        ) : visibleItems.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            Recycle Bin is empty for this category.
          </div>
        ) : (
          visibleItems.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {TYPE_LABELS[item.entityType]}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {item.displayName}
                  </span>
                </div>
                {item.summary && (
                  <div className="text-xs text-slate-600">{item.summary}</div>
                )}
                <div className="text-[11px] text-slate-400">
                  Deleted by <strong className="text-slate-600">{item.deletedBy}</strong> ({item.deletedByRole}) ·{' '}
                  {new Date(item.deletedAt).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}{' '}
                  IST
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleRestore(item)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restore
                </button>
                <button
                  type="button"
                  onClick={() => handlePurge(item)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-medium cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Forever
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
