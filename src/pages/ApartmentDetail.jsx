import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Plus, Package } from 'lucide-react';
import Breadcrumb from '@/components/Breadcrumb';
import StatusBadge from '@/components/StatusBadge';
import StatsCard from '@/components/StatsCard';
import PodUnitRow from '@/components/PodUnitRow';
import { CheckSquare, Clock, AlertCircle } from 'lucide-react';

export default function ApartmentDetail() {
  const { projectId, towerId, apartmentId } = useParams();
  const [project, setProject] = useState(null);
  const [tower, setTower] = useState(null);
  const [apartment, setApartment] = useState(null);
  const [pods, setPods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({ pod_type: '', quantity: '1', assigned_team: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const [projs, twrs, apts, podList] = await Promise.all([
        base44.entities.Project.filter({ id: projectId }),
        base44.entities.Tower.filter({ id: towerId }),
        base44.entities.Apartment.filter({ id: apartmentId }),
        base44.entities.PodUnit.filter({ apartment_id: apartmentId }, 'unit_id'),
      ]);
      setProject(projs[0] || null);
      setTower(twrs[0] || null);
      setApartment(apts[0] || null);
      setPods(podList);
      setLoading(false);
    }
    load();
  }, [projectId, towerId, apartmentId]);

  const addPods = async () => {
    if (!addForm.pod_type) return;
    setSaving(true);
    const qty = Math.max(1, parseInt(addForm.quantity) || 1);
    const existing = pods.filter(p => p.pod_type === addForm.pod_type).length;
    const newPods = [];
    for (let i = 0; i < qty; i++) {
      const seq = existing + i + 1;
      const towerShort = tower?.name?.replace(/\s+/g, '').toUpperCase().slice(0, 3) || 'T';
      const aptShort = apartment?.name?.replace(/\s+/g, '').toUpperCase().slice(0, 5) || 'A';
      const typeShort = addForm.pod_type.replace(/\s+/g, '').toUpperCase().slice(0, 3);
      const unitId = `${towerShort}-${aptShort}-${typeShort}-${String(seq).padStart(2, '0')}`;
      const pod = await base44.entities.PodUnit.create({
        project_id: projectId,
        tower_id: towerId,
        apartment_id: apartmentId,
        unit_id: unitId,
        pod_type: addForm.pod_type,
        assigned_team: addForm.assigned_team || undefined,
        status: 'not_started',
      });
      newPods.push(pod);
    }
    setPods(prev => [...prev, ...newPods]);
    setAddForm({ pod_type: '', quantity: '1', assigned_team: '' });
    setShowAdd(false);
    setSaving(false);
  };

  const updatePodStatus = async (podId, newStatus) => {
    await base44.entities.PodUnit.update(podId, {
      status: newStatus,
      status_updated_date: new Date().toISOString(),
    });
    // Log the status change
    const pod = pods.find(p => p.id === podId);
    if (pod) {
      await base44.entities.StatusLog.create({
        pod_unit_id: podId,
        project_id: projectId,
        previous_status: pod.status,
        new_status: newStatus,
      });
    }
    setPods(prev => prev.map(p => p.id === podId ? { ...p, status: newStatus } : p));
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>;

  const total = pods.length;
  const completed = pods.filter(p => p.status === 'completed').length;
  const inProd = pods.filter(p => p.status === 'in_production').length;
  const qc = pods.filter(p => p.status === 'quality_check').length;
  const onHold = pods.filter(p => p.status === 'on_hold').length;

  const podTypes = project?.pod_types || [];

  // Group pods by type
  const grouped = {};
  pods.forEach(p => {
    if (!grouped[p.pod_type]) grouped[p.pod_type] = [];
    grouped[p.pod_type].push(p);
  });

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Breadcrumb items={[
        { label: 'Projects', href: '/projects' },
        { label: project?.name || '...', href: `/projects/${projectId}` },
        { label: tower?.name || '...', href: `/projects/${projectId}/towers/${towerId}` },
        { label: apartment?.name || '...' },
      ]} />

      <div className="flex items-start justify-between mb-8">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-foreground font-heading">{apartment?.name}</h1>
            {apartment?.apartment_type && (
              <span className="text-sm bg-secondary text-secondary-foreground px-2 py-0.5 rounded border border-border font-medium">{apartment.apartment_type}</span>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {project?.name} · {tower?.name}
            {apartment?.floor_number ? ` · Floor ${apartment.floor_number}` : ''}
          </p>
        </div>
        <Button size="sm" className="gap-2" onClick={() => setShowAdd(true)}>
          <Plus className="w-4 h-4" /> Add POD Units
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <StatsCard label="Total PODs" value={total} icon={Package} color="slate" />
        <StatsCard label="Completed" value={completed} icon={CheckSquare} color="green" />
        <StatsCard label="In Production" value={inProd} icon={Clock} color="amber" />
        <StatsCard label="Quality Check" value={qc} icon={AlertCircle} color="blue" />
      </div>

      {/* Add POD Form */}
      {showAdd && (
        <div className="bg-card border border-primary/30 rounded-lg p-5 mb-6">
          <h3 className="text-sm font-semibold text-foreground mb-3">Add POD Units</h3>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">POD Type *</label>
              {podTypes.length > 0 ? (
                <select
                  className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                  value={addForm.pod_type}
                  onChange={e => setAddForm(f => ({ ...f, pod_type: e.target.value }))}
                >
                  <option value="">Select POD type</option>
                  {podTypes.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              ) : (
                <input
                  className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                  placeholder="e.g. Bathroom POD"
                  value={addForm.pod_type}
                  onChange={e => setAddForm(f => ({ ...f, pod_type: e.target.value }))}
                />
              )}
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Quantity</label>
              <input
                type="number"
                min="1"
                max="50"
                className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                value={addForm.quantity}
                onChange={e => setAddForm(f => ({ ...f, quantity: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Assigned Team</label>
              <input
                className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                placeholder="e.g. Team Alpha"
                value={addForm.assigned_team}
                onChange={e => setAddForm(f => ({ ...f, assigned_team: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <Button size="sm" onClick={addPods} disabled={saving || !addForm.pod_type}>{saving ? 'Adding...' : 'Add PODs'}</Button>
            <Button size="sm" variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {/* POD Units */}
      {pods.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-12 text-center">
          <Package className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No POD units added yet.</p>
          <Button size="sm" className="mt-3 gap-2" onClick={() => setShowAdd(true)}>
            <Plus className="w-4 h-4" /> Add POD Units
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {Object.entries(grouped).map(([type, typePods]) => (
            <div key={type} className="bg-card border border-border rounded-lg">
              <div className="px-5 py-3 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">{type}</h3>
                <span className="text-xs text-muted-foreground">{typePods.filter(p => p.status === 'completed').length}/{typePods.length} completed</span>
              </div>
              <div className="divide-y divide-border">
                {typePods.map(pod => (
                  <PodUnitRow key={pod.id} pod={pod} onStatusChange={updatePodStatus} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}