import { Outlet, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, FolderOpen, Building2, CalendarDays, Menu, X, Shield, Workflow, ClipboardCheck, FileClock, Factory, Layers, Settings2, Upload, BarChart3, Clock, ChevronDown, ShieldCheck, BarChart2, LayoutGrid } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

const WORKSPACE_NAV = [
  {
    group: 'site',
    label: 'Site',
    icon: Building2,
    items: [
      { key: 'site_uploads', label: 'Data Uploads', icon: Upload },
      { key: 'site_floor_pours', label: 'Floor Pours', icon: Layers },
      {
        key: 'site_configuration',
        label: 'Configuration',
        icon: Settings2,
        children: [
          { key: 'site_config_clearance', label: 'Floor Clearance', icon: ShieldCheck },
          { key: 'site_config_demand', label: 'POD Demand Planning', icon: BarChart2 },
          { key: 'site_config_platforms', label: 'Platform Configurator', icon: LayoutGrid },
        ],
      },
      { key: 'site_structural_tracker', label: 'Structural Tracker', icon: Building2 },
      { key: 'site_floor_clearance', label: 'Floor Clearance Module', icon: CalendarDays },
      { key: 'site_reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    group: 'factory',
    label: 'Factory',
    icon: Factory,
    items: [
      { key: 'factory_stages', label: 'Stages', icon: Layers },
      { key: 'factory_durations', label: 'Durations', icon: Clock },
      { key: 'factory_uploads', label: 'Data Uploads', icon: Upload },
      { key: 'factory_reports', label: 'Reports', icon: BarChart3 },
    ],
  },
];

const navItems = [
  { label: 'Approvals', icon: ClipboardCheck, path: '/approvals' },
  { label: 'My Requests', icon: FileClock, path: '/my-requests' },
  { label: 'Holiday Calendar', icon: CalendarDays, path: '/holidays' },
  { label: 'User Management', icon: Shield, path: '/users' },
  { label: 'Workflow', icon: Workflow, path: '/workflow' },
];

function getProjectIdFromPath(pathname) {
  const match = pathname.match(/\/projects\/([^/]+)/);
  if (match && match[1] !== 'new') return match[1];
  return null;
}

export default function Layout() {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [projectsExpanded, setProjectsExpanded] = useState(true);
  const [wsExpanded, setWsExpanded] = useState({ site: true, factory: false });
  const [configExpanded, setConfigExpanded] = useState(true);

  const pathProjectId = getProjectIdFromPath(location.pathname);
  const viewParam = new URLSearchParams(location.search).get('view');
  const workspaceProjectId = pathProjectId || localStorage.getItem('lastProjectId') || null;

  const buildWsHref = (key) => {
    if (!workspaceProjectId) return '/projects';
    return `/projects/${workspaceProjectId}/uploads?view=${key}`;
  };

  const isProjectsActive = location.pathname === '/projects' || location.pathname.startsWith('/projects/');

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Sidebar */}
      <aside
        className={cn(
          'flex flex-col bg-sidebar text-sidebar-foreground transition-all duration-300 ease-in-out shrink-0',
          collapsed ? 'w-16' : 'w-60'
        )}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-5 border-b border-sidebar-border">
          <div className="flex items-center justify-center w-8 h-8 rounded bg-sidebar-primary shrink-0">
            <Building2 className="w-4 h-4 text-white" />
          </div>
          {!collapsed && (
            <div>
              <p className="text-sm font-semibold text-sidebar-primary-foreground leading-none">POD Solution</p>
              <p className="text-xs text-sidebar-foreground/60 mt-0.5">Production Tracker</p>
            </div>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="ml-auto text-sidebar-foreground/50 hover:text-sidebar-foreground transition-colors"
          >
            {collapsed ? <Menu className="w-4 h-4" /> : <X className="w-4 h-4" />}
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 space-y-1 px-2 overflow-y-auto">
          {/* Dashboard first */}
          <Link
            to="/"
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors',
              location.pathname === '/'
                ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
            )}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Dashboard</span>}
          </Link>

          {/* Projects — expandable parent */}
          <div>
            <div className="flex items-center">
              <Link
                to="/projects"
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors flex-1',
                  isProjectsActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                )}
              >
                <FolderOpen className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Projects</span>}
              </Link>
              {!collapsed && (
                <button
                  onClick={() => setProjectsExpanded(!projectsExpanded)}
                  className="p-1.5 text-sidebar-foreground/50 hover:text-sidebar-foreground transition-colors"
                >
                  <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', projectsExpanded ? '' : '-rotate-90')} />
                </button>
              )}
            </div>
            {!collapsed && projectsExpanded && (
              <div className="ml-4 mt-0.5 space-y-0.5 border-l border-sidebar-border pl-2">
                {WORKSPACE_NAV.map(group => {
                  const GroupIcon = group.icon;
                  const groupExpanded = wsExpanded[group.group];
                  const hasActive = group.items.some(i => i.key === viewParam);
                  return (
                    <div key={group.group}>
                      <button
                        onClick={() => setWsExpanded(prev => ({ ...prev, [group.group]: !prev[group.group] }))}
                        className={cn(
                          'flex items-center justify-between w-full px-2 py-1.5 text-xs font-semibold transition-colors rounded',
                          hasActive
                            ? 'text-sidebar-primary'
                            : 'text-sidebar-foreground/70 hover:text-sidebar-foreground'
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <GroupIcon className="w-3.5 h-3.5" /> {group.label}
                        </span>
                        <ChevronDown className={cn('w-3 h-3 transition-transform', groupExpanded ? '' : '-rotate-90')} />
                      </button>
                      {groupExpanded && (
                        <div className="ml-2 space-y-0.5">
                          {group.items.map(item => {
                            const ItemIcon = item.icon;
                            const active = viewParam === item.key;
                            const hasChildActive = item.children && item.children.some(c => c.key === viewParam);

                            if (item.children) {
                              return (
                                <div key={item.key}>
                                  <button
                                    onClick={() => setConfigExpanded(!configExpanded)}
                                    className={cn(
                                      'flex items-center justify-between w-full px-2 py-1.5 text-xs font-medium rounded transition-colors',
                                      hasChildActive
                                        ? 'text-sidebar-primary'
                                        : 'text-sidebar-foreground/70 hover:text-sidebar-foreground'
                                    )}
                                  >
                                    <span className="flex items-center gap-2">
                                      <ItemIcon className="w-3 h-3 shrink-0" />
                                      <span className="truncate">{item.label}</span>
                                    </span>
                                    <ChevronDown className={cn('w-3 h-3 transition-transform', configExpanded ? '' : '-rotate-90')} />
                                  </button>
                                  {configExpanded && (
                                    <div className="ml-3 space-y-0.5 border-l border-sidebar-border pl-2">
                                      {item.children.map(child => {
                                        const ChildIcon = child.icon;
                                        const childActive = viewParam === child.key;
                                        return (
                                          <Link
                                            key={child.key}
                                            to={buildWsHref(child.key)}
                                            className={cn(
                                              'flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors',
                                              childActive
                                                ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                                                : 'text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                                            )}
                                          >
                                            <ChildIcon className="w-3 h-3 shrink-0" />
                                            <span className="truncate">{child.label}</span>
                                          </Link>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            }

                            return (
                              <Link
                                key={item.key}
                                to={buildWsHref(item.key)}
                                className={cn(
                                  'flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors',
                                  active
                                    ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                                    : 'text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                                )}
                              >
                                <ItemIcon className="w-3 h-3 shrink-0" />
                                <span className="truncate">{item.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Other nav items */}
          {navItems.map(({ label, icon: Icon, path }) => {
            const active = location.pathname === path || (path !== '/' && location.pathname.startsWith(path));
            return (
              <Link
                key={path}
                to={path}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors',
                  active
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span>{label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}