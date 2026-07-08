import { useState, useEffect } from 'react';
import { Building2, Factory, Layers, Settings2, CalendarDays, Upload, BarChart3, Clock, ChevronDown, PanelLeftClose, PanelLeftOpen, CheckCircle2 } from 'lucide-react';

const NAV_STRUCTURE = [
  {
    group: 'site',
    label: 'Site',
    icon: Building2,
    items: [
      { key: 'site_floor_pours', label: 'Floor Pours', icon: Layers },
      { key: 'site_configuration', label: 'Configuration', icon: Settings2 },
      { key: 'site_structural_tracker', label: 'Structural Tracker', icon: Building2 },
      { key: 'site_floor_clearance', label: 'Floor Clearance', icon: CalendarDays },
      { key: 'site_uploads', label: 'Data Uploads', icon: Upload },
      { key: 'site_reports', label: 'Reports', icon: BarChart3 },
      { key: 'approved_data', label: 'Approved Data', icon: CheckCircle2 },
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

export default function WorkspaceSidebar({ activeView, onSelect }) {
  const [expanded, setExpanded] = useState({ site: true, factory: false });
  const [collapsed, setCollapsed] = useState(false);

  // Auto-expand the group containing the active view
  useEffect(() => {
    if (collapsed) return;
    for (const group of NAV_STRUCTURE) {
      if (group.items.some(i => i.key === activeView)) {
        setExpanded(prev => ({ ...prev, [group.group]: true }));
      }
    }
  }, [activeView, collapsed]);

  const toggle = (group) => {
    if (collapsed) {
      setCollapsed(false);
      setExpanded({ site: group === 'site', factory: group === 'factory' });
      return;
    }
    setExpanded(prev => ({ ...prev, [group]: !prev[group] }));
  };

  if (collapsed) {
    return (
      <nav className="w-14 shrink-0 border-r border-border bg-white flex flex-col items-center py-2">
        <button
          onClick={() => setCollapsed(false)}
          className="p-2 rounded-md hover:bg-muted/40 text-muted-foreground hover:text-foreground transition-colors mb-2"
          title="Expand sidebar"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
        <div className="w-full border-t border-border" />
        {NAV_STRUCTURE.map(group => {
          const GroupIcon = group.icon;
          const hasActive = group.items.some(i => i.key === activeView);
          return (
            <button
              key={group.group}
              onClick={() => toggle(group.group)}
              title={group.label}
              className={`p-2.5 rounded-md transition-colors mt-1 ${hasActive ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'}`}
            >
              <GroupIcon className="w-4 h-4" />
            </button>
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="w-52 shrink-0 border-r border-border bg-white overflow-y-auto flex flex-col">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Navigation</span>
        <button
          onClick={() => setCollapsed(true)}
          className="p-1.5 rounded-md hover:bg-muted/40 text-muted-foreground hover:text-foreground transition-colors"
          title="Collapse sidebar"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>
      {NAV_STRUCTURE.map(group => {
        const isExpanded = expanded[group.group];
        const GroupIcon = group.icon;
        const hasActive = group.items.some(i => i.key === activeView);

        return (
          <div key={group.group} className="border-b border-border last:border-b-0">
            <button
              onClick={() => toggle(group.group)}
              className={`flex items-center justify-between w-full px-4 py-3 text-sm font-semibold transition-colors ${
                hasActive ? 'text-primary' : 'text-foreground'
              } hover:bg-muted/30`}
            >
              <span className="flex items-center gap-2">
                <GroupIcon className="w-4 h-4" /> {group.label}
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${isExpanded ? '' : '-rotate-90'}`} />
            </button>
            {isExpanded && (
              <div className="pb-1.5">
                {group.items.map(item => {
                  const ItemIcon = item.icon;
                  const active = activeView === item.key;
                  return (
                    <button
                      key={item.key}
                      onClick={() => onSelect(item.key)}
                      className={`flex items-center gap-2 w-full px-4 py-2 text-sm transition-colors ${
                        active
                          ? 'bg-primary/10 text-primary font-medium border-r-2 border-primary'
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted/40 border-r-2 border-transparent'
                      }`}
                    >
                      <ItemIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}