import { useState, useMemo, Fragment } from 'react';
import { Settings2, ChevronUp, ChevronDown, ChevronRight, ArrowUpNarrowWide, ArrowDownNarrowWide } from 'lucide-react';
import { fmt, recStatus, levelNum } from '@/components/factory-pod/factoryReportsUtils';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

const ACTIVITIES = [
  { key: 'podcast', label: 'Slab Casting', bg: 'bg-green-50' },
  { key: 'floortile', label: 'Floor Clearance', bg: 'bg-violet-50' },
  { key: 'walltile', label: 'POD Installation', bg: 'bg-blue-50' },
  { key: 'finalfn', label: 'POD Delivery', bg: 'bg-amber-50' },
  { key: 'dispatch', label: 'Factory Dispatch', bg: 'bg-purple-50' },
];

const CELL_COLORS = {
  planned: 'bg-green-100 text-green-800 border-green-200',
  forecast: 'bg-amber-50 text-amber-800 border-amber-200',
  actual_partial: 'bg-amber-400 text-white border-amber-500',
  actual_completed: 'bg-blue-600 text-white border-blue-700',
  empty: 'bg-background text-muted-foreground border-border',
};

function cellColor(total, withActuals) {
  if (total === 0) return 'empty';
  if (withActuals === 0) return 'forecast';
  if (withActuals >= total) return 'actual_completed';
  return 'actual_partial';
}

function aggDate(items, getter) {
  const dates = items.map(getter).filter(Boolean).sort();
  return { date: dates[0] || '', count: dates.length };
}

const DEFAULT_VISIBLE = ACTIVITIES.map(a => a.key);

export default function DeliveryTab({ rows, levels, tower }) {
  const [showColumnPanel, setShowColumnPanel] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(DEFAULT_VISIBLE);
  const [expandedLevel, setExpandedLevel] = useState(null);
  const [scrollDir, setScrollDir] = useState('bottom_up');

  const byLevel = useMemo(() => {
    const map = {};
    rows.forEach(r => {
      const lvl = r.lvl || '—';
      if (!map[lvl]) map[lvl] = [];
      map[lvl].push(r);
    });
    return map;
  }, [rows]);

  const tableRows = useMemo(() => {
    const num = (l) => parseInt(String(l).match(/(\d+)/)?.[1], 10);
    return levels.map(lvl => {
      const recs = byLevel[lvl] || [];
      const total = recs.length;
      const activities = {};
      ACTIVITIES.forEach(a => {
        activities[a.key] = {
          planned: aggDate(recs, r => r.rec?.factory_schedule?.[a.key]?.planned_start),
          forecast: aggDate(recs, r => r.rec?.factory_schedule?.[a.key]?.forecast_start),
          actual: aggDate(recs, r => r.rec?.factory_schedule?.[a.key]?.actual_start),
        };
      });
      const dispatchedCount = recs.filter(r => recStatus(r.rec) === 'dispatched').length;
      return { level: lvl, recs, total, activities, dispatchedCount };
    }).filter(r => r.total > 0)
      .sort((a, b) => {
        const na = num(a.level), nb = num(b.level);
        const cmp = (!isNaN(na) && !isNaN(nb)) ? na - nb : String(a.level).localeCompare(String(b.level));
        return scrollDir === 'bottom_up' ? -cmp : cmp;
      });
  }, [levels, byLevel, scrollDir]);

  const orderedGroups = useMemo(
    () => visibleColumns.map(key => ACTIVITIES.find(a => a.key === key)).filter(Boolean),
    [visibleColumns]
  );

  const totalSubColumns = useMemo(
    () => orderedGroups.length * 2,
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
        {date ? fmt(date) : '—'}
      </td>
    );
  };

  // Merged Forecast/Actual cell: shows actual date if available, otherwise forecast date.
  // Tooltip indicates which type is displayed.
  const renderMergedCell = (actualDate, forecastDate, total, actualCount) => {
    const hasActual = !!actualDate;
    const date = hasActual ? actualDate : forecastDate;
    const colorKey = hasActual ? cellColor(total, actualCount) : (forecastDate ? 'forecast' : 'empty');
    const tooltip = hasActual ? 'Actual' : (forecastDate ? 'Forecast' : '');
    const cls = CELL_COLORS[colorKey] || CELL_COLORS.empty;
    return (
      <td
        className={`border px-2 py-1.5 text-center whitespace-nowrap text-xs ${cls}`}
        title={tooltip}
      >
        {date ? fmt(date) : '—'}
      </td>
    );
  };

  return (
    <div className="space-y-4">
      {/* Column selector toggle */}
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {rows.length} POD record{rows.length !== 1 ? 's' : ''} across {tableRows.length} {floorPrefixLabel(tower)}{tableRows.length !== 1 ? 's' : ''}
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setScrollDir(d => d === 'bottom_up' ? 'top_down' : 'bottom_up')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border rounded-md bg-background hover:bg-muted/40 transition-colors"
          >
            {scrollDir === 'bottom_up' ? <ArrowUpNarrowWide className="w-3.5 h-3.5" /> : <ArrowDownNarrowWide className="w-3.5 h-3.5" />}
            {scrollDir === 'bottom_up' ? 'Top-Down' : 'Bottom-Up'}
          </button>
          <button
            onClick={() => setShowColumnPanel(prev => !prev)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border rounded-md bg-background hover:bg-muted/40 transition-colors"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Columns
          </button>
        </div>
      </div>

      {/* Column visibility + ordering panel */}
      {showColumnPanel && (
        <div className="border border-border rounded-lg p-3 bg-muted/20">
          <p className="text-xs font-medium text-muted-foreground mb-2">Select and reorder columns:</p>
          <div className="flex flex-wrap gap-2">
            {ACTIVITIES.map(activity => {
              const isVisible = visibleColumns.includes(activity.key);
              const visIdx = visibleColumns.indexOf(activity.key);
              return (
                <div
                  key={activity.key}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded-md border text-xs transition-colors ${
                    isVisible ? 'border-primary/30 bg-primary/5' : 'border-border bg-background'
                  }`}
                >
                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isVisible}
                      onChange={() => toggleColumn(activity.key)}
                      className="w-3.5 h-3.5 rounded border-border accent-primary"
                    />
                    <span className={isVisible ? 'text-foreground font-medium' : 'text-muted-foreground'}>
                      {activity.label}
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
      <div className="overflow-auto border border-border rounded-lg max-h-[40rem]">
        <table className="w-full text-xs border-collapse min-w-max">
          <thead className="sticky top-0 z-10">
            {/* Group header row */}
            <tr className="bg-muted">
              <th rowSpan={2} className="border border-border px-3 py-2 text-left font-semibold text-foreground sticky left-0 bg-muted z-20">{floorPrefixLabel(tower)}</th>
              {orderedGroups.map(g => (
                <th
                  key={g.key}
                  colSpan={2}
                  className={`border border-border px-3 py-2 text-center font-semibold text-foreground ${g.bg}`}
                >
                  {g.label}
                </th>
              ))}

            </tr>
            {/* Sub-header row */}
            <tr className="bg-muted">
              {orderedGroups.flatMap(g =>
                ['Planned', 'Forecast / Actual'].map(sub => (
                  <th key={`${g.key}-${sub}`} className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground">{sub}</th>
                ))
              )}
            </tr>
          </thead>
          <tbody>
            {tableRows.map(r => {
              const isExpanded = expandedLevel === r.level;
              return (
                <Fragment key={r.level}>
                  <tr
                    onClick={() => setExpandedLevel(isExpanded ? null : r.level)}
                    className="bg-card hover:bg-primary/5 cursor-pointer transition-colors"
                  >
                    <td className="border border-border px-3 py-1.5 font-semibold text-foreground sticky left-0 bg-card z-10 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {makeFloorLabel(r.level, tower)}
                        <ChevronRight className={`w-3 h-3 text-muted-foreground transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                      </div>
                    </td>
                    {orderedGroups.flatMap(g => {
                      const cell = r.activities[g.key];
                      return [
                        renderCell(cell.planned.date, 'planned', true),
                        renderMergedCell(cell.actual.date, cell.forecast.date, r.total, cell.actual.count),
                      ];
                    })}

                  </tr>
                  {isExpanded && r.recs.map((unit, idx) => (
                    <tr key={`${r.level}-detail-${idx}`} className="bg-muted/5">
                      <td className="border border-border px-3 py-1.5 text-muted-foreground sticky left-0 bg-muted/5 z-10 whitespace-nowrap pl-6">↳ {unit.flat}</td>
                      {orderedGroups.flatMap(g => {
                        const sch = unit.rec?.factory_schedule?.[g.key] || {};
                        return [
                          renderCell(sch.planned_start, 'planned', true),
                          renderMergedCell(sch.actual_start, sch.forecast_start, 1, sch.actual_start ? 1 : 0),
                        ];
                      })}

                    </tr>
                  ))}
                </Fragment>
              );
            })}
            {tableRows.length === 0 && (
              <tr><td colSpan={totalSubColumns + 1} className="border border-border px-3 py-8 text-center text-muted-foreground">No data — upload factory mapping first.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground italic">Click any {floorPrefixLabel(tower).toLowerCase()} row to expand individual units.</p>
    </div>
  );
}