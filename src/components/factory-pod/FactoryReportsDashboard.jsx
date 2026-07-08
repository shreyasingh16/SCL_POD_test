import { useState, useMemo } from 'react';
import { Filter, X } from 'lucide-react';
import { enrichSchedule, sortLevels, recStatus } from './factoryReportsUtils';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';
import LevelSummaryTable from './LevelSummaryTable';
import UnitSummaryTable from './UnitSummaryTable';
import DetailedDataView from './DetailedDataView';

export default function FactoryReportsDashboard({ tower, records }) {
  const [filters, setFilters] = useState({ level: '', typology: '', status: '' });

  // One enriched row per uploaded Unit Schedule row, overlaid with the
  // matching Factory Mapping (PodWorkflow) record.
  const rows = useMemo(() => enrichSchedule(tower, records), [tower, records]);

  // Levels: configured floors merged with any levels present in the uploads.
  const levels = useMemo(() => {
    const set = new Set();
    const start = tower?.floor_number_start ?? 1;
    const count = tower?.total_floors || 0;
    if (count > 0) for (let i = 0; i < count; i++) set.add(String(start + i));
    rows.forEach(r => r.lvl && set.add(r.lvl));
    return sortLevels([...set]);
  }, [tower, rows]);

  const typologies = useMemo(() =>
    [...new Set(rows.map(r => r.typ).filter(Boolean))].sort(),
    [rows]);

  // Apply filters
  const filteredRows = useMemo(() => {
    return rows.filter(r => {
      if (filters.level && r.lvl !== filters.level) return false;
      if (filters.typology && r.typ !== filters.typology) return false;
      if (filters.status && recStatus(r.rec) !== filters.status) return false;
      return true;
    });
  }, [rows, filters]);

  const kpis = useMemo(() => {
    const total = filteredRows.length;
    const by = { not_started: 0, in_progress: 0, completed: 0, dispatched: 0 };
    filteredRows.forEach(r => { by[recStatus(r.rec)]++; });
    return { total, ...by };
  }, [filteredRows]);

  const hasActiveFilters = filters.level || filters.typology || filters.status;

  if (rows.length === 0 && !(tower?.total_floors)) {
    return (
      <div className="border border-dashed border-border rounded-lg p-10 text-center text-sm text-muted-foreground">
        Configure the tower floors and upload a unit schedule to see the factory reports.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-foreground">Factory Reports — {tower?.name || '—'}</h2>
        <p className="text-xs text-muted-foreground mt-0.5">Summary of data uploaded via Unit Schedule and Factory Mapping</p>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Kpi label="Total PODs" value={kpis.total} dot="bg-foreground/70" />
        <Kpi label="Not Started" value={kpis.not_started} dot="bg-gray-400" />
        <Kpi label="In Progress" value={kpis.in_progress} dot="bg-orange-500" />
        <Kpi label="Completed" value={kpis.completed} dot="bg-green-500" />
        <Kpi label="Dispatched" value={kpis.dispatched} dot="bg-blue-500" />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 pb-3 border-b border-border">
        <Filter className="w-4 h-4 text-muted-foreground" />
        <select value={filters.level} onChange={e => setFilters(p => ({ ...p, level: e.target.value }))}
          className="px-3 py-1.5 text-sm border border-border rounded bg-background text-foreground">
          <option value="">All {floorPrefixLabel(tower)}s</option>
          {levels.map(l => <option key={l} value={l}>{makeFloorLabel(l, tower)}</option>)}
        </select>
        <select value={filters.typology} onChange={e => setFilters(p => ({ ...p, typology: e.target.value }))}
          className="px-3 py-1.5 text-sm border border-border rounded bg-background text-foreground">
          <option value="">All POD Types</option>
          {typologies.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={filters.status} onChange={e => setFilters(p => ({ ...p, status: e.target.value }))}
          className="px-3 py-1.5 text-sm border border-border rounded bg-background text-foreground">
          <option value="">All Status</option>
          <option value="not_started">Not Started</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="dispatched">Dispatched</option>
        </select>
        {hasActiveFilters && (
          <button onClick={() => setFilters({ level: '', typology: '', status: '' })}
            className="px-3 py-1.5 text-xs font-medium text-primary hover:text-primary/80 flex items-center gap-1.5">
            <X className="w-3.5 h-3.5" /> Clear Filters
          </button>
        )}
      </div>

      {filteredRows.length === 0 ? (
        <div className="border border-dashed border-border rounded-lg p-10 text-center text-sm text-muted-foreground">
          No data matches the selected filters.
        </div>
      ) : null}
    </div>
  );
}

function Kpi({ label, value, dot }) {
  return (
    <div className="border border-border rounded-lg bg-card px-4 py-3">
      <div className="flex items-center gap-2">
        <span className={`w-2.5 h-2.5 rounded-sm ${dot}`} />
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <p className="text-xl font-semibold text-foreground mt-1">{value}</p>
    </div>
  );
}