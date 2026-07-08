import { useState, useMemo } from 'react';
import { Truck, FileBarChart, Table2, Layers, ListTree, Filter, X } from 'lucide-react';
import LevelSummaryTable from '@/components/factory-pod/LevelSummaryTable';
import TypologySummaryTable from '@/components/factory-pod/TypologySummaryTable';
import UnitSummaryTable from '@/components/factory-pod/UnitSummaryTable';
import DetailedDataView from '@/components/factory-pod/DetailedDataView';
import DeliveryTab from './DeliveryTab';
import LevelMultiSelect from '@/components/LevelMultiSelect';
import { enrichSchedule, sortLevels, recStatus } from '@/components/factory-pod/factoryReportsUtils';
import { floorPrefixLabel } from '@/lib/floorLabel';

export default function FactoryReports({ tower, records }) {
  const [tab, setTab] = useState('levelsummary');
  const [filters, setFilters] = useState({ levels: [], typology: '', status: '' });

  const rows = useMemo(() => enrichSchedule(tower, records), [tower, records]);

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

  const hasActiveFilters = (filters.levels && filters.levels.length > 0) || filters.typology || filters.status;

  const tabs = [
    { key: 'levelsummary', label: `${floorPrefixLabel(tower)} Summary`, icon: Layers },
    { key: 'typology', label: 'Typology', icon: FileBarChart },
    { key: 'unitsummary', label: 'Unit Summary', icon: Table2 },
    { key: 'detaileddata', label: 'Detailed Data', icon: ListTree },
    { key: 'delivery', label: 'Delivery', icon: Truck },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-base font-semibold text-foreground">Factory Reports — {tower?.name || '—'}</h2>
        <p className="text-xs text-muted-foreground mt-0.5">Summary of data uploaded via Unit Schedule and Factory Mapping</p>
      </div>

      {/* Tab bar */}
      <div className="flex items-center border-b border-border">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === key
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 pb-3 border-b border-border">
        <Filter className="w-4 h-4 text-muted-foreground" />
        <LevelMultiSelect
          levels={levels}
          selected={filters.levels || []}
          onChange={(levels) => setFilters(p => ({ ...p, levels }))}
          tower={tower}
        />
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
          <button onClick={() => setFilters({ levels: [], typology: '', status: '' })}
            className="px-3 py-1.5 text-xs font-medium text-primary hover:text-primary/80 flex items-center gap-1.5">
            <X className="w-3.5 h-3.5" /> Clear Filters
          </button>
        )}
      </div>

      {tab === 'levelsummary' && <LevelSummaryTable levels={levels} typologies={typologies} rows={rows.filter(r => applyFilters(r, filters))} tower={tower} />}
      {tab === 'typology' && <TypologySummaryTable typologies={typologies} rows={rows.filter(r => applyFilters(r, filters))} />}
      {tab === 'unitsummary' && <UnitSummaryTable levels={levels} typologies={typologies} rows={rows.filter(r => applyFilters(r, filters))} tower={tower} />}
      {tab === 'detaileddata' && <DetailedDataView levels={levels} typologies={typologies} rows={rows.filter(r => applyFilters(r, filters))} tower={tower} />}
      {tab === 'delivery' && <DeliveryTab rows={rows.filter(r => applyFilters(r, filters))} levels={levels} tower={tower} />}
    </div>
  );
}

function applyFilters(r, filters) {
  if (filters.levels && filters.levels.length > 0 && !filters.levels.includes(r.lvl)) return false;
  if (filters.typology && r.typ !== filters.typology) return false;
  if (filters.status && recStatus(r.rec) !== filters.status) return false;
  return true;
}