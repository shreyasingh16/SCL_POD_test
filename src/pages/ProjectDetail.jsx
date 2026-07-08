import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Plus, Building2, Lock } from 'lucide-react';
import Breadcrumb from '@/components/Breadcrumb';
import StatusBadge from '@/components/StatusBadge';
import StatsCard from '@/components/StatsCard';
import { CheckSquare, AlertCircle, BarChart3 } from 'lucide-react';


export default function ProjectDetail() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [towers, setTowers] = useState([]);
  const [podUnits, setPodUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewTower, setShowNewTower] = useState(false);
  const [towerForm, setTowerForm] = useState({
    name: '', total_floors: '', total_apartments: '', pours_per_floor: '',
    floor_duration_days: '', first_floor_start_date: '',
    floor_naming_prefix: 'Floor', floor_number_start: '1',
    flat_number_prefix: '', flats_per_floor: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const [proj, twrs, pods] = await Promise.all([
          base44.entities.Project.filter({ id: projectId }),
          base44.entities.Tower.filter({ project_id: projectId }, 'name'),
          base44.entities.PodUnit.filter({ project_id: projectId }, '-created_date', 1000),
        ]);
        setProject(proj[0] || null);
        setTowers(twrs);
        setPodUnits(pods);
      } catch (e) {
        setError(e.message || String(e));
      }
      setLoading(false);
    }
    load();
  }, [projectId]);

  const setTf = (key, val) => setTowerForm(f => ({ ...f, [key]: val }));

  const addTower = async () => {
    if (!towerForm.name) return;
    setSaving(true);
    const t = await base44.entities.Tower.create({
      project_id: projectId,
      name: towerForm.name,
      total_floors: Number(towerForm.total_floors) || undefined,
      total_apartments: Number(towerForm.total_apartments) || undefined,
      pours_per_floor: Number(towerForm.pours_per_floor) || undefined,
      floor_duration_days: Number(towerForm.floor_duration_days) || undefined,
      first_floor_start_date: towerForm.first_floor_start_date || undefined,
      floor_naming_prefix: towerForm.floor_naming_prefix || 'Floor',
      floor_number_start: Number(towerForm.floor_number_start) || 1,
      flat_number_prefix: towerForm.flat_number_prefix || undefined,
      flats_per_floor: Number(towerForm.flats_per_floor) || undefined,
    });
    setTowers(prev => [...prev, t]);
    setTowerForm({
      name: '', total_floors: '', total_apartments: '', pours_per_floor: '',
      floor_duration_days: '', first_floor_start_date: '',
      floor_naming_prefix: 'Floor', floor_number_start: '1',
      flat_number_prefix: '', flats_per_floor: '',
    });
    setShowNewTower(false);
    setSaving(false);
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>;
  if (error) return <div className="p-6 text-sm text-destructive">Error loading project: {error}</div>;
  if (!project) return <div className="p-6 text-sm text-muted-foreground">Project not found.</div>;

  const total = podUnits.length;
  const completed = podUnits.filter(p => p.status === 'completed').length;
  const inProd = podUnits.filter(p => p.status === 'in_production').length;
  const qc = podUnits.filter(p => p.status === 'quality_check').length;
  const notStarted = podUnits.filter(p => p.status === 'not_started').length;

  // POD type breakdown
  const byType = {};
  podUnits.forEach(p => {
    if (!byType[p.pod_type]) byType[p.pod_type] = { total: 0, completed: 0 };
    byType[p.pod_type].total++;
    if (p.status === 'completed') byType[p.pod_type].completed++;
  });

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Breadcrumb items={[{ label: 'Projects', href: '/projects' }, { label: project.name }]} />

      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-foreground font-heading">{project.name}</h1>
            <StatusBadge status={project.status} size="md" />
          </div>
          <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
            {project.client_name && <span>{project.client_name}</span>}
            {project.location && <><span>·</span><span>{project.location}</span></>}
            <span>·</span>
            <span>{project.total_towers} Towers · {project.total_apartments} Apartments</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to={`/projects/${projectId}/upload-window`}>
            <Button size="sm" variant="outline" className="gap-2">
              <Lock className="w-4 h-4" /> Upload Window
            </Button>
          </Link>
          <Button size="sm" className="gap-2" onClick={() => setShowNewTower(true)}>
            <Plus className="w-4 h-4" /> Add Tower
          </Button>
        </div>
      </div>



      {/* Towers content */}
      <>
          {/* POD Type Summary */}
          {Object.keys(byType).length > 0 && (
            <div className="bg-card border border-border rounded-lg p-5 mb-8">
              <h2 className="text-sm font-semibold text-foreground mb-4">POD Type Summary</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {Object.entries(byType).map(([type, counts]) => {
                  const pct = counts.total > 0 ? Math.round((counts.completed / counts.total) * 100) : 0;
                  return (
                    <div key={type} className="bg-muted/40 rounded p-3">
                      <div className="flex justify-between items-center mb-1.5">
                        <span className="text-xs font-medium text-foreground">{type}</span>
                        <span className="text-xs text-muted-foreground">{counts.completed}/{counts.total}</span>
                      </div>
                      <div className="w-full h-1.5 bg-muted rounded-full">
                        <div className="h-full bg-green-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{pct}% complete</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Add Tower Form */}
          {showNewTower && (
            <div className="bg-card border border-primary/30 rounded-lg p-5 mb-6">
              <h3 className="text-sm font-semibold text-foreground mb-4">Add New Tower</h3>

              {/* Row 1: Basic */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Tower Name *</label>
                  <input className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring" placeholder="e.g. Tower A" value={towerForm.name} onChange={e => setTf('name', e.target.value)} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Total Floors</label>
                  <input type="number" className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring" placeholder="e.g. 20" value={towerForm.total_floors} onChange={e => setTf('total_floors', e.target.value)} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Pours per Floor</label>
                  <input type="number" className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring" placeholder="e.g. 3" value={towerForm.pours_per_floor} onChange={e => setTf('pours_per_floor', e.target.value)} />
                </div>

              </div>

              {/* Row 2: Schedule */}
              <p className="text-xs font-medium text-muted-foreground mb-2 mt-4">Floor Schedule</p>
              <div className="grid grid-cols-2 md:grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Typical Floor Duration (days)</label>
                  <input type="number" className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring" placeholder="e.g. 7" value={towerForm.floor_duration_days} onChange={e => setTf('floor_duration_days', e.target.value)} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">First Floor Start Date</label>
                  <input type="date" className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring" value={towerForm.first_floor_start_date} onChange={e => setTf('first_floor_start_date', e.target.value)} />
                </div>
              </div>

              {/* Row 3: Naming */}
              <p className="text-xs font-medium text-muted-foreground mb-2 mt-4">Floor Numbering</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-1">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Floor Label Prefix</label>
                  <input className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring" placeholder="e.g. Floor, Level, FL" value={towerForm.floor_naming_prefix} onChange={e => setTf('floor_naming_prefix', e.target.value)} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Floor Number Starts At</label>
                  <input type="number" className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring" placeholder="e.g. 0 = Ground, 1 = First" value={towerForm.floor_number_start} onChange={e => setTf('floor_number_start', e.target.value)} />
                </div>

              </div>
              {(towerForm.floor_naming_prefix || towerForm.floor_number_start || towerForm.flat_number_prefix || towerForm.flats_per_floor) && (
                <p className="text-xs text-muted-foreground mt-2 bg-muted/40 px-3 py-1.5 rounded">
                  Preview: Floor → <span className="font-mono text-foreground">{towerForm.floor_naming_prefix || 'Floor'} {towerForm.floor_number_start || 1}</span>
                  {towerForm.flat_number_prefix && towerForm.flats_per_floor ? (
                    <> &nbsp;·&nbsp; Flats → <span className="font-mono text-foreground">{towerForm.flat_number_prefix}{(Number(towerForm.floor_number_start) || 1)}01 … {towerForm.flat_number_prefix}{(Number(towerForm.floor_number_start) || 1)}{String(Number(towerForm.flats_per_floor)).padStart(2,'0')}</span></>
                  ) : null}
                </p>
              )}

              <div className="flex gap-2 mt-4">
                <Button size="sm" onClick={addTower} disabled={saving || !towerForm.name}>{saving ? 'Saving...' : 'Add Tower'}</Button>
                <Button size="sm" variant="outline" onClick={() => setShowNewTower(false)}>Cancel</Button>
              </div>
            </div>
          )}

      {/* Towers List */}
          <div className="bg-card border border-border rounded-lg">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Towers ({towers.length})</h2>
            </div>
            {towers.length === 0 ? (
              <div className="p-12 text-center">
                <Building2 className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">No towers added yet.</p>
                <Button size="sm" className="mt-3 gap-2" onClick={() => setShowNewTower(true)}>
                  <Plus className="w-4 h-4" /> Add First Tower
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {towers.map(tower => {
                  const towerPods = podUnits.filter(p => p.tower_id === tower.id);
                  const tDone = towerPods.filter(p => p.status === 'completed').length;
                  const tPct = towerPods.length > 0 ? Math.round((tDone / towerPods.length) * 100) : 0;
                  const fmtDate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
                  return (
                    <div key={tower.id} className="px-5 py-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded bg-primary/10 flex items-center justify-center">
                            <Building2 className="w-4 h-4 text-primary" />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-foreground">{tower.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {tower.total_floors ? `${tower.total_floors} floors · ` : ''}
                              {tower.total_apartments ? `${tower.total_apartments} apts` : ''}
                              {tower.pours_per_floor ? ` · ${tower.pours_per_floor} pours/floor` : ''}
                            </p>
                          </div>
                        </div>
                        {towerPods.length > 0 && (
                          <div className="text-right hidden md:block">
                            <p className="text-xs text-muted-foreground">{towerPods.length} PODs · {tPct}% done</p>
                            <div className="w-24 h-1.5 bg-muted rounded-full mt-1">
                              <div className="h-full bg-green-500 rounded-full" style={{ width: `${tPct}%` }} />
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 ml-12">
                        <div className="bg-muted/30 rounded px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Floor Duration</p>
                          <p className="text-xs font-medium text-foreground mt-0.5">{tower.floor_duration_days ? `${tower.floor_duration_days} days` : '—'}</p>
                        </div>
                        <div className="bg-muted/30 rounded px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">First Floor Start</p>
                          <p className="text-xs font-medium text-foreground mt-0.5">{fmtDate(tower.first_floor_start_date)}</p>
                        </div>
                        <div className="bg-muted/30 rounded px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Floor Prefix</p>
                          <p className="text-xs font-medium text-foreground mt-0.5">{tower.floor_naming_prefix || '—'}</p>
                        </div>
                        <div className="bg-muted/30 rounded px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Starts At</p>
                          <p className="text-xs font-medium text-foreground mt-0.5">{tower.floor_number_start != null ? tower.floor_number_start : '—'}</p>
                        </div>
                        <div className="bg-muted/30 rounded px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Flats / Floor</p>
                          <p className="text-xs font-medium text-foreground mt-0.5">{tower.flats_per_floor || '—'}</p>
                        </div>
                        <div className="bg-muted/30 rounded px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Flat Prefix</p>
                          <p className="text-xs font-medium text-foreground mt-0.5">{tower.flat_number_prefix || '—'}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
      </>

    </div>
  );
}