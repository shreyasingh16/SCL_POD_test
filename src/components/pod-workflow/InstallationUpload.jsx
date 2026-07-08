import { useState, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Upload, Download, Save, AlertTriangle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { fmtDisplay } from './PodWorkflow';
import { useUploadWindow } from '@/hooks/useUploadWindow';
import UploadWindowBanner from '@/components/UploadWindowBanner';
import { submitForApproval } from '@/lib/approvalService';

const FIELDS = ['Site Tag Number', 'Forecast Delivery Date', 'Actual Delivery Date', 'Forecast Installation Date', 'Actual Installation Date'];

function parseExcelDate(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().split('T')[0];
  if (typeof val === 'number') {
    const d = XLSX.SSF.parse_date_code(val);
    if (d) return new Date(Date.UTC(d.y, d.m - 1, d.d)).toISOString().split('T')[0];
  }
  if (typeof val === 'string') {
    const p = new Date(val);
    if (!isNaN(p)) return p.toISOString().split('T')[0];
  }
  return '';
}

export default function InstallationUpload({ tower, projectName, records, onRefresh }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileRef = useRef();
  const { allowed: uploadAllowed, config: uploadConfig } = useUploadWindow(tower?.project_id, 'Site', 'Installation');

  const tagMap = new Map(records.map(r => [r.site_tag_number, r]));
  const unmatched = [];

  const handleFile = async (file) => {
    setError('');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', cellDates: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      const headerIdx = raw.findIndex(r => FIELDS.every(f => r.some(c => String(c).trim().toLowerCase() === f.toLowerCase())));
      const headers = headerIdx >= 0 ? raw[headerIdx].map(c => String(c).trim()) : FIELDS;
      const colMap = {};
      FIELDS.forEach(f => { colMap[f] = headers.findIndex(h => h.toLowerCase() === f.toLowerCase()); });
      const dataRows = raw.slice(headerIdx + 1).filter(r => r.some(c => String(c).trim() !== ''));
      const parsed = dataRows.map(r => {
        const obj = {};
        FIELDS.forEach(f => { obj[f] = colMap[f] >= 0 ? String(r[colMap[f]] ?? '').trim() : ''; });
        obj['_forecast_delivery_date'] = parseExcelDate(obj['Forecast Delivery Date']);
        obj['_actual_delivery_date'] = parseExcelDate(obj['Actual Delivery Date']);
        obj['_forecast_installation_date'] = parseExcelDate(obj['Forecast Installation Date']);
        obj['_actual_installation_date'] = parseExcelDate(obj['Actual Installation Date']);
        return obj;
      }).filter(r => r['Site Tag Number']);
      // Check for unmatched tags
      parsed.forEach(r => { if (!tagMap.has(r['Site Tag Number'])) unmatched.push(r['Site Tag Number']); });
      setRows(parsed);
      setSaved(false);
    } catch (e) {
      setError('Failed to parse file: ' + e.message);
    }
  };

  const downloadTemplate = () => {
    const sample = records.slice(0, 3).map(r => [
      r.site_tag_number, r.forecast_delivery_date || '', '', r.forecast_installation_date || '', '',
    ]);
    const data = sample.length ? sample : [['SITE-TX-1-001', '2026-07-01', '2026-07-02', '2026-07-10', '2026-07-11']];
    const ws = XLSX.utils.aoa_to_sheet([FIELDS, ...data]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Installation');
    XLSX.writeFile(wb, 'pod_installation_template.xlsx');
  };

  const handleSave = async () => {
    setError('');
    if (unmatched.length) {
      setError(`${unmatched.length} Site Tag(s) not found: ${unmatched.slice(0, 3).join(', ')}${unmatched.length > 3 ? '...' : ''}`);
      return;
    }
    const user = await base44.auth.me().catch(() => null);
    const userName = user?.full_name || user?.email || 'Unknown';
    const updates = rows.map(r => {
      const rec = tagMap.get(r['Site Tag Number']);
      const delivery = r['_actual_delivery_date'] ? 'delivered' : 'pending';
      const install = r['_actual_installation_date'] ? 'installed' : 'pending';
      // Delay flags
      let dStatus = delivery;
      let iStatus = install;
      if (rec?.forecast_delivery_date && r['_actual_delivery_date'] && r['_actual_delivery_date'] > rec.forecast_delivery_date) dStatus = 'delayed';
      if (rec?.forecast_installation_date && r['_actual_installation_date'] && r['_actual_installation_date'] > rec.forecast_installation_date) iStatus = 'delayed';
      return {
        id: rec.id,
        forecast_delivery_date: r['_forecast_delivery_date'] || rec.forecast_delivery_date,
        actual_delivery_date: r['_actual_delivery_date'],
        forecast_installation_date: r['_forecast_installation_date'] || rec.forecast_installation_date,
        actual_installation_date: r['_actual_installation_date'],
        delivery_status: dStatus,
        installation_status: iStatus,
        audit_trail: [...(rec.audit_trail || []), { action: 'installation_data_uploaded', user: userName, timestamp: new Date().toISOString(), details: `Delivery: ${r['_actual_delivery_date'] || '—'}, Install: ${r['_actual_installation_date'] || '—'}` }],
      };
    }).filter(Boolean);
    setSaving(true);
    try {
      const preview = rows.map(r => ({
        'Site Tag': r['Site Tag Number'],
        'Forecast Delivery': fmtDisplay(r['_forecast_delivery_date']),
        'Actual Delivery': fmtDisplay(r['_actual_delivery_date']),
        'Forecast Install': fmtDisplay(r['_forecast_installation_date']),
        'Actual Install': fmtDisplay(r['_actual_installation_date']),
      }));
      await submitForApproval({
        projectId: tower.project_id,
        projectName: projectName || '',
        towerId: tower.id || '',
        towerName: tower.name || '',
        requestType: 'installation',
        requestTypeLabel: 'Installation',
        category: 'site',
        summary: `${updates.length} installation record(s)`,
        recordCount: updates.length,
        payload: updates,
        preview,
      });
      setSaving(false);
      setSaved(true);
      setRows([]);
    } catch (e) {
      setSaving(false);
      setError('Submit failed: ' + e.message);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Site Team — Installation Data</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Upload actual delivery & installation dates per Site Tag.</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={downloadTemplate} className="gap-1.5">
            <Download className="w-3.5 h-3.5" /> Download Template
          </Button>
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={!uploadAllowed} className="gap-1.5">
            <Upload className="w-3.5 h-3.5" /> Upload File
          </Button>
        </div>
      </div>

      <div className="mb-4">
        <UploadWindowBanner config={uploadConfig} />
      </div>

      <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
        onChange={e => { if (e.target.files[0]) handleFile(e.target.files[0]); e.target.value = ''; }} />

      {error && (
        <div className="mb-4 flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />{error}
        </div>
      )}

      {rows.length > 0 ? (
        <div className="overflow-auto border border-border rounded-lg max-h-[28rem]">
          <table className="w-full text-xs border-collapse min-w-max">
            <thead className="bg-muted sticky top-0 z-10">
              <tr>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground sticky left-0 bg-muted z-20">Site Tag</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Forecast Delivery</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Actual Delivery</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Forecast Install</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Actual Install</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Match</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const matched = tagMap.has(r['Site Tag Number']);
                return (
                  <tr key={i} className="bg-card hover:bg-muted/10">
                    <td className="border border-border px-2 py-1.5 font-mono text-primary sticky left-0 bg-card z-10">{r['Site Tag Number']}</td>
                    <td className="border border-border px-2 py-1.5">{fmtDisplay(r['_forecast_delivery_date'])}</td>
                    <td className="border border-border px-2 py-1.5">{fmtDisplay(r['_actual_delivery_date'])}</td>
                    <td className="border border-border px-2 py-1.5">{fmtDisplay(r['_forecast_installation_date'])}</td>
                    <td className="border border-border px-2 py-1.5">{fmtDisplay(r['_actual_installation_date'])}</td>
                    <td className="border border-border px-2 py-1.5">{matched ? <span className="text-green-600">✓</span> : <span className="text-destructive">Not found</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex justify-end p-3 border-t border-border">
            <Button size="sm" onClick={handleSave} disabled={saving || unmatched.length > 0} className="gap-1.5">
              <Save className="w-3.5 h-3.5" /> {saving ? 'Submitting...' : 'Submit for Approval'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="border border-dashed border-border rounded-lg p-8 text-center text-xs text-muted-foreground">
          No file loaded. {records.length === 0 ? 'Upload site mapping first.' : 'Click "Upload File" to load installation data.'}
        </div>
      )}

      {saved && !error && <p className="text-xs text-green-600 mt-2">✓ Submitted for approval. Data will reflect once a manager approves it.</p>}
    </div>
  );
}