import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Save, AlertTriangle } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose,
} from '@/components/ui/dialog';

export default function PourApartmentMapping({ tower, mapping, onMappingChange }) {
  const schedule = tower?.unit_schedule || [];
  // Derive apartment series from the last two digits of each flat number
  const allFlats = schedule.map(row => row['Flat No']).filter(Boolean);
  const seriesSet = new Set();
  allFlats.forEach(fn => {
    const str = String(fn);
    seriesSet.add(str.slice(-2));
  });
  const series = seriesSet.size > 0
    ? [...seriesSet].sort()
    : Array.from({ length: tower?.flats_per_floor || 0 }, (_, i) => String(i + 1).padStart(2, '0'));

  const poursPerFloor = tower?.pours_per_floor || 0;
  const pours = Array.from({ length: poursPerFloor }, (_, i) => i + 1);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  if (!pours.length || !series.length) {
    const missing = [];
    if (!pours.length) missing.push('Set pours per floor');
    if (!series.length) missing.push('upload a unit schedule');
    return (
      <div className="border border-dashed border-border rounded-lg p-6 text-center text-xs text-muted-foreground">
        {missing.join(' and ')} in the POD Configurator to see the pour mapping grid.
      </div>
    );
  }

  const handleToggle = (pourNum, seriesKey) => {
    const current = mapping?.[seriesKey];
    const next = { ...mapping };
    if (current === pourNum) {
      delete next[seriesKey];
    } else {
      next[seriesKey] = pourNum;
    }
    onMappingChange(next);
    setSaved(false);
  };

  const handleSave = async () => {
    setShowConfirm(false);
    setSaving(true);
    await base44.entities.Tower.update(tower.id, { pour_apartment_mapping: mapping });
    setSaving(false);
    setSaved(true);
  };

  return (
    <div>
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-xs font-semibold text-foreground uppercase tracking-wide mb-1">Pour to Apartment Mapping</p>
          <p className="text-xs text-muted-foreground">
            Check which apartment series belong to each pour. Each series can only be assigned to one pour.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowConfirm(true)} disabled={saving || saved} className="gap-1.5 shrink-0">
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : saved ? 'Saved' : 'Save'}
        </Button>
      </div>
      <div className="overflow-auto border border-border rounded-lg max-h-[32rem]">
        <table className="w-full text-sm border-collapse min-w-max">
          <thead className="bg-primary sticky top-0 z-10">
            <tr>
              <th className="text-left px-3 py-2 text-xs font-medium text-primary-foreground whitespace-nowrap border-r border-border">
                Apartment series
              </th>
              {series.map(s => (
                <th key={s} className="px-1 py-2 text-xs font-medium text-primary-foreground text-center min-w-[3rem] border-r border-border last:border-r-0">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {pours.map(pourNum => (
              <tr key={pourNum} className="hover:bg-muted/5">
                <td className="px-3 py-2 text-xs font-medium text-foreground whitespace-nowrap border-r border-border bg-card">
                  Pour-{pourNum}
                </td>
                {series.map(s => {
                  const isChecked = mapping?.[s] === pourNum;
                  return (
                    <td key={s} className="px-0.5 py-0.5 text-center border-r border-border last:border-r-0">
                      <input
                        type="checkbox"
                        checked={!!isChecked}
                        disabled={saved}
                        onChange={() => handleToggle(pourNum, s)}
                        className="w-4 h-4 cursor-pointer accent-primary disabled:cursor-not-allowed"
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Confirm Save
            </DialogTitle>
            <DialogDescription>
              Once saved, the mapping will be locked and cannot be edited. Please verify all assignments are correct before proceeding.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" size="sm">Cancel</Button>
            </DialogClose>
            <Button size="sm" onClick={handleSave} className="gap-1.5">
              <Save className="w-3.5 h-3.5" /> Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}