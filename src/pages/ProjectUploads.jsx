import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Building2 } from 'lucide-react';
import Breadcrumb from '@/components/Breadcrumb';
import FactoryUpload from '@/components/pod-workflow/FactoryUpload';
import InstallationUpload from '@/components/pod-workflow/InstallationUpload';
import ProjectStageConfiguration from '@/components/project-config/ProjectStageConfiguration';
import StageDurationConfigurator from '@/components/project-config/StageDurationConfigurator';
import ProjectReportWrapper from '@/components/pod-workflow/ProjectReportWrapper';
import ApprovedDataView from '@/components/pod-workflow/ApprovedDataView';
import TowerConfigContent from '@/components/project-config/TowerConfigContent';

const SITE_CONFIG_MAP = {
  site_floor_pours: 'floor_pours',
  site_configuration: 'configuration',
  site_config_clearance: 'config_clearance',
  site_config_demand: 'config_demand',
  site_config_platforms: 'config_platforms',
  site_structural_tracker: 'structural_tracker',
  site_floor_clearance: 'floor_clearance',
};

export default function ProjectUploads() {
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const activeView = searchParams.get('view') || 'site_floor_pours';
  const [project, setProject] = useState(null);
  const [towers, setTowers] = useState([]);
  const [records, setRecords] = useState([]);
  const [pours, setPours] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTowerId, setSelectedTowerId] = useState('');
  const [uploadTab, setUploadTab] = useState('pod_configurator');

  useEffect(() => {
    if (projectId) localStorage.setItem('lastProjectId', projectId);
    load();
  }, [projectId]);

  const load = async () => {
    setLoading(true);
    try {
      const [projList, towerList, recList, pourList] = await Promise.all([
        base44.entities.Project.filter({ id: projectId }),
        base44.entities.Tower.filter({ project_id: projectId }, 'name'),
        base44.entities.PodWorkflow.filter({ project_id: projectId }, 'priority', 5000),
        base44.entities.Pour.filter({ project_id: projectId }, 'floor_number', 5000),
      ]);
      setProject(projList[0] || null);
      setTowers(towerList);
      setRecords(recList);
      setPours(pourList);
      if (towerList.length > 0) setSelectedTowerId(towerList[0].id);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const loadRecords = async () => {
    const recList = await base44.entities.PodWorkflow.filter({ project_id: projectId }, 'priority', 5000);
    setRecords(recList);
  };

  const handlePourChange = (updatedPour) => {
    if (updatedPour._deleted) {
      setPours(prev => prev.filter(p => p.id !== updatedPour.id));
      return;
    }
    setPours(prev => {
      const idx = prev.findIndex(p => p.id === updatedPour.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], ...updatedPour };
        return next;
      }
      return [...prev, updatedPour];
    });
  };

  const handleTowerUpdate = (updatedTower) => {
    setTowers(prev => prev.map(t => t.id === updatedTower.id ? { ...t, ...updatedTower } : t));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const virtualTower = { project_id: projectId, name: project?.name || 'Project' };
  const selectedTower = towers.find(t => t.id === selectedTowerId);
  const scope = selectedTowerId ? 'tower' : 'project';
  const scopeTower = scope === 'tower' ? selectedTower : virtualTower;
  const scopeRecords = scope === 'tower' ? records.filter(r => r.tower_id === selectedTowerId) : records;
  const scopePours = scope === 'tower' ? pours.filter(p => p.tower_id === selectedTowerId) : pours;
  const configTowerId = selectedTowerId || towers[0]?.id || '';

  const isSiteConfig = activeView in SITE_CONFIG_MAP;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Breadcrumb items={[
        { label: 'Projects', href: '/projects' },
        { label: project?.name || '...', href: `/projects/${projectId}` },
        { label: 'Project Workspace' },
      ]} />

      {/* Header with tower selector */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-lg font-semibold text-foreground font-heading">{project?.name} — Workspace</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {towers.length} towers · {records.length} POD records
          </p>
        </div>
        {towers.length > 0 && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-muted-foreground">Tower:</label>
            <select
              value={selectedTowerId}
              onChange={e => setSelectedTowerId(e.target.value)}
              className="px-3 py-1.5 text-sm border border-border rounded-md bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">All Towers</option>
              {towers.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* No towers guard */}
      {towers.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-12 text-center">
          <Building2 className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">Add at least one tower to enable Site and Factory workspaces.</p>
        </div>
      ) : (
        <div className="border border-border rounded-lg bg-card p-5">
          {/* Site Config sections */}
          {isSiteConfig && (
            <TowerConfigContent
              projectId={projectId}
              towers={towers}
              activeTab={SITE_CONFIG_MAP[activeView]}
              towerId={configTowerId}
              onTowerChange={setSelectedTowerId}
              projectPours={pours}
              projectRecords={records}
              onRefresh={loadRecords}
              onPourChange={handlePourChange}
              onTowerUpdate={handleTowerUpdate}
              allTowersMode={!selectedTowerId}
            />
          )}

          {/* Site Data Uploads */}
          {activeView === 'site_uploads' && (
            <div>
              <div className="flex gap-1 mb-4 border-b border-border">
                <button
                  onClick={() => setUploadTab('pod_configurator')}
                  className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                    uploadTab === 'pod_configurator'
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  POD Configurator
                </button>
                <button
                  onClick={() => setUploadTab('installation')}
                  className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                    uploadTab === 'installation'
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Installation
                </button>
              </div>

              {uploadTab === 'pod_configurator' && (
                <TowerConfigContent
                  projectId={projectId}
                  towers={towers}
                  activeTab="pod_configurator"
                  towerId={configTowerId}
                  onTowerChange={setSelectedTowerId}
                  projectPours={pours}
                  projectRecords={records}
                  onRefresh={loadRecords}
                  onPourChange={handlePourChange}
                  onTowerUpdate={handleTowerUpdate}
                />
              )}
              {uploadTab === 'installation' && (
                <div className="border border-border rounded-lg">
                  <InstallationUpload tower={scopeTower} projectName={project?.name} records={scopeRecords} onRefresh={loadRecords} />
                </div>
              )}
            </div>
          )}

          {/* Site Reports */}
          {activeView === 'site_reports' && (
            <ProjectReportWrapper type="site" towers={towers} records={records} pours={pours} onRefresh={loadRecords} />
          )}

          {/* Factory Stages */}
          {activeView === 'factory_stages' && project && (
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3">Workflow Stages</h3>
              <ProjectStageConfiguration project={project} />
            </div>
          )}

          {/* Factory Durations */}
          {activeView === 'factory_durations' && project && (
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3">Stage Durations</h3>
              <StageDurationConfigurator project={project} towers={towers} />
            </div>
          )}

          {/* Factory Uploads */}
          {activeView === 'factory_uploads' && (
            <div className="border border-border rounded-lg">
              <FactoryUpload tower={scopeTower} projectName={project?.name} pours={scopePours} records={scopeRecords} onRefresh={loadRecords} />
            </div>
          )}

          {/* Factory Reports */}
          {activeView === 'factory_reports' && (
            <ProjectReportWrapper type="factory" towers={towers} records={records} pours={pours} onRefresh={loadRecords} />
          )}

          {/* Approved Data */}
          {activeView === 'approved_data' && (
            <div className="border border-border rounded-lg overflow-hidden">
              <ApprovedDataView projectId={projectId} towerId={selectedTowerId} projectName={project?.name} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}