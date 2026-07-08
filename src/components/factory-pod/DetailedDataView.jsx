import { Fragment, useState } from 'react';
import { ChevronDown, ChevronRight, Layers, Home } from 'lucide-react';
import { isDone, recStatus, STATUS_META, badgeClass, ACTIVITIES, ACTIVITY_LABELS, fmt } from './factoryReportsUtils';
import { floorLabel as makeFloorLabel } from '@/lib/floorLabel';

function flatSort(a, b) {
  const na = Number(a), nb = Number(b);
  if (!isNaN(na) && !isNaN(nb)) return na - nb;
  return String(a).localeCompare(String(b));
}

export default function DetailedDataView({ levels, typologies, rows, tower }) {
  const [openLevels, setOpenLevels] = useState({});
  const [openUnits, setOpenUnits] = useState({});
  const toggleLevel = (lvl) => setOpenLevels(p => ({ ...p, [lvl]: !p[lvl] }));
  const toggleUnit = (k) => setOpenUnits(p => ({ ...p, [k]: !p[k] }));

  return (
    <div className="space-y-2">
      {levels.map(lvl => {
        const lvlRows = rows.filter(r => r.lvl === lvl);
        const total = lvlRows.length;
        const done = lvlRows.filter(r => isDone(r.rec)).length;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const open = !!openLevels[lvl];
        const flats = [...new Set(lvlRows.map(r => r.flat))].sort(flatSort);
        return (
          <div key={lvl} className="border border-border rounded-lg overflow-hidden bg-card">
            <button onClick={() => toggleLevel(lvl)}
              className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors text-left">
              {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
              <Layers className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold text-foreground min-w-[8rem]">{makeFloorLabel(lvl, tower)}</span>
              <span className="text-xs text-muted-foreground">{total} PODs · {done} done</span>
              <div className="flex-1 max-w-[14rem] ml-2">
                <div className="h-1.5 bg-muted rounded-full">
                  <div className="h-full bg-green-500 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
              <span className="text-xs font-medium text-foreground ml-auto">{pct}%</span>
            </button>

            {open && (
              <div className="border-t border-border">
                <div className="overflow-auto max-h-[24rem]">
                  <table className="w-full text-sm border-collapse min-w-max">
                    <thead className="bg-muted sticky top-0 z-10">
                      <tr>
                        <th className="text-left px-3 py-2 text-xs font-semibold text-foreground border-b border-r border-border sticky left-0 bg-muted z-10 min-w-[7rem]">Unit</th>
                        {typologies.map(t => (
                          <th key={t} className="px-3 py-2 text-xs font-semibold text-foreground text-center border-b border-r border-border last:border-r-0 min-w-[5rem]">{t}</th>
                        ))}
                        <th className="px-3 py-2 text-xs font-semibold text-foreground text-center border-b border-l border-border min-w-[7rem] bg-muted/60">Done / Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {flats.map(flat => {
                        const uKey = `${lvl}|${flat}`;
                        const uOpen = !!openUnits[uKey];
                        const uRows = lvlRows.filter(r => r.flat === flat);
                        const perTyp = typologies.map(t => uRows.filter(r => r.typ === t));
                        const totalSum = perTyp.reduce((a, c) => a + c.length, 0);
                        const doneSum = perTyp.reduce((a, c) => a + c.filter(r => isDone(r.rec)).length, 0);
                        return (
                          <Fragment key={uKey}>
                            <tr onClick={() => toggleUnit(uKey)}
                              className="cursor-pointer hover:bg-primary/5 border-b border-border last:border-b-0 transition-colors">
                              <td className="px-3 py-2 text-xs font-medium text-foreground border-r border-border sticky left-0 bg-card z-10 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  {uOpen ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
                                  <Home className="w-3.5 h-3.5 text-muted-foreground" /> {flat}
                                </div>
                              </td>
                              {perTyp.map((cell, i) => (
                                <td key={i} className="px-2 py-2 text-center border-r border-border last:border-r-0">
                                  {cell.length > 0 ? (
                                    <span className={`inline-flex items-center justify-center min-w-[3rem] px-2 py-0.5 rounded text-xs font-medium border ${badgeClass(cell)}`}>
                                      {cell.filter(r => isDone(r.rec)).length}/{cell.length}
                                    </span>
                                  ) : '—'}
                                </td>
                              ))}
                              <td className="px-3 py-2 text-center text-xs font-semibold text-foreground border-l border-border bg-muted/20">
                                {totalSum > 0 ? `${doneSum}/${totalSum}` : '—'}
                              </td>
                            </tr>
                            {uOpen && (
                              <tr>
                                <td colSpan={typologies.length + 2} className="p-4 bg-muted/10 border-b border-border">
                                  <div className="space-y-4">
                                    {uRows.map((row, i) => <PodDetailCard key={row.rec?.id || i} row={row} />)}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {levels.length === 0 && (
        <div className="border border-dashed border-border rounded-lg p-10 text-center text-sm text-muted-foreground">No data uploaded yet.</div>
      )}
    </div>
  );
}

function PodDetailCard({ row }) {
  const rec = row.rec;
  const st = STATUS_META[recStatus(rec)];
  const sch = rec?.factory_schedule || {};
  return (
    <div className="border border-border rounded-lg bg-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-2.5 bg-muted/20 border-b border-border text-xs">
        <Meta label="Typology" value={row.typ} />
        <Meta label="POD Type" value={row.type || rec?.pod_type || '—'} />
        <Meta label="Colour" value={row.colour || rec?.pod_colour_code || '—'} />
        <Meta label="Apt Type" value={row.aptType || rec?.apartment_type || '—'} />
        <Meta label="Site Tag" value={rec?.site_prod_pod_tag || rec?.site_tag_number || '—'} mono accent />
        <Meta label="POD Tag" value={rec?.pod_tag || rec?.factory_tag_number || '—'} mono />
        <Meta label="Site Priority" value={rec?.site_priority ?? rec?.priority ?? '—'} />
        <Meta label="Factory Priority" value={rec?.factory_priority ?? '—'} />
        <Meta label="PG Status" value={rec?.pg_status || '—'} />
        <div className="ml-auto flex items-center gap-1.5">
          <span className={`px-2 py-0.5 rounded text-xs font-medium border ${st.chip}`}>{st.label}</span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-muted/40">
              <th className="text-left px-3 py-1.5 font-semibold text-foreground border-b border-r border-border min-w-[6rem]">Activity</th>
              <th colSpan={2} className="text-center px-3 py-1.5 font-semibold text-foreground border-b border-r border-border bg-green-50/60">Planned</th>
              <th colSpan={2} className="text-center px-3 py-1.5 font-semibold text-foreground border-b border-r border-border bg-blue-50/60">Forecast</th>
              <th colSpan={2} className="text-center px-3 py-1.5 font-semibold text-foreground border-b border-border bg-amber-50/60">Actual</th>
            </tr>
            <tr className="bg-muted/30">
              <th className="border-b border-r border-border" />
              <th className="text-center px-2 py-1 font-medium text-muted-foreground border-b border-r border-border bg-green-50/40">Start</th>
              <th className="text-center px-2 py-1 font-medium text-muted-foreground border-b border-r border-border bg-green-50/40">Finish</th>
              <th className="text-center px-2 py-1 font-medium text-muted-foreground border-b border-r border-border bg-blue-50/40">Start</th>
              <th className="text-center px-2 py-1 font-medium text-muted-foreground border-b border-r border-border bg-blue-50/40">Finish</th>
              <th className="text-center px-2 py-1 font-medium text-muted-foreground border-b border-r border-border bg-amber-50/40">Start</th>
              <th className="text-center px-2 py-1 font-medium text-muted-foreground border-b border-border bg-amber-50/40">Finish</th>
            </tr>
          </thead>
          <tbody>
            {[...ACTIVITIES, 'site_requirement'].map(a => {
              const act = rec ? (sch[a] || {}) : {};
              const plannedStart = a === 'site_requirement' ? (act.planned_start || (rec?.slab_casting_date)) : act.planned_start;
              return (
                <tr key={a} className="hover:bg-muted/10">
                  <td className="px-3 py-1.5 font-medium text-foreground border-b border-r border-border whitespace-nowrap">{a === 'site_requirement' ? 'Site Requirement' : ACTIVITY_LABELS[a]}</td>
                  <td className="px-2 py-1.5 text-center whitespace-nowrap border-b border-r border-border bg-green-50/20">{fmt(plannedStart)}</td>
                  <td className="px-2 py-1.5 text-center whitespace-nowrap border-b border-r border-border bg-green-50/20">{fmt(act.planned_finish)}</td>
                  <td className="px-2 py-1.5 text-center whitespace-nowrap border-b border-r border-border bg-blue-50/20">{fmt(act.forecast_start)}</td>
                  <td className="px-2 py-1.5 text-center whitespace-nowrap border-b border-r border-border bg-blue-50/20">{fmt(act.forecast_finish)}</td>
                  <td className="px-2 py-1.5 text-center whitespace-nowrap border-b border-r border-border bg-amber-50/20">{a === 'site_requirement' ? '—' : fmt(act.actual_start)}</td>
                  <td className="px-2 py-1.5 text-center whitespace-nowrap border-b border-border bg-amber-50/20">{a === 'site_requirement' ? '—' : fmt(act.actual_finish)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rec && (
        <div className="px-4 py-2 text-xs text-muted-foreground italic bg-muted/5 border-t border-border">Awaiting factory mapping for this unit.</div>
      )}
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