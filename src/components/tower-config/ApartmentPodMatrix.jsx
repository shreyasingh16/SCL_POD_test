import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Save, AlertCircle, AlertTriangle } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose,
} from '@/components/ui/dialog';

export default function ApartmentPodMatrix({ tower, project, onSaved }) {
  const schedule = tower?.unit_schedule || [];

  // Extract unique Apartment Types and POD Types from the schedule
  const apartmentTypes = [...new Set(
    schedule.map(row => row['Apartment Type']).filter(Boolean)
  )].sort();

  const podTypes = [...new Set(
    schedule.map(row => row['POD Type']).filter(Boolean)
  )].sort((a, b) => podTypeSort(a, b));

  // Sort POD types by prefix group: SP -> PP -> MP, then by numeric suffix.
  function podTypeSort(a, b) {
    const order = { SP: 0, PP: 1, MP: 2 };
    const pa = (a.match(/^[A-Z]+/)?.[0]) || 'ZZ';
    const pb = (b.match(/^[A-Z]+/)?.[0]) || 'ZZ';
    const oa = order[pa] ?? 99;
    const ob = order[pb] ?? 99;
    if (oa !== ob) return oa - ob;
    const na = Number(a.match(/(\d+)$/)?.[1] ?? 0);
    const nb = Number(b.match(/(\d+)$/)?.[1] ?? 0);
    return na - nb;
  }

  // Build set of valid (apt_type, pod_type) combinations that exist in the schedule
  const validCombos = new Set();
  schedule.forEach(row => {
    const apt = row['Apartment Type'];
    const pod = row['POD Type'];
    if (apt && pod) validCombos.add(`${apt}|${pod}`);
  });

  const [grid, setGrid] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errors, setErrors] = useState([]);
  const [showConfirm, setShowConfirm] = useState(false);

  // Validate that each apartment row has a contiguous sequence 1..max with no gaps.
  function validateSequence(g) {
    const errs = [];
    apartmentTypes.forEach(apt => {
      const vals = [];
      podTypes.forEach(pod => {
        const v = g[`${apt}|${pod}`];
        if (v != null && v !== '' && !isNaN(Number(v))) vals.push(Number(v));
      });
      if (!vals.length) return;
      const max = Math.max(...vals);
      for (let n = 1; n <= max; n++) {
        if (!vals.includes(n)) {
          errs.push(`${apt}: priority ${n} is missing (fill 1–${max} with no gaps)`);
          break;
        }
      }
    });
    return errs;
  }

  // Load saved sequence priorities (no auto-population from schedule)
  useEffect(() => {
    const demandPlan = tower?.demand_plan || [];
    const existing = {};
    demandPlan.forEach(row => {
      if (row.apt_type && row.pod_type) {
        existing[`${row.apt_type}|${row.pod_type}`] = row.qty;
      }
    });

    const merged = {};
    apartmentTypes.forEach(apt => {
      podTypes.forEach(pod => {
        const key = `${apt}|${pod}`;
        merged[key] = key in existing ? existing[key] : null;
      });
    });
    setGrid(merged);
    setErrors([]);
  }, [tower?.demand_plan, tower?.unit_schedule]);

  const handleCellChange = (apt, pod, value) => {
    const key = `${apt}|${pod}`;
    setGrid(prev => {
      const next = { ...prev, [key]: value === '' ? null : Number(value) };
      setErrors(validateSequence(next));
      return next;
    });
    setSaved(false);
  };

  const handleSaveClick = () => {
    const seqErrors = validateSequence(grid);
    setErrors(seqErrors);
    if (seqErrors.length > 0) return;
    setShowConfirm(true);
  };

  const handleSave = async () => {
    setShowConfirm(false);
    setSaving(true);
    const demandPlan = [];
    Object.entries(grid).forEach(([key, qty]) => {
      if (qty != null && qty !== '') {
        const [apt_type, pod_type] = key.split('|');
        demandPlan.push({ apt_type, pod_type, qty: Number(qty) });
      }
    });
    const updated = await base44.entities.Tower.update(tower.id, { demand_plan: demandPlan });
    setSaving(false);
    setSaved(true);
    onSaved && onSaved(updated);
  };

  if (!apartmentTypes.length || !podTypes.length) {
    return (
      <div className="border border-dashed border-border rounded-lg p-6 text-center text-xs text-muted-foreground">
        Upload a unit schedule in the POD Configurator to see the demand matrix.
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-xs font-semibold text-foreground uppercase tracking-wide mb-1">Apartment Type × POD Type Sequence Priority</p>
          <p className="text-xs text-muted-foreground">
            Enter the sequence priority for each apartment and POD type combination.
          </p>
        </div>
        <Button size="sm" onClick={handleSaveClick} disabled={saving || errors.length > 0 || saved} className="gap-1.5 shrink-0">
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : saved ? 'Saved' : 'Save'}
        </Button>
      </div>

      {errors.length > 0 && (
        <div className="mb-3 flex items-start gap-2 text-xs text-destructive bg-destructive/5 border border-destructive/20 rounded px-3 py-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Please fill the missing priority numbers before saving:</p>
            <ul className="mt-1 space-y-0.5">
              {errors.map((e, i) => <li key={i}>• {e}</li>)}
            </ul>
          </div>
        </div>
      )}
      <div className="overflow-auto border border-border rounded-lg max-h-[32rem]">
        <table className="w-full text-sm border-collapse min-w-max">
          <thead className="bg-muted sticky top-0 z-10">
            <tr>
              <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground whitespace-nowrap border-r border-border">
                Apartment Type
              </th>
              {podTypes.map(pod => (
                <th key={pod} className="px-3 py-2 text-xs font-medium text-muted-foreground text-center min-w-[6rem] border-r border-border last:border-r-0">
                  {pod}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {apartmentTypes.map(apt => (
              <tr key={apt} className="hover:bg-muted/5">
                <td className="px-3 py-2 text-xs font-medium text-foreground whitespace-nowrap border-r border-border bg-card">
                  {apt}
                </td>
                {podTypes.map(pod => {
                  const key = `${apt}|${pod}`;
                  const val = grid[key];
                  const hasVal = val != null && val !== '';
                  const isAvailable = validCombos.has(key);
                  return (
                    <td key={pod} className="px-1 py-1 text-center border-r border-border last:border-r-0">
                      <input
                        type="number"
                        min="1"
                        disabled={!isAvailable || saved}
                        className={`w-12 h-9 text-center text-xs border rounded transition-colors focus:outline-none focus:ring-1 focus:ring-ring ${
                          !isAvailable
                            ? 'border-transparent bg-muted/20 text-muted-foreground/30 cursor-not-allowed'
                            : hasVal
                            ? 'border-primary bg-primary/10 text-primary font-semibold'
                            : 'border-border bg-background text-foreground hover:border-primary/50'
                        }`}
                        value={hasVal ? val : ''}
                        onChange={e => handleCellChange(apt, pod, e.target.value)}
                        placeholder={isAvailable ? '—' : ''}
                        title={isAvailable ? 'Enter sequence priority' : 'This POD type is not used for this apartment type'}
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
              Once saved, the priorities will be locked and cannot be edited. Please verify all sequence numbers are correct before proceeding.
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