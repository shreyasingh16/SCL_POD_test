import { useState, useEffect } from 'react';
import { Plus, Trash2, Save, Check } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import ApartmentPlatformMapping from './ApartmentPlatformMapping';
import PlatformToApartmentMapping from './PlatformToApartmentMapping';
import PourApartmentMapping from './PourApartmentMapping';
import ApartmentPodMatrix from './ApartmentPodMatrix';

export default function PlatformConfigurator({ tower, onSaved }) {
  const [platforms, setPlatforms] = useState(tower?.platforms || []);
  const [newName, setNewName] = useState('');
  const [podIntake, setPodIntake] = useState(tower?.pod_intake_per_day ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [aptMapping, setAptMapping] = useState(tower?.floor_platform_sequence || {});
  const [pourAptMapping, setPourAptMapping] = useState(tower?.pour_apartment_mapping || {});
  const [demandPlan, setDemandPlan] = useState(tower?.demand_plan || []);
  const [project, setProject] = useState(null);

  useEffect(() => {
    if (tower?.project_id) {
      base44.entities.Project.get(tower.project_id).then(p => setProject(p));
    }
  }, [tower?.project_id]);

  useEffect(() => {
    setDemandPlan(tower?.demand_plan || []);
  }, [tower?.demand_plan]);

  useEffect(() => {
    setAptMapping(tower?.floor_platform_sequence || {});
  }, [tower?.floor_platform_sequence]);

  if (!tower) return <div className="p-6 text-sm text-muted-foreground">Loading...</div>;

  const addPlatform = () => {
    const name = newName.trim();
    if (!name) return;
    setPlatforms(prev => [...prev, { name, priority: prev.length + 1 }]);
    setNewName('');
    setSaved(false); setDirty(true);
  };

  const removePlatform = (i) => {
    setPlatforms(prev => prev.filter((_, idx) => idx !== i).map((p, idx) => ({ ...p, priority: idx + 1 })));
    setSaved(false); setDirty(true);
  };

  const movePlatform = (i, dir) => {
    const next = [...platforms];
    const swap = i + dir;
    if (swap < 0 || swap >= next.length) return;
    [next[i], next[swap]] = [next[swap], next[i]];
    setPlatforms(next.map((p, idx) => ({ ...p, priority: idx + 1 })));
    setSaved(false); setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    const updated = await base44.entities.Tower.update(tower.id, {
      platforms,
      pod_intake_per_day: podIntake !== '' ? Number(podIntake) : undefined,
      floor_platform_sequence: aptMapping,
      pour_apartment_mapping: pourAptMapping,
    });
    setSaving(false);
    setSaved(true);
    setDirty(false);
    onSaved && onSaved(updated);
  };

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-1">Platform Configurator</h3>
        <p className="text-xs text-muted-foreground">Define the number of platforms for this tower and their delivery priority (1 = highest).</p>
      </div>

      {/* Add input at the top */}
      <div className="flex gap-2">
        <input
          className="flex-1 px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
          placeholder="Platform name (e.g. Platform A, Bay 1)"
          value={newName}
          onChange={e => setNewName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addPlatform()}
        />
        <Button size="sm" onClick={addPlatform} className="gap-1.5 shrink-0">
          <Plus className="w-3.5 h-3.5" /> Add
        </Button>
      </div>

      {/* Platforms Table */}
      {platforms.length > 0 ? (
        <div className="border border-border rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/40">
              <tr>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground w-20">Priority</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">Platform Name</th>
                <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground text-right">Reorder / Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {platforms.map((p, i) => (
                <tr key={i} className="bg-card hover:bg-muted/10 transition-colors">
                  <td className="px-4 py-3 text-xs font-mono text-muted-foreground">#{p.priority}</td>
                  <td className="px-4 py-3 text-sm font-medium text-foreground">{p.name}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => movePlatform(i, -1)} disabled={i === 0}
                        className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-25 transition-colors" title="Move up">▲</button>
                      <button onClick={() => movePlatform(i, 1)} disabled={i === platforms.length - 1}
                        className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-25 transition-colors" title="Move down">▼</button>
                      <button onClick={() => removePlatform(i)}
                        className="p-1 ml-1 text-muted-foreground hover:text-destructive transition-colors" title="Remove">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="border border-dashed border-border rounded-lg p-6 text-center text-xs text-muted-foreground">
          No platforms added yet. Type a name above and click Add.
        </div>
      )}

      {/* POD Intake */}
      <div>
        <p className="text-xs font-semibold text-foreground uppercase tracking-wide mb-2">POD Intake per Day</p>
        <p className="text-xs text-muted-foreground mb-2">Maximum number of PODs that can be unloaded per day.</p>
        <div className="flex items-center gap-3">
          <input
            type="number" min="1"
            className="w-40 px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            placeholder="e.g. 4"
            value={podIntake}
            onChange={e => { setPodIntake(e.target.value); setSaved(false); setDirty(true); }}
          />
          <Button size="sm" onClick={handleSave} disabled={saving || !dirty} className="gap-1.5">
            {saved && !dirty ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Saving...' : saved && !dirty ? 'Saved' : 'Save'}
          </Button>
        </div>
      </div>

      {/* Apartment to Platform Mapping */}
      <div>
        <ApartmentPlatformMapping
          tower={tower}
          platforms={platforms}
          mapping={aptMapping}
          onMappingChange={(v) => { setAptMapping(v); setSaved(false); setDirty(true); }}
        />
      </div>

      {/* Apartment Type × POD Type Sequence Priority */}
      <div>
        <ApartmentPodMatrix tower={tower} project={project} onSaved={(updated) => {
          setDemandPlan(updated?.demand_plan || []);
          onSaved && onSaved(updated);
        }} />
      </div>

      {/* Platform to Apartment Mapping (by level) */}
      <div>
        <PlatformToApartmentMapping tower={tower} platforms={platforms} apartmentPlatformMapping={aptMapping} demandPlan={demandPlan} />
      </div>

      {/* Pour to Apartment Mapping */}
      <div>
        <PourApartmentMapping
          tower={tower}
          mapping={pourAptMapping}
          onMappingChange={(v) => { setPourAptMapping(v); setSaved(false); setDirty(true); }}
        />
      </div>

      <div className="flex justify-end">
        <Button size="sm" onClick={handleSave} disabled={saving || !dirty} className="gap-2">
          {saved && !dirty ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
          {saving ? 'Saving...' : saved && !dirty ? 'Saved' : 'Save Configuration'}
        </Button>
      </div>
    </div>
  );
}