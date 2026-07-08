import { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { CheckCircle2, FileText, User, Clock, ChevronDown, ChevronRight, Building2 } from 'lucide-react';

const STATUS_BADGE = {
  approved: 'bg-blue-100 text-blue-800 border-blue-200',
};

const CATEGORY_BADGE = {
  site: 'bg-green-100 text-green-800 border-green-200',
  factory: 'bg-purple-100 text-purple-800 border-purple-200',
};

function fmtDateTime(dt) {
  if (!dt) return '—';
  const d = new Date(dt);
  if (isNaN(d)) return dt;
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function ApprovedDataView({ projectId, towerId, projectName }) {
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState({});

  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    base44.entities.UploadApproval
      .filter({ project_id: projectId, status: 'approved' }, '-reviewed_date', 500)
      .then(recs => setApprovals(recs))
      .catch(() => setApprovals([]))
      .finally(() => setLoading(false));
  }, [projectId, towerId]);

  const filtered = useMemo(() => {
    if (!towerId) return approvals;
    return approvals.filter(a => !a.tower_id || a.tower_id === towerId);
  }, [approvals, towerId]);

  const toggle = (id) => setExpanded(prev => ({ ...prev, [id]: !prev[id] }));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div className="bg-card border border-border rounded-lg p-12 text-center">
        <CheckCircle2 className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
        <p className="text-sm text-muted-foreground">No approved data uploads for {towerId ? 'this tower' : 'this project'} yet.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="px-5 py-4 border-b border-border">
        <h2 className="text-sm font-semibold text-foreground">Approved Data</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          {projectName} · {towerId ? 'Selected tower' : 'All towers'} · {filtered.length} approved submission{filtered.length !== 1 ? 's' : ''}
        </p>
      </div>

      <div className="divide-y divide-border">
        {filtered.map(a => {
          const isOpen = !!expanded[a.id];
          const columns = a.preview && a.preview.length > 0 ? Object.keys(a.preview[0]) : [];
          return (
            <div key={a.id} className="bg-card">
              {/* Row header */}
              <button
                type="button"
                onClick={() => toggle(a.id)}
                className="w-full px-5 py-3 flex items-center gap-3 text-left hover:bg-muted/30 transition-colors"
              >
                {isOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
                <FileText className="w-4 h-4 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-foreground">{a.request_type_label || a.request_type}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${CATEGORY_BADGE[a.category] || ''}`}>{a.category}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${STATUS_BADGE[a.status] || ''}`}>{a.status}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">{a.summary || '—'}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[10px] text-muted-foreground">{a.record_count || 0} records</p>
                  <p className="text-[10px] text-muted-foreground">{fmtDateTime(a.reviewed_date)}</p>
                </div>
              </button>

              {/* Expanded detail */}
              {isOpen && (
                <div className="px-5 pb-4 space-y-3">
                  {/* Info grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <InfoChip icon={<Building2 className="w-3 h-3" />} label="Tower" value={a.tower_name || 'All Towers'} />
                    <InfoChip icon={<User className="w-3 h-3" />} label="Requested By" value={a.requested_by_name || '—'} />
                    <InfoChip icon={<User className="w-3 h-3" />} label="Reviewed By" value={a.reviewed_by_name || '—'} />
                    <InfoChip icon={<Clock className="w-3 h-3" />} label="Reviewed On" value={fmtDateTime(a.reviewed_date)} />
                  </div>

                  {a.remarks && (
                    <div className="bg-muted/30 border border-border rounded-lg px-3 py-2 text-xs">
                      <span className="font-medium text-foreground">Remarks: </span>
                      <span className="text-muted-foreground">{a.remarks}</span>
                    </div>
                  )}

                  {/* Preview table */}
                  {columns.length > 0 ? (
                    <div className="overflow-auto border border-border rounded-lg max-h-60">
                      <table className="w-full text-xs border-collapse min-w-max">
                        <thead className="bg-muted sticky top-0 z-10">
                          <tr>
                            {columns.map(col => (
                              <th key={col} className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground whitespace-nowrap">{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {a.preview.map((row, i) => (
                            <tr key={i} className="bg-card hover:bg-muted/10">
                              {columns.map(col => (
                                <td key={col} className="border border-border px-2 py-1.5 whitespace-nowrap">{String(row[col] ?? '—')}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">No preview data available.</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function InfoChip({ icon, label, value }) {
  return (
    <div className="bg-muted/20 border border-border rounded p-2">
      <div className="flex items-center gap-1 text-[10px] text-muted-foreground mb-0.5 uppercase tracking-wide">{icon}{label}</div>
      <p className="text-xs font-medium text-foreground truncate">{value}</p>
    </div>
  );
}