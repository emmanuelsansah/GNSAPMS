import React from 'react';
import { LucideIcon } from 'lucide-react';

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: 'default' | 'green' | 'gold' | 'red';
  onClick?: () => void;
}> = ({ label, value, sublabel, tone = 'default', onClick }) => {
  const valueTone =
    tone === 'green'
      ? 'text-[#006b3f]'
      : tone === 'gold'
        ? 'text-[#9a6b00]'
        : tone === 'red'
          ? 'text-[#ce1126]'
          : 'text-[#0b1e3d]';

  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      onClick={onClick}
      className={`text-left w-full bg-white border border-slate-200 px-5 py-4 transition-colors ${
        onClick ? 'hover:border-[#0b1e3d]/40 cursor-pointer' : ''
      }`}
    >
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`text-2xl font-bold tracking-tight mt-1 tabular-nums font-mono ${valueTone}`}>
        {value}
      </p>
      {sublabel && <p className="text-xs text-slate-500 mt-1">{sublabel}</p>}
    </Wrapper>
  );
};

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200 mb-6">
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-[#0b1e3d]">{title}</h1>
      {subtitle && <p className="text-sm text-slate-600 mt-1">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const EmptyState: React.FC<{
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon: Icon, title, description, action }) => (
  <div className="bg-white border border-slate-200 px-6 py-12 text-center">
    <div className="w-11 h-11 mx-auto flex items-center justify-center bg-slate-100 text-[#0b1e3d] mb-3">
      <Icon className="w-5 h-5" />
    </div>
    <h3 className="text-base font-semibold text-[#0b1e3d]">{title}</h3>
    <p className="text-sm text-slate-600 max-w-md mx-auto mt-1">{description}</p>
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </div>
);

export const StatusText: React.FC<{ status: string }> = ({ status }) => {
  const s = status.toLowerCase();
  let color = 'text-slate-600';
  if (['approved', 'published', 'active', 'present', 'promote', 'locked'].includes(s)) {
    color = 'text-[#006b3f] font-medium';
  } else if (['pending', 'under review', 'under_review', 'submitted', 'draft', 'late', 'repeat'].includes(s)) {
    color = 'text-[#9a6b00] font-medium';
  } else if (['rejected', 'suspended', 'absent', 'revoked', 'withdrawn', 'inactive'].includes(s)) {
    color = 'text-[#ce1126] font-medium';
  }
  const label = status.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
  return <span className={`text-xs whitespace-nowrap ${color}`}>{label}</span>;
};

export const ToastBanner: React.FC<{
  message: string;
  type: 'success' | 'error' | 'info';
  onDismiss: () => void;
}> = ({ message, type, onDismiss }) => {
  const style =
    type === 'success'
      ? 'bg-emerald-50 border-emerald-200 text-[#005230]'
      : type === 'error'
        ? 'bg-red-50 border-red-200 text-[#9b0d1e]'
        : 'bg-slate-100 border-slate-300 text-[#0b1e3d]';
  return (
    <div className={`flex items-center justify-between gap-4 border px-4 py-2.5 text-sm mb-4 ${style}`}>
      <span>{message}</span>
      <button onClick={onDismiss} className="text-xs font-semibold underline shrink-0">
        Dismiss
      </button>
    </div>
  );
};

export const LoadingRows: React.FC<{ count?: number }> = ({ count = 5 }) => (
  <div className="bg-white border border-slate-200 divide-y divide-slate-100">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="px-4 py-3.5 flex items-center gap-4 animate-pulse">
        <div className="h-3.5 bg-slate-200 w-24" />
        <div className="h-3.5 bg-slate-200 flex-1 max-w-xs" />
        <div className="h-3.5 bg-slate-100 w-20 ml-auto" />
      </div>
    ))}
  </div>
);
