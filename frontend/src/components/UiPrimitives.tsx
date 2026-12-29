import React from 'react';

export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-7 animate-pulse" aria-label="Loading dashboard">
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="space-y-2">
        <div className="h-3.5 w-32 rounded-full bg-slate-200" />
        <div className="h-7 w-64 rounded-lg bg-slate-200" />
      </div>
      <div className="flex gap-2.5">
        <div className="h-9 w-36 rounded-xl bg-slate-200" />
        <div className="h-9 w-36 rounded-xl bg-blue-100" />
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-28 rounded bg-slate-200" />
            <div className="h-9 w-9 rounded-xl bg-blue-50" />
          </div>
          <div className="h-7 w-20 rounded-lg bg-slate-200" />
          <div className="h-3 w-32 rounded bg-slate-100" />
        </div>
      ))}
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
        <div className="h-4 w-40 rounded bg-slate-200" />
        {[0, 1, 2].map((r) => (
          <div key={r} className="h-14 rounded-xl bg-slate-100" />
        ))}
      </div>
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
        <div className="h-4 w-36 rounded bg-slate-200" />
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((c) => (
            <div key={c} className="h-16 rounded-xl bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  </div>
);

interface EmptyStateCardProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyStateCard: React.FC<EmptyStateCardProps> = ({
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="flex flex-col items-center justify-center text-center py-10 px-6">
    <svg
      className="h-20 w-20 text-blue-500 mb-4"
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="12" y="18" width="72" height="60" rx="14" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2" />
      <rect x="24" y="34" width="48" height="8" rx="4" fill="#DBEAFE" />
      <rect x="24" y="48" width="32" height="8" rx="4" fill="#DBEAFE" />
      <circle cx="72" cy="64" r="14" fill="#2563EB" />
      <path d="M67 64H77M72 59V69" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
    <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
    <p className="text-xs text-slate-500 max-w-xs mt-1 leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition cursor-pointer shadow-xs"
      >
        {actionLabel}
      </button>
    )}
  </div>
);
