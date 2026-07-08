import { useEffect, useState, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { Upload, Factory, Hammer, BarChart3, Building2 } from 'lucide-react';
import SiteMappingUpload from './SiteMappingUpload';
import FactoryUpload from './FactoryUpload';
import InstallationUpload from './InstallationUpload';
import SiteReports from './SiteReports';
import FactoryReports from './FactoryReports';

export const STAGES = [
  { key: 'pour', label: 'Pour' },
  { key: 'platform', label: 'Platform' },
  { key: 'casting', label: 'Casting' },
  { key: 'qc', label: 'QC' },
  { key: 'dispatch', label: 'Dispatch' },
];

export function fmtDisplay(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });
}

export function varianceDays(forecast, actual) {
  if (!forecast || !actual) return null;
  const diff = new Date(actual + 'T00:00:00') - new Date(forecast + 'T00:00:00');
  return Math.round(diff / 86400000);
}

export default function PodWorkflow({ tower, project, pours }) {
  const [sub, setSub] = useState('site_upload');
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadRecords = useCallback(async () => {
    if (!tower?.id) return;
    setLoading(true);
    const list = await base44.entities.PodWorkflow.filter({ tower_id: tower.id }, 'priority', 2000);
    setRecords(list);
    setLoading(false);
  }, [tower?.id]);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  const subTabs = [
    { key: 'site_upload', label: 'Site Mapping', icon: Upload, desc: 'Upload unit-level POD mapping' },
    { key: 'factory', label: 'Factory', icon: Factory, desc: 'Factory tags, linking & production' },
    { key: 'installation', label: 'Installation', icon: Hammer, desc: 'Actual delivery & installation' },
    { key: 'site_reports', label: 'Site Reports', icon: BarChart3, desc: 'Delivery & installation reports' },
    { key: 'factory_reports', label: 'Factory Reports', icon: Building2, desc: 'Production progress reports' },
  ];

  return (
    <div className="bg-card border border-border rounded-lg">
      <div className="px-5 py-4 border-b border-border">
        <h2 className="text-sm font-semibold text-foreground">POD Workflow</h2>
        <p className="text-xs text-muted-foreground mt-0.5">Track POD units from site mapping through factory production to final installation · {records.length} units</p>
      </div>

      <div className="flex gap-0 border-b border-border bg-muted/20 overflow-x-auto">
        {subTabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setSub(key)}
            className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${sub === key ? 'border-primary text-primary bg-card' : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/40'}`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div className="p-5">
        {loading ? (
          <div className="flex items-center justify-center h-32"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
        ) : (
          <>
            {sub === 'site_upload' && <SiteMappingUpload tower={tower} project={project} pours={pours} records={records} onRefresh={loadRecords} />}
            {sub === 'factory' && <FactoryUpload tower={tower} pours={pours} records={records} onRefresh={loadRecords} />}
            {sub === 'installation' && <InstallationUpload tower={tower} records={records} onRefresh={loadRecords} />}
            {sub === 'site_reports' && <SiteReports tower={tower} records={records} onRefresh={loadRecords} />}
            {sub === 'factory_reports' && <FactoryReports tower={tower} records={records} />}
          </>
        )}
      </div>
    </div>
  );
}