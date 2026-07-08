import { useState, useMemo } from 'react';
import { fmtDisplay } from './PodWorkflow';
import LevelDetailModal from './LevelDetailModal';
import { ChevronRight, Settings2, ChevronUp, ChevronDown, Check } from 'lucide-react';
import { calculateAllPlannedDates } from '@/lib/dateCalculations';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

// Color classes matching the screenshot legend
const CELL_COLORS = {
  planned: 'bg-green-100 text-green-800 border-green-200',
  forecast: 'bg-amber-50 text-amber-800 border-amber-200',
  actual_partial: 'bg-amber-400 text-white border-amber-500',
  actual_completed: 'bg-blue-600 text-white border-blue-700',
  empty: 'bg-background text-muted-foreground border-border',
};

// Determine cell color based on how many units in the level have actuals
function cellColor(total, withActuals) {
  if (total === 0) return 'empty';
  if (withActuals === 0) return 'forecast';
  if (withActuals >= total) return 'actual_completed';
  return 'actual_partial';
}

// Aggregate a date field across a level's records — returns earliest date + count with actuals
function aggDate(records, field) {
  const dates = records.map(r => r[field]).filter(Boolean).sort();
  return { date: dates[0] || '', count: dates.length };
}

// Column group definitions — each group has a label, header bg, and sub-columns
const COLUMN_GROUPS = [
  {
    key: 'slab',
    label: 'Slab Casting',
    bg: 'bg-green-50',
    cells: [
      { sub: 'Planned', field: 'slab', planned: true },
      { sub: 'Forecast', field: 'slabForecast' },
    ],
  },
  {
    key: 'floorClearance',
    label: 'Floor Clearance',
    bg: 'bg-violet-50',
    cells: [
      { sub: 'Planned', field: 'floorClearancePlanned', planned: true },
      { sub: 'Forecast', field: 'floorClearanceForecast' },
      { sub: 'Actual', field: 'floorClearanceActual' },
    ],
  },
  {
    key: 'installation',
    label: 'POD Installation',
    bg: 'bg-blue-50',
    cells: [
      { sub: 'Planned', field: 'installPlanned', planned: true },
      { sub: 'Forecast', field: 'installForecast' },
      { sub: 'Actual', field: 'installActual' },
    ],
  },
  {
    key: 'delivery',
    label: 'POD Delivery',
    bg: 'bg-amber-50',
    cells: [
      { sub: 'Planned', field: 'deliveryPlanned', planned: true },
      { sub: 'Forecast', field: 'deliveryForecast' },
      { sub: 'Actual', field: 'deliveryActual' },
    ],
  },
  {
    key: 'factoryDispatch',
    label: 'Factory Dispatch',
    bg: 'bg-purple-50',
    cells: [
      { sub: 'Planned', field: 'factoryDispatchPlanned', planned: true },
      { sub: 'Forecast', field: 'factoryDispatchForecast' },
      { sub: 'Actual', field: 'factoryDispatchActual' },
    ],
  },
];

const DEFAULT_VISIBLE = COLUMN_GROUPS.map(g => g.key);

export default function SiteReports({ tower, records, pours = [], onRefresh }) {
  const [selectedLevel, setSelectedLevel] = useState(null);
  const [showColumnPanel, setShowColumnPanel] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(DEFAULT_VISIBLE);

  // Calculate all planned dates using the defined logics
  const plannedDates = useMemo(() => calculateAllPlannedDates(tower, pours, records), [tower, pours, records]);

  const normLevel = (l) => {
    const m = String(l || '').match(/(\d+)/);
    return m ? String(parseInt(m[1], 10)) : String(l || '');
  };

  // Group records by level
  const byLevel = useMemo(() => {
    const map = {};
    records.forEach(r => {
      const lvl = r.level || '—';
      if (!map[lvl]) map[lvl] = [];
      map[lvl].push(r);
    });
    return map;
  }, [records]);

  const levels = useMemo(
    () => Object.keys(byLevel).sort((a, b) => {
      const na = parseInt(String(a).match(/(\d+)/)?.[1], 10);
      const nb = parseInt(String(b).match(/(\d+)/)?.[1], 10);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return String(a).localeCompare(String(b));
    }),
    [byLevel]
  );

  // Build aggregated rows
  const rows = useMemo(() => {
    return levels.map(lvl => {
      const recs = byLevel[lvl];
      const total = recs.length;
      const lvlKey = normLevel(lvl);
      const slab = { date: plannedDates.slabLevelDates[lvlKey]?.start || '', count: 0 };
      const slabForecast = aggDate(recs, 'forecast_pour_date');
      const floorClearancePlanned = { date: plannedDates.clearanceLevelDates[lvlKey]?.start || '', count: 0 };
      const floorClearanceForecast = aggDate(recs, 'forecast_platform_date');
      const floorClearanceActual = aggDate(recs, 'actual_platform_date');
      const factoryDispatchPlanned = { date: '', count: 0 };
      const factoryDispatchForecast = aggDate(recs, 'forecast_dispatch_date');
      const factoryDispatchActual = aggDate(recs, 'actual_dispatch_date');
      const deliveryPlanned = { date: plannedDates.deliveryDates[lvlKey]?.start || '', count: 0 };
      const deliveryForecast = aggDate(recs, 'forecast_delivery_date');
      const deliveryActual = aggDate(recs, 'actual_delivery_date');
      const installPlanned = { date: plannedDates.installationDates[lvlKey]?.start || '', count: 0 };
      const installForecast = aggDate(recs, 'forecast_installation_date');
      const installActual = aggDate(recs, 'actual_installation_date');

      const deliveredCount = recs.filter(r => r.actual_delivery_date).length;
      const installedCount = recs.filter(r => r.actual_installation_date).length;

      return {
        level: lvl, recs, total,
        slab, slabForecast,
        floorClearancePlanned, floorClearanceForecast, floorClearanceActual,
        factoryDispatchPlanned, factoryDispatchForecast, factoryDispatchActual,
        deliveryPlanned, deliveryForecast, deliveryActual,
        installPlanned, installForecast, installActual,
        deliveredCount, installedCount,
      };
    });
  }, [levels, byLevel, plannedDates]);

  // Ordered list of visible column groups
  const orderedGroups = useMemo(
    () => visibleColumns.map(key => COLUMN_GROUPS.find(g => g.key === key)).filter(Boolean),
    [visibleColumns]
  );

  const totalSubColumns = useMemo(
    () => orderedGroups.reduce((sum, g) => sum + g.cells.length, 0),
    [orderedGroups]
  );

  const toggleColumn = (key) => {
    setVisibleColumns(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const moveColumn = (idx, dir) => {
    setVisibleColumns(prev => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const renderCell = (date, colorKey, isPlanned = false) => {
    const cls = isPlanned && date ? CELL_COLORS.planned : CELL_COLORS[colorKey] || CELL_COLORS.empty;
    return (
      <td className={`border px-2 py-1.5 text-center whitespace-nowrap text-xs ${cls}`}>
        {date ? fmtDisplay(date) : '—'}
      </td>
    );
  };

  return (
    <div className="space-y-4">
      {/* Column selector toggle */}
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {records.length} POD record{records.length !== 1 ? 's' : ''} across {levels.length} {floorPrefixLabel(tower)}{levels.length !== 1 ? 's' : ''}
        </p>
        <button
          onClick={() => setShowColumnPanel(prev => !prev)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border rounded-md bg-background hover:bg-muted/40 transition-colors"
        >
          <Settings2 className="w-3.5 h-3.5" />
          Columns
        </button>
      </div>

      {/* Column visibility + ordering panel */}
      {showColumnPanel && (
        <div className="border border-border rounded-lg p-3 bg-muted/20">
          <p className="text-xs font-medium text-muted-foreground mb-2">Select and reorder columns:</p>
          <div className="flex flex-wrap gap-2">
            {COLUMN_GROUPS.map((group, idx) => {
              const isVisible = visibleColumns.includes(group.key);
              const visIdx = visibleColumns.indexOf(group.key);
              return (
                <div
                  key={group.key}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded-md border text-xs transition-colors ${
                    isVisible ? 'border-primary/30 bg-primary/5' : 'border-border bg-background'
                  }`}
                >
                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isVisible}
                      onChange={() => toggleColumn(group.key)}
                      className="w-3.5 h-3.5 rounded border-border accent-primary"
                    />
                    <span className={isVisible ? 'text-foreground font-medium' : 'text-muted-foreground'}>
                      {group.label}
                    </span>
                  </label>
                  {isVisible && (
                    <div className="flex items-center">
                      <button
                        onClick={() => moveColumn(visIdx, -1)}
                        disabled={visIdx === 0}
                        className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                        title="Move left"
                      >
                        <ChevronUp className="w-3 h-3 rotate-[-90deg]" />
                      </button>
                      <button
                        onClick={() => moveColumn(visIdx, 1)}
                        disabled={visIdx === visibleColumns.length - 1}
                        className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                        title="Move right"
                      >
                        <ChevronDown className="w-3 h-3 rotate-[-90deg]" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Level Grid */}
      <div className="overflow-auto border border-border rounded-lg max-h-[28rem]">
        <table className="w-full text-xs border-collapse min-w-max">
          <thead className="sticky top-0 z-10">
            {/* Group header row */}
            <tr className="bg-muted">
              <th rowSpan={2} className="border border-border px-3 py-2 text-left font-semibold text-foreground sticky left-0 bg-muted z-20">{floorPrefixLabel(tower)}</th>
              {orderedGroups.map(g => (
                <th
                  key={g.key}
                  colSpan={g.cells.length}
                  className={`border border-border px-3 py-2 text-center font-semibold text-foreground ${g.bg}`}
                >
                  {g.label}
                </th>
              ))}
              <th rowSpan={2} className="border border-border px-3 py-2 text-center font-semibold text-foreground">Progress</th>
            </tr>
            {/* Sub-header row */}
            <tr className="bg-muted">
              {orderedGroups.flatMap(g =>
                g.cells.map(c => (
                  <th key={`${g.key}-${c.sub}`} className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground">
                    {c.sub}
                  </th>
                ))
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const progressPct = r.total > 0 ? Math.round((r.deliveredCount / r.total) * 100) : 0;
              return (
                <tr
                  key={r.level}
                  onClick={() => setSelectedLevel(r.level)}
                  className="bg-card hover:bg-primary/5 cursor-pointer transition-colors"
                >
                  <td className="border border-border px-3 py-1.5 font-semibold text-foreground sticky left-0 bg-card z-10 whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      {makeFloorLabel(r.level, tower)}
                      <ChevronRight className="w-3 h-3 text-muted-foreground" />
                    </div>
                  </td>
                  {orderedGroups.flatMap(g =>
                    g.cells.map(c => {
                      const cellData = r[c.field];
                      return renderCell(
                        cellData?.date || '',
                        cellColor(r.total, cellData?.count || 0),
                        c.planned
                      );
                    })
                  )}
                  {/* Progress — delivered / total */}
                  <td className="border border-border px-2 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden min-w-[3rem]">
                        <div className={`h-full rounded-full ${progressPct === 100 ? 'bg-blue-600' : progressPct > 0 ? 'bg-amber-400' : 'bg-slate-200'}`} style={{ width: `${progressPct}%` }} />
                      </div>
                      <span className="text-[10px] text-muted-foreground whitespace-nowrap">{r.deliveredCount}/{r.total}</span>
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={totalSubColumns + 2} className="border border-border px-3 py-8 text-center text-muted-foreground">No data — upload site mapping first.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground italic">Click any {floorPrefixLabel(tower).toLowerCase()} row to view all POD units and update actual dates inline.</p>

      {selectedLevel && (
        <LevelDetailModal
          level={selectedLevel}
          tower={tower}
          records={records}
          onClose={() => setSelectedLevel(null)}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}