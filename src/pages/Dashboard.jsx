import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Building2, FolderOpen, Layers, Home, TrendingUp, Briefcase, ArrowRight } from 'lucide-react';

const StatCard = ({ icon: Icon, label, value, accent }) => (
  <div className="bg-card border border-border rounded-xl p-5 flex items-center gap-4 shadow-sm hover:shadow-md transition-shadow">
    <div className={`w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 ${accent}`}>
      <Icon className="w-5 h-5" />
    </div>
    <div>
      <p className="text-2xl font-bold text-foreground font-heading leading-tight">{value}</p>
      <p className="text-xs text-muted-foreground font-medium">{label}</p>
    </div>
  </div>
);

export default function Dashboard() {
  const [projects, setProjects] = useState([]);
  const [towers, setTowers] = useState([]);
  const [podUnits, setPodUnits] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const p = await base44.entities.Project.list('-created_date', 50);
        setProjects(p);
        const twrs = await base44.entities.Tower.list('name', 500);
        setTowers(twrs);
        const pods = await base44.entities.PodUnit.list('-created_date', 200);
        setPodUnits(pods);
      } catch (e) {
        console.error('Dashboard load error:', e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const totalTowers = towers.length;
  const totalApartments = towers.reduce((sum, t) => {
    const schedule = t.unit_schedule || [];
    const uniqueFlats = new Set(schedule.map(row => row['Flat No']).filter(Boolean));
    return sum + (uniqueFlats.size || (t.total_apartments || (t.flats_per_floor && t.total_floors ? t.flats_per_floor * t.total_floors : 0)));
  }, 0);
  const activeProjects = projects.filter(p => p.status === 'active').length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground font-heading">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">Production overview across all projects</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <StatCard icon={Briefcase} label="Total Projects" value={projects.length} accent="bg-blue-50 text-blue-600" />
        <StatCard icon={Layers} label="Total Towers" value={totalTowers} accent="bg-indigo-50 text-indigo-600" />
        <StatCard icon={Home} label="Total Apartments" value={totalApartments} accent="bg-emerald-50 text-emerald-600" />
        <StatCard icon={TrendingUp} label="Active Projects" value={activeProjects} accent="bg-amber-50 text-amber-600" />
      </div>

      {/* Recent Projects */}
      <div className="bg-card rounded-lg border border-border">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">Projects</h2>
          <Link to="/projects" className="text-xs text-primary hover:underline flex items-center gap-1">
            View all <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        {projects.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-sm">
            No projects yet. <Link to="/projects/new" className="text-primary hover:underline">Create your first project</Link>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {projects.slice(0, 8).map(project => {
              const projectTowers = towers.filter(t => t.project_id === project.id);
              const towerCount = projectTowers.length;
              const aptCount = projectTowers.reduce((sum, t) => {
                const schedule = t.unit_schedule || [];
                const uniqueFlats = new Set(schedule.map(row => row['Flat No']).filter(Boolean));
                return sum + (uniqueFlats.size || (t.total_apartments || (t.flats_per_floor && t.total_floors ? t.flats_per_floor * t.total_floors : 0)));
              }, 0);
              return (
                <Link
                  key={project.id}
                  to={`/projects/${project.id}`}
                  className="flex items-center justify-between px-5 py-3.5 hover:bg-muted/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded bg-primary/10 flex items-center justify-center">
                      <Building2 className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{project.name}</p>
                      <p className="text-xs text-muted-foreground">{towerCount} towers · {aptCount} apartments</p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}