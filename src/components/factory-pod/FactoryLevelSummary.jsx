import { useState, useMemo } from 'react';
import { Layers, ChevronDown, Filter } from 'lucide-react';
import { typology } from '@/components/pod-workflow/factoryTemplateUtils';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

const TOGGLES = ['Total', 'Planned', 'Forecast', 'Actual'];

function sortLevels(levels) {
  const num = (l) => parseInt(String(l).match(/(\d+)/)?.[1], 10);
  return [...levels].sort((a, b) => {
    const na = num(a), nb = num(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return String(a).localeCompare(String(b));
  });
}

export default function FactoryLevelSummary({ tower, records }) {
  const levels = useMemo(() => sortLevels([...new Set(records.map(r => r.level).filter(Boolean))]), [records]);
  const [selectedLevel, setSelectedLevel] = useState(levels[0] || '');
  const [toggle, setToggle] = useState('Total');
  const [podTypeFilter, setPodTypeFilter] = useState('');

  // All distinct POD types across records (for columns)
  const podTypes = useMemo(
    () => [...new Set(records.map(typology).filter(t => t !== '—'))].sort(),
    [records]
  );

  // Records for the selected level
  const levelRecords = useMemo(
    () => records.filter(r => String(r.level) === String(selectedLevel)),
    [records, selectedLevel]
  );

  // Units (flats) in the selected level
  const units = useMemo(
    () => [...new Set(levelRecords.map(r => r.flat_number).filter(Boolean))].sort((a, b) => Number(a) - Number(b)),
    [levelRecords]
  );

  // Filter records by pod type if selected
  const filteredRecords = useMemo(
    () => podTypeFilter ? levelRecords.filter(r => typology(r) === podTypeFilter) : levelRecords,
    [levelRecords, podTypeFilter]
  );

  // Check if a record should be counted based on the toggle
  const isCounted = (rec) => {
    const sch = rec.factory_schedule || {};
    if (toggle === 'Total') return true;
    if (toggle === 'Planned') return Object.values(sch).some(a => a?.planned_start);
    if (toggle === 'Forecast') return Object.values(sch).some(a => a?.forecast_start);
    if (toggle === 'Actual') return Object.values(sch).some(a => a?.actual_start);
    return true;
  };

  // Build table rows: one per unit
  const rows = useMemo(() => {
    return units.map(unit => {
      const unitRecs = filteredRecords.filter(r => String(r.flat_number) === String(unit));
      const perType = {};
      podTypes.forEach(t => {
        perType[t] = unitRecs.filter(r => typology(r) === t && isCounted(r)).length;
      });
      const total = Object.values(perType).reduce((a, b) => a + b, 0);
      // Pod typology for this unit (first record's apartment_type or typology)
      const aptType = unitRecs[0]?.apartment_type || '';
      return { unit, aptType, perType, total };
    });
  }, [units, filteredRecords, podTypes, toggle]);

  // Column totals
  const colTotals = useMemo(() => {
    const totals = {};
    podTypes.forEach(t => { totals[t] = rows.reduce((a, r) => a + r.perType[t], 0); });
    totals._grand = rows.reduce((a, r) => a + r.total, 0);
    return totals;
  }, [rows, podTypes]);

  if (records.length === 0) {
    return (
      <div className="border border-dashed border-border rounded-lg p-10 text-center text-sm text-muted-foreground">
        No POD workflow records for this tower.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h2 className="text-base font-semibold text-foreground">Factory — {floorPrefixLabel(tower)} Summary</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Unit-wise POD count of Tower ({tower?.name || '—'}) of {selectedLevel ? makeFloorLabel(selectedLevel, tower) : '—'}
        </p>
      </div>

      {/* Controls row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
        {/* Level selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">{floorPrefixLabel(tower)}:</span>
          <div className="relative">
            <select
              value={selectedLevel}
              onChange={e => setSelectedLevel(e.target.value)}
              className="appearance-none pl-3 pr-8 py-1.5 text-sm border border-border rounded bg-background font-medium text-foreground"
            >
              {levels.map(l => <option key={l} value={l}>{makeFloorLabel(l, tower)}</option>)}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Pod type filter */}
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground">POD Type:</span>
          <div className="relative">
            <select
              value={podTypeFilter}
              onChange={e => setPodTypeFilter(e.target.value)}
              className="appearance-none pl-3 pr-8 py-1.5 text-sm border border-border rounded bg-background"
            >
              <option value="">All</option>
              {podTypes.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Toggle buttons */}
        <div className="flex items-center gap-1">
          {TOGGLES.map(t => (
            <button
              key={t}
              onClick={() => setToggle(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                toggle === t
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/70'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-auto border border-border rounded-lg">
        <table className="w-full text-sm border-collapse min-w-max">
          <thead className="bg-muted/40">
            <tr>
              <th className="text-left px-3 py-2 text-xs font-semibold text-foreground border-b border-r border-border sticky left-0 bg-muted/40 z-10 min-w-[5rem]">UNIT</th>
              <th className="text-left px-3 py-2 text-xs font-semibold text-foreground border-b border-r border-border min-w-[7rem]">POD TYPOLOGY</th>
              {podTypes.map(t => (
                <th key={t} className="px-3 py-2 text-xs font-semibold text-foreground text-center border-b border-r border-border last:border-r-0 min-w-[5rem]">{t}</th>
              ))}
              <th className="px-3 py-2 text-xs font-semibold text-foreground text-center border-b border-l border-border min-w-[5rem] bg-muted/60">TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.unit} className={i % 2 === 0 ? 'bg-card' : 'bg-muted/10'}>
                <td className="px-3 py-2 text-xs font-medium text-foreground border-r border-border sticky left-0 bg-inherit z-10 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-3 h-3 text-muted-foreground" />
                    {row.unit}
                  </div>
                </td>
                <td className="px-3 py-2 text-xs text-foreground border-r border-border whitespace-nowrap">{row.aptType || '—'}</td>
                {podTypes.map(t => (
                  <td key={t} className="px-3 py-2 text-center text-xs border-r border-border last:border-r-0">
                    {row.perType[t] > 0 ? row.perType[t] : '—'}
                  </td>
                ))}
                <td className="px-3 py-2 text-center text-xs font-semibold text-foreground border-l border-border bg-muted/20">
                  {row.total > 0 ? row.total : '—'}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={podTypes.length + 3} className="px-3 py-8 text-center text-xs text-muted-foreground">
                  No units for this level/filter.
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="bg-muted/50">
              <tr className="border-t-2 border-border">
                <td className="px-3 py-2 text-xs font-semibold text-foreground border-r border-border sticky left-0 bg-muted/50 z-10">TOTAL</td>
                <td className="px-3 py-2 text-xs text-muted-foreground border-r border-border">—</td>
                {podTypes.map(t => (
                  <td key={t} className="px-3 py-2 text-center text-xs font-semibold text-foreground border-r border-border last:border-r-0">{colTotals[t]}</td>
                ))}
                <td className="px-3 py-2 text-center text-xs font-bold text-primary border-l border-border">{colTotals._grand}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}