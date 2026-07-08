import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Save, Wand2 } from 'lucide-react';

export default function InternalApartmentSequence({ tower, platforms }) {
  const schedule = tower?.unit_schedule || [];

  const levels = [...new Set(schedule.map(row => row['Level']).filter(Boolean))].sort((a, b) => {
    const na = Number(a), nb = Number(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return String(a).localeCompare(String(b));
  });

  // Apartment series = last two digits of flat number
  const apartmentSeries = [...new Set(
    schedule.map(row => String(row['Flat No'] || '').slice(-2)).filter(Boolean)
  )].sort();

  const [sequence, setSequence] = useState(tower?.internal_apartment_sequence || {});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!levels.length || !apartmentSeries.length) {
    return (
      <div className="border border-dashed border-border rounded-lg p-6 text-center text-xs text-muted-foreground">
        Upload a unit schedule in the POD Configurator to see the internal apartment sequence grid.
      </div>
    );
  }

  const handleCellChange = (level, series, value) => {
    const next = { ...sequence };
    if (!next[level]) next[level] = {};
    if (value === '') {
      delete next[level][series];
      if (Object.keys(next[level]).length === 0) delete next[level];
    } else {
      next[level][series] = value;
    }
    setSequence(next);
    setSaved(false);
  };

  const handleAutoFill = () => {
    const demandPlan = tower?.demand_plan || [];

    // Build series -> apartment type mapping from schedule
    const seriesToAptType = {};
    schedule.forEach(row => {
      const series = String(row['Flat No'] || '').slice(-2);
      const aptType = row['Apt Type'];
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

    // Auto-fill: sequential numbering per level based on POD installation order
    const next = {};
    levels.forEach(lvl => {
      next[lvl] = {};
      sortedSeries.forEach((series, idx) => {
        next[lvl][series] = String(idx + 1);
      });
    });

    setSequence(next);
    setSaved(false);
  };

  const handleSave = async () => {
    setSaving(true);
    await base44.entities.Tower.update(tower.id, { internal_apartment_sequence: sequence });
    setSaving(false);
    setSaved(true);
  };

  return (
    <div>
      <p className="text-xs font-semibold text-foreground uppercase tracking-wide mb-1">
        Internal Apartment sequence based on POD installation sequence
      </p>
      <p className="text-xs text-muted-foreground mb-3">
        Define the internal apartment delivery sequence per level, ordered by POD installation priority.
      </p>
      <div className="overflow-auto border border-border rounded-lg max-h-[32rem]">
        <table className="w-full text-sm border-collapse">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground whitespace-nowrap border-r border-b border-border sticky left-0 bg-muted z-30">
                Level
              </th>
              {apartmentSeries.map(s => (
                <th key={s} className="px-2 py-2 text-xs font-medium text-muted-foreground text-center min-w-[4rem] border-r border-b border-border last:border-r-0 bg-muted">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {levels.map(lvl => (
              <tr key={lvl} className="hover:bg-muted/5">
                <td className="px-3 py-2 text-xs font-medium text-foreground whitespace-nowrap border-r border-border bg-card sticky left-0 z-20">
                  {lvl}
                </td>
                {apartmentSeries.map(s => {
                  const val = sequence?.[lvl]?.[s];
                  const isAssigned = val != null && val !== '';
                  return (
                    <td key={s} className="px-0.5 py-0.5 text-center border-r border-border last:border-r-0">
                      <input
                        type="text"
                        placeholder="—"
                        className={`w-14 h-9 text-center text-xs border rounded transition-colors focus:outline-none focus:ring-1 focus:ring-ring ${
                          isAssigned
                            ? 'border-primary bg-primary/10 text-primary font-semibold'
                            : 'border-border bg-background text-foreground hover:border-primary/50'
                        }`}
                        value={val ?? ''}
                        onChange={e => handleCellChange(lvl, s, e.target.value)}
                        title={isAssigned ? `Sequence ${val}` : 'Enter sequence number'}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end mt-3 gap-2">
        <Button size="sm" variant="outline" onClick={handleAutoFill} className="gap-1.5">
          <Wand2 className="w-3.5 h-3.5" />
          Auto-fill
        </Button>
        <Button size="sm" onClick={handleSave} disabled={saving} className="gap-1.5">
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : saved ? 'Saved ✓' : 'Save'}
        </Button>
      </div>
    </div>
  );
}