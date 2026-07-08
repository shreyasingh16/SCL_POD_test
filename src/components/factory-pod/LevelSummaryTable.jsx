import { useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import { isDone } from './factoryReportsUtils';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

export default function LevelSummaryTable({ levels, typologies, rows, tower }) {
  const [sortDir, setSortDir] = useState('asc');

  const num = (l) => parseInt(String(l).match(/(\d+)/)?.[1], 10);

  const sortedLevels = [...levels].sort((a, b) => {
    const na = num(a), nb = num(b);
    const cmp = (!isNaN(na) && !isNaN(nb)) ? na - nb : String(a).localeCompare(String(b));
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const grandTotal = rows.length;
  const grandDone = rows.filter(r => isDone(r.rec)).length;

  const toggleSort = () => setSortDir(d => d === 'asc' ? 'desc' : 'asc');

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{sortedLevels.length} level{sortedLevels.length !== 1 ? 's' : ''}</p>
        <button onClick={toggleSort} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border rounded-md bg-background hover:bg-muted/40 transition-colors">
          <ArrowUpDown className="w-3.5 h-3.5" /> Sort: {sortDir === 'asc' ? 'Ascending' : 'Descending'}
        </button>
      </div>
      <div className="overflow-auto border border-border rounded-lg max-h-[34rem]">
        <table className="w-full text-xs border-collapse min-w-max">
          <thead className="bg-muted sticky top-0 z-10">
            <tr>
              <th className="text-left px-3 py-2 font-semibold text-foreground border-b border-r border-border sticky left-0 bg-muted z-10 min-w-[7rem]">{floorPrefixLabel(tower)}</th>
              <th className="px-3 py-2 font-semibold text-foreground text-center border-b border-r border-border min-w-[4rem]">Total</th>
              {typologies.map(t => (
                <th key={t} className="px-3 py-2 font-semibold text-foreground text-center border-b border-r border-border min-w-[4rem]">{t}</th>
              ))}
              <th className="px-3 py-2 font-semibold text-foreground text-center border-b border-r border-border min-w-[4rem] bg-green-50/50">Done</th>
              <th className="px-3 py-2 font-semibold text-foreground text-center border-b border-l border-border min-w-[4rem] bg-muted/60">%</th>
            </tr>
            {/* Totals row above data */}
            <tr className="bg-muted/50 font-semibold">
              <td className="px-3 py-2 text-foreground border-r border-b border-border sticky left-0 bg-muted z-10">Total</td>
              <td className="px-3 py-2 text-center text-foreground border-r border-b border-border">{grandTotal}</td>
              {typologies.map(t => {
                const c = rows.filter(r => r.typ === t).length;
                return <td key={t} className="px-3 py-2 text-center text-foreground border-r border-b border-border">{c}</td>;
              })}
              <td className="px-3 py-2 text-center text-green-700 border-r border-b border-border">{grandDone}</td>
              <td className="px-3 py-2 text-center text-foreground border-b border-l border-border">{grandTotal > 0 ? Math.round((grandDone / grandTotal) * 100) : 0}%</td>
            </tr>
          </thead>
          <tbody>
            {sortedLevels.map(lvl => {
              const lvlRows = rows.filter(r => r.lvl === lvl);
              const total = lvlRows.length;
              const done = lvlRows.filter(r => isDone(r.rec)).length;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              return (
                <tr key={lvl} className="bg-card hover:bg-muted/30">
                  <td className="px-3 py-2 font-medium text-foreground border-r border-b border-border sticky left-0 bg-card z-10 whitespace-nowrap">{makeFloorLabel(lvl, tower)}</td>
                  <td className="px-3 py-2 text-center font-semibold text-foreground border-r border-b border-border">{total}</td>
                  {typologies.map(t => {
                    const c = lvlRows.filter(r => r.typ === t).length;
                    return <td key={t} className="px-3 py-2 text-center border-r border-b border-border">{c > 0 ? c : '—'}</td>;
                  })}
                  <td className="px-3 py-2 text-center font-semibold text-green-700 border-r border-b border-border bg-green-50/30">{done}</td>
                  <td className="px-3 py-2 text-center font-medium text-foreground border-b border-l border-border">{pct}%</td>
                </tr>
              );
            })}
            {sortedLevels.length === 0 && (
              <tr><td colSpan={typologies.length + 4} className="px-3 py-8 text-center text-muted-foreground">No unit schedule data uploaded yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}