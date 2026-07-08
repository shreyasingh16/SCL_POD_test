import { useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';

function KpiCard({ label, value, color }) {
  return (
    <div className="border border-border rounded-lg px-3 py-2 bg-card">
      <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
      <p className={`text-xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

export default function SiteMetrics() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const data = await base44.entities.PodWorkflow.list('-created_date', 2000);
        setRecords(data);
      } catch (e) {
        // silent fail — dashboard still renders
      }
      setLoading(false);
    }
    load();
  }, []);

  const kpi = useMemo(() => {
    const total = records.length;
    const delivered = records.filter(r => r.actual_delivery_date).length;
    const installed = records.filter(r => r.actual_installation_date).length;
    const delayedDelivery = records.filter(r => r.delivery_status === 'delayed').length;
    const delayedInstall = records.filter(r => r.installation_status === 'delayed').length;
    const pending = records.filter(r => !r.actual_delivery_date && !r.actual_installation_date).length;
    return { total, delivered, installed, delayedDelivery, delayedInstall, pending };
  }, [records]);

  if (loading) {
    return (
      <div className="border border-border rounded-lg p-6 flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="bg-card border border-border rounded-lg p-4 space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <KpiCard label="Total Units" value={kpi.total} color="text-foreground" />
        <KpiCard label="Delivered" value={kpi.delivered} color="text-blue-600" />
        <KpiCard label="Installed" value={kpi.installed} color="text-blue-700" />
        <KpiCard label="Delayed Delivery" value={kpi.delayedDelivery} color="text-red-600" />
        <KpiCard label="Delayed Install" value={kpi.delayedInstall} color="text-red-700" />
        <KpiCard label="Pending" value={kpi.pending} color="text-slate-500" />
      </div>
    </div>
  );
}