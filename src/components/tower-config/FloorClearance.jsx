import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Save, Check } from 'lucide-react';

const INPUT = "w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring";
const LABEL = "text-xs text-muted-foreground mb-1 block";

export default function FloorClearance({ tower, onSaved }) {
  const [form, setForm] = useState({
    clearance_floors_above: tower?.clearance_floors_above ?? '',
    clearance_lag_above_floor: tower?.clearance_lag_above_floor ?? '',
    clearance_lag_same_floor: tower?.clearance_lag_same_floor ?? '',
    floor_clearance_duration: tower?.floor_clearance_duration ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setSaved(false); setDirty(true); };

  const handleSave = async () => {
    setSaving(true);
    const updated = await base44.entities.Tower.update(tower.id, {
      clearance_floors_above: Number(form.clearance_floors_above) || undefined,
      clearance_lag_above_floor: Number(form.clearance_lag_above_floor) || undefined,
      clearance_lag_same_floor: Number(form.clearance_lag_same_floor) || undefined,
      floor_clearance_duration: Number(form.floor_clearance_duration) || undefined,
    });
    setSaving(false);
    setSaved(true);
    setDirty(false);
    onSaved && onSaved(updated);
  };

  return (
    <div className="p-6 max-w-2xl">
      <h3 className="text-sm font-semibold text-foreground mb-1">Floor Clearance</h3>
      <p className="text-xs text-muted-foreground mb-5">Define floor clearance rules for POD installation scheduling.</p>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-4 items-end">
        <div>
          <label className={LABEL}>Number of floors above to consider for clearance</label>
          <input type="number" min="1" step="1" className={INPUT} placeholder="e.g. 2" value={form.clearance_floors_above} onChange={e => { const v = e.target.value.replace(/[^0-9]/g, ''); set('clearance_floors_above', v === '' ? '' : Math.max(1, parseInt(v, 10))); }} />
        </div>
        <div>
          <label className={LABEL}>Lag from the above-defined floor (days)</label>
          <input type="number" min="1" step="1" className={INPUT} placeholder="e.g. 5" value={form.clearance_lag_above_floor} onChange={e => { const v = e.target.value.replace(/[^0-9]/g, ''); set('clearance_lag_above_floor', v === '' ? '' : Math.max(1, parseInt(v, 10))); }} />
        </div>
        <div>
          <label className={LABEL}>Lag for the same floor (days)</label>
          <input type="number" min="1" step="1" className={INPUT} placeholder="e.g. 3" value={form.clearance_lag_same_floor} onChange={e => { const v = e.target.value.replace(/[^0-9]/g, ''); set('clearance_lag_same_floor', v === '' ? '' : Math.max(1, parseInt(v, 10))); }} />
        </div>
        <div>
          <label className={LABEL}>Typical floor clearance duration (days)</label>
          <input type="number" min="1" step="1" className={INPUT} placeholder="e.g. 7" value={form.floor_clearance_duration} onChange={e => { const v = e.target.value.replace(/[^0-9]/g, ''); set('floor_clearance_duration', v === '' ? '' : Math.max(1, parseInt(v, 10))); }} />
        </div>
      </div>


      <Button size="sm" onClick={handleSave} disabled={saving || !dirty} className="gap-2">
        {saved && !dirty ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
        {saving ? 'Saving...' : saved && !dirty ? 'Saved' : 'Save Clearance Settings'}
      </Button>
    </div>
  );
}