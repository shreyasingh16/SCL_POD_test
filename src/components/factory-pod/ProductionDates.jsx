import { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { ArrowLeftRight } from 'lucide-react';
import { ACTIVITIES, ACTIVITY_LABELS, typology, mergeSchedule } from '@/components/pod-workflow/factoryTemplateUtils';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

const fmtDisplay = (d) => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : '—';

export default function ProductionDates({ tower, records, level, unit, onSwitchUnit, onRecordsChange }) {
  const pods = useMemo(
    () => records.filter(r => String(r.level) === String(level) && String(r.flat_number) === String(unit)),
    [records, level, unit]
  );
  const units = useMemo(
    () => [...new Set(records.filter(r => String(r.level) === String(level)).map(r => r.flat_number).filter(Boolean))].sort((a, b) => Number(a) - Number(b)),
    [records, level]
  );
  const [edit, setEdit] = useState(null);

  const swapUnit = () => {
    const idx = units.indexOf(unit);
    const next = units[(idx + 1) % units.length];
    if (next) onSwitchUnit(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <h2 className="text-base font-semibold text-foreground">
          Factory POD Production Dates for Unit ({unit}) at {makeFloorLabel(level, tower)}, Tower ({tower?.name || '—'})
        </h2>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground">Unit</label>
          <select value={unit} onChange={e => onSwitchUnit(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring min-w-[8rem]">
            {units.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
          <button onClick={swapUnit}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors">
            <ArrowLeftRight className="w-3.5 h-3.5" /> Swap
          </button>
        </div>
      </div>

      <div className="space-y-5">
        {pods.length === 0 && (
          <p className="text-sm text-muted-foreground py-6 text-center">No PODs for this unit.</p>
        )}
        {pods.map(rec => (
          <PodCard key={rec.id} rec={rec} tower={tower} onEdit={setEdit} />
        ))}
      </div>

      {edit && <DateEditModal edit={edit} onSave={(...args) => { handleSave(...args); }} onClose={() => setEdit(null)} rec={pods.find(p => p.id === edit.recId)} onRecordsChange={onRecordsChange} />}
    </div>
  );
}

async function handleSave(rec, activity, plan, bound, value, onRecordsChange, close) {
  const user = await base44.auth.me().catch(() => null);
  const userName = user?.full_name || user?.email || 'Unknown';
  const fieldKey = `${plan}_${bound}`;
  const schedule = mergeSchedule(rec.factory_schedule, { [activity]: { [fieldKey]: value || null } });
  if (!value && rec.factory_schedule?.[activity]) delete schedule[activity][fieldKey];
  const update = { factory_schedule: schedule };
  update.audit_trail = [...(rec.audit_trail || []), { action: 'factory_date_updated', user: userName, timestamp: new Date().toISOString(), details: `${activity}.${fieldKey} = ${value || '(cleared)'}` }];
  await base44.entities.PodWorkflow.update(rec.id, update);
  close();
  onRecordsChange && onRecordsChange();
}

function PodCard({ rec, tower, onEdit }) {
  const sch = rec.factory_schedule || {};
  return (
    <div className="border border-border rounded-lg overflow-hidden bg-card">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-2.5 bg-muted/30 border-b border-border text-xs">
        <Meta label={floorPrefixLabel(tower)} value={makeFloorLabel(rec.level, tower)} />
        <Meta label="Unit" value={rec.flat_number} />
        <Meta label="Typology" value={typology(rec)} />
        <Meta label="Factory Priority" value={rec.factory_priority ?? rec.priority ?? '—'} />
        <Meta label="Site Priority" value={rec.site_priority ?? rec.priority ?? '—'} />
        <Meta label="POD Swap Status" value="No" />
        <div className="ml-auto flex items-center gap-4">
          <Meta label="POD Tag" value={rec.pod_tag || rec.factory_tag_number || '—'} mono />
          <Meta label="Site Tag" value={rec.site_prod_pod_tag || rec.site_tag_number || '—'} mono accent />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-muted/60">
              <th rowSpan={2} className="border border-border px-3 py-2 text-left font-semibold text-foreground sticky left-0 bg-muted/60 z-20 min-w-[7rem]">Activity</th>
              <th rowSpan={2} className="border border-border px-2 py-2 text-center font-semibold text-foreground w-16">Duration</th>
              <th colSpan={2} className="border border-border px-2 py-2 text-center font-semibold text-foreground bg-green-50">Site Planned</th>
              <th colSpan={2} className="border border-border px-2 py-2 text-center font-semibold text-foreground bg-blue-50">Factory Forecast</th>
              <th colSpan={2} className="border border-border px-2 py-2 text-center font-semibold text-foreground bg-amber-50">Factory Actual</th>
            </tr>
            <tr className="bg-muted/40">
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-green-50/60">Start</th>
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-green-50/60">Finish</th>
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-blue-50/60">Start</th>
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-blue-50/60">Finish</th>
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-amber-50/60">Start</th>
              <th className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-amber-50/60">Finish</th>
            </tr>
          </thead>
          <tbody>
            {ACTIVITIES.map(a => {
              const act = sch[a] || {};
              const siteStart = sch.site_requirement?.planned_start || rec.slab_casting_date;
              return (
                <tr key={a} className="hover:bg-muted/10">
                  <td className="border border-border px-3 py-2 font-medium text-foreground sticky left-0 bg-card z-10">{ACTIVITY_LABELS[a]}</td>
                  <td className="border border-border px-2 py-2 text-center text-muted-foreground">—</td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-green-50/20">{fmtDisplay(siteStart)}</td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-green-50/20">{fmtDisplay(sch.site_requirement?.planned_finish)}</td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-blue-50/20">
                    <button onClick={() => onEdit({ recId: rec.id, activity: a, plan: 'forecast', bound: 'start' })}
                      className="hover:text-primary hover:underline">{fmtDisplay(act.forecast_start)}</button>
                  </td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-blue-50/20">
                    <button onClick={() => onEdit({ recId: rec.id, activity: a, plan: 'forecast', bound: 'finish' })}
                      className="hover:text-primary hover:underline">{fmtDisplay(act.forecast_finish)}</button>
                  </td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-amber-50/20">
                    <button onClick={() => onEdit({ recId: rec.id, activity: a, plan: 'actual', bound: 'start' })}
                      className="hover:text-primary hover:underline">{fmtDisplay(act.actual_start)}</button>
                  </td>
                  <td className="border border-border px-2 py-2 text-center whitespace-nowrap bg-amber-50/20">
                    <button onClick={() => onEdit({ recId: rec.id, activity: a, plan: 'actual', bound: 'finish' })}
                      className="hover:text-primary hover:underline">{fmtDisplay(act.actual_finish)}</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Meta({ label, value, mono, accent }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-muted-foreground font-medium">{label}:</span>
      <span className={`text-foreground ${mono ? 'font-mono' : ''} ${accent ? 'text-primary font-medium' : ''}`}>{value || '—'}</span>
    </div>
  );
}

function DateEditModal({ edit, rec, onSave, onClose, onRecordsChange }) {
  const [value, setValue] = useState('');
  const sch = rec?.factory_schedule || {};
  const current = sch[edit.activity]?.[`${edit.plan}_${edit.bound}`] || '';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-card border border-border rounded-lg p-5 w-80 shadow-lg" onClick={e => e.stopPropagation()}>
        <h4 className="text-sm font-semibold text-foreground mb-1">Edit {edit.plan} {edit.bound} date</h4>
        <p className="text-xs text-muted-foreground mb-3">{rec?.site_tag_number} · {ACTIVITY_LABELS[edit.activity]}</p>
        <input type="date" value={value || current} onChange={e => setValue(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-border rounded bg-background mb-4" autoFocus />
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 text-xs border border-border rounded hover:bg-muted/40">Cancel</button>
          <button onClick={() => onSave(rec, edit.activity, edit.plan, edit.bound, value, onRecordsChange, onClose)}
            className="px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90">Save</button>
        </div>
      </div>
    </div>
  );
}