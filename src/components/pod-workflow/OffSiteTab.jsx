import { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { ArrowLeftRight } from 'lucide-react';
import { STAGES, fmtDisplay } from './PodWorkflow';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

// Typology code for a record — uses `type` if present, else pod_type
const typology = (r) => (r.type && r.type.trim()) ? r.type : r.pod_type || '—';

// Colour swatch derived from pod_colour_code; falls back to neutral
function colourSwatch(code) {
  if (!code) return 'bg-muted-foreground/40';
  const c = String(code).toLowerCase();
  if (c.includes('red') || c.includes('r')) return 'bg-red-500';
  if (c.includes('blue') || c.includes('b')) return 'bg-blue-500';
  if (c.includes('green') || c.includes('g')) return 'bg-green-500';
  if (c.includes('amber') || c.includes('yellow') || c.includes('y')) return 'bg-amber-500';
  if (c.includes('purple') || c.includes('violet') || c.includes('p')) return 'bg-purple-500';
  return 'bg-slate-400';
}

export default function OffSiteTab({ tower, records }) {
  const linked = useMemo(() => records.filter(r => r.factory_tag_number), [records]);

  const levels = useMemo(
    () => [...new Set(linked.map(r => r.level).filter(Boolean))].sort((a, b) => Number(b) - Number(a)),
    [linked]
  );

  const [level, setLevel] = useState(levels[0] || '');

  const unitsAtLevel = useMemo(() => {
    const flats = [...new Set(linked.filter(r => String(r.level) === String(level)).map(r => r.flat_number).filter(Boolean))]
      .sort((a, b) => Number(a) - Number(b));
    return flats;
  }, [linked, level]);

  const [unit, setUnit] = useState('');

  // Keep unit valid when level changes
  const activeUnit = unit && unitsAtLevel.includes(unit) ? unit : (unitsAtLevel[0] || '');

  const podsForUnit = useMemo(
    () => linked.filter(r => String(r.level) === String(level) && String(r.flat_number) === String(activeUnit)),
    [linked, level, activeUnit]
  );

  const [stageEdit, setStageEdit] = useState(null); // { rec, kind: 'forecast'|'actual', key }

  const handleStageSave = async (rec, field, value) => {
    const user = await base44.auth.me().catch(() => null);
    const userName = user?.full_name || user?.email || 'Unknown';
    const updated = { [field]: value || null };
    updated.audit_trail = [...(rec.audit_trail || []), { action: 'stage_date_updated', user: userName, timestamp: new Date().toISOString(), details: `${field} = ${value || '(cleared)'}` }];
    await base44.entities.PodWorkflow.update(rec.id, updated);
    setStageEdit(null);
  };

  if (linked.length === 0) {
    return (
      <div className="border border-dashed border-border rounded-lg p-8 text-center text-sm text-muted-foreground">
        No linked factory units. Upload and link factory tags in the Factory tab to view production details.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header controls */}
      <div className="flex flex-wrap items-end gap-3 pb-3 border-b border-border">
        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">{floorPrefixLabel(tower)}</label>
          <select value={level} onChange={e => { setLevel(e.target.value); setUnit(''); }}
            className="px-2.5 py-1.5 text-xs border border-border rounded bg-background min-w-[10rem]">
            {levels.map(l => <option key={l} value={l}>{makeFloorLabel(l, tower)}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">Unit</label>
          <select value={activeUnit} onChange={e => setUnit(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-border rounded bg-background min-w-[8rem]">
            {unitsAtLevel.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
        <button
          onClick={() => {
            const idx = unitsAtLevel.indexOf(activeUnit);
            const next = unitsAtLevel[(idx + 1) % unitsAtLevel.length];
            if (next) setUnit(next);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-primary border border-primary rounded hover:bg-primary/10 transition-colors"
          title="Swap to next unit at this level"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" /> Swap Unit
        </button>
      </div>

      {/* Title */}
      {activeUnit && (
        <h3 className="text-sm font-semibold text-foreground">
          Factory POD Production Dates for Unit ({activeUnit}) at {makeFloorLabel(level, tower)}, Tower ({tower?.name || '—'})
        </h3>
      )}

      {/* POD card blocks */}
      <div className="space-y-5">
        {podsForUnit.length === 0 && (
          <p className="text-sm text-muted-foreground py-6 text-center">No linked PODs for this unit.</p>
        )}
        {podsForUnit.map(rec => (
          <PodCard key={rec.id} rec={rec} tower={tower} onEdit={setStageEdit} onSave={handleStageSave} />
        ))}
      </div>

      {/* Inline date editor */}
      {stageEdit && (
        <DateEditModal stageEdit={stageEdit} onSave={handleStageSave} onClose={() => setStageEdit(null)} />
      )}
    </div>
  );
}

function PodCard({ rec, tower, onEdit, onSave }) {
  return (
    <div className="border border-border rounded-lg overflow-hidden bg-card">
      {/* Metadata line */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2.5 bg-muted/30 border-b border-border text-xs">
        <Meta label={floorPrefixLabel(tower)} value={makeFloorLabel(rec.level, tower)} />
        <Meta label="Unit" value={rec.flat_number} />
        <Meta label="Typology" value={typology(rec)} />
        <Meta label="Factory Priority" value={rec.priority ?? '—'} />
        <Meta label="Site Priority" value={rec.priority ?? '—'} />
        <Meta label="POD Swap Status" value="No" />
        <div className="ml-auto flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm border border-border" style={rec.pod_colour_code ? { backgroundColor: rec.pod_colour_code } : {}} />
            <span className="font-mono text-foreground">{rec.factory_tag_number || '—'}</span>
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <span className="font-medium">Site Tag:</span>
            <span className="font-mono text-primary">{rec.site_tag_number}</span>
          </div>
        </div>
      </div>

      {/* Production table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-muted/60">
              <th rowSpan={2} className="border border-border px-3 py-2 text-left font-semibold text-foreground sticky left-0 bg-muted/60 z-20">Activity</th>
              <th rowSpan={2} className="border border-border px-3 py-2 text-center font-semibold text-foreground w-20">Duration</th>
              <th className="border border-border px-3 py-2 text-center font-semibold text-foreground bg-green-50">Site Planned</th>
              <th colSpan={2} className="border border-border px-3 py-2 text-center font-semibold text-foreground bg-blue-50">Factory Forecast</th>
              <th colSpan={2} className="border border-border px-3 py-2 text-center font-semibold text-foreground bg-amber-50">Factory Actual</th>
            </tr>
            <tr className="bg-muted/40">
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-green-50/60">Date</th>
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-blue-50/60">Start</th>
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-blue-50/60">Finish</th>
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-amber-50/60">Start</th>
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-amber-50/60">Finish</th>
            </tr>
          </thead>
          <tbody>
            {STAGES.map(s => {
              const fKey = `forecast_${s.key}_date`;
              const aKey = `actual_${s.key}_date`;
              const planned = s.key === 'pour' ? rec.slab_casting_date : rec.slab_casting_date;
              return (
                <tr key={s.key} className="hover:bg-muted/10">
                  <td className="border border-border px-3 py-2 font-medium text-foreground sticky left-0 bg-card z-10">{s.label}</td>
                  <td className="border border-border px-2 py-2 text-center text-muted-foreground">—</td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-green-50/20">{fmtDisplay(planned)}</td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-blue-50/20">
                    <button onClick={() => onEdit({ rec, kind: 'forecast', key: s.key, fKey })}
                      className="hover:text-primary hover:underline">{fmtDisplay(rec[fKey])}</button>
                  </td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-blue-50/20">—</td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-amber-50/20">
                    <button onClick={() => onEdit({ rec, kind: 'actual', key: s.key, aKey })}
                      className="hover:text-primary hover:underline">{fmtDisplay(rec[aKey])}</button>
                  </td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-amber-50/20">—</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Meta({ label, value }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-muted-foreground font-medium">{label}:</span>
      <span className="text-foreground">{value || '—'}</span>
    </div>
  );
}

function DateEditModal({ stageEdit, onSave, onClose }) {
  const [value, setValue] = useState('');
  const field = stageEdit.kind === 'forecast' ? stageEdit.fKey : stageEdit.aKey;
  const current = stageEdit.rec[field] || '';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-card border border-border rounded-lg p-5 w-80 shadow-lg" onClick={e => e.stopPropagation()}>
        <h4 className="text-sm font-semibold text-foreground mb-1">Edit {stageEdit.kind === 'forecast' ? 'Forecast' : 'Actual'} Date</h4>
        <p className="text-xs text-muted-foreground mb-3">{stageEdit.rec.site_tag_number} · {stageEdit.key}</p>
        <input type="date" defaultValue={current} onChange={e => setValue(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-border rounded bg-background mb-4" autoFocus />
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 text-xs border border-border rounded hover:bg-muted/40">Cancel</button>
          <button onClick={() => onSave(stageEdit.rec, field, value)}
            className="px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90">Save</button>
        </div>
      </div>
    </div>
  );
}