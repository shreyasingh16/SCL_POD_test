import { useState } from 'react';
import { Plus, Trash2, Save } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';

const INPUT = "w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring";
const LABEL = "text-xs text-muted-foreground mb-1 block";

export default function PodFinishDateCalculator({ tower, onSaved }) {
  const [platforms, setPlatforms] = useState(tower?.platforms || []);
  const [newPlatformName, setNewPlatformName] = useState('');
  const [podIntake, setPodIntake] = useState(tower?.pod_intake_per_day ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savingPlatforms, setSavingPlatforms] = useState(false);
  const [savedPlatforms, setSavedPlatforms] = useState(false);

  if (!tower) return <div className="p-6 text-sm text-muted-foreground">Loading tower data...</div>;

  const addPlatform = () => {
    if (!newPlatformName.trim()) return;
    const next = [...platforms, { name: newPlatformName.trim(), priority: platforms.length + 1 }];
    setPlatforms(next);
    setNewPlatformName('');
    setSaved(false);
  };

  const removePlatform = (i) => {
    const next = platforms.filter((_, idx) => idx !== i).map((p, idx) => ({ ...p, priority: idx + 1 }));
    setPlatforms(next);
    setSaved(false);
  };

  const movePlatform = (i, dir) => {
    const next = [...platforms];
    const swap = i + dir;
    if (swap < 0 || swap >= next.length) return;
    [next[i], next[swap]] = [next[swap], next[i]];
    setPlatforms(next.map((p, idx) => ({ ...p, priority: idx + 1 })));
    setSaved(false);
  };

  const handleSavePlatforms = async () => {
    setSavingPlatforms(true);
    const updated = await base44.entities.Tower.update(tower.id, { platforms });
    setSavingPlatforms(false);
    setSavedPlatforms(true);
    onSaved && onSaved(updated);
  };

  const handleSave = async () => {
    setSaving(true);
    const updated = await base44.entities.Tower.update(tower.id, {
      platforms,
      pod_intake_per_day: podIntake !== '' ? Number(podIntake) : undefined,
    });
    setSaving(false);
    setSaved(true);
    onSaved && onSaved(updated);
  };

  return (
    <div className="p-6 max-w-3xl space-y-8">
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-1">POD Finish Date Calculator</h3>
        <p className="text-xs text-muted-foreground">Configure logistics parameters for this tower.</p>
      </div>

      {/* ── Configurator 1: Platforms ── */}
      <div>
        <h4 className="text-xs font-semibold text-foreground uppercase tracking-wide mb-3">1. Platforms / Unloading Bays</h4>
        <p className="text-xs text-muted-foreground mb-3">Define the number of platforms for this tower and their delivery priority (1 = highest).</p>

        {platforms.length > 0 && (
          <div className="border border-border rounded-lg overflow-hidden mb-3">
            <table className="w-full text-sm">
              <thead className="bg-muted/40">
                <tr>
                  <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">Priority</th>
                  <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">Platform Name</th>
                  <th className="px-4 py-2 text-xs font-medium text-muted-foreground text-right">Reorder / Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {platforms.map((p, i) => (
                  <tr key={i} className="bg-card">
                    <td className="px-4 py-2.5 text-xs font-mono text-muted-foreground">#{p.priority}</td>
                    <td className="px-4 py-2.5 text-sm text-foreground font-medium">{p.name}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => movePlatform(i, -1)} disabled={i === 0}
                          className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" title="Move up">▲</button>
                        <button onClick={() => movePlatform(i, 1)} disabled={i === platforms.length - 1}
                          className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" title="Move down">▼</button>
                        <button onClick={() => removePlatform(i)} className="p-1 text-muted-foreground hover:text-destructive ml-1">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex gap-2">
          <input
            className={INPUT}
            placeholder="Platform name (e.g. Platform A, Bay 1)"
            value={newPlatformName}
            onChange={e => setNewPlatformName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addPlatform()}
          />
          <Button size="sm" variant="outline" onClick={addPlatform} className="gap-1.5 shrink-0">
            <Plus className="w-3.5 h-3.5" /> Add
          </Button>
        </div>
        <div className="mt-3">
          <Button size="sm" onClick={handleSavePlatforms} disabled={savingPlatforms} className="gap-2">
            <Save className="w-3.5 h-3.5" />
            {savingPlatforms ? 'Saving...' : savedPlatforms ? 'Saved ✓' : 'Save Platforms'}
          </Button>
        </div>
      </div>

      {/* ── Configurator 2: POD Intake per day ── */}
      <div>
        <h4 className="text-xs font-semibold text-foreground uppercase tracking-wide mb-3">2. POD Intake per Day (Logistics)</h4>
        <p className="text-xs text-muted-foreground mb-3">Maximum number of PODs that can be received/unloaded per day based on logistics constraints.</p>
        <div className="max-w-xs">
          <label className={LABEL}>PODs per day</label>
          <input
            type="number"
            min="1"
            className={INPUT}
            placeholder="e.g. 4"
            value={podIntake}
            onChange={e => { setPodIntake(e.target.value); setSaved(false); }}
          />
        </div>
      </div>

      <Button size="sm" onClick={handleSave} disabled={saving} className="gap-2">
        <Save className="w-3.5 h-3.5" />
        {saving ? 'Saving...' : saved ? 'Saved ✓' : 'Save Logistics Config'}
      </Button>
    </div>
  );
}