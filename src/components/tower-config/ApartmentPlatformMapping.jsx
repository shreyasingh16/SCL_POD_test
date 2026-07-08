import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Save, AlertCircle, AlertTriangle } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose,
} from '@/components/ui/dialog';

export default function ApartmentPlatformMapping({ tower, platforms, mapping, onMappingChange }) {
  // Derive apartment count: prefer unique flat numbers from uploaded unit schedule, else fall back to flats_per_floor
  const schedule = tower?.unit_schedule || [];
  // Derive apartment series from the last two digits of each flat number
  const allFlats = schedule.map(row => row['Flat No']).filter(Boolean);
  const seriesSet = new Set();
  allFlats.forEach(fn => {
    const str = String(fn);
    seriesSet.add(str.slice(-2));
  });
  const aptNumbers = seriesSet.size > 0
    ? [...seriesSet].sort()
    : Array.from({ length: tower?.flats_per_floor || 0 }, (_, i) => String(i + 1).padStart(2, '0'));

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errors, setErrors] = useState([]);
  const [showConfirm, setShowConfirm] = useState(false);

  // Validate that each platform row has a contiguous sequence 1..max with no gaps.
  function validateSequence(m) {
    const errs = [];
    (platforms || []).forEach((p, i) => {
      const apts = m?.[i];
      const vals = Object.values(apts || {}).map(v => Number(v)).filter(v => !isNaN(v));
      if (!vals.length) return;
      const max = Math.max(...vals);
      for (let n = 1; n <= max; n++) {
        if (!vals.includes(n)) {
          errs.push(`${p.name}: priority ${n} is missing (fill 1–${max} with no gaps)`);
          break;
        }
      }
    });
    return errs;
  }

  if (!platforms.length || !aptNumbers.length) {
    const missing = [];
    if (!platforms.length) missing.push('Define platforms');
    if (!aptNumbers.length) missing.push('upload a unit schedule (or set flats per floor)');
    return (
      <div className="border border-dashed border-border rounded-lg p-6 text-center text-xs text-muted-foreground">
        {missing.join(' and ')} in the POD Configurator to see the mapping grid.
      </div>
    );
  }

  // Check if an apartment series already has a value assigned on a different platform
  const isColumnTaken = (platformIdx, aptKey) => {
    return Object.entries(mapping || {}).some(([pi, apts]) => {
      return Number(pi) !== platformIdx && apts && apts[aptKey] != null;
    });
  };

  // Check if a sequence number is already used within the same platform
  const isDuplicateInPlatform = (platformIdx, aptKey, numVal) => {
    const apts = mapping?.[platformIdx];
    if (!apts) return false;
    return Object.entries(apts).some(([apt, val]) => {
      return apt !== aptKey && Number(val) === numVal;
    });
  };

  const handleCellChange = (platformIdx, aptKey, value) => {
    const next = { ...mapping };
    if (!next[platformIdx]) next[platformIdx] = {};
    if (value === '') {
      delete next[platformIdx][aptKey];
      if (Object.keys(next[platformIdx]).length === 0) delete next[platformIdx];
    } else {
      const numVal = Number(value);
      if (isColumnTaken(platformIdx, aptKey)) return;
      if (isDuplicateInPlatform(platformIdx, aptKey, numVal)) return;
      next[platformIdx][aptKey] = numVal;
    }
    onMappingChange(next);
    setErrors(validateSequence(next));
    setSaved(false);
  };

  const handleSaveClick = () => {
    const seqErrors = validateSequence(mapping);
    setErrors(seqErrors);
    if (seqErrors.length > 0) return;
    setShowConfirm(true);
  };

  const handleSave = async () => {
    setShowConfirm(false);
    setSaving(true);
    await base44.entities.Tower.update(tower.id, { floor_platform_sequence: mapping });
    setSaving(false);
    setSaved(true);
  };

  return (
    <div>
      <p className="text-xs font-semibold text-foreground uppercase tracking-wide mb-1">Apartment to Platform Mapping</p>
      <p className="text-xs text-muted-foreground mb-3">
        Enter the delivery sequence number for each apartment under its assigned platform. Numbers can be in any order.
      </p>
      <div className="overflow-auto border border-border rounded-lg max-h-[32rem]">
        <table className="w-full text-sm border-collapse">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground whitespace-nowrap border-r border-b border-border sticky left-0 bg-muted z-30">
                Apartment series
              </th>
              {aptNumbers.map(n => (
                <th key={n} className="px-1 py-2 text-xs font-medium text-muted-foreground text-center min-w-[3rem] border-r border-b border-border last:border-r-0 bg-muted">
                  {n}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {platforms.map((p, i) => (
              <tr key={i} className="hover:bg-muted/5">
                <td className="px-3 py-2 text-xs font-medium text-foreground whitespace-nowrap border-r border-border bg-card sticky left-0 z-20">
                  {p.name}
                </td>
                {aptNumbers.map(n => {
                  const val = mapping?.[i]?.[n];
                  const isAssigned = val != null;
                  const columnTaken = !isAssigned && isColumnTaken(i, n);
                  const isDuplicate = isAssigned && isDuplicateInPlatform(i, n, Number(val));
                  return (
                    <td key={n} className="px-0.5 py-0.5 text-center border-r border-border last:border-r-0">
                      <input
                        type="number"
                        min="1"
                        disabled={columnTaken || saved}
                        placeholder="—"
                        className={`w-10 h-9 text-center text-xs border rounded transition-colors focus:outline-none focus:ring-1 focus:ring-ring ${
                          isAssigned
                            ? 'border-primary bg-primary/10 text-primary font-semibold'
                            : columnTaken
                            ? 'border-transparent bg-muted/30 cursor-not-allowed text-muted-foreground'
                            : 'border-border bg-background text-foreground hover:border-primary/50'
                        } ${isDuplicate ? '!border-destructive !bg-destructive/10' : ''}`}
                        value={val ?? ''}
                        onChange={e => handleCellChange(i, n, e.target.value)}
                        title={columnTaken ? 'This apartment is already assigned to another platform' : isDuplicate ? 'This number is already used on this platform' : 'Enter sequence number'}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {errors.length > 0 && (
        <div className="mt-3 flex items-start gap-2 text-xs text-destructive bg-destructive/5 border border-destructive/20 rounded px-3 py-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Please fill the missing priority numbers before saving:</p>
            <ul className="mt-1 space-y-0.5">
              {errors.map((e, i) => <li key={i}>• {e}</li>)}
            </ul>
          </div>
        </div>
      )}
      <div className="flex justify-end mt-3">
        <Button size="sm" onClick={handleSaveClick} disabled={saving || errors.length > 0 || saved} className="gap-1.5">
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : saved ? 'Saved' : 'Save'}
        </Button>
      </div>

      <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Confirm Save
            </DialogTitle>
            <DialogDescription>
              Once saved, the mapping will be locked and cannot be edited. Please verify all sequence numbers are correct before proceeding.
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