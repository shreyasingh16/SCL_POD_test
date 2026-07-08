import { isDone, badgeClass } from './factoryReportsUtils';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

function flatSort(a, b) {
  const na = Number(a), nb = Number(b);
  if (!isNaN(na) && !isNaN(nb)) return na - nb;
  return String(a).localeCompare(String(b));
}

export default function UnitSummaryTable({ levels, typologies, rows, tower }) {
  const unitRows = [];
  levels.forEach(lvl => {
    const lvlRows = rows.filter(r => r.lvl === lvl);
    const flats = [...new Set(lvlRows.map(r => r.flat))].sort(flatSort);
    flats.forEach(flat => {
      const uRows = lvlRows.filter(r => r.flat === flat);
      unitRows.push({
        lvl, flat,
        aptType: uRows[0]?.aptType || '',
        uRows,
        total: uRows.length,
        done: uRows.filter(r => isDone(r.rec)).length,
      });
    });
  });

  return (
    <div className="overflow-auto border border-border rounded-lg max-h-[34rem]">
      <table className="w-full text-xs border-collapse">
        <thead className="bg-muted/40 sticky top-0 z-10">
          <tr>
            <th className="text-left px-3 py-2 font-semibold text-foreground border-b border-r border-border sticky left-0 bg-muted z-20 min-w-[5rem]">{floorPrefixLabel(tower)}</th>
            <th className="text-left px-3 py-2 font-semibold text-foreground border-b border-r border-border sticky left-[5rem] bg-muted z-20 min-w-[5rem]">Unit</th>
            <th className="text-left px-3 py-2 font-semibold text-foreground border-b border-r border-border min-w-[6rem]">Apt Type</th>
            {typologies.map(t => (
              <th key={t} className="px-3 py-2 font-semibold text-foreground text-center border-b border-r border-border min-w-[4rem]">{t}</th>
            ))}
            <th className="px-3 py-2 font-semibold text-foreground text-center border-b border-r border-border min-w-[5rem]">Done/Total</th>
            <th className="px-3 py-2 font-semibold text-foreground text-center border-b border-l border-border min-w-[4rem]">%</th>
          </tr>
        </thead>
        <tbody>
          {unitRows.map(u => {
            const pct = u.total > 0 ? Math.round((u.done / u.total) * 100) : 0;
            return (
              <tr key={`${u.lvl}|${u.flat}`} className="bg-card hover:bg-muted/30">
                <td className="px-3 py-1.5 font-medium text-foreground border-r border-b border-border sticky left-0 bg-card z-10 whitespace-nowrap">{makeFloorLabel(u.lvl, tower)}</td>
                <td className="px-3 py-1.5 font-medium text-foreground border-r border-b border-border sticky left-[5rem] bg-card z-10 whitespace-nowrap">{u.flat}</td>
                <td className="px-3 py-1.5 text-foreground border-r border-b border-border whitespace-nowrap">{u.aptType || '—'}</td>
                {typologies.map(t => {
                  const cell = u.uRows.filter(r => r.typ === t);
                  return (
                    <td key={t} className="px-2 py-1.5 text-center border-r border-b border-border">
                      {cell.length > 0 ? (
                        <span className={`inline-flex items-center justify-center min-w-[2.5rem] px-2 py-0.5 rounded text-xs font-medium border ${badgeClass(cell)}`}>
                          {cell.filter(r => isDone(r.rec)).length}/{cell.length}
                        </span>
                      ) : '—'}
                    </td>
                  );
                })}
                <td className="px-3 py-1.5 text-center font-semibold text-foreground border-r border-b border-border">{u.total > 0 ? `${u.done}/${u.total}` : '—'}</td>
                <td className="px-3 py-1.5 text-center font-medium text-foreground border-b border-l border-border">{pct}%</td>
              </tr>
            );
          })}
          {unitRows.length === 0 && (
            <tr><td colSpan={typologies.length + 5} className="px-3 py-8 text-center text-muted-foreground">No unit schedule data uploaded yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}