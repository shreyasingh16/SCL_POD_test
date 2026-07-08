import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export default function TowerMultiSelect({ towers, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const label = selected.length === 0
    ? 'All Towers'
    : selected.length === 1
      ? towers.find(t => t.id === selected[0])?.name || '1 Tower'
      : `${selected.length} Towers`;

  const toggle = (id) => {
    if (selected.includes(id)) {
      onChange(selected.filter(s => s !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">Tower:</span>
      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen(!open)}
          className="flex items-center gap-2 px-2.5 py-1 text-xs font-medium border border-border rounded bg-background hover:bg-muted/40 focus:outline-none focus:ring-1 focus:ring-ring min-w-[8rem]"
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-auto" />
        </button>
        {open && (
          <div className="absolute z-50 mt-1 w-52 bg-popover border border-border rounded-md shadow-lg max-h-64 overflow-y-auto">
            <button
              onClick={() => { onChange([]); }}
              className="flex items-center gap-2 w-full px-3 py-2 text-xs hover:bg-muted/40 text-left"
            >
              <div className="w-4 h-4 flex items-center justify-center border border-border rounded">
                {selected.length === 0 && <Check className="w-3 h-3 text-primary" />}
              </div>
              All Towers
            </button>
            {towers.map(t => (
              <button
                key={t.id}
                onClick={() => toggle(t.id)}
                className="flex items-center gap-2 w-full px-3 py-2 text-xs hover:bg-muted/40 text-left"
              >
                <div className={`w-4 h-4 flex items-center justify-center border rounded ${selected.includes(t.id) ? 'bg-primary border-primary' : 'border-border'}`}>
                  {selected.includes(t.id) && <Check className="w-3 h-3 text-primary-foreground" />}
                </div>
                <span className="truncate">{t.name}</span>
              </button>
            ))}
            {towers.length === 0 && (
              <p className="px-3 py-2 text-xs text-muted-foreground">No towers available</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}