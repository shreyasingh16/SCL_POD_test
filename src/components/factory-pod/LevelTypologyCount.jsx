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

const METRICS = [
  { key: 'total', label: 'Total' },
  { key: 'planned', label: 'Planned' },
  { key: 'forecast', label: 'Forecast' },
  { key: 'actual', label: 'Actual' },
];

export default function LevelTypologyCount({ tower, records, onSelectLevel }) {
  const [dataDate, setDataDate] = useState('');
  const [metric, setMetric] = useState('total');

  const levels = useMemo(() => sortLevels([...new Set(records.map(r => r.level).filter(Boolean))]), [records]);
  const typologies = useMemo(() => [...new Set(records.map(typology).filter(t => t !== '—'))].sort(), [records]);

  const countFor = (lvl, typ) => {
    let cell = records.filter(r => String(r.level) === String(lvl) && typology(r) === typ);
    if (dataDate) cell = cell.filter(r => r.slab_casting_date && r.slab_casting_date <= dataDate);
    if (metric === 'planned') return cell.filter(r => r.slab_casting_date).length;
    if (metric === 'forecast') return cell.filter(r => r.forecast_casting_date).length;
    if (metric === 'actual') return cell.filter(r => r.actual_casting_date).length;
    return cell.length;
  };

  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold text-foreground">
        {floorPrefixLabel(tower)}-wise POD Typology Count of Tower ({tower?.name || '—'})
      </h2>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-5 pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground">Data Date</label>
          <input type="date" value={dataDate} onChange={e => setDataDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring" />
          {dataDate && (
            <button onClick={() => setDataDate('')} className="text-xs text-muted-foreground hover:text-foreground">Clear</button>
          )}
        </div>
        <div className="flex items-center gap-3">
          {METRICS.map(m => (
            <label key={m.key} className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <input type="checkbox" checked={metric === m.key} onChange={() => setMetric(m.key)} className="accent-primary w-3.5 h-3.5" />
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
              <th className="text-left px-3 py-2 text-xs font-semibold text-foreground border-b border-r border-border sticky left-0 bg-muted/40 z-20 min-w-[8rem]">{floorPrefixLabel(tower)}</th>
              {typologies.map(t => (
                <th key={t} className="px-3 py-2 text-xs font-semibold text-foreground text-center border-b border-r border-border last:border-r-0 min-w-[5rem]">{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {levels.map(lvl => (
              <tr key={lvl} onClick={() => onSelectLevel(lvl)}
                className="cursor-pointer hover:bg-primary/5 border-b border-border last:border-b-0 transition-colors">
                <td className="px-3 py-2 text-xs font-medium text-foreground border-r border-border sticky left-0 bg-card z-10 whitespace-nowrap">{makeFloorLabel(lvl, tower)}</td>
                {typologies.map(t => {
                  const c = countFor(lvl, t);
                  return <td key={t} className="px-3 py-2 text-center text-sm border-r border-border last:border-r-0">{c > 0 ? c : '-'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Click a {floorPrefixLabel(tower).toLowerCase()} row to drill into unit-wise counts.</p>
    </div>
  );
}