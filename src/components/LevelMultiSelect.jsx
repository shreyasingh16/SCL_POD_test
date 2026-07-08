import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Search } from 'lucide-react';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

export default function LevelMultiSelect({ levels, selected, onChange, tower }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const prefix = floorPrefixLabel(tower);
  const label = selected.length === 0
    ? `All ${prefix}s`
    : selected.length === 1
      ? makeFloorLabel(selected[0], tower)
      : `${selected.length} ${prefix}s`;

  const toggle = (lvl) => {
    if (selected.includes(lvl)) {
      onChange(selected.filter(s => s !== lvl));
    } else {
      onChange([...selected, lvl]);
    }
  };

  const filtered = levels.filter(l =>
    String(l).toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-1.5 text-sm border border-border rounded bg-background text-foreground hover:bg-muted/40 focus:outline-none focus:ring-1 focus:ring-ring min-w-[8rem]"
      >
        <span className="truncate">{label}</span>
        <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-auto" />
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-52 bg-popover border border-border rounded-md shadow-lg">
          <div className="p-2 border-b border-border">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={`Search ${prefix.toLowerCase()}s...`}
                className="w-full pl-7 pr-2 py-1.5 text-xs border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
          </div>
          <div className="max-h-56 overflow-y-auto">
            <button
              onClick={() => { onChange([]); }}
              className="flex items-center gap-2 w-full px-3 py-2 text-xs hover:bg-muted/40 text-left"
            >
              <div className="w-4 h-4 flex items-center justify-center border border-border rounded">
                {selected.length === 0 && <Check className="w-3 h-3 text-primary" />}
              </div>
              All {prefix}s
            </button>
            {filtered.map(l => (
              <button
                key={l}
                onClick={() => toggle(l)}
                className="flex items-center gap-2 w-full px-3 py-2 text-xs hover:bg-muted/40 text-left"
              >
                <div className={`w-4 h-4 flex items-center justify-center border rounded ${selected.includes(l) ? 'bg-primary border-primary' : 'border-border'}`}>
                  {selected.includes(l) && <Check className="w-3 h-3 text-primary-foreground" />}
                </div>
                <span className="truncate">{makeFloorLabel(l, tower)}</span>
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="px-3 py-2 text-xs text-muted-foreground">No {prefix.toLowerCase()}s found</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}