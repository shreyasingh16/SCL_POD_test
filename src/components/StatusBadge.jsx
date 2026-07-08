import { cn } from '@/lib/utils';

const STATUS_CONFIG = {
  not_started: { label: 'Not Started', className: 'bg-slate-100 text-slate-600 border-slate-200' },
  in_production: { label: 'In Production', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  quality_check: { label: 'Quality Check', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  completed: { label: 'Completed', className: 'bg-green-50 text-green-700 border-green-200' },
  on_hold: { label: 'On Hold', className: 'bg-red-50 text-red-600 border-red-200' },
  active: { label: 'Active', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  in_progress: { label: 'In Progress', className: 'bg-blue-50 text-blue-700 border-blue-200' },
};

export default function StatusBadge({ status, size = 'sm' }) {
  const config = STATUS_CONFIG[status] || { label: status, className: 'bg-slate-100 text-slate-600 border-slate-200' };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded border font-medium',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm',
        config.className
      )}
    >
      {config.label}
    </span>
  );
}