import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { fmtDisplay } from './PodWorkflow';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';
import { Search, X, Save, CheckCircle2, Truck, Wrench, ChevronDown, ChevronRight } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogClose,
} from '@/components/ui/dialog';

// Derive production stage for a record based on actual progress
function productionStage(r) {
  if (r.actual_dispatch_date) return 'Dispatch';
  if (r.actual_qc_date) return 'QC';
  if (r.actual_casting_date) return 'Casting';
  if (r.actual_platform_date) return 'Platform';
  if (r.actual_pour_date) return 'Pour';
  return 'Not Started';
}

const STAGE_ORDER = ['Not Started', 'Pour', 'Platform', 'Casting', 'QC', 'Dispatch'];

export default function LevelDetailModal({ level, tower, records, onClose, onRefresh }) {
  const [search, setSearch] = useState('');
  const [filterPodType, setFilterPodType] = useState('');
  const [filterStage, setFilterStage] = useState('');
  const [sortBy, setSortBy] = useState('flat'); // 'flat' | 'pod_type' | 'stage' | 'priority'
  const [collapsedUnits, setCollapsedUnits] = useState({});
  const [editValues, setEditValues] = useState({}); // { [recordId]: { actual_delivery_date, actual_installation_date } }
  const [saving, setSaving] = useState(null); // recordId being saved
  const [savedIds, setSavedIds] = useState({}); // { [recordId]: true }

  const levelRecords = useMemo(
    () => records.filter(r => String(r.level) === String(level)),
    [records, level]
  );

  const podTypes = useMemo(
    () => [...new Set(levelRecords.map(r => r.pod_type).filter(Boolean))].sort(),
    [levelRecords]
  );

  const stages = useMemo(
    () => [...new Set(levelRecords.map(r => productionStage(r)).filter(Boolean))].sort((a, b) => STAGE_ORDER.indexOf(a) - STAGE_ORDER.indexOf(b)),
    [levelRecords]
  );

  const filtered = useMemo(() => {
    let result = levelRecords;

    if (filterPodType) {
      result = result.filter(r => r.pod_type === filterPodType);
    }
    if (filterStage) {
      result = result.filter(r => productionStage(r) === filterStage);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(r =>
        [r.site_tag_number, r.apartment_type, r.flat_number, r.priority, r.pod_type,
         r.delivery_status, r.installation_status]
          .filter(Boolean).some(v => String(v).toLowerCase().includes(q))
      );
    }

    // Sort
    result = [...result];
    if (sortBy === 'pod_type') {
      result.sort((a, b) => (a.pod_type || '').localeCompare(b.pod_type || '') || (a.flat_number || '').localeCompare(b.flat_number || ''));
    } else if (sortBy === 'stage') {
      result.sort((a, b) => STAGE_ORDER.indexOf(productionStage(a)) - STAGE_ORDER.indexOf(productionStage(b)) || (a.flat_number || '').localeCompare(b.flat_number || ''));
    } else if (sortBy === 'priority') {
      result.sort((a, b) => (a.priority ?? 9999) - (b.priority ?? 9999));
    } else {
      result.sort((a, b) => (a.flat_number || '').localeCompare(b.flat_number || '') || (a.pod_type || '').localeCompare(b.pod_type || ''));
    }

    return result;
  }, [levelRecords, search, filterPodType, filterStage, sortBy]);

  // Group filtered records by flat/unit
  const grouped = useMemo(() => {
    const map = {};
    filtered.forEach(r => {
      const key = r.flat_number || '—';
      if (!map[key]) map[key] = [];
      map[key].push(r);
    });
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  }, [filtered]);

  const toggleUnit = (unit) => setCollapsedUnits(prev => ({ ...prev, [unit]: !prev[unit] }));

  const getEditVal = (rec, field) => {
    const edit = editValues[rec.id];
    if (edit && edit[field] !== undefined) return edit[field];
    return rec[field] || '';
  };

  const setEditVal = (recId, field, value) => {
    setEditValues(prev => ({
      ...prev,
      [recId]: { ...(prev[recId] || {}), [field]: value },
    }));
  };

  const handleUpdate = async (rec) => {
    const edit = editValues[rec.id] || {};
    const updates = {};
    if (edit.actual_delivery_date !== undefined) {
      updates.actual_delivery_date = edit.actual_delivery_date || null;
      updates.delivery_status = edit.actual_delivery_date ? 'delivered' : 'pending';
      if (rec.forecast_delivery_date && edit.actual_delivery_date && edit.actual_delivery_date > rec.forecast_delivery_date) {
        updates.delivery_status = 'delayed';
      }
    }
    if (edit.actual_installation_date !== undefined) {
      updates.actual_installation_date = edit.actual_installation_date || null;
      updates.installation_status = edit.actual_installation_date ? 'installed' : 'pending';
      if (rec.forecast_installation_date && edit.actual_installation_date && edit.actual_installation_date > rec.forecast_installation_date) {
        updates.installation_status = 'delayed';
      }
    }
    if (Object.keys(updates).length === 0) return;

    const user = await base44.auth.me().catch(() => null);
    const userName = user?.full_name || user?.email || 'Unknown';
    updates.audit_trail = [...(rec.audit_trail || []), {
      action: 'actual_dates_updated',
      user: userName,
      timestamp: new Date().toISOString(),
      details: Object.entries(updates).filter(([k]) => !['audit_trail', 'delivery_status', 'installation_status'].includes(k)).map(([k, v]) => `${k}: ${v || 'cleared'}`).join(', '),
    }];

    setSaving(rec.id);
    try {
      await base44.entities.PodWorkflow.update(rec.id, updates);
      setSavedIds(prev => ({ ...prev, [rec.id]: true }));
      setTimeout(() => setSavedIds(prev => ({ ...prev, [rec.id]: false })), 2000);
      onRefresh();
    } catch (e) {
      // bubble up visually
    }
    setSaving(null);
  };

  const STATUS_BADGE = {
    pending: 'bg-slate-100 text-slate-600',
    delivered: 'bg-blue-100 text-blue-700',
    installed: 'bg-blue-600 text-white',
    delayed: 'bg-red-100 text-red-700',
  };

  return (
    <Dialog open={!!level} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-5xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-primary" />
            Update Actual Dates — {makeFloorLabel(level, tower)}
          </DialogTitle>
          <DialogDescription>
            {levelRecords.length} POD units on this {floorPrefixLabel(tower)}. Edit actual dates inline and click Update.
          </DialogDescription>
        </DialogHeader>

        {/* Search + Filters */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by Pod Tag, Typology, Flat, Priority, Status..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm border border-border rounded-md bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label className="text-[10px] text-muted-foreground block mb-0.5">POD Type</label>
              <select
                value={filterPodType}
                onChange={e => setFilterPodType(e.target.value)}
                className="px-2 py-1.5 text-xs border border-border rounded bg-background"
              >
                <option value="">All</option>
                {podTypes.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground block mb-0.5">Stage</label>
              <select
                value={filterStage}
                onChange={e => setFilterStage(e.target.value)}
                className="px-2 py-1.5 text-xs border border-border rounded bg-background"
              >
                <option value="">All</option>
                {stages.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground block mb-0.5">Sort By</label>
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
                className="px-2 py-1.5 text-xs border border-border rounded bg-background"
              >
                <option value="flat">Flat / Unit</option>
                <option value="pod_type">POD Type</option>
                <option value="stage">Production Stage</option>
                <option value="priority">Priority</option>
              </select>
            </div>
            {(filterPodType || filterStage || search) && (
              <button
                onClick={() => { setFilterPodType(''); setFilterStage(''); setSearch(''); }}
                className="text-xs text-muted-foreground hover:text-foreground underline mt-4"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Grouped table */}
        <div className="flex-1 overflow-auto border border-border rounded-lg">
          <table className="w-full text-xs border-collapse min-w-max">
            <thead className="bg-muted sticky top-0 z-10">
              <tr>
                <th className="border border-border px-2 py-2 text-left font-medium text-muted-foreground w-10">#</th>
                <th className="border border-border px-2 py-2 text-left font-medium text-muted-foreground">Site Pod Tag</th>
                <th className="border border-border px-2 py-2 text-center font-medium text-muted-foreground">Priority</th>
                <th className="border border-border px-2 py-2 text-left font-medium text-muted-foreground">Typology</th>
                <th className="border border-border px-2 py-2 text-left font-medium text-muted-foreground">Flat</th>
                <th className="border border-border px-2 py-2 text-left font-medium text-muted-foreground">POD Type</th>
                <th className="border border-border px-2 py-2 text-center font-medium text-muted-foreground">Stage</th>
                <th className="border border-border px-2 py-2 text-left font-medium text-muted-foreground bg-blue-50/60">Planned Delivery</th>
                <th className="border border-border px-2 py-2 text-left font-medium text-muted-foreground bg-blue-50/60">Planned Install</th>
                <th className="border border-border px-2 py-2 text-left font-medium text-muted-foreground bg-amber-50">Forecast Delivery</th>
                <th className="border border-border px-2 py-2 text-left font-medium text-muted-foreground bg-amber-50">Forecast Install</th>
                <th className="border border-border px-2 py-2 text-left font-medium text-muted-foreground">Actual Install</th>
                <th className="border border-border px-2 py-2 text-center font-medium text-muted-foreground">Status</th>
                <th className="border border-border px-2 py-2 text-center font-medium text-muted-foreground">Action</th>
              </tr>
            </thead>
            <tbody>
              {grouped.map(([unit, unitRecords]) => {
                const isCollapsed = collapsedUnits[unit];
                let rowNum = 0;
                return (
                  <React.Fragment key={unit}>
                    {/* Unit group header row */}
                    <tr className="bg-primary/5">
                      <td colSpan={14} className="border border-border px-3 py-1.5">
                        <button
                          onClick={() => toggleUnit(unit)}
                          className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
                        >
                          {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          Unit {unit}
                          <span className="text-muted-foreground font-normal">· {unitRecords.length} POD{unitRecords.length !== 1 ? 's' : ''}</span>
                        </button>
                      </td>
                    </tr>
                    {!isCollapsed && unitRecords.map((r) => {
                      rowNum++;
                      const isSaved = savedIds[r.id];
                      const isSaving = saving === r.id;
                      const dStatus = r.delivery_status || 'pending';
                      const iStatus = r.installation_status || 'pending';
                      const stage = productionStage(r);
                      return (
                        <tr key={r.id} className="bg-card hover:bg-muted/10">
                          <td className="border border-border px-2 py-1.5 text-muted-foreground text-center">{rowNum}</td>
                          <td className="border border-border px-2 py-1.5 font-mono text-primary whitespace-nowrap">{r.site_tag_number}</td>
                          <td className="border border-border px-2 py-1.5 text-center font-medium">{r.priority ?? '—'}</td>
                          <td className="border border-border px-2 py-1.5 whitespace-nowrap">{r.apartment_type || '—'}</td>
                          <td className="border border-border px-2 py-1.5">{r.flat_number || '—'}</td>
                          <td className="border border-border px-2 py-1.5 whitespace-nowrap">{r.pod_type || '—'}</td>
                          <td className="border border-border px-2 py-1.5 text-center whitespace-nowrap">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] leading-none ${stage === 'Not Started' ? 'bg-slate-100 text-slate-500' : 'bg-blue-100 text-blue-700'}`}>
                              {stage}
                            </span>
                          </td>
                          <td className="border border-border px-2 py-1.5 whitespace-nowrap bg-blue-50/30 text-muted-foreground">{fmtDisplay(r.factory_schedule?.dispatch?.planned_finish)}</td>
                          <td className="border border-border px-2 py-1.5 whitespace-nowrap bg-blue-50/30 text-muted-foreground">{fmtDisplay(r.factory_schedule?.site_requirement?.planned_start || r.slab_casting_date)}</td>
                          <td className="border border-border px-2 py-1.5 whitespace-nowrap bg-amber-50/50 text-muted-foreground">{fmtDisplay(r.forecast_delivery_date)}</td>
                          <td className="border border-border px-2 py-1.5 whitespace-nowrap bg-amber-50/50 text-muted-foreground">{fmtDisplay(r.forecast_installation_date)}</td>
                          <td className="border border-border px-1 py-1">
                            <input
                              type="date"
                              value={getEditVal(r, 'actual_installation_date')}
                              onChange={e => setEditVal(r.id, 'actual_installation_date', e.target.value)}
                              className="w-full px-1.5 py-1 text-xs border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                            />
                          </td>
                          <td className="border border-border px-2 py-1.5 text-center">
                            <div className="flex flex-col gap-0.5 items-center">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] leading-none ${STATUS_BADGE[dStatus] || ''}`}>
                                <Truck className="w-2.5 h-2.5 inline mr-0.5" />{dStatus}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded text-[10px] leading-none ${STATUS_BADGE[iStatus] || ''}`}>
                                <Wrench className="w-2.5 h-2.5 inline mr-0.5" />{iStatus}
                              </span>
                            </div>
                          </td>
                          <td className="border border-border px-2 py-1.5 text-center">
                            <button
                              onClick={() => handleUpdate(r)}
                              disabled={isSaving}
                              className={`px-3 py-1 text-xs font-medium rounded transition-colors flex items-center gap-1 mx-auto ${
                                isSaved
                                  ? 'bg-green-600 text-white'
                                  : 'bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50'
                              }`}
                            >
                              {isSaved ? <><CheckCircle2 className="w-3 h-3" /> Saved</> : isSaving ? 'Saving...' : 'Update'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                );
              })}
              {grouped.length === 0 && (
                <tr><td colSpan={14} className="border border-border px-3 py-6 text-center text-muted-foreground">No units found</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end pt-3">
          <DialogClose asChild>
            <button className="px-4 py-2 text-sm font-medium text-foreground bg-secondary rounded-md hover:bg-secondary/80 transition-colors">
              Close
            </button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}