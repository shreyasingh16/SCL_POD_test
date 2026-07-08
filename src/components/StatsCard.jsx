import { cn } from '@/lib/utils';

export default function StatsCard({ label, value, sub, icon: Icon, color = 'blue', className }) {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-700',
    green: 'bg-green-50 text-green-700',
    amber: 'bg-amber-50 text-amber-700',
    slate: 'bg-slate-100 text-slate-600',
    red: 'bg-red-50 text-red-600',
  };

  return (
    <div className={cn('bg-card rounded-lg border border-border p-5', className)}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
          <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
          {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
        </div>
        {Icon && (
          <div className={cn('p-2 rounded-md', colorMap[color])}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
    </div>
  );
}