import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function getSundaysInYear(year) {
  const sundays = [];
  const d = new Date(year, 0, 1);
  // move to first Sunday
  while (d.getDay() !== 0) d.setDate(d.getDate() + 1);
  while (d.getFullYear() === year) {
    const str = `${year}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    sundays.push({ date: str, label: `${d.getDate()} ${MONTHS[d.getMonth()]}`, month: d.getMonth() });
    d.setDate(d.getDate() + 7);
  }
  return sundays;
}

export default function SundayPicker({ year, selectedSundays = [], onChange, minDate, disabled }) {
  const [open, setOpen] = useState(false);
  const allSundays = getSundaysInYear(year).filter(s => !minDate || s.date >= minDate);
  const selectedSet = new Set(selectedSundays);

  const toggle = (dateStr) => {
    const next = new Set(selectedSet);
    if (next.has(dateStr)) next.delete(dateStr);
    else next.add(dateStr);
    onChange([...next]);
  };

  const selectAll = () => onChange(allSundays.map(s => s.date));
  const clearAll = () => onChange([]);

  // Group by month
  const byMonth = {};
  allSundays.forEach(s => {
    if (!byMonth[s.month]) byMonth[s.month] = [];
    byMonth[s.month].push(s);
  });

  const count = selectedSundays.length;

  return (
    <div className="relative">
      <button
        onClick={() => !disabled && setOpen(o => !o)}
        disabled={disabled}
        className="flex items-center gap-2 bg-card border border-border rounded-lg px-3 py-2 text-sm hover:bg-muted/40 transition-colors disabled:opacity-50 disabled:pointer-events-none"
      >
        <span className="text-foreground font-medium">
          {count === 0 ? 'No Sundays as Holidays' : count === allSundays.length ? 'All Sundays as Holidays' : `${count} Sunday${count !== 1 ? 's' : ''} as Holidays`}
        </span>
        {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 bg-card border border-border rounded-lg shadow-lg w-72 overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/30">
            <span className="text-xs font-semibold text-foreground">Select Sundays — {year}</span>
            <div className="flex gap-2">
              <button onClick={selectAll} className="text-xs text-primary hover:underline">All</button>
              <span className="text-muted-foreground">·</span>
              <button onClick={clearAll} className="text-xs text-muted-foreground hover:text-foreground hover:underline">None</button>
            </div>
          </div>
          <div className="overflow-y-auto max-h-80 p-3 space-y-3">
            {Object.keys(byMonth).map(m => (
              <div key={m}>
                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">{MONTHS[m]}</p>
                <div className="flex flex-wrap gap-1.5">
                  {byMonth[m].map(s => (
                    <button
                      key={s.date}
                      onClick={() => toggle(s.date)}
                      className={`px-2.5 py-1 text-xs rounded border font-medium transition-colors ${
                        selectedSet.has(s.date)
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background text-foreground border-border hover:border-primary/50 hover:bg-muted/40'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="px-3 py-2 border-t border-border">
            <Button size="sm" className="w-full" onClick={() => setOpen(false)}>Done</Button>
          </div>
        </div>
      )}
    </div>
  );
}