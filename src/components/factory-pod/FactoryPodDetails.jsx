import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { ArrowLeft, ChevronRight, Factory, CalendarDays } from 'lucide-react';
import LevelTypologyCount from './LevelTypologyCount';
import UnitTypologyCount from './UnitTypologyCount';
import ProductionDates from './ProductionDates';
import { floorLabel as makeFloorLabel } from '@/lib/floorLabel';

function todayStr() {
  return new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function FactoryPodDetails({ projectId, initialTowerId, initialRecords }) {
  const [project, setProject] = useState(null);
  const [towers, setTowers] = useState([]);
  const [selectedTowerId, setSelectedTowerId] = useState(initialTowerId || '');
  const [records, setRecords] = useState(initialRecords || []);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [screen, setScreen] = useState(1);
  const [selectedLevel, setSelectedLevel] = useState('');
  const [selectedUnit, setSelectedUnit] = useState('');

  useEffect(() => {
    async function load() {
      if (!projectId) return;
      const [projs, twrs] = await Promise.all([
        base44.entities.Project.filter({ id: projectId }),
        base44.entities.Tower.filter({ project_id: projectId }, 'name', 200),
      ]);
      setProject(projs[0] || null);
      setTowers(twrs);
      if (!initialTowerId && twrs[0]) setSelectedTowerId(twrs[0].id);
    }
    load();
  }, [projectId]);

  const loadRecords = async (towerId) => {
    if (!towerId) return;
    setLoadingRecords(true);
    const list = await base44.entities.PodWorkflow.filter({ tower_id: towerId }, 'priority', 5000);
    setRecords(list);
    setLoadingRecords(false);
  };

  useEffect(() => {
    if (selectedTowerId === initialTowerId && initialRecords?.length) {
      setRecords(initialRecords);
      return;
    }
    loadRecords(selectedTowerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTowerId]);

  const selectedTower = towers.find(t => t.id === selectedTowerId) || null;

  const selectTower = (id) => { setSelectedTowerId(id); setScreen(1); setSelectedLevel(''); setSelectedUnit(''); };
  const goLevel = (lvl) => { setSelectedLevel(lvl); setSelectedUnit(''); setScreen(2); };
  const goUnit = (unit) => { setSelectedUnit(unit); setScreen(3); };
  const goBack = () => { if (screen === 3) setScreen(2); else if (screen === 2) setScreen(1); };

  const crumbs = [
    project?.name || 'Project',
    'Off Site',
    selectedTower?.name || '',
    ...(screen >= 2 && selectedLevel ? [makeFloorLabel(selectedLevel, selectedTower)] : []),
    ...(screen === 3 && selectedUnit ? [selectedUnit] : []),
  ].filter(Boolean);

  return (
    <div className="flex border border-border rounded-lg overflow-hidden bg-card" style={{ minHeight: '72vh' }}>
      {/* Sidebar */}
      <aside className="w-56 shrink-0 border-r border-border bg-muted/20 flex flex-col">
        <div className="px-4 py-3 border-b border-border">
          <p className="text-xs font-semibold text-foreground truncate">{project?.name || '—'}</p>
          <div className="flex items-center gap-1.5 mt-1 text-xs text-primary font-medium">
            <Factory className="w-3.5 h-3.5" /> Factory – POD
          </div>
        </div>
        <div className="px-3 pt-3 pb-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">Towers</div>
        <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
          {towers.map(t => (
            <button key={t.id} onClick={() => selectTower(t.id)}
              className={`w-full text-left px-3 py-2 rounded text-sm transition-colors ${selectedTowerId === t.id ? 'bg-primary text-primary-foreground font-medium' : 'text-foreground hover:bg-muted/60'}`}>
              {t.name}
            </button>
          ))}
          {towers.length === 0 && <p className="text-xs text-muted-foreground px-3 py-2">No towers.</p>}
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="flex items-center justify-between px-5 py-3 border-b border-border bg-card">
          <div className="flex items-center gap-1.5 text-sm flex-wrap min-w-0">
            {screen > 1 && (
              <button onClick={goBack} className="p-1 rounded hover:bg-muted/60 text-muted-foreground hover:text-foreground shrink-0" title="Back">
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1.5 min-w-0">
                {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />}
                <span className={`${i === crumbs.length - 1 ? 'text-foreground font-semibold' : 'text-muted-foreground'} truncate`}>{c}</span>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-xs shrink-0 ml-4">
            <CalendarDays className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-muted-foreground font-medium">Present Date:</span>
            <span className="text-foreground font-medium">{todayStr()}</span>
          </div>
        </header>

        {/* Screen */}
        <div className="flex-1 overflow-auto p-5">
          {loadingRecords ? (
            <div className="flex items-center justify-center h-40"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
          ) : records.length === 0 ? (
            <div className="border border-dashed border-border rounded-lg p-10 text-center text-sm text-muted-foreground">No POD workflow records for this tower.</div>
          ) : screen === 1 ? (
            <LevelTypologyCount tower={selectedTower} records={records} onSelectLevel={goLevel} />
          ) : screen === 2 ? (
            <UnitTypologyCount tower={selectedTower} records={records} level={selectedLevel} onSelectUnit={goUnit} onSwitchLevel={(l) => { setSelectedLevel(l); setSelectedUnit(''); }} />
          ) : (
            <ProductionDates tower={selectedTower} records={records} level={selectedLevel} unit={selectedUnit} onSwitchUnit={setSelectedUnit} onRecordsChange={() => loadRecords(selectedTowerId)} />
          )}
        </div>
      </div>
    </div>
  );
}