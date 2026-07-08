import { ChevronDown, ChevronRight } from 'lucide-react';

/**
 * Renders collapsible per-tower sections when allTowersMode is true,
 * or a single section for the selected tower when false.
 * Mirrors the pattern already used by Floor Pours.
 */
export default function PerTowerAccordion({ towers, allTowersMode, collapsedState, onToggleCollapse, title, renderContent }) {
  if (!allTowersMode) {
    return (
      <div className="bg-card border border-border rounded-lg">
        <div className="px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        </div>
        {renderContent(towers[0])}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {towers.map(t => {
        const collapsed = collapsedState[t.id];
        return (
          <div key={t.id} className="bg-card border border-border rounded-lg">
            <button
              type="button"
              onClick={() => onToggleCollapse(t.id)}
              className="w-full px-5 py-4 border-b border-border flex items-center gap-2 text-left hover:bg-muted/40 transition-colors"
            >
              {collapsed ? <ChevronRight className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
              <h2 className="text-sm font-semibold text-foreground">{title}</h2>
              <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded">{t.name}</span>
            </button>
            {!collapsed && renderContent(t)}
          </div>
        );
      })}
    </div>
  );
}