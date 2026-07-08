import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import Breadcrumb from '@/components/Breadcrumb';


export default function NewProject() {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    location: '',
    description: '',
    total_towers: '',
    status: 'active',
    start_date: '',
    target_completion_date: '',
    sou: 'SOU1',
  });
  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const handleSave = async () => {
    if (!form.name || !form.start_date) return;
    setSaving(true);
    const project = await base44.entities.Project.create({
      ...form,
      total_towers: Number(form.total_towers) || 0,
      total_apartments: 0,
    });
    navigate(`/projects/${project.id}`);
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <Breadcrumb items={[{ label: 'Projects', href: '/projects' }, { label: 'New Project' }]} />

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground font-heading">Create New Project</h1>
        <p className="text-sm text-muted-foreground mt-1">Set up a new production project with towers, apartments, and POD types.</p>
      </div>

      <div className="bg-card border border-border rounded-lg divide-y divide-border">
        {/* Basic Info */}
        <div className="p-6 space-y-4">
          <h2 className="text-sm font-semibold text-foreground">Project Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Project Name <span className="text-destructive">*</span></Label>
              <Input value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Skyline Heights" />
            </div>
            <div className="space-y-1.5">
              <Label>Location</Label>
              <Input value={form.location} onChange={e => set('location', e.target.value)} placeholder="e.g. Dubai" />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => set('status', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="on_hold">On Hold</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Start Date <span className="text-destructive">*</span></Label>
              <Input type="date" value={form.start_date} onChange={e => set('start_date', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Target Completion</Label>
              <Input type="date" value={form.target_completion_date} onChange={e => set('target_completion_date', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>SOU</Label>
              <Select value={form.sou} onValueChange={v => set('sou', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="SOU1">SOU1</SelectItem>
                  <SelectItem value="SOU2">SOU2</SelectItem>
                  <SelectItem value="SOU3">SOU3</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Input value={form.description} onChange={e => set('description', e.target.value)} placeholder="Optional project description" />
          </div>
        </div>


      </div>

      <div className="flex gap-3 mt-6 justify-end">
        <Button variant="outline" onClick={() => navigate('/projects')}>Cancel</Button>
        <Button onClick={handleSave} disabled={saving || !form.name || !form.start_date}>
          {saving ? 'Creating...' : 'Create Project'}
        </Button>
      </div>
    </div>
  );
}