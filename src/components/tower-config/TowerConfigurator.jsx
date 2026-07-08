import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Save } from 'lucide-react';
import UnitScheduleUpload from './UnitScheduleUpload';

const INPUT = "w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring";
const LABEL = "text-xs text-muted-foreground mb-1 block";

export default function TowerConfigurator({ tower, project, pours, podWorkflowRecords, onPodWorkflowRefresh, onSaved, towers = [] }) {
  const [form, setForm] = useState({
    total_floors: tower?.total_floors ?? '',
    floor_number_start: tower?.floor_number_start ?? 1,
    floor_naming_prefix: tower?.floor_naming_prefix || 'Floor',
    total_apartments: tower?.total_apartments ?? '',
    flats_per_floor: tower?.flats_per_floor ?? '',
    flat_number_prefix: tower?.flat_number_prefix || '',
    pours_per_floor: tower?.pours_per_floor ?? '',
    floor_duration_days: tower?.floor_duration_days ?? '',
    first_floor_start_date: tower?.first_floor_start_date || '',
    penthouse_floors: tower?.penthouse_floors ?? '',
  });

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setSaved(false); };

  const handleSave = async () => {
    setSaving(true);
    const updated = await base44.entities.Tower.update(tower.id, {
      total_floors: form.total_floors !== '' ? Number(form.total_floors) : undefined,
      floor_number_start: form.floor_number_start !== '' ? Number(form.floor_number_start) : 1,
      floor_naming_prefix: form.floor_naming_prefix || 'Floor',
      total_apartments: form.total_apartments !== '' ? Number(form.total_apartments) : undefined,
      flats_per_floor: form.flats_per_floor !== '' ? Number(form.flats_per_floor) : undefined,
      flat_number_prefix: form.flat_number_prefix || undefined,
      pours_per_floor: form.pours_per_floor !== '' ? Number(form.pours_per_floor) : undefined,
      floor_duration_days: form.floor_duration_days !== '' ? Number(form.floor_duration_days) : undefined,
      first_floor_start_date: form.first_floor_start_date || undefined,
      penthouse_floors: form.penthouse_floors !== '' ? Number(form.penthouse_floors) : undefined,
    });
    setSaving(false);
    setSaved(true);
    onSaved && onSaved(updated);
  };

  return (
    <div className="p-6 max-w-2xl space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-1">POD Configurator</h3>
        <p className="text-xs text-muted-foreground">Set the core tower dimensions, floor schedule, and apartment breakdown.</p>
      </div>

      {/* Unit Schedule Upload */}
      <div className="border-t border-border pt-6">
        <UnitScheduleUpload tower={tower} project={project} pours={pours} records={podWorkflowRecords} onSaved={onSaved} onTagsGenerated={onPodWorkflowRefresh} towers={towers} />
      </div>
    </div>
  );
}