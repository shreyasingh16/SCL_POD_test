import { useMemo, useState, useEffect, Fragment } from 'react';
import { format, addDays, parseISO, differenceInCalendarDays } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Save, Send, ArrowUpNarrowWide, ArrowDownNarrowWide } from 'lucide-react';
import { calculateSlabCastingPourDates, calculateFloorClearancePourDates } from '@/lib/dateCalculations';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';
import { base44 } from '@/api/base44Client';

const fmt = (d) => d ? format(d, 'dd-MMM-yy') : '—';

function addWorkingDays(startDate, days) {
  let date = new Date(startDate);
  let added = 0;
  while (added < days) {
    date = addDays(date, 1);
    const dow = date.getDay();
    if (dow !== 5 && dow !== 6) added++;
  }
  return date;
}

// Inline editable date input
function EditableDate({ value, onSave }) {
  const [editing, setEditing] = useState(false);
  const [localVal, setLocalVal] = useState(value ? format(parseISO(value), 'yyyy-MM-dd') : '');

  useEffect(() => {
    setLocalVal(value ? format(parseISO(value), 'yyyy-MM-dd') : '');
  }, [value]);

  if (editing) {
    return (
      <input
        type="date"
        className="w-28 px-1 py-0.5 text-xs border border-primary rounded bg-white focus:outline-none"
        value={localVal}
        autoFocus
        onChange={e => setLocalVal(e.target.value)}
        onBlur={() => {
          setEditing(false);
          onSave(localVal || null);
        }}
      />
    );
  }

  return (
    <span
      className="cursor-pointer hover:text-primary hover:underline whitespace-nowrap select-none"
      onClick={() => setEditing(true)}
    >
      {value ? fmt(parseISO(value)) : <span className="text-muted-foreground hover:text-primary">—</span>}
    </span>
  );
}

// Inline editable number input
function EditableNumber({ value, onSave }) {
  const [editing, setEditing] = useState(false);
  const [localVal, setLocalVal] = useState(value ?? '');

  useEffect(() => { setLocalVal(value ?? ''); }, [value]);

  if (editing) {
    return (
      <input
        type="number"
        min={1}
        className="w-14 px-1 py-0.5 text-xs border border-primary rounded bg-white focus:outline-none"
        value={localVal}
        autoFocus
        onChange={e => setLocalVal(e.target.value)}
        onBlur={() => {
          setEditing(false);
          onSave(localVal ? Number(localVal) : null);
        }}
      />
    );
  }

  return (
    <span
      className="cursor-pointer hover:text-primary hover:underline select-none"
      onClick={() => setEditing(true)}
    >
      {value ?? <span className="text-muted-foreground hover:text-primary">—</span>}
    </span>
  );
}

export default function FloorSchedule({ tower, project, pours: initialPours = [], mode = 'slab', onPourChange }) {
  const [pours, setPours] = useState(initialPours);
  const [saving, setSaving] = useState(false);
  const [savedAll, setSavedAll] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [scrollDir, setScrollDir] = useState('bottom_up');

  useEffect(() => { setPours(initialPours); }, [initialPours]);

  const totalFloors = tower?.total_floors || 0;
  const floorStart = tower?.floor_number_start ?? 1;
  const floorDuration = tower?.floor_duration_days || 7;
  const poursPerFloor = tower?.pours_per_floor || 1;
  const firstFloorStartDate = tower?.first_floor_start_date || project?.start_date;
  const floorClearanceDuration = tower?.floor_clearance_duration;
  const defaultPourDur = floorClearanceDuration
    ? floorClearanceDuration
    : Math.max(1, Math.floor(floorDuration / poursPerFloor));

  // Resolve pour record for a given floor+pour number
  const getPour = (levelNum, pourNum) =>
    pours.find(p => p.floor_number === levelNum && p.pour_number === pourNum);

  // Get actual/forecast values from pour record
  const getActual = (pour) => {
    if (!pour) return { start: null, finish: null, dur: null };
    const startStr = pour.actual_date || null;
    const dur = pour.actual_duration ?? defaultPourDur;
    if (!startStr) return { start: null, finish: null, dur: null };
    const startDate = parseISO(startStr);
    const finishDate = addDays(startDate, dur - 1);
    return { start: startStr, finish: format(finishDate, 'yyyy-MM-dd'), dur };
  };

  // Get clearance actual/forecast values (separate from slab)
  // Duration always defaults to tower's floor_clearance_duration config, even without a start date
  const getClearanceActual = (pour) => {
    const dur = pour?.clearance_actual_duration ?? defaultPourDur;
    const startStr = pour?.clearance_actual_date || null;
    if (!startStr) return { start: null, finish: null, dur };
    const startDate = parseISO(startStr);
    const finishDate = addDays(startDate, dur - 1);
    return { start: startStr, finish: format(finishDate, 'yyyy-MM-dd'), dur };
  };

  // Save or create a pour record
  const upsertPour = async (levelNum, pourNum, fields) => {
    const existing = getPour(levelNum, pourNum);
    if (existing) {
      const updated = await base44.entities.Pour.update(existing.id, fields);
      const merged = { ...existing, ...updated, ...fields };
      setPours(prev => prev.map(p => p.id === existing.id ? merged : p));
      onPourChange && onPourChange(merged);
      return updated;
    } else {
      const created = await base44.entities.Pour.create({
        project_id: tower.project_id,
        tower_id: tower.id,
        floor_number: levelNum,
        pour_number: pourNum,
        ...fields,
      });
      setPours(prev => [...prev, created]);
      onPourChange && onPourChange(created);
      return created;
    }
  };

  const handleStartSave = async (levelNum, pourNum, newStartStr) => {
    const pour = getPour(levelNum, pourNum);
    const dur = pour?.actual_duration ?? defaultPourDur;
    await upsertPour(levelNum, pourNum, { actual_date: newStartStr, actual_duration: dur });
  };

  const handleFinishSave = async (levelNum, pourNum, newFinishStr) => {
    const pour = getPour(levelNum, pourNum);
    const startStr = pour?.actual_date;
    if (!startStr || !newFinishStr) return;
    const newDur = differenceInCalendarDays(parseISO(newFinishStr), parseISO(startStr)) + 1;
    if (newDur < 1) return;
    await upsertPour(levelNum, pourNum, { actual_duration: newDur });
  };

  const handleDurSave = async (levelNum, pourNum, newDur) => {
    if (!newDur || newDur < 1) return;
    await upsertPour(levelNum, pourNum, { actual_duration: newDur });
  };

  // Baseline duration edit — updates duration_override so baseline dates recalculate
  const handleBaselineDurSave = async (levelNum, pourNum, newDur) => {
    if (!newDur || newDur < 1) return;
    await upsertPour(levelNum, pourNum, { duration_override: newDur });
  };

  // Clearance-specific handlers (separate fields)
  const handleClearanceStartSave = async (levelNum, pourNum, newStartStr) => {
    const pour = getPour(levelNum, pourNum);
    const dur = pour?.clearance_actual_duration ?? defaultPourDur;
    await upsertPour(levelNum, pourNum, { clearance_actual_date: newStartStr, clearance_actual_duration: dur });
  };

  const handleClearanceFinishSave = async (levelNum, pourNum, newFinishStr) => {
    const pour = getPour(levelNum, pourNum);
    const startStr = pour?.clearance_actual_date;
    if (!startStr || !newFinishStr) return;
    const newDur = differenceInCalendarDays(parseISO(newFinishStr), parseISO(startStr)) + 1;
    if (newDur < 1) return;
    await upsertPour(levelNum, pourNum, { clearance_actual_duration: newDur });
  };

  const handleClearanceDurSave = async (levelNum, pourNum, newDur) => {
    if (!newDur || newDur < 1) return;
    await upsertPour(levelNum, pourNum, { clearance_actual_duration: newDur });
  };

  // Save all pour records in bulk
  const handleSaveAll = async () => {
    setSaving(true);
    const updates = pours
      .filter(p => p.id)
      .map(p => ({ id: p.id, planned_date: p.planned_date, duration_override: p.duration_override, actual_date: p.actual_date, actual_duration: p.actual_duration }));
    if (updates.length) {
      await base44.entities.Pour.bulkUpdate(updates);
    }
    setSaving(false);
    setSavedAll(true);
    setTimeout(() => setSavedAll(false), 3000);
  };

  // Save all clearance pour records in bulk (separate from slab)
  const handleClearanceSaveAll = async () => {
    setSaving(true);
    const updates = pours
      .filter(p => p.id)
      .map(p => ({ id: p.id, clearance_actual_date: p.clearance_actual_date, clearance_actual_duration: p.clearance_actual_duration }));
    if (updates.length) {
      await base44.entities.Pour.bulkUpdate(updates);
    }
    setSaving(false);
    setSavedAll(true);
    setTimeout(() => setSavedAll(false), 3000);
  };

  // Copy Baseline Start/Finish/Dur into Actual/Forecast for all pours
  const handleSubmit = async () => {
    setSubmitting(true);
    const levels = Object.keys(slabPourDates).map(Number);
    for (const levelNum of levels) {
      const pourData = slabPourDates[levelNum] || {};
      for (const [pourStr, dates] of Object.entries(pourData)) {
        const pourNum = Number(pourStr);
        if (dates.start) {
          await upsertPour(levelNum, pourNum, {
            planned_date: dates.start,
            actual_date: dates.start,
            duration_override: dates.dur,
          });
        }
      }
    }
    setSubmitting(false);
    setSubmitted(true);
    setTimeout(() => setSubmitted(false), 3000);
  };

  // Submit clearance data separately (locks clearance baseline)
  const handleClearanceSubmit = async () => {
    setSubmitting(true);
    const levelsData = Object.keys(clearancePourDates).map(Number);
    for (const levelNum of levelsData) {
      const pourData = clearancePourDates[levelNum] || {};
      for (const [pourStr, dates] of Object.entries(pourData)) {
        const pourNum = Number(pourStr);
        if (dates.start) {
          await upsertPour(levelNum, pourNum, {
            clearance_actual_date: dates.start,
            clearance_actual_duration: dates.dur,
          });
        }
      }
    }
    setSubmitting(false);
    setSubmitted(true);
    setTimeout(() => setSubmitted(false), 3000);
  };

  // Tower with resolved start date (falls back to project master start date)
  const towerWithStart = useMemo(() => ({
    ...tower,
    first_floor_start_date: firstFloorStartDate,
  }), [tower, firstFloorStartDate]);

  // Calculate slab casting dates using chain logic: Start(N) = Finish(N-1) + 1
  const slabPourDates = useMemo(() => calculateSlabCastingPourDates(towerWithStart, pours), [towerWithStart, pours]);
  // Calculate floor clearance dates from slab casting + lag config
  const clearancePourDates = useMemo(() => calculateFloorClearancePourDates(towerWithStart, slabPourDates, pours), [towerWithStart, slabPourDates, pours]);

  const levels = useMemo(() => {
    if (!totalFloors || !firstFloorStartDate) return [];
    const pourDates = mode === 'clearance' ? clearancePourDates : slabPourDates;
    const result = [];
    for (let i = 0; i < totalFloors; i++) {
      const levelNum = floorStart + i;
      const levelData = pourDates[levelNum] || {};
      const pourData = [];
      for (let p = 1; p <= poursPerFloor; p++) {
        const pd = levelData[p] || {};
        pourData.push({
          pourNum: p,
          baselineStart: pd.start ? parseISO(pd.start) : null,
          baselineFinish: pd.finish ? parseISO(pd.finish) : null,
          baselineDur: pd.dur || defaultPourDur,
        });
      }
      result.push({ levelNum, pourData });
    }
    return result.sort((a, b) => scrollDir === 'bottom_up' ? b.levelNum - a.levelNum : a.levelNum - b.levelNum);
  }, [totalFloors, firstFloorStartDate, floorStart, poursPerFloor, defaultPourDur, mode, slabPourDates, clearancePourDates, scrollDir]);

  // Determine if all pours have already been submitted (actual_date set)
  const allSubmitted = useMemo(() => {
    if (!levels.length) return false;
    return levels.every(({ levelNum, pourData }) =>
      pourData.every(({ pourNum }) => {
        const pour = getPour(levelNum, pourNum);
        return !!pour?.actual_date;
      })
    );
  }, [levels, pours]);

  // Determine if all clearance pours have been submitted
  const clearanceAllSubmitted = useMemo(() => {
    if (!levels.length) return false;
    return levels.every(({ levelNum, pourData }) =>
      pourData.every(({ pourNum }) => {
        const pour = getPour(levelNum, pourNum);
        return !!pour?.clearance_actual_date;
      })
    );
  }, [levels, pours]);

  if (!firstFloorStartDate || totalFloors === 0) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        Configure Total Floors and First Floor Start Date in Tower Configurator to see the schedule.
      </div>
    );
  }

  const pourHeaders = Array.from({ length: poursPerFloor }, (_, i) => i + 1);

  return (
    <div className="overflow-x-auto">
      <div className="flex items-center justify-between mb-2 px-1">
        <p className="text-xs text-muted-foreground italic">Baseline is auto-calculated from tower config. You can override the Dur'n column before submitting. Dates recalculate automatically.</p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setScrollDir(d => d === 'bottom_up' ? 'top_down' : 'bottom_up')}
          className="gap-1.5 shrink-0"
        >
          {scrollDir === 'bottom_up' ? <ArrowUpNarrowWide className="w-3.5 h-3.5" /> : <ArrowDownNarrowWide className="w-3.5 h-3.5" />}
          {scrollDir === 'bottom_up' ? 'Top-Down' : 'Bottom-Up'}
        </Button>
      </div>
      <table className="w-full text-xs border-collapse min-w-max">
        <thead>
          <tr className="bg-primary/10">
            <th className="border border-border px-3 py-2 text-left font-semibold text-foreground sticky left-0 bg-primary/10 z-10" rowSpan={3}>
              {floorPrefixLabel(tower)}
            </th>
            {pourHeaders.map(p => (
              <th key={p} colSpan={6} className="border border-border px-3 py-2 text-center font-semibold text-foreground">
                {mode === 'clearance' ? 'Floor Clearance' : 'Slab Casting Dates'} - Pour {p}
              </th>
            ))}
          </tr>
          <tr>
            {pourHeaders.map(p => (
              <Fragment key={`r2-${p}`}>
                <th colSpan={3} className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-blue-50">
                  Baseline
                </th>
                <th colSpan={3} className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-amber-50">
                  Actual / Forecast
                </th>
              </Fragment>
            ))}
          </tr>
          <tr className="text-muted-foreground">
            {pourHeaders.map(p => (
              <Fragment key={`r3-${p}`}>
                <th className="border border-border px-3 py-1.5 font-medium bg-blue-50/60">Start</th>
                <th className="border border-border px-3 py-1.5 font-medium bg-blue-50/60">Finish</th>
                <th className="border border-border px-3 py-1.5 font-medium bg-blue-50/60">Dur'n</th>
                <th className="border border-border px-3 py-1.5 font-medium bg-amber-50/60">Start</th>
                <th className="border border-border px-3 py-1.5 font-medium bg-amber-50/60">Finish</th>
                <th className="border border-border px-3 py-1.5 font-medium bg-amber-50/60">Dur'n</th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {levels.map(({ levelNum, pourData }, rowIdx) => (
            <tr key={levelNum} className={rowIdx % 2 === 0 ? 'bg-card' : 'bg-muted/10'}>
              <td className="border border-border px-3 py-2 font-medium text-foreground sticky left-0 bg-inherit z-10">
                {makeFloorLabel(levelNum, tower)}
              </td>
              {pourData.map(({ pourNum, baselineStart, baselineFinish, baselineDur }) => {
                const pour = getPour(levelNum, pourNum);
                const actual = getActual(pour);
                const clearanceActual = getClearanceActual(pour);
                return (
                  <Fragment key={`${levelNum}-${pourNum}`}>
                    <td className="border border-border px-3 py-2 text-center whitespace-nowrap bg-blue-50/30 text-muted-foreground">
                      {fmt(baselineStart)}
                    </td>
                    <td className="border border-border px-3 py-2 text-center whitespace-nowrap bg-blue-50/30 text-muted-foreground">
                      {fmt(baselineFinish)}
                    </td>
                    <td className="border border-border px-2 py-1.5 text-center bg-blue-50/30">
                      <EditableNumber
                        value={baselineDur}
                        onSave={(v) => handleBaselineDurSave(levelNum, pourNum, v)}
                      />
                    </td>
                    {mode === 'clearance' ? (
                      <>
                        <td className="border border-border px-2 py-1.5 text-center bg-amber-50/30">
                          <EditableDate
                            value={clearanceActual.start}
                            onSave={(v) => handleClearanceStartSave(levelNum, pourNum, v)}
                          />
                        </td>
                        <td className="border border-border px-2 py-1.5 text-center bg-amber-50/30">
                          <EditableDate
                            value={clearanceActual.finish}
                            onSave={(v) => handleClearanceFinishSave(levelNum, pourNum, v)}
                          />
                        </td>
                        <td className="border border-border px-2 py-1.5 text-center bg-amber-50/30">
                          <EditableNumber
                            value={clearanceActual.dur}
                            onSave={(v) => handleClearanceDurSave(levelNum, pourNum, v)}
                          />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="border border-border px-2 py-1.5 text-center bg-amber-50/30">
                          <EditableDate
                            value={actual.start}
                            onSave={(v) => handleStartSave(levelNum, pourNum, v)}
                          />
                        </td>
                        <td className="border border-border px-2 py-1.5 text-center bg-amber-50/30">
                          <EditableDate
                            value={actual.finish}
                            onSave={(v) => handleFinishSave(levelNum, pourNum, v)}
                          />
                        </td>
                        <td className="border border-border px-2 py-1.5 text-center bg-amber-50/30">
                          <EditableNumber
                            value={actual.dur}
                            onSave={(v) => handleDurSave(levelNum, pourNum, v)}
                          />
                        </td>
                      </>
                    )}
                  </Fragment>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex justify-end gap-2 mt-4 px-1">
        <Button size="sm" variant="outline" onClick={mode === 'clearance' ? handleClearanceSaveAll : handleSaveAll} disabled={saving} className="gap-1.5">
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : savedAll ? 'Saved ✓' : 'Save'}
        </Button>
        <Button size="sm" onClick={mode === 'clearance' ? handleClearanceSubmit : handleSubmit} disabled={submitting || (mode === 'clearance' ? clearanceAllSubmitted : allSubmitted)} className="gap-1.5">
          <Send className="w-3.5 h-3.5" />
          {submitting ? 'Submitting...' : (mode === 'clearance' ? clearanceAllSubmitted : allSubmitted) ? 'Submitted ✓' : 'Submit'}
        </Button>
      </div>
    </div>
  );
}