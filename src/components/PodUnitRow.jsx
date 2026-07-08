import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import StatusBadge from '@/components/StatusBadge';
import { cn } from '@/lib/utils';

const STATUSES = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_production', label: 'In Production' },
  { value: 'quality_check', label: 'Quality Check' },
  { value: 'completed', label: 'Completed' },
  { value: 'on_hold', label: 'On Hold' },
];

export default function PodUnitRow({ pod, onStatusChange }) {
  const [open, setOpen] = useState(false);
  const [updating, setUpdating] = useState(false);

  const handleStatus = async (newStatus) => {
    if (newStatus === pod.status) { setOpen(false); return; }
    setUpdating(true);
    await onStatusChange(pod.id, newStatus);
    setOpen(false);
    setUpdating(false);
  };

  return (
    <div className="flex items-center justify-between px-5 py-3">
      <div className="flex items-center gap-3">
        <div className="text-xs font-mono font-medium text-foreground bg-muted px-2 py-1 rounded">{pod.unit_id}</div>
        {pod.assigned_team && (
          <span className="text-xs text-muted-foreground hidden md:inline">{pod.assigned_team}</span>
        )}
        {pod.notes && <span className="text-xs text-muted-foreground italic hidden lg:inline">{pod.notes}</span>}
      </div>
      <div className="flex items-center gap-2">
        {pod.status_updated_date && (
          <span className="text-xs text-muted-foreground hidden lg:inline">
            Updated {new Date(pod.status_updated_date).toLocaleDateString()}
          </span>
        )}
        <div className="relative">
          <button
            onClick={() => setOpen(!open)}
            disabled={updating}
            className="flex items-center gap-1.5 focus:outline-none"
          >
            <StatusBadge status={pod.status} />
            <ChevronDown className={cn('w-3 h-3 text-muted-foreground transition-transform', open && 'rotate-180')} />
          </button>
          {open && (
            <div className="absolute right-0 top-full mt-1 z-10 bg-card border border-border rounded-lg shadow-lg py-1 min-w-[160px]">
              {STATUSES.map(s => (
                <button
                  key={s.value}
                  onClick={() => handleStatus(s.value)}
                  className={cn(
                    'w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors',
                    s.value === pod.status && 'font-semibold text-primary'
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}