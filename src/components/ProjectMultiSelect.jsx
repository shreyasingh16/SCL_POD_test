import { useState, useRef, useEffect } from 'react';
import { Building2, Check, ChevronDown } from 'lucide-react';

export default function ProjectMultiSelect({ projects = [], selected = [], onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const toggle = (projectId) => {
    if (selected.includes(projectId)) {
      onChange(selected.filter((id) => id !== projectId));
    } else {
      onChange([...selected, projectId]);
    }
  };

  const selectedNames = projects
    .filter((p) => selected.includes(p.id))
    .map((p) => p.name);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-border bg-background cursor-pointer focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50 w-[200px] justify-between flex-shrink-0"
      >
        <Building2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
        <span className="flex-1 text-left truncate text-muted-foreground">
          {selectedNames.length === 0
            ? 'Select Projects'
            : selectedNames.length <= 2
              ? selectedNames.join(', ')
              : `${selectedNames.length} projects selected`}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
      </button>
      {open && (
        <div className="absolute right-0 mt-1 z-20 w-64 max-h-64 overflow-auto bg-card border border-border rounded-lg shadow-lg">
          {projects.length === 0 ? (
            <div className="px-3 py-4 text-xs text-muted-foreground text-center">No projects available</div>
          ) : (
            projects.map((p) => (
              <label
                key={p.id}
                className="flex items-center gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-muted/50 border-b border-border last:border-0"
              >
                <span
                  className={`flex items-center justify-center w-4 h-4 rounded border ${selected.includes(p.id) ? 'bg-primary border-primary' : 'border-border bg-background'}`}
                >
                  {selected.includes(p.id) && <Check className="w-3 h-3 text-primary-foreground" />}
                </span>
                <input
                  type="checkbox"
                  className="hidden"
                  checked={selected.includes(p.id)}
                  onChange={() => toggle(p.id)}
                />
                <span className="flex-1 text-foreground">{p.name}</span>
              </label>
            ))
          )}
        </div>
      )}
    </div>
  );
}