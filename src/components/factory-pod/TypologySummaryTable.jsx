import { recStatus, STATUS_META } from './factoryReportsUtils';

const STAGES = ['not_started', 'in_progress', 'completed', 'dispatched'];

export default function TypologySummaryTable({ typologies, rows }) {
  const grandTotal = rows.length;
  const grandDone = rows.filter(r => recStatus(r.rec) === 'completed' || recStatus(r.rec) === 'dispatched').length;

  return (
    <div className="overflow-auto border border-border rounded-lg max-h-[34rem]">
      <table className="w-full text-xs border-collapse min-w-max">
        <thead className="bg-muted sticky top-0 z-10">
          <tr>
            <th className="text-left px-3 py-2 font-semibold text-foreground border-b border-r border-border sticky left-0 bg-muted z-10 min-w-[8rem]">Typology</th>
            <th className="px-3 py-2 font-semibold text-foreground text-center border-b border-r border-border min-w-[4rem]">Total</th>
            {STAGES.map(s => (
              <th key={s} className="px-3 py-2 font-semibold text-foreground text-center border-b border-r border-border min-w-[5rem]">{STATUS_META[s].label}</th>
            ))}
            <th className="px-3 py-2 font-semibold text-foreground text-center border-b border-l border-border min-w-[4rem] bg-green-50/50">Done</th>
            <th className="px-3 py-2 font-semibold text-foreground text-center border-b border-l border-border min-w-[4rem] bg-muted/60">%</th>
          </tr>
          {/* Totals row above data */}
          <tr className="bg-muted/50 font-semibold">
            <td className="px-3 py-2 text-foreground border-r border-b border-border sticky left-0 bg-muted z-10">Total</td>
            <td className="px-3 py-2 text-center text-foreground border-r border-b border-border">{grandTotal}</td>
            {STAGES.map(s => {
              const c = rows.filter(r => recStatus(r.rec) === s).length;
              return <td key={s} className="px-3 py-2 text-center text-foreground border-r border-b border-border">{c}</td>;
            })}
            <td className="px-3 py-2 text-center text-green-700 border-r border-b border-border">{grandDone}</td>
            <td className="px-3 py-2 text-center text-foreground border-b border-l border-border">{grandTotal > 0 ? Math.round((grandDone / grandTotal) * 100) : 0}%</td>
          </tr>
        </thead>
        <tbody>
          {typologies.map(t => {
            const tRows = rows.filter(r => r.typ === t);
            const total = tRows.length;
            const done = tRows.filter(r => recStatus(r.rec) === 'completed' || recStatus(r.rec) === 'dispatched').length;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            return (
              <tr key={t} className="bg-card hover:bg-muted/30">
                <td className="px-3 py-2 font-medium text-foreground border-r border-b border-border sticky left-0 bg-card z-10 whitespace-nowrap">{t}</td>
                <td className="px-3 py-2 text-center font-semibold text-foreground border-r border-b border-border">{total}</td>
                {STAGES.map(s => {
                  const c = tRows.filter(r => recStatus(r.rec) === s).length;
                  return <td key={s} className="px-3 py-2 text-center border-r border-b border-border">{c > 0 ? c : '—'}</td>;
                })}
                <td className="px-3 py-2 text-center font-semibold text-green-700 border-r border-b border-border bg-green-50/30">{done}</td>
                <td className="px-3 py-2 text-center font-medium text-foreground border-b border-l border-border">{pct}%</td>
              </tr>
            );
          })}
          {typologies.length === 0 && (
            <tr><td colSpan={STAGES.length + 3} className="px-3 py-8 text-center text-muted-foreground">No typology data available.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}