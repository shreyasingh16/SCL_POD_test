import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Save, Wand2, Copy, AlertTriangle } from 'lucide-react';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

const stripLevelPrefix = (val) => String(val ?? '').replace(/^Level\s*/i, '');
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';

export default function PlatformToApartmentMapping({ tower, platforms, apartmentPlatformMapping, demandPlan: demandPlanProp }) {
  const schedule = tower?.unit_schedule || [];

  const levels = [...new Set(schedule.map(row => row['Level']).filter(Boolean))].sort((a, b) =>
    String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
  );

  // Apartment series = last two digits of flat number (same as Apartment to Platform Mapping)
  const apartmentSeries = [...new Set(
    schedule.map(row => String(row['Flat No'] || '').slice(-2)).filter(Boolean)
  )].sort();

  const [mapping, setMapping] = useState(tower?.platform_apartment_mapping || {});
  const [localDemandPlan, setLocalDemandPlan] = useState(demandPlanProp || tower?.demand_plan || []);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Keep local demand plan in sync with the tower config so priorities entered
  // in the Apartment Type × POD Type Sequence Priority table are reflected here.
  useEffect(() => {
    setLocalDemandPlan(demandPlanProp || tower?.demand_plan || []);
  }, [demandPlanProp, tower?.demand_plan]);

  const [editCell, setEditCell] = useState(null); // { level, series }
  const [editPlatform, setEditPlatform] = useState('');
  const [editPriority, setEditPriority] = useState('');
  const [editPodPriorities, setEditPodPriorities] = useState({}); // { pod_type: string }
  const [propagate, setPropagate] = useState(null); // { series, valueOrClear, sourceLevel }
  const [propagateSelection, setPropagateSelection] = useState({});

  // Check if the candidate value already exists on the same level (excluding the cell being edited)
  const isDuplicate = (level, series, value) => {
    if (!value) return false;
    const levelMap = mapping?.[level] || {};
    return Object.entries(levelMap).some(([k, v]) => k !== series && v === value);
  };
  const candidateValue = editPlatform && editPriority ? `${editPlatform}.${editPriority}` : '';
  const editWarning = editCell && candidateValue ? (isDuplicate(editCell.level, editCell.series, candidateValue) ? `Warning: ${candidateValue} already exists on ${floorPrefixLabel(tower)} ${stripLevelPrefix(editCell.level)}. Applying will clear the other location.` : '') : '';

  // Lookup apartment type and pod types from unit schedule for the selected cell
  const editScheduleRows = editCell
    ? schedule.filter(row =>
        String(row['Level']) === String(editCell.level) &&
        String(row['Flat No'] || '').slice(-2) === editCell.series
      )
    : [];
  const editApartmentType = editScheduleRows.length > 0 ? editScheduleRows[0]['Apartment Type'] : '';
  // Valid POD types for this apartment type from the unit schedule
  const editPodTypes = [...new Set(editScheduleRows.map(r => r['POD Type']).filter(Boolean))].sort();
  // Demand plan lookup: { "apt_type|pod_type": qty }
  const editDemandPlanMap = {};
  localDemandPlan.forEach(dp => {
    if (dp.apt_type && dp.pod_type) {
      editDemandPlanMap[`${dp.apt_type}|${dp.pod_type}`] = dp.qty;
    }
  });
  const editDemandPlanEntries = editCell
    ? editPodTypes.map(podType => ({
        pod_type: podType,
        qty: editDemandPlanMap[`${editApartmentType}|${podType}`] ?? null,
      }))
    : [];
  const editExistingPriority = editCell ? (mapping?.[editCell.level]?.[editCell.series] || '—') : '—';

  // Detect duplicate priority values across POD types in the edit dialog
  const editPodPriorityError = (() => {
    if (!editCell) return '';
    const filled = Object.values(editPodPriorities).filter(v => v !== '' && v != null);
    const dupes = filled.filter((v, i) => filled.indexOf(v) !== i);
    return dupes.length > 0 ? 'This change is applicable only for the respective apartment' : '';
  })();

  if (!platforms.length || !levels.length || !apartmentSeries.length) {
    const missing = [];
    if (!platforms.length) missing.push('Define platforms');
    if (!levels.length || !apartmentSeries.length) missing.push('upload a unit schedule');
    return (
      <div className="border border-dashed border-border rounded-lg p-6 text-center text-xs text-muted-foreground">
        {missing.join(' and ')} in the POD Configurator to see the mapping grid.
      </div>
    );
  }

  // Parse a value like "PF A.1" -> { platform: "PF A", priority: "1" }
  const parseValue = (val) => {
    if (!val) return { platform: '', priority: '' };
    const str = String(val);
    const lastDot = str.lastIndexOf('.');
    if (lastDot > 0) {
      return { platform: str.slice(0, lastDot), priority: str.slice(lastDot + 1) };
    }
    return { platform: '', priority: '' };
  };

  const openEditor = (level, series) => {
    const val = mapping?.[level]?.[series];
    const parsed = parseValue(val);

    // Derive platform number from apartment-to-platform mapping (floor_platform_sequence)
    const fps = apartmentPlatformMapping || {};
    let derivedPlatform = '';
    Object.entries(fps).forEach(([platformIdx, apts]) => {
      if (apts && series in apts) {
        const idx = Number(platformIdx);
        derivedPlatform = platforms[idx]?.name || '';
      }
    });

    setEditPlatform(parsed.platform !== '' ? String(parsed.platform) : derivedPlatform);
    setEditPriority(parsed.priority !== '' ? String(parsed.priority) : '');

    // Initialize POD type priorities from demand plan for all valid POD types of this apartment type
    const scheduleRows = schedule.filter(row =>
      String(row['Level']) === String(level) &&
      String(row['Flat No'] || '').slice(-2) === series
    );
    const aptType = scheduleRows.length > 0 ? scheduleRows[0]['Apartment Type'] : '';
    const podTypesForApt = [...new Set(scheduleRows.map(r => r['POD Type']).filter(Boolean))];
    const demandMap = {};
    localDemandPlan.forEach(dp => {
      if (dp.apt_type && dp.pod_type) {
        demandMap[`${dp.apt_type}|${dp.pod_type}`] = dp.qty;
      }
    });
    const podPriorities = {};
    podTypesForApt.forEach(pt => {
      const qty = demandMap[`${aptType}|${pt}`];
      podPriorities[pt] = qty != null ? String(qty) : '';
    });
    setEditPodPriorities(podPriorities);

    setEditCell({ level, series });
  };

  // Apply a series→value change (or clear) to a single level, clearing duplicates on that level
  const applyToLevel = (prev, level, series, value) => {
    const next = { ...prev };
    if (!next[level]) next[level] = {};
    if (value === null) {
      // Clear
      delete next[level][series];
      if (Object.keys(next[level]).length === 0) delete next[level];
    } else {
      // Clear any other cell on this level that has the same value
      Object.entries(next[level]).forEach(([k, v]) => {
        if (k !== series && v === value) {
          delete next[level][k];
        }
      });
      next[level][series] = value;
    }
    return next;
  };

  const applyEdit = () => {
    if (!editCell) return;
    if (editPodPriorityError) {
      window.alert(editPodPriorityError);
      return;
    }
    const { level, series } = editCell;

    if (editPlatform === '' || editPriority === '') {
      // Clear the cell
      setMapping(prev => applyToLevel(prev, level, series, null));
      setPropagate({ series, valueOrClear: null, sourceLevel: level });
    } else {
      const value = `${editPlatform}.${editPriority}`;
      // If duplicate on same level, prompt user and clear other locations
      if (isDuplicate(level, series, value)) {
        const confirmReplace = window.confirm(
          `${value} already exists on ${floorPrefixLabel(tower)} ${stripLevelPrefix(level)}. Would you like to assign it here instead? The existing entry will be cleared.`
        );
        if (!confirmReplace) return;
      }
      setMapping(prev => applyToLevel(prev, level, series, value));
      setPropagate({ series, valueOrClear: value, sourceLevel: level });
    }

    // Save demand_plan if POD type priorities were edited (update existing + add new entries)
    const updatedDemandPlan = [...localDemandPlan];
    Object.entries(editPodPriorities).forEach(([podType, val]) => {
      const newQty = Number(val);
      if (isNaN(newQty)) return;
      const idx = updatedDemandPlan.findIndex(dp => dp.apt_type === editApartmentType && dp.pod_type === podType);
      if (idx >= 0) {
        if (updatedDemandPlan[idx].qty !== newQty) {
          updatedDemandPlan[idx] = { ...updatedDemandPlan[idx], qty: newQty };
        }
      } else {
        updatedDemandPlan.push({ apt_type: editApartmentType, pod_type: podType, qty: newQty });
      }
    });
    setLocalDemandPlan(updatedDemandPlan);
    base44.entities.Tower.update(tower.id, { demand_plan: updatedDemandPlan });

    setSaved(false);
    setEditCell(null);
  };

  const otherLevels = propagate ? levels.filter(l => l !== propagate.sourceLevel) : [];

  const confirmPropagation = () => {
    if (!propagate) return;
    const { series, valueOrClear } = propagate;
    const selectedLevels = otherLevels.filter(l => propagateSelection[l]);
    if (selectedLevels.length > 0) {
      setMapping(prev => {
        let next = prev;
        selectedLevels.forEach(lvl => {
          // Check for duplicate on each target level before clearing
          if (valueOrClear !== null) {
            const levelMap = next?.[lvl] || {};
            const hasDup = Object.entries(levelMap).some(([k, v]) => k !== series && v === valueOrClear);
            if (hasDup) {
              const ok = window.confirm(
                `${valueOrClear} already exists on ${floorPrefixLabel(tower)} ${stripLevelPrefix(lvl)}. Apply here and clear the other location?`
              );
              if (!ok) return; // skip this level
            }
          }
          next = applyToLevel(next, lvl, series, valueOrClear);
        });
        return next;
      });
      setSaved(false);
    }
    setPropagate(null);
    setPropagateSelection({});
  };

  // Auto-fill is only enabled when both required configs are populated:
  // 1. Apartment Type × POD Type Sequence Priority (demand_plan entries with a qty)
  // 2. Apartment to Platform Mapping (at least one series assigned to a platform)
  const demandPlanReady = (localDemandPlan || []).some(dp => dp.qty != null && dp.qty !== '');
  const platformMappingReady = (() => {
    const fps = apartmentPlatformMapping || tower?.floor_platform_sequence || {};
    return Object.values(fps).some(apts => apts && Object.keys(apts).length > 0);
  })();
  const autoFillReady = demandPlanReady && platformMappingReady;

  const handleAutoFill = () => {
    const fps = apartmentPlatformMapping || tower?.floor_platform_sequence || {};
    const demandPlan = localDemandPlan || [];

    // Reverse map: apartment_series -> { platform_name, sequence } from Apartment to Platform Mapping
    const seriesToPlatform = {};
    const seriesToSequence = {};
    Object.entries(fps).forEach(([platformIdx, apts]) => {
      Object.entries(apts || {}).forEach(([series, seq]) => {
        const idx = Number(platformIdx);
        seriesToPlatform[series] = platforms[idx]?.name || `Platform ${idx + 1}`;
        seriesToSequence[series] = seq;
      });
    });

    // Build series -> apartment type mapping from schedule
    const seriesToAptType = {};
    schedule.forEach(row => {
      const series = String(row['Flat No'] || '').slice(-2);
      const aptType = row['Apartment Type'];
      if (series && aptType) seriesToAptType[series] = aptType;
    });

    // Get min sequence priority per apartment type from demand plan (lower = higher priority)
    const aptTypePriority = {};
    demandPlan.forEach(dp => {
      if (dp.apt_type && dp.qty != null) {
        if (!(dp.apt_type in aptTypePriority) || dp.qty < aptTypePriority[dp.apt_type]) {
          aptTypePriority[dp.apt_type] = dp.qty;
        }
      }
    });

    // Sort apartment series by demand plan priority
    const sortedSeries = [...apartmentSeries].sort((a, b) => {
      const priA = aptTypePriority[seriesToAptType[a]] ?? 999;
      const priB = aptTypePriority[seriesToAptType[b]] ?? 999;
      return priA - priB;
    });

    // Auto-fill mapping for all levels — use the sequence number from Apartment to Platform Mapping
    const next = {};
    levels.forEach(lvl => {
      next[lvl] = {};
      sortedSeries.forEach(series => {
        if (series in seriesToPlatform && series in seriesToSequence) {
          next[lvl][series] = `${seriesToPlatform[series]}.${seriesToSequence[series]}`;
        }
      });
    });

    setMapping(next);
    setSaved(false);
  };

  const handleSaveClick = () => setShowConfirm(true);

  const handleSave = async () => {
    setShowConfirm(false);
    setSaving(true);
    await base44.entities.Tower.update(tower.id, { platform_apartment_mapping: mapping });
    setSaving(false);
    setSaved(true);
  };

  return (
    <div>
      <p className="text-xs font-semibold text-foreground uppercase tracking-wide mb-1">Platform to Apartment Mapping</p>
      <p className="text-xs text-muted-foreground mb-3">
        Assign the platform for each apartment across all {floorPrefixLabel(tower).toLowerCase()}s. {platforms.map(p => p.name).join(', ')}
      </p>
      <div className="overflow-auto border border-border rounded-lg max-h-[32rem]">
        <table className="w-full text-sm border-collapse">
          <thead className="bg-muted/40 sticky top-0 z-10">
            <tr>
              <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground whitespace-nowrap border-r border-border sticky left-0 bg-muted/40 z-20">
                {floorPrefixLabel(tower)}
              </th>
              {apartmentSeries.map(s => (
                <th key={s} className="px-2 py-2 text-xs font-medium text-muted-foreground text-center min-w-[4rem] border-r border-border last:border-r-0">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {levels.map(lvl => (
              <tr key={lvl} className="hover:bg-muted/5">
                <td className="px-3 py-2 text-xs font-medium text-foreground whitespace-nowrap border-r border-border bg-card sticky left-0 z-10">
                  {makeFloorLabel(stripLevelPrefix(lvl), tower)}
                </td>
                {apartmentSeries.map(s => {
                  const val = mapping?.[lvl]?.[s];
                  const isAssigned = val != null && val !== '';
                  return (
                    <td key={s} className="px-0.5 py-0.5 text-center border-r border-border last:border-r-0">
                      <button
                        type="button"
                        disabled={saved}
                        onClick={() => openEditor(lvl, s)}
                        className={`w-14 h-9 flex items-center justify-center text-xs border rounded transition-colors ${
                          isAssigned
                            ? 'border-primary bg-primary/10 text-primary font-semibold hover:bg-primary/20'
                            : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground'
                        }`}
                        title={isAssigned ? `${val} — click to edit` : 'Click to assign'}
                      >
                        {isAssigned ? val : '—'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between mt-3 gap-2">
        <div className="flex items-center gap-3 text-xs">
          <span className={`flex items-center gap-1 ${demandPlanReady ? 'text-emerald-600' : 'text-muted-foreground'}`}>
            {demandPlanReady ? '✓' : '○'} Sequence Priority
          </span>
          <span className={`flex items-center gap-1 ${platformMappingReady ? 'text-emerald-600' : 'text-muted-foreground'}`}>
            {platformMappingReady ? '✓' : '○'} Apartment to Platform Mapping
          </span>
        </div>
        <Button size="sm" variant="outline" onClick={handleAutoFill} disabled={!autoFillReady || saved} className="gap-1.5" title={autoFillReady ? 'Auto-fill mapping' : 'Fill both prerequisites first'}>
          <Wand2 className="w-3.5 h-3.5" />
          Auto-fill
        </Button>
        <Button size="sm" onClick={handleSaveClick} disabled={saving || saved} className="gap-1.5">
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : saved ? 'Saved' : 'Save'}
        </Button>
      </div>

      {/* Edit Cell Dialog */}
      <Dialog open={!!editCell} onOpenChange={(open) => { if (!open) setEditCell(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Mapping</DialogTitle>
            <DialogDescription>
              {editCell ? `${floorPrefixLabel(tower)} ${stripLevelPrefix(editCell.level)} · Apartment series ${editCell.series}` : ''}
            </DialogDescription>
          </DialogHeader>
          {/* Info bar */}
          <div className="flex gap-6 py-3 border-y border-border text-sm">
            <div>
              <span className="text-xs text-muted-foreground uppercase tracking-wide mr-2">Apartment Type:</span>
              <span className="font-medium text-foreground">{editApartmentType || '—'}</span>
            </div>
            <div>
              <span className="text-xs text-muted-foreground uppercase tracking-wide mr-2">Existing:</span>
              <span className="font-medium text-foreground">{editExistingPriority}</span>
            </div>
          </div>
          {/* Two-column layout */}
          <div className="grid grid-cols-2 gap-6 py-2">
            {/* Left: Platform No & Priority */}
            <div className="space-y-4">
              <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Platform & Priority</p>
              <div>
                <label className="text-xs font-semibold text-foreground uppercase tracking-wide mb-1.5 block">Platform Number</label>
                <select
                  className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                  value={editPlatform}
                  onChange={e => setEditPlatform(e.target.value)}
                >
                  <option value="">— Not assigned —</option>
                  {platforms.map((p, i) => (
                    <option key={i} value={p.name}>{p.name} (#{p.priority})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground uppercase tracking-wide mb-1.5 block">Priority (Sequence)</label>
                <input
                  type="number"
                  min="1"
                  className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                  placeholder="e.g. 1"
                  value={editPriority}
                  onChange={e => setEditPriority(e.target.value)}
                />
              </div>
              {editWarning ? (
                <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">{editWarning}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {editPlatform && editPriority ? `Result: ${editPlatform}.${editPriority}` : 'Set both values to assign the cell.'}
                </p>
              )}
            </div>

            {/* Right: POD Types with editable priority from demand plan */}
            <div className="space-y-3">
              <p className="text-xs font-semibold text-foreground uppercase tracking-wide">POD Type Priority</p>
              <p className="text-xs text-muted-foreground -mt-1">From Apartment type → POD type sequence priority</p>
              {editDemandPlanEntries.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">No POD types configured in demand plan for this apartment type.</p>
              ) : (
                <div className="border border-border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40">
                      <tr>
                        <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground">POD Type</th>
                        <th className="text-center px-3 py-2 text-xs font-medium text-muted-foreground w-28">Priority</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {editDemandPlanEntries.map(dp => (
                        <tr key={dp.pod_type} className="bg-card">
                          <td className="px-3 py-2 text-sm font-medium text-foreground">{dp.pod_type}</td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              min="1"
                              className="w-full px-2 py-1.5 text-sm text-center border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                              value={editPodPriorities[dp.pod_type] ?? ''}
                              onChange={e => setEditPodPriorities(prev => ({ ...prev, [dp.pod_type]: e.target.value }))}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {editPodPriorityError && (
                <p className="text-xs text-destructive bg-destructive/5 border border-destructive/20 rounded px-2 py-1.5">
                  {editPodPriorityError}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Edit priority from either side — changes apply on Apply.
              </p>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" size="sm">Cancel</Button>
            </DialogClose>
            <Button size="sm" onClick={applyEdit} disabled={!!editPodPriorityError}>Apply</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Save Dialog */}
      <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Confirm Save
            </DialogTitle>
            <DialogDescription>
              Once saved, the mapping will be locked and cannot be edited. Please verify all assignments are correct before proceeding.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" size="sm">Cancel</Button>
            </DialogClose>
            <Button size="sm" onClick={handleSave} className="gap-1.5">
              <Save className="w-3.5 h-3.5" /> Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

       {/* Propagate to Levels Dialog */}
      <Dialog open={!!propagate} onOpenChange={(open) => { if (!open) { setPropagate(null); setPropagateSelection({}); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Copy className="w-4 h-4" />
              Apply to other levels?
            </DialogTitle>
            <DialogDescription>
              {propagate
                ? `Series ${propagate.series} → ${propagate.valueOrClear === null ? '(cleared)' : propagate.valueOrClear} applied to ${floorPrefixLabel(tower)} ${stripLevelPrefix(propagate.sourceLevel)}. Select additional ${floorPrefixLabel(tower).toLowerCase()}s to copy:`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 overflow-y-auto space-y-1 py-2">
            {otherLevels.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">No other levels available.</p>
            ) : otherLevels.map(lvl => (
              <label key={lvl} className="flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-muted/50 cursor-pointer">
                <Checkbox
                  checked={!!propagateSelection[lvl]}
                  onCheckedChange={(checked) => setPropagateSelection(prev => ({ ...prev, [lvl]: !!checked }))}
                />
                <span className="text-sm text-foreground">{floorPrefixLabel(tower)} {stripLevelPrefix(lvl)}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {mapping?.[lvl]?.[propagate?.series] ? mapping[lvl][propagate.series] : '—'}
                </span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => { setPropagate(null); setPropagateSelection({}); }}>
              Skip
            </Button>
            <Button size="sm" onClick={confirmPropagation}>
              Apply to Selected
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}