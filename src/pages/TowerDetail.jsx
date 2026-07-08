import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Layers, Settings2, ShieldCheck, BarChart2, SlidersHorizontal, LayoutGrid, Clock } from 'lucide-react';
import Breadcrumb from '@/components/Breadcrumb';
import StatsCard from '@/components/StatsCard';
import FloorPours from '@/components/FloorPours';
import FloorClearance from '@/components/tower-config/FloorClearance';
import PodDemandPlanning from '@/components/tower-config/PodDemandPlanning';
import PlatformConfigurator from '@/components/tower-config/PlatformConfigurator';
import TowerConfigurator from '@/components/tower-config/TowerConfigurator';
import FloorSchedule from '@/components/FloorSchedule';
import { CalendarDays, Building2 } from 'lucide-react';

export default function TowerDetail() {
  const { projectId, towerId } = useParams();
  const [project, setProject] = useState(null);
  const [tower, setTower] = useState(null);
  const [apartments, setApartments] = useState([]);
  const [podUnits, setPodUnits] = useState([]);
  const [pours, setPours] = useState([]);
  const [podWorkflowRecords, setPodWorkflowRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pours');
  const [configSub, setConfigSub] = useState('clearance');

  const loadPodWorkflow = async () => {
    const list = await base44.entities.PodWorkflow.filter({ tower_id: towerId }, 'priority', 2000);
    setPodWorkflowRecords(list);
  };

  useEffect(() => {
    async function load() {
      const [projs, twrs, apts, pods, pourList, wfList] = await Promise.all([
        base44.entities.Project.filter({ id: projectId }),
        base44.entities.Tower.filter({ id: towerId }),
        base44.entities.Apartment.filter({ tower_id: towerId }, 'name'),
        base44.entities.PodUnit.filter({ tower_id: towerId }, '-created_date', 1000),
        base44.entities.Pour.filter({ tower_id: towerId }, 'floor_number', 1000),
        base44.entities.PodWorkflow.filter({ tower_id: towerId }, 'priority', 2000),
      ]);
      setProject(projs[0] || null);
      setTower(twrs[0] || null);
      setApartments(apts);
      setPodUnits(pods);
      setPours(pourList);
      setPodWorkflowRecords(wfList);
      setLoading(false);
    }
    load();
  }, [projectId, towerId]);

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>;

  const total = podUnits.length;
  const completed = podUnits.filter(p => p.status === 'completed').length;

  const aptTypes = project?.apartment_types || [];

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Breadcrumb items={[
        { label: 'Projects', href: '/projects' },
        { label: project?.name || '...', href: `/projects/${projectId}` },
        { label: tower?.name || '...' },
      ]} />

      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground font-heading">{tower?.name}</h1>
          <p className="text-sm text-muted-foreground mt-1">{project?.name} · {tower?.total_apartments || apartments.length} apartments</p>
          <div className="flex flex-wrap gap-3 mt-2">
            {tower?.total_floors ? (
              <span className="text-xs bg-muted px-2.5 py-1 rounded border border-border text-muted-foreground">
                {tower.total_floors} floors · starts at {tower.floor_naming_prefix || 'Floor'} {tower.floor_number_start ?? 1}
              </span>
            ) : null}
            {tower?.floor_duration_days ? (
              <span className="text-xs bg-muted px-2.5 py-1 rounded border border-border text-muted-foreground">
                {tower.floor_duration_days} days/floor
              </span>
            ) : null}
            {tower?.first_floor_start_date ? (
              <span className="text-xs bg-muted px-2.5 py-1 rounded border border-border text-muted-foreground">
                Starts {new Date(tower.first_floor_start_date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            ) : null}
            {tower?.flat_number_prefix ? (
              <span className="text-xs bg-muted px-2.5 py-1 rounded border border-border text-muted-foreground">
                Flats: {tower.flat_number_prefix}… {tower.flats_per_floor ? `(${tower.flats_per_floor}/floor)` : ''}
              </span>
            ) : null}
          </div>
        </div>
      </div>



      {/* Tabs */}
      <div className="flex flex-wrap gap-0 mb-4 border-b border-border">
        <button onClick={() => setActiveTab('pours')} className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1 ${activeTab === 'pours' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
          <Layers className="w-3 h-3" /> Floor Pours
        </button>
        <button onClick={() => setActiveTab('tower_config')} className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1 ${activeTab === 'tower_config' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
          <SlidersHorizontal className="w-3 h-3" /> POD Configurator
        </button>
        <button onClick={() => setActiveTab('config')} className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1 ${activeTab === 'config' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
          <Settings2 className="w-3 h-3" /> Configuration
        </button>
        <button onClick={() => setActiveTab('structural_tracker')} className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1 ${activeTab === 'structural_tracker' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
          <Building2 className="w-3 h-3" /> Structural Tracker
        </button>
        <button onClick={() => setActiveTab('floor_schedule')} className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1 ${activeTab === 'floor_schedule' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
          <CalendarDays className="w-3 h-3" /> Floor Clearance Module
        </button>
      </div>

      {/* Configuration Section */}
      {activeTab === 'config' && (
        <div className="bg-card border border-border rounded-lg">
          {/* Sub-menu */}
          <div className="flex gap-0 border-b border-border bg-muted/20 rounded-t-lg overflow-hidden">
            {[
              { key: 'clearance', label: 'Floor Clearance', icon: ShieldCheck },
              { key: 'demand', label: 'POD Demand Planning', icon: BarChart2 },
              { key: 'platforms', label: 'Platform Configurator', icon: LayoutGrid },
            ].map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setConfigSub(key)}
                className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors ${configSub === key ? 'border-primary text-primary bg-card' : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/40'}`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          {configSub === 'clearance' && <FloorClearance tower={tower} onSaved={updated => setTower(updated)} />}
          {configSub === 'demand' && <PodDemandPlanning tower={tower} project={project} onSaved={updated => setTower(updated)} />}
          {configSub === 'platforms' && <PlatformConfigurator tower={tower} onSaved={updated => setTower(updated)} />}

        </div>
      )}

      {/* Floor Schedule Section */}
      {activeTab === 'floor_schedule' && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">Floor Clearance Module</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Baseline vs Actual / Forecast per floor and pour</p>
            </div>
            <FloorSchedule tower={tower} project={project} pours={pours} mode="clearance" />
        </div>
      )}

      {/* Structural Tracker Section — view only (uploads moved to project level) */}
      {activeTab === 'structural_tracker' && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">Slab Casting Dates</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Baseline vs Actual / Forecast per floor and pour</p>
          </div>
          <FloorSchedule tower={tower} project={project} pours={pours} />
        </div>
      )}

      {/* Tower Configurator Section */}
      {activeTab === 'tower_config' && (
        <div className="bg-card border border-border rounded-lg">
          <TowerConfigurator tower={tower} project={project} pours={pours} podWorkflowRecords={podWorkflowRecords} onPodWorkflowRefresh={loadPodWorkflow} onSaved={updated => setTower(updated)} />
        </div>
      )}

      {/* Pours Section */}
      {activeTab === 'pours' && (
        <div className="bg-card border border-border rounded-lg">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Floor Pours</h2>
              {tower?.pours_per_floor > 0 && (
                <p className="text-xs text-muted-foreground mt-0.5">{tower.pours_per_floor} pours planned per floor</p>
              )}
            </div>
          </div>
          <FloorPours
            projectId={projectId}
            towerId={towerId}
            initialPours={pours}
            poursPerFloor={tower?.pours_per_floor || 0}
            totalFloors={tower?.total_floors || 0}
            tower={tower}
            onTowerUpdate={setTower}
          />
        </div>
      )}


    </div>
  );
}