import { useState, useRef } from 'react';
import { Upload, FileSpreadsheet, X, Download, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import * as XLSX from 'xlsx';
import { useUploadWindow } from '@/hooks/useUploadWindow';
import UploadWindowBanner from '@/components/UploadWindowBanner';
import { submitForApproval } from '@/lib/approvalService';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

// Parse a date value from Excel (could be serial number, string, or Date)
function parseExcelDate(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().split('T')[0];
  if (typeof val === 'number') {
    // Excel serial date
    const date = XLSX.SSF.parse_date_code(val);
    if (date) {
      const d = new Date(Date.UTC(date.y, date.m - 1, date.d));
      return d.toISOString().split('T')[0];
    }
  }
  if (typeof val === 'string') {
    // Try to parse common date strings
    const parsed = new Date(val);
    if (!isNaN(parsed)) return parsed.toISOString().split('T')[0];
    return val;
  }
  return String(val);
}

function fmtDisplay(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });
}

export default function StructuralTracker({ tower, projectName }) {
  const [rows, setRows] = useState([]); // [{ level, pours: [{ baseline: {start,finish,dur}, actual: {start,finish,dur} }] }]
  const [pours, setPours] = useState([]); // pour column names detected
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const fileRef = useRef();
  const { allowed: uploadAllowed, config: uploadConfig } = useUploadWindow(tower?.project_id, 'Site', 'Slab Casting');

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const isElapsed = (dateStr) => {
    if (!dateStr) return false;
    const d = new Date(dateStr + 'T00:00:00');
    return !isNaN(d) && d <= today;
  };

  const handleFile = async (file) => {
    setUploading(true);
    setError('');
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

      // Detect pour names from row 0 (e.g. "Pour-1", "Pour-2", ...)
      const headerRow0 = raw[0] || [];
      const detectedPours = [];
      headerRow0.forEach(cell => {
        const s = String(cell).trim();
        if (s && !detectedPours.includes(s) && s.toLowerCase().startsWith('pour')) {
          detectedPours.push(s);
        }
      });

      // Row 1: sub-headers (Baseline (Yearly), Actual/ Forecast (Monthly)) — skip
      // Row 2: column labels Level, Start, Finish, Dur'n, Start, Finish, Dur'n, ...
      // Data starts at row 3

      const dataRows = raw.slice(3);
      const defaultDur = tower?.floor_duration_days || '';
      const parsed = dataRows
        .filter(row => row[0] !== '' && row[0] !== null && row[0] !== undefined)
        .map(row => {
          const level = Number(row[0]);
          // Each pour has 6 columns: baseline start, finish, dur, actual start, finish, dur
          const pourData = detectedPours.map((_, pi) => {
            const offset = 1 + pi * 6;
            return {
              baseline: {
                start: parseExcelDate(row[offset]),
                finish: parseExcelDate(row[offset + 1]),
                dur: row[offset + 2] !== '' ? Number(row[offset + 2]) : defaultDur,
              },
              actual: {
                start: parseExcelDate(row[offset + 3]),
                finish: parseExcelDate(row[offset + 4]),
                dur: row[offset + 5] !== '' ? Number(row[offset + 5]) : defaultDur,
              },
            };
          });
          return { level, pours: pourData };
        })
        .filter(r => !isNaN(r.level));

      // Validate: uploaded levels must not exceed the tower configuration
      const totalFloors = tower?.total_floors || 0;
      if (totalFloors > 0 && parsed.length > totalFloors) {
        setError(
          `Upload rejected: the file contains ${parsed.length} levels, but the tower configuration only allows ${totalFloors} floors. Please remove the extra levels and re-upload.`
        );
        setUploading(false);
        return;
      }

      // Sort descending
      parsed.sort((a, b) => b.level - a.level);
      setPours(detectedPours);
      setRows(parsed);
    } catch (e) {
      setError('Failed to parse file: ' + e.message);
    }
    setUploading(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleDateChange = (rowIdx, pourIdx, group, field, value) => {
    setRows(prev => prev.map((r, i) => {
      if (i !== rowIdx) return r;
      const pours = r.pours.map((pd, pi) =>
        pi === pourIdx ? { ...pd, [group]: { ...pd[group], [field]: value } } : pd
      );
      return { ...r, pours };
    }));
  };

  // Submit current state as-is: baseline (from file) + actual/forecast (user edits)
  const handleSubmit = async () => {
    setSubmitting(true);
    setError('');
    try {
      const preview = rows.flatMap(r =>
        r.pours.map((pd, pi) => ({
          'Level': r.level,
          'Pour': `Pour-${pi + 1}`,
          'Planned Start': fmtDisplay(pd.baseline.start),
          'Planned Finish': fmtDisplay(pd.baseline.finish),
          'Actual Start': fmtDisplay(pd.actual.start),
          'Actual Finish': fmtDisplay(pd.actual.finish),
        }))
      );
      const payload = rows.flatMap(r =>
        r.pours.map((pd, pi) => ({
          tower_id: tower.id,
          floor_number: r.level,
          pour_number: pi + 1,
          planned_date: pd.baseline.start || null,
          planned_finish: pd.baseline.finish || null,
          actual_date: pd.actual.start || null,
          actual_finish: pd.actual.finish || null,
        }))
      );
      await submitForApproval({
        projectId: tower.project_id,
        projectName: projectName || '',
        towerId: tower.id,
        towerName: tower.name,
        requestType: 'slab_casting',
        requestTypeLabel: 'Slab Casting',
        category: 'site',
        summary: `${rows.length} level(s) × ${rows[0]?.pours.length || 0} pour(s) per level`,
        recordCount: payload.length,
        payload,
        preview,
      });
      setSubmitted(true);
      setRows([]);
      setPours([]);
    } catch (e) {
      setError('Failed to submit for approval: ' + e.message);
    }
    setSubmitting(false);
  };

  const downloadTemplate = () => {
    const numPours = tower?.pours_per_floor || 3;
    const pourNames = Array.from({ length: numPours }, (_, i) => `Pour-${i + 1}`);

    // Row 0: Level + Pour names (each spanning 6 cols)
    const row0 = [floorPrefixLabel(tower)];
    pourNames.forEach(p => { row0.push(p); for (let i = 0; i < 5; i++) row0.push(''); });

    // Row 1: empty + Baseline / Actual labels
    const row1 = [''];
    pourNames.forEach(() => {
      row1.push('Baseline (Yearly)'); row1.push(''); row1.push('');
      row1.push('Actual/ Forecast (Monthly)'); row1.push(''); row1.push('');
    });

    // Row 2: column headers
    const row2 = [floorPrefixLabel(tower)];
    pourNames.forEach(() => {
      row2.push('Start', 'Finish', "Dur'n", 'Start', 'Finish', "Dur'n");
    });

    // Sample data rows
    const floorPrefix = tower?.floor_naming_prefix || 'Floor';
    const dataRows = [30, 29, 28].map(lvl => {
      const row = [`${floorPrefix} ${lvl}`];
      pourNames.forEach(() => {
        row.push('20-Jul-26', '25-Jul-26', 6, '20-Jul-26', '25-Jul-26', 6);
      });
      return row;
    });

    const ws = XLSX.utils.aoa_to_sheet([row0, row1, row2, ...dataRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Structural Tracker');
    XLSX.writeFile(wb, 'structural_tracker_template.xlsx');
  };

  return (
    <div className="p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Structural Tracker</h3>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={downloadTemplate} className="gap-1.5">
            <Download className="w-3.5 h-3.5" /> Download Template
          </Button>
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={uploading || !uploadAllowed} className="gap-1.5">
            <Upload className="w-3.5 h-3.5" /> {uploading ? 'Parsing...' : 'Upload File'}
          </Button>
        </div>
      </div>

      <div className="mb-4">
        <UploadWindowBanner config={uploadConfig} />
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={e => { if (e.target.files[0]) handleFile(e.target.files[0]); e.target.value = ''; }}
      />

      {error && (
        <div className="mb-4 flex items-center gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
          <X className="w-3.5 h-3.5 flex-shrink-0" />{error}
        </div>
      )}

      {rows.length === 0 ? null : (
        <div className="overflow-x-auto">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-muted-foreground italic">
              {rows.length} levels loaded · {pours.length} pours detected · <span className="text-emerald-600 font-medium not-italic">Highlighted = plan till date</span>
            </p>
            <button onClick={() => { setRows([]); setPours([]); }} className="text-xs text-destructive hover:underline flex items-center gap-1">
              <X className="w-3 h-3" /> Clear
            </button>
          </div>
          <table className="w-full text-xs border-collapse min-w-max">
            <thead>
              <tr className="bg-primary/10">
                <th className="border border-border px-3 py-2 text-left font-semibold text-foreground sticky left-0 bg-primary/10 z-10" rowSpan={3}>{floorPrefixLabel(tower)}</th>
                {pours.map(p => (
                  <th key={p} colSpan={6} className="border border-border px-3 py-2 text-center font-semibold text-foreground">{p}</th>
                ))}
              </tr>
              <tr>
                {pours.map(p => (
                  <>
                    <th key={`${p}-b`} colSpan={3} className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-blue-50">Baseline (Yearly)</th>
                    <th key={`${p}-a`} colSpan={3} className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-amber-50">Actual / Forecast (Monthly)</th>
                  </>
                ))}
              </tr>
              <tr className="text-muted-foreground">
                {pours.map(p => (
                  <>
                    <th key={`${p}-bs`} className="border border-border px-3 py-1.5 font-medium bg-blue-50/60">Start</th>
                    <th key={`${p}-bf`} className="border border-border px-3 py-1.5 font-medium bg-blue-50/60">Finish</th>
                    <th key={`${p}-bd`} className="border border-border px-3 py-1.5 font-medium bg-blue-50/60">Dur'n</th>
                    <th key={`${p}-as`} className="border border-border px-3 py-1.5 font-medium bg-amber-50/60">Start</th>
                    <th key={`${p}-af`} className="border border-border px-3 py-1.5 font-medium bg-amber-50/60">Finish</th>
                    <th key={`${p}-ad`} className="border border-border px-3 py-1.5 font-medium bg-amber-50/60">Dur'n</th>
                  </>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ level, pours: pourData }, rowIdx) => (
                <tr key={level} className={rowIdx % 2 === 0 ? 'bg-card' : 'bg-muted/10'}>
                  <td className="border border-border px-3 py-2 font-semibold text-foreground sticky left-0 bg-inherit z-10">{makeFloorLabel(level, tower)}</td>
                  {pourData.map((pd, pi) => (
                    <>
                      <td key={`${level}-${pi}-bs`} className={`border border-border px-1 py-0.5 ${isElapsed(pd.baseline.start) ? 'bg-emerald-100 ring-1 ring-emerald-400' : 'bg-blue-50/30'}`}>
                        <input
                          type="date"
                          value={pd.baseline.start || ''}
                          readOnly
                          className="w-full bg-transparent text-center text-xs outline-none cursor-default"
                        />
                      </td>
                      <td key={`${level}-${pi}-bf`} className={`border border-border px-1 py-0.5 ${isElapsed(pd.baseline.finish) ? 'bg-emerald-100 ring-1 ring-emerald-400' : 'bg-blue-50/30'}`}>
                        <input
                          type="date"
                          value={pd.baseline.finish || ''}
                          readOnly
                          className="w-full bg-transparent text-center text-xs outline-none cursor-default"
                        />
                      </td>
                      <td key={`${level}-${pi}-bd`} className="border border-border px-1 py-0.5 bg-blue-50/30">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={pd.baseline.dur === '' ? '' : pd.baseline.dur}
                          placeholder="—"
                          readOnly
                          className="w-16 bg-transparent text-center text-xs outline-none cursor-default"
                        />
                      </td>
                      <td key={`${level}-${pi}-as`} className="border border-border px-1 py-0.5 bg-amber-50/30">
                        <input
                          type="date"
                          value={pd.actual.start || ''}
                          onChange={e => handleDateChange(rowIdx, pi, 'actual', 'start', e.target.value)}
                          className="w-full bg-transparent text-center text-xs outline-none focus:bg-background"
                        />
                      </td>
                      <td key={`${level}-${pi}-af`} className="border border-border px-1 py-0.5 bg-amber-50/30">
                        <input
                          type="date"
                          value={pd.actual.finish || ''}
                          onChange={e => handleDateChange(rowIdx, pi, 'actual', 'finish', e.target.value)}
                          className="w-full bg-transparent text-center text-xs outline-none focus:bg-background"
                        />
                      </td>
                      <td key={`${level}-${pi}-ad`} className="border border-border px-1 py-0.5 bg-amber-50/30">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={pd.actual.dur === '' ? '' : pd.actual.dur}
                          placeholder="—"
                          onChange={e => {
                            const v = e.target.value;
                            if (v === '' || /^\d*\.?\d*$/.test(v)) {
                              handleDateChange(rowIdx, pi, 'actual', 'dur', v === '' ? '' : Number(v));
                            }
                          }}
                          className="w-16 bg-transparent text-center text-xs outline-none focus:bg-background"
                        />
                      </td>
                    </>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {submitted && !error && (
        <div className="mt-4 text-xs text-green-600 bg-green-50 border border-green-200 rounded px-3 py-2">
          ✓ Submitted for approval. The data will reflect in the system once a manager approves it.
        </div>
      )}

      {rows.length > 0 && (
        <div className="mt-4 flex justify-end">
          <Button size="sm" onClick={handleSubmit} disabled={submitting} className="gap-1.5">
            <Send className="w-3.5 h-3.5" /> {submitting ? 'Submitting...' : 'Submit for Approval'}
          </Button>
        </div>
      )}
    </div>
  );
}