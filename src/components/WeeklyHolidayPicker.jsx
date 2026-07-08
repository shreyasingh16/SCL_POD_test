import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

const DAYS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

export default function WeeklyHolidayPicker({ selected = [], onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const selectedSet = new Set(selected);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const toggle = (day) => {
    const next = new Set(selectedSet);
    if (next.has(day)) next.delete(day);
    else next.add(day);
    onChange([...next].sort((a, b) => a - b));
  };

  const selectedLabels = DAYS.filter(d => selectedSet.has(d.value)).map(d => d.label);
  const summary = selectedLabels.length === 0
    ? 'Weekly Holidays'
    : selectedLabels.length <= 2
      ? selectedLabels.join(', ')
      : `${selectedLabels.length} days selected`;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => !disabled && setOpen(o => !o)}
        disabled={disabled}
        className="flex items-center gap-2 bg-card border border-border rounded-lg px-3 py-2 text-sm hover:bg-muted/40 transition-colors min-w-[180px] disabled:opacity-50 disabled:pointer-events-none"
      >
        <span className={`font-medium truncate ${selectedLabels.length > 0 ? 'text-foreground' : 'text-muted-foreground'}`}>
          {summary}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0 ml-auto" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 bg-card border border-border rounded-lg shadow-lg w-56 overflow-hidden">
          <div className="px-3 py-2 border-b border-border bg-muted/30">
            <span className="text-xs font-semibold text-foreground">Select Weekly Holidays</span>
          </div>
          <div className="p-1.5">
            {DAYS.map(day => (
              <button
                key={day.value}
                type="button"
                onClick={() => toggle(day.value)}
                className="flex items-center gap-2.5 w-full px-2.5 py-2 text-sm rounded hover:bg-muted/50 transition-colors text-left"
              >
                <span className={`flex items-center justify-center w-4 h-4 rounded border shrink-0 ${
                  selectedSet.has(day.value)
                    ? 'bg-primary border-primary'
                    : 'border-border bg-background'
                }`}>
                  {selectedSet.has(day.value) && <Check className="w-3 h-3 text-primary-foreground" />}
                </span>
                <span className={selectedSet.has(day.value) ? 'text-foreground font-medium' : 'text-muted-foreground'}>
                  {day.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}