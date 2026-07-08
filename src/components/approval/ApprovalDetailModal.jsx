import { useState, useMemo } from 'react';
import { X, Check, Ban, Clock, User, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { processApproval } from '@/lib/approvalService';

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

export default function ApprovalDetailModal({ approval, onClose, onAction, readOnly = false }) {
  const [remarks, setRemarks] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const columns = useMemo(() => {
    if (!approval?.preview || approval.preview.length === 0) return [];
    return Object.keys(approval.preview[0]);
  }, [approval]);

  const handleAction = async (action) => {
    setProcessing(true);
    setError('');
    try {
      await processApproval(approval.id, action, remarks);
      onAction?.();
    } catch (e) {
      setError(e.message || String(e));
    }
    setProcessing(false);
  };

  if (!approval) return null;

  const canAct = !readOnly && approval.status === 'pending';

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-lg border border-border max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-border">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-base font-semibold text-foreground">{approval.request_type_label}</h2>
              <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${STATUS_BADGE[approval.status] || ''}`}>
                {approval.status}
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${CATEGORY_BADGE[approval.category] || ''}`}>
                {approval.category}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{approval.summary}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Info grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <InfoItem icon={<FileText className="w-3 h-3" />} label="Project" value={approval.project_name || '—'} />
            <InfoItem label="Tower" value={approval.tower_name || '—'} />
            <InfoItem icon={<User className="w-3 h-3" />} label="Requested By" value={approval.requested_by_name || '—'} />
            <InfoItem icon={<Clock className="w-3 h-3" />} label="Requested On" value={fmtDateTime(approval.created_date)} />
          </div>

          {/* Reviewed info */}
          {approval.status !== 'pending' && (
            <div className="bg-muted/30 border border-border rounded-lg p-3 text-xs space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-medium text-foreground">Reviewed by:</span>
                <span className="text-muted-foreground">{approval.reviewed_by_name || '—'}</span>
                <span className="text-muted-foreground">·</span>
                <span className="text-muted-foreground">{fmtDateTime(approval.reviewed_date)}</span>
              </div>
              {approval.remarks && (
                <div className="flex items-start gap-2 mt-1">
                  <span className="font-medium text-foreground">Remarks:</span>
                  <span className="text-muted-foreground">{approval.remarks}</span>
                </div>
              )}
            </div>
          )}

          {/* Preview table */}
          <div>
            <h3 className="text-xs font-semibold text-foreground mb-2">
              Uploaded Data Preview ({approval.record_count || 0} records)
            </h3>
            {columns.length > 0 ? (
              <div className="overflow-auto border border-border rounded-lg max-h-72">
                <table className="w-full text-xs border-collapse min-w-max">
                  <thead className="bg-muted sticky top-0 z-10">
                    <tr>
                      {columns.map(col => (
                        <th key={col} className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {approval.preview.map((row, i) => (
                      <tr key={i} className="bg-card hover:bg-muted/10">
                        {columns.map(col => (
                          <td key={col} className="border border-border px-2 py-1.5 whitespace-nowrap">
                            {String(row[col] ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="border border-dashed border-border rounded-lg p-4 text-center text-xs text-muted-foreground">
                No preview data available.
              </div>
            )}
          </div>

          {error && (
            <div className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        {canAct && (
          <div className="border-t border-border px-5 py-4 space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Remarks (required for reject, optional for approve)</label>
              <textarea
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
                rows={2}
                placeholder="Enter remarks for approval or rejection..."
                className="w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring resize-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="destructive"
                onClick={() => handleAction('reject')}
                disabled={processing || !remarks.trim()}
                className="gap-1.5"
              >
                <Ban className="w-3.5 h-3.5" /> {processing ? 'Processing...' : 'Reject'}
              </Button>
              <Button
                size="sm"
                onClick={() => handleAction('approve')}
                disabled={processing}
                className="gap-1.5"
              >
                <Check className="w-3.5 h-3.5" /> {processing ? 'Processing...' : 'Approve'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoItem({ icon, label, value }) {
  return (
    <div className="bg-muted/20 border border-border rounded p-2.5">
      <div className="flex items-center gap-1 text-[10px] text-muted-foreground mb-0.5 uppercase tracking-wide">
        {icon}{label}
      </div>
      <p className="text-xs font-medium text-foreground truncate">{value}</p>
    </div>
  );
}