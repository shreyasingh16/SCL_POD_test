import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Plus, Building2, Search, ChevronDown, ChevronRight, MapPin, Filter, Layers, Home, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import StatusBadge from '@/components/StatusBadge';
import TowerMultiSelect from '@/components/TowerMultiSelect';

const SOU_ORDER = ['SOU1', 'SOU2', 'SOU3'];

const ProjectCard = ({ project, towers, podCounts }) => {
  const c = podCounts[project.id] || { total: 0, completed: 0 };
  const pct = c.total > 0 ? Math.round((c.completed / c.total) * 100) : 0;
  const projectTowers = towers.filter(t => t.project_id === project.id);
  const towerCount = projectTowers.length || project.total_towers || 0;
  const aptCount = projectTowers.reduce((sum, t) => {
    const schedule = t.unit_schedule || [];
    const uniqueFlats = new Set(schedule.map(row => row['Flat No']).filter(Boolean));
    return sum + (uniqueFlats.size || (t.total_apartments || (t.flats_per_floor && t.total_floors ? t.flats_per_floor * t.total_floors : 0)));
  }, 0) || project.total_apartments || 0;

  return (
    <Link
      to={`/projects/${project.id}`}
      className="block bg-card border border-border rounded-xl p-5 hover:border-primary/30 hover:shadow-lg transition-all duration-200 group"
    >
      <div className="flex items-start gap-4 mb-4">
        <div className="w-11 h-11 rounded-lg bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center flex-shrink-0 ring-1 ring-primary/10">
          <Building2 className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">{project.name}</h3>
            <StatusBadge status={project.status} />
          </div>
          <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
            {project.client_name && <span className="truncate">{project.client_name}</span>}
            {project.client_name && project.location && <span>·</span>}
            {project.location && (
              <span className="flex items-center gap-0.5"><MapPin className="w-3 h-3" />{project.location}</span>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-4 pt-4 border-t border-border">
        <div className="flex items-center gap-2 flex-1">
          <div className="w-8 h-8 rounded-md bg-blue-50 flex items-center justify-center">
            <Layers className="w-4 h-4 text-blue-600" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground leading-none">{towerCount || '—'}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Towers</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-1">
          <div className="w-8 h-8 rounded-md bg-emerald-50 flex items-center justify-center">
            <Home className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground leading-none">{aptCount || '—'}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Apartments</p>
          </div>
        </div>
        {c.total > 0 && (
          <div className="flex items-center gap-2 flex-1">
            <div className="w-8 h-8 rounded-md bg-amber-50 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-amber-600" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground leading-none">{pct}%</p>
              <p className="text-xs text-muted-foreground mt-0.5">POD Progress</p>
            </div>
          </div>
        )}
      </div>
    </Link>
  );
};

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [podCounts, setPodCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [collapsedSou, setCollapsedSou] = useState({});
  const [souFilter, setSouFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [towers, setTowers] = useState([]);
  const [towerFilter, setTowerFilter] = useState([]);

  useEffect(() => {
    async function load() {
      const p = await base44.entities.Project.list('-created_date', 100);
      setProjects(p);
      const twrs = await base44.entities.Tower.list('name', 500);
      setTowers(twrs);
      const pods = await base44.entities.PodUnit.list('-created_date', 500);
      const counts = {};
      pods.forEach(pod => {
        if (!counts[pod.project_id]) counts[pod.project_id] = { total: 0, completed: 0 };
        counts[pod.project_id].total++;
        if (pod.status === 'completed') counts[pod.project_id].completed++;
      });
      setPodCounts(counts);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = projects.filter(p =>
    (p.name.toLowerCase().includes(search.toLowerCase()) ||
    (p.client_name || '').toLowerCase().includes(search.toLowerCase())) &&
    (souFilter === 'all' || (p.sou || 'SOU1') === souFilter) &&
    (projectFilter === 'all' || p.id === projectFilter) &&
    (towerFilter.length === 0 || towers.some(t => t.id && t.project_id === p.id && towerFilter.includes(t.id)))
  );

  const grouped = filtered.reduce((acc, p) => {
    const sou = p.sou || 'SOU1';
    if (!acc[sou]) acc[sou] = [];
    acc[sou].push(p);
    return acc;
  }, {});

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-gradient-to-r from-primary to-primary/80 px-6 py-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-primary-foreground font-heading">Projects</h1>
              <p className="text-sm text-primary-foreground/70 mt-1">Manage and track all POD production projects</p>
            </div>
            <Link to="/projects/new">
              <Button size="default" className="gap-2 bg-primary-foreground text-primary hover:bg-primary-foreground/90 shadow-md">
                <Plus className="w-4 h-4" /> New Project
              </Button>
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 -mt-4">
        {/* Filters */}
        <div className="bg-card border border-border rounded-xl p-4 mb-6 shadow-sm">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">SOU:</span>
              <select
                value={souFilter}
                onChange={e => { setSouFilter(e.target.value); setProjectFilter('all'); setTowerFilter([]); }}
                className="px-2.5 py-1 text-xs font-medium border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="all">All SOUs</option>
                {SOU_ORDER.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Project:</span>
              <select
                value={projectFilter}
                onChange={e => { setProjectFilter(e.target.value); setTowerFilter([]); }}
                className="px-2.5 py-1 text-xs font-medium border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="all">All Projects</option>
                {projects
                  .filter(p => souFilter === 'all' || (p.sou || 'SOU1') === souFilter)
                  .map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
              </select>
            </div>

            <TowerMultiSelect
              towers={projectFilter !== 'all' ? towers.filter(t => t.project_id === projectFilter) : (souFilter !== 'all' ? towers.filter(t => { const p = projects.find(p => p.id === t.project_id); return p && (p.sou || 'SOU1') === souFilter; }) : towers)}
              selected={towerFilter}
              onChange={setTowerFilter}
            />

            <div className="relative max-w-sm flex-1 min-w-[14rem] ml-auto">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search projects..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            {(souFilter !== 'all' || projectFilter !== 'all' || search || towerFilter.length > 0) && (
              <button
                onClick={() => { setSouFilter('all'); setProjectFilter('all'); setSearch(''); setTowerFilter([]); }}
                className="text-xs text-destructive hover:underline ml-auto"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        {/* Project Cards */}
        {filtered.length === 0 ? (
          <div className="bg-card rounded-xl border border-border p-16 text-center shadow-sm">
            <Building2 className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm font-medium text-foreground">No projects found</p>
            <p className="text-xs text-muted-foreground mt-1 mb-4">
              {search ? 'Try a different search term.' : 'Get started by creating your first project.'}
            </p>
            {!search && (
              <Link to="/projects/new">
                <Button size="sm" className="gap-2"><Plus className="w-4 h-4" /> New Project</Button>
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            {SOU_ORDER.filter(sou => grouped[sou] && grouped[sou].length > 0).map(sou => (
              <div key={sou}>
                <button
                  onClick={() => setCollapsedSou(prev => ({ ...prev, [sou]: !prev[sou] }))}
                  className="flex items-center gap-2 mb-4 w-full group"
                >
                  {collapsedSou[sou]
                    ? <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />
                    : <ChevronDown className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />}
                  <h2 className="text-sm font-semibold text-foreground font-heading">{sou}</h2>
                  <span className="text-xs text-muted-foreground">({grouped[sou].length})</span>
                  <div className="flex-1 h-px bg-border" />
                </button>
                {!collapsedSou[sou] && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {grouped[sou].map(project => (
                      <ProjectCard
                        key={project.id}
                        project={project}
                        towers={towers}
                        podCounts={podCounts}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}