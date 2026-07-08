import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Save, Check } from 'lucide-react';

const INPUT = "w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring";
const LABEL = "text-xs text-muted-foreground mb-1 block";

const TOGGLE_BASE = "flex-1 py-2 text-sm font-medium rounded border transition-colors focus:outline-none";
const TOGGLE_ON = "bg-primary text-primary-foreground border-primary";
const TOGGLE_OFF = "bg-background text-muted-foreground border-border hover:bg-muted/40";

function ToggleGroup({ value, onChange, options }) {
  return (
    <div className="flex gap-2">
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`${TOGGLE_BASE} ${value === o.value ? TOGGLE_ON : TOGGLE_OFF}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function PodDemandPlanning({ tower, onSaved }) {
  const totalFloors = tower?.total_floors || 0;
  const floorStart = tower?.floor_number_start ?? 1;
  const prefix = tower?.floor_naming_prefix || 'Floor';

  const floorNames = tower?.floor_names || {};
  const floorOptions = Array.from({ length: totalFloors }, (_, i) => {
    const num = floorStart + i;
    const customName = floorNames[String(num)] || floorNames[num];
    return { value: num, label: customName || `${prefix} ${num}` };
  });

  const [form, setForm] = useState({
    pod_installation_direction: tower?.pod_installation_direction || 'bottom_up',
    sandwich_floors: tower?.sandwich_floors || [],
    installation_strategy: tower?.installation_strategy || 'floor_completion',
    sandwich_floor_clearance_lag: tower?.sandwich_floor_clearance_lag ?? '',
    floor_to_floor_pod_duration: tower?.floor_to_floor_pod_duration ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setSaved(false); setDirty(true); };

  const handleSave = async () => {
    setSaving(true);
    const updated = await base44.entities.Tower.update(tower.id, {
      pod_installation_direction: form.pod_installation_direction,
      sandwich_floors: form.sandwich_floors,
      installation_strategy: form.installation_strategy,
      sandwich_floor_clearance_lag: form.sandwich_floor_clearance_lag !== '' ? Number(form.sandwich_floor_clearance_lag) : undefined,
      floor_to_floor_pod_duration: form.floor_to_floor_pod_duration !== '' ? Number(form.floor_to_floor_pod_duration) : undefined,
    });
    setSaving(false);
    setSaved(true);
    setDirty(false);
    onSaved && onSaved(updated);
  };

  return (
    <div className="p-6 max-w-2xl space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-1">POD Installation Configuration</h3>
        <p className="text-xs text-muted-foreground">Define the installation approach and scheduling parameters for this tower.</p>
      </div>

      {/* 1. Direction */}
      <div>
        <label className={LABEL}>Installation Approach</label>
        <ToggleGroup
          value={form.pod_installation_direction}
          onChange={v => set('pod_installation_direction', v)}
          options={[
            { value: 'bottom_up', label: 'Bottom Up' },
            { value: 'top_down', label: 'Top Down' },
          ]}
        />
      </div>

      {/* 2. Sandwich floors (multi-select) */}
      <div className={form.pod_installation_direction === 'bottom_up' ? 'opacity-40 pointer-events-none' : ''}>
        <label className={LABEL}>Sandwich Floors (starting floors for POD installation)</label>
        {floorOptions.length > 0 ? (
          <div className="border border-border rounded-lg p-3 max-h-48 overflow-y-auto bg-background grid grid-cols-3 gap-2">
            {floorOptions.map(o => {
              const checked = form.sandwich_floors.includes(o.value);
              return (
                <label key={o.value} className="flex items-center gap-2 cursor-pointer text-sm select-none">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = checked
                        ? form.sandwich_floors.filter(f => f !== o.value)
                        : [...form.sandwich_floors, o.value].sort((a, b) => a - b);
                      set('sandwich_floors', next);
                    }}
                    className="rounded border-border accent-primary w-4 h-4"
                  />
                  <span className="text-foreground">{o.label}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground mt-1">Set total floors on this tower to get a selectable list.</p>
        )}
        {form.sandwich_floors.length > 0 && (
          <p className="text-xs text-muted-foreground mt-1.5">
            Selected: {form.sandwich_floors.map(f => floorNames[String(f)] || floorNames[f] || `${prefix} ${f}`).join(', ')}
          </p>
        )}
      </div>

      {/* 3. Installation strategy */}
      <div>
        <label className={LABEL}>Installation Strategy</label>
        <div className="flex gap-3">
          {[
            { value: 'pour_completion', label: 'Pour Completion' },
            { value: 'floor_completion', label: 'Floor Completion' },
          ].map(o => (
            <label key={o.value} className="flex items-center gap-1.5 cursor-pointer text-sm select-none">
              <input
                type="radio"
                name="installation_strategy"
                checked={form.installation_strategy === o.value}
                onChange={() => set('installation_strategy', o.value)}
                className="accent-primary w-4 h-4"
              />
              <span className={form.installation_strategy === o.value ? 'text-foreground font-medium' : 'text-muted-foreground'}>{o.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* 4. Sandwich floor clearance lag — inline label + input */}
      <div className="flex items-center gap-3">
        <label className="text-xs text-muted-foreground whitespace-nowrap shrink-0 w-[340px]">
          Lag from floor clearance — sandwich floors (days) <span className="text-destructive">*</span>
        </label>
        <input
          type="number"
          required
          className={`${INPUT} w-28`}
          placeholder="e.g. 5"
          value={form.sandwich_floor_clearance_lag}
          onChange={e => set('sandwich_floor_clearance_lag', e.target.value)}
        />
      </div>

      {/* 5. Floor-to-floor duration — inline label + input */}
      <div className="flex items-center gap-3">
        <label className="text-xs text-muted-foreground whitespace-nowrap shrink-0 w-[340px]">
          Floor-to-floor POD duration — from sandwich floor (days) <span className="text-destructive">*</span>
        </label>
        <input
          type="number"
          required
          className={`${INPUT} w-28`}
          placeholder="e.g. 7"
          value={form.floor_to_floor_pod_duration}
          onChange={e => set('floor_to_floor_pod_duration', e.target.value)}
        />
      </div>

      <Button size="sm" onClick={handleSave} disabled={saving || !dirty || form.sandwich_floor_clearance_lag === '' || form.floor_to_floor_pod_duration === ''} className="gap-2">
        {saved && !dirty ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
        {saving ? 'Saving...' : saved && !dirty ? 'Saved' : 'Save Configuration'}
      </Button>
    </div>
  );
}