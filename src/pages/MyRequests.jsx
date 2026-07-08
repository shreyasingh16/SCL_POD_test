import { useEffect, useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { FileClock, Filter } from 'lucide-react';
import Breadcrumb from '@/components/Breadcrumb';
import ApprovalDetailModal from '@/components/approval/ApprovalDetailModal';

function fmtDateTime(dt) {
  if (!dt) return '—';
  const d = new Date(dt);
  if (isNaN(d)) return dt;
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const STATUS_BADGE = {
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  approved: 'bg-blue-100 text-blue-800 border-blue-200',
  rejected: 'bg-red-100 text-red-800 border-red-200',
};

const CATEGORY_BADGE = {
  site: 'bg-green-100 text-green-800 border-green-200',
  factory: 'bg-purple-100 text-purple-800 border-purple-200',
};

export default function MyRequests() {
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await base44.entities.UploadApproval.list('-created_date', 500);
      let user = null;
      try {
        user = await base44.auth.me();
      } catch (_e) { /* public app */ }
      const mine = user
        ? list.filter(a => a.requested_by_id === user.id || a.requested_by_email === user.email)
        : list;
      setApprovals(mine);
    } catch (e) {
      setError(e.message || String(e));
    }
    setLoading(false);
  };

  const filtered = useMemo(() => {
    return approvals.filter(a => {
      if (fromDate && new Date(a.created_date) < new Date(fromDate + 'T00:00:00')) return false;
      if (toDate && new Date(a.created_date) > new Date(toDate + 'T23:59:59')) return false;
      return true;
    });
  }, [approvals, fromDate, toDate]);

  const pendingCount = useMemo(() => filtered.filter(a => a.status === 'pending').length, [filtered]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Breadcrumb items={[{ label: 'My Requests' }]} />

      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-foreground font-heading flex items-center gap-2">
            <FileClock className="w-5 h-5 text-primary" />
            My Requests
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {filtered.length} request{filtered.length !== 1 ? 's' : ''} submitted by you · {pendingCount} pending
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-4 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
          {error}
        </div>
      )}

      {/* Date filters */}
      <div className="flex items-center gap-2 mb-4">
        <Filter className="w-3.5 h-3.5 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">Date:</span>
        <input
          type="date"
          value={fromDate}
          onChange={e => setFromDate(e.target.value)}
          className="px-2.5 py-1 text-xs border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
        />
        <span className="text-xs text-muted-foreground">to</span>
        <input
          type="date"
          value={toDate}
          onChange={e => setToDate(e.target.value)}
          className="px-2.5 py-1 text-xs border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring"
        />
        {(fromDate || toDate) && (
          <button
            onClick={() => { setFromDate(''); setToDate(''); }}
            className="px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
          >
            Clear
          </button>
        )}
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <FileClock className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">You haven't submitted any upload requests yet.</p>
            <p className="text-xs text-muted-foreground mt-1">Upload data from any project workspace to create an approval request.</p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
            <table className="w-full text-xs border-collapse min-w-max">
              <thead className="bg-muted sticky top-0 z-10">
                <tr>
                  <th className="border border-border px-3 py-2 text-left font-semibold text-foreground">Date Stamp</th>
                  <th className="border border-border px-3 py-2 text-left font-semibold text-foreground">Project</th>
                  <th className="border border-border px-3 py-2 text-left font-semibold text-foreground">Type</th>
                  <th className="border border-border px-3 py-2 text-left font-semibold text-foreground">Category</th>
                  <th className="border border-border px-3 py-2 text-center font-semibold text-foreground">Records</th>
                  <th className="border border-border px-3 py-2 text-center font-semibold text-foreground">Status</th>
                  <th className="border border-border px-3 py-2 text-left font-semibold text-foreground">Reviewed By</th>
                  <th className="border border-border px-3 py-2 text-left font-semibold text-foreground">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(a => (
                  <tr
                    key={a.id}
                    onClick={() => setSelected(a)}
                    className="bg-card hover:bg-primary/5 cursor-pointer transition-colors"
                  >
                    <td className="border border-border px-3 py-2 whitespace-nowrap text-muted-foreground">{fmtDateTime(a.created_date)}</td>
                    <td className="border border-border px-3 py-2 font-medium text-foreground">{a.project_name || '—'}</td>
                    <td className="border border-border px-3 py-2">{a.request_type_label || a.request_type}</td>
                    <td className="border border-border px-3 py-2">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${CATEGORY_BADGE[a.category] || ''}`}>
                        {a.category}
                      </span>
                    </td>
                    <td className="border border-border px-3 py-2 text-center">{a.record_count || 0}</td>
                    <td className="border border-border px-3 py-2 text-center">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${STATUS_BADGE[a.status] || ''}`}>
                        {a.status}
                      </span>
                    </td>
                    <td className="border border-border px-3 py-2 text-muted-foreground">{a.reviewed_by_name || '—'}</td>
                    <td className="border border-border px-3 py-2 text-muted-foreground max-w-[12rem] truncate" title={a.remarks || ''}>
                      {a.remarks || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <ApprovalDetailModal
          approval={selected}
          onClose={() => setSelected(null)}
          readOnly
        />
      )}
    </div>
  );
}