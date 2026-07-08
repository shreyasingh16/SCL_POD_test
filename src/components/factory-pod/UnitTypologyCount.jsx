import { useState, useMemo } from 'react';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

const typology = (r) => (r.type && r.type.trim()) ? r.type : r.pod_type || '—';

function sortLevels(levels) {
  const num = (l) => parseInt(String(l).match(/(\d+)\s*$/)?.[1], 10);
  return [...levels].sort((a, b) => {
    const na = num(a), nb = num(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return String(a).localeCompare(String(b));
  });
}

const STATUS_OPTS = [
  { key: 'not_started', label: 'Not Started', color: 'bg-gray-400' },
  { key: 'in_progress', label: 'In Progress', color: 'bg-orange-500' },
  { key: 'completed', label: 'Completed', color: 'bg-green-500' },
  { key: 'dispatched', label: 'Dispatched', color: 'bg-blue-500' },
];

function recStatus(r) {
  if (r.delivery_status === 'delivered' || r.actual_dispatch_date) return 'dispatched';
  if (r.production_status === 'completed') return 'completed';
  if (r.production_status === 'in_progress') return 'in_progress';
  return 'not_started';
}

const METRICS = [
  { key: 'total', label: 'Total' },
  { key: 'planned', label: 'Planned' },
  { key: 'forecast', label: 'Forecast' },
  { key: 'actual', label: 'Actual' },
];

export default function UnitTypologyCount({ tower, records, level, onSelectUnit, onSwitchLevel }) {
  const [statuses, setStatuses] = useState({ not_started: true, in_progress: true, completed: true, dispatched: true });
  const [metric, setMetric] = useState('total');

  const levels = useMemo(() => sortLevels([...new Set(records.map(r => r.level).filter(Boolean))]), [records]);
  const levelRecords = useMemo(() => records.filter(r => String(r.level) === String(level)), [records, level]);
  const units = useMemo(
    () => [...new Set(levelRecords.map(r => r.flat_number).filter(Boolean))].sort((a, b) => Number(a) - Number(b)),
    [levelRecords]
  );
  const typologies = useMemo(() => [...new Set(levelRecords.map(typology).filter(t => t !== '—'))].sort(), [levelRecords]);

  const cellFor = (unit, typ) => {
    let cell = levelRecords.filter(r => String(r.flat_number) === String(unit) && typology(r) === typ);
    cell = cell.filter(r => statuses[recStatus(r)]);
    if (metric === 'planned') cell = cell.filter(r => r.slab_casting_date);
    if (metric === 'forecast') cell = cell.filter(r => r.forecast_casting_date);
    if (metric === 'actual') cell = cell.filter(r => r.actual_casting_date);
    return cell;
  };

  const badgeClass = (cell) => {
    if (cell.length === 0) return 'bg-muted/40 text-muted-foreground border-transparent';
    const present = new Set(cell.map(recStatus));
    if ([...present].every(s => s === 'dispatched')) return 'bg-blue-100 text-blue-700 border-blue-300';
    if ([...present].every(s => s === 'completed' || s === 'dispatched')) return 'bg-green-100 text-green-700 border-green-300';
    if (present.has('in_progress')) return 'bg-orange-100 text-orange-700 border-orange-300';
    return 'bg-gray-100 text-gray-600 border-gray-300';
  };

  const toggleStatus = (key) => setStatuses(prev => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <h2 className="text-base font-semibold text-foreground">
          Unit-wise POD Typology Count at {makeFloorLabel(level, tower)}, Tower ({tower?.name || '—'})
        </h2>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground">{floorPrefixLabel(tower)}</label>
          <select value={level} onChange={e => onSwitchLevel(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring min-w-[10rem]">
            {levels.map(l => <option key={l} value={l}>{makeFloorLabel(l, tower)}</option>)}
          </select>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-5 pb-3 border-b border-border">
        <div className="flex items-center gap-3 flex-wrap">
          {STATUS_OPTS.map(s => (
            <label key={s.key} className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <input type="checkbox" checked={statuses[s.key]} onChange={() => toggleStatus(s.key)} className="w-3.5 h-3.5 accent-primary" />
              <span className={`w-2.5 h-2.5 rounded-sm ${s.color}`} />
              <span className={statuses[s.key] ? 'text-foreground font-medium' : 'text-muted-foreground'}>{s.label}</span>
            </label>
          ))}
        </div>
        <div className="h-4 w-px bg-border" />
        <div className="flex items-center gap-3">
          {METRICS.map(m => (
            <label key={m.key} className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <input type="checkbox" checked={metric === m.key} onChange={() => setMetric(m.key)} className="w-3.5 h-3.5 accent-primary" />
              <span className={metric === m.key ? 'text-foreground font-medium' : 'text-muted-foreground'}>{m.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-auto border border-border rounded-lg max-h-[58vh]">
        <table className="w-full text-sm border-collapse">
          <thead className="bg-muted/40 sticky top-0 z-10">
            <tr>
              <th className="text-left px-3 py-2 text-xs font-semibold text-foreground border-b border-r border-border sticky left-0 bg-muted/40 z-20 min-w-[7rem]">Unit</th>
              {typologies.map(t => (
                <th key={t} className="px-3 py-2 text-xs font-semibold text-foreground text-center border-b border-r border-border last:border-r-0 min-w-[5rem]">{t}</th>
              ))}
              <th className="px-3 py-2 text-xs font-semibold text-foreground text-center border-b border-l border-border min-w-[7rem] bg-muted/60">COMPLETED / TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {units.map(unit => {
              const perTyp = typologies.map(t => cellFor(unit, t));
              const totalSum = perTyp.reduce((a, c) => a + c.length, 0);
              const completedSum = perTyp.reduce((a, c) => a + c.filter(r => r.production_status === 'completed').length, 0);
              return (
                <tr key={unit} onClick={() => onSelectUnit(unit)}
                  className="cursor-pointer hover:bg-primary/5 border-b border-border last:border-b-0 transition-colors">
                  <td className="px-3 py-2 text-xs font-medium text-foreground border-r border-border sticky left-0 bg-card z-10 whitespace-nowrap">{unit}</td>
                  {perTyp.map((cell, i) => (
                    <td key={i} className="px-2 py-2 text-center border-r border-border last:border-r-0">
                      {cell.length > 0 ? (
                        <span className={`inline-flex items-center justify-center min-w-[3rem] px-2 py-0.5 rounded text-xs font-medium border ${badgeClass(cell)}`}>
                          {cell.filter(r => r.production_status === 'completed').length}/{cell.length}
                        </span>
                      ) : '-'}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-center text-xs font-semibold text-foreground border-l border-border bg-muted/20">
                    {totalSum > 0 ? `${completedSum}/${totalSum}` : '-'}
                  </td>
                </tr>
              );
            })}
            {units.length === 0 && (
              <tr><td colSpan={typologies.length + 2} className="px-3 py-8 text-center text-sm text-muted-foreground">No units at this level.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Click a unit row to view factory production dates.</p>
    </div>
  );
}