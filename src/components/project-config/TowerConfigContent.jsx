import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Building2, ChevronDown, ChevronRight } from 'lucide-react';
import FloorPours from '@/components/FloorPours';
import FloorClearance from '@/components/tower-config/FloorClearance';
import PodDemandPlanning from '@/components/tower-config/PodDemandPlanning';
import PlatformConfigurator from '@/components/tower-config/PlatformConfigurator';
import TowerConfigurator from '@/components/tower-config/TowerConfigurator';
import FloorSchedule from '@/components/FloorSchedule';
import PerTowerAccordion from '@/components/project-config/PerTowerAccordion';

export default function TowerConfigContent({ projectId, towers, activeTab, towerId: externalTowerId, onTowerChange, projectPours = [], projectRecords = [], onRefresh, onPourChange, onTowerUpdate, allTowersMode = false }) {
  const [internalTowerId, setInternalTowerId] = useState(towers[0]?.id || '');
  const useExternal = externalTowerId !== undefined;
  const selectedTowerId = useExternal ? externalTowerId : internalTowerId;
  const setSelectedTowerId = useExternal ? (onTowerChange || (() => {})) : setInternalTowerId;
  const [project, setProject] = useState(null);
  const [towerOverride, setTowerOverride] = useState(null);
  const [collapsedTowers, setCollapsedTowers] = useState({});

  // Derive tower from props — no API call needed; local override for inline saves
  const towerFromProps = towers.find(t => t.id === selectedTowerId) || null;
  const tower = towerOverride || towerFromProps;

  // Derive pours and PodWorkflow records from parent-provided project-level data
  const pours = (projectPours || []).filter(p => p.tower_id === selectedTowerId);
  const podWorkflowRecords = (projectRecords || []).filter(r => r.tower_id === selectedTowerId);

  useEffect(() => {
    if (!projectId) return;
    base44.entities.Project.filter({ id: projectId }).then(p => setProject(p[0] || null));
  }, [projectId]);

  useEffect(() => {
    if (useExternal) return;
    if (towers.length > 0 && !towers.find(t => t.id === internalTowerId)) {
      setInternalTowerId(towers[0].id);
    } else if (towers.length === 0) {
      setInternalTowerId('');
    }
  }, [towers, internalTowerId, useExternal]);

  useEffect(() => {
    setTowerOverride(null);
  }, [selectedTowerId]);

  const loadPodWorkflow = async () => {
    onRefresh && onRefresh();
  };

  if (towers.length === 0) {
    return (
      <div className="bg-card border border-border rounded-lg p-12 text-center">
        <Building2 className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
        <p className="text-sm text-muted-foreground">Add a tower first to configure these settings.</p>
      </div>
    );
  }

  if (!tower) {
    return (
      <div className="flex items-center justify-center h-32">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const selectClass = "px-3 py-1.5 text-sm font-medium border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring";

  return (
    <div>
      {!useExternal && (
        <div className="flex items-center gap-3 mb-4">
          <label className="text-xs text-muted-foreground">Select Tower:</label>
          <select value={selectedTowerId} onChange={e => setSelectedTowerId(e.target.value)} className={selectClass}>
            {towers.map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* Floor Pours */}
      {activeTab === 'floor_pours' && (
        allTowersMode ? (
          <div className="space-y-4">
            {towers.map(t => {
              const tPours = (projectPours || []).filter(p => p.tower_id === t.id);
              const collapsed = collapsedTowers[t.id];
              return (
                <div key={t.id} className="bg-card border border-border rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCollapsedTowers(prev => ({ ...prev, [t.id]: !prev[t.id] }))}
                    className="w-full px-5 py-4 border-b border-border flex items-center gap-2 text-left hover:bg-muted/40 transition-colors"
                  >
                    {collapsed ? <ChevronRight className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                    <h2 className="text-sm font-semibold text-foreground">Floor Pours</h2>
                    <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded">{t.name}</span>
                    {t.pours_per_floor > 0 && (
                      <span className="text-xs text-muted-foreground ml-1">{t.pours_per_floor} pours/floor</span>
                    )}
                  </button>
                  {!collapsed && (
                    <FloorPours
                      projectId={projectId}
                      towerId={t.id}
                      initialPours={tPours}
                      poursPerFloor={t.pours_per_floor || 0}
                      totalFloors={t.total_floors || 0}
                      tower={t}
                      onTowerUpdate={(updated) => { onTowerUpdate && onTowerUpdate(updated); onRefresh && onRefresh(); }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-card border border-border rounded-lg">
            <div className="px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">Floor Pours</h2>
                <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded">{tower.name}</span>
              </div>
              {tower.pours_per_floor > 0 && (
                <p className="text-xs text-muted-foreground mt-0.5">{tower.pours_per_floor} pours planned per floor</p>
              )}
            </div>
            <FloorPours
              projectId={projectId}
              towerId={selectedTowerId}
              initialPours={pours}
              poursPerFloor={tower.pours_per_floor || 0}
              totalFloors={tower.total_floors || 0}
              tower={tower}
              onTowerUpdate={(updated) => { setTowerOverride(updated); onTowerUpdate && onTowerUpdate(updated); }}
              onPourChange={onPourChange}
            />
          </div>
        )
      )}

      {/* POD Configurator */}
      {activeTab === 'pod_configurator' && (
        <PerTowerAccordion
          towers={towers}
          allTowersMode={allTowersMode}
          collapsedState={collapsedTowers}
          onToggleCollapse={(id) => setCollapsedTowers(prev => ({ ...prev, [id]: !prev[id] }))}
          title="POD Configurator"
          renderContent={(t) => (
            <TowerConfigurator
              tower={t}
              project={project}
              pours={(projectPours || []).filter(p => p.tower_id === t.id)}
              podWorkflowRecords={projectRecords}
              onPodWorkflowRefresh={loadPodWorkflow}
              onSaved={allTowersMode ? () => onRefresh && onRefresh() : (updated => setTowerOverride(updated))}
              towers={towers}
            />
          )}
        />
      )}

      {/* Configuration — individual sub-views driven by sidebar */}
      {(activeTab === 'configuration' || activeTab === 'config_clearance') && (
        <PerTowerAccordion
          towers={towers}
          allTowersMode={allTowersMode}
          collapsedState={collapsedTowers}
          onToggleCollapse={(id) => setCollapsedTowers(prev => ({ ...prev, [id]: !prev[id] }))}
          title="Floor Clearance"
          renderContent={(t) => <FloorClearance tower={t} onSaved={allTowersMode ? () => onRefresh && onRefresh() : (updated => setTowerOverride(updated))} />}
        />
      )}

      {activeTab === 'config_demand' && (
        <PerTowerAccordion
          towers={towers}
          allTowersMode={allTowersMode}
          collapsedState={collapsedTowers}
          onToggleCollapse={(id) => setCollapsedTowers(prev => ({ ...prev, [id]: !prev[id] }))}
          title="POD Demand Planning"
          renderContent={(t) => <PodDemandPlanning tower={t} project={project} onSaved={allTowersMode ? () => onRefresh && onRefresh() : (updated => setTowerOverride(updated))} />}
        />
      )}

      {activeTab === 'config_platforms' && (
        <PerTowerAccordion
          towers={towers}
          allTowersMode={allTowersMode}
          collapsedState={collapsedTowers}
          onToggleCollapse={(id) => setCollapsedTowers(prev => ({ ...prev, [id]: !prev[id] }))}
          title="Platform Configurator"
          renderContent={(t) => <PlatformConfigurator tower={t} onSaved={allTowersMode ? () => onRefresh && onRefresh() : (updated => setTowerOverride(updated))} />}
        />
      )}

      {/* Structural Tracker */}
      {activeTab === 'structural_tracker' && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">Slab Casting Dates</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Baseline vs Actual / Forecast per floor and pour</p>
          </div>
          <FloorSchedule tower={tower} project={project} pours={pours} onPourChange={onPourChange} />
        </div>
      )}

      {/* Floor Clearance Module */}
      {activeTab === 'floor_clearance' && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">Floor Clearance Module</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Baseline vs Actual / Forecast per floor and pour</p>
          </div>
          <FloorSchedule tower={tower} project={project} pours={pours} mode="clearance" onPourChange={onPourChange} />
        </div>
      )}
    </div>
  );
}