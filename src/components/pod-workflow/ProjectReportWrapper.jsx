import { useState } from 'react';
import SiteReports from './SiteReports';
import FactoryReports from './FactoryReports';

export default function ProjectReportWrapper({ type, towers, records, pours, onRefresh }) {
  const [selectedTowerId, setSelectedTowerId] = useState('');

  const selectedTower = towers.find(t => t.id === selectedTowerId);

  const renderReport = (tower, tRecs, tPours) => {
    if (type === 'site') {
      return <SiteReports tower={tower} records={tRecs} pours={tPours} onRefresh={onRefresh} />;
    }
    return <FactoryReports tower={tower} records={tRecs} />;
  };

  return (
    <div className="space-y-4">
      {/* Tower selector */}
      <div className="flex items-center gap-3">
        <label className="text-xs font-medium text-muted-foreground">Select Tower:</label>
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

      {selectedTower ? (
        renderReport(
          selectedTower,
          records.filter(r => r.tower_id === selectedTower.id),
          pours.filter(p => p.tower_id === selectedTower.id)
        )
      ) : (
        <div className="space-y-6">
          {towers.map(t => {
            const tRecs = records.filter(r => r.tower_id === t.id);
            const tPours = pours.filter(p => p.tower_id === t.id);
            if (tRecs.length === 0) return null;
            return (
              <div key={t.id} className="border border-border rounded-lg p-4">
                <h3 className="text-sm font-semibold text-foreground mb-3">{t.name}</h3>
                {renderReport(t, tRecs, tPours)}
              </div>
            );
          })}
          {towers.every(t => records.filter(r => r.tower_id === t.id).length === 0) && (
            <div className="text-center text-sm text-muted-foreground py-8">
              No POD records found. Upload site mapping or factory data first.
            </div>
          )}
        </div>
      )}
    </div>
  );
}