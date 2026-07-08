import { useState, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { Upload, Download, X, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

// Template CSV content
const TEMPLATE_CSV = `Name,Date,Type,Recurring,Notes
New Year's Day,2026-01-01,national,false,
Republic Day,2026-01-26,national,true,
Independence Day,2026-08-15,national,true,
Company Outing,2026-03-15,company,false,Annual team event`;

function downloadTemplate() {
  const blob = new Blob([TEMPLATE_CSV], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'holidays_template.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function parseDate(raw) {
  if (!raw) return null;
  // Try direct ISO
  const iso = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  // Try Excel serial number
  const num = Number(iso);
  if (!isNaN(num) && num > 1000) {
    const excelEpoch = new Date(1899, 11, 30);
    const d = new Date(excelEpoch.getTime() + num * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  // Try natural date string
  const d = new Date(iso);
  if (!isNaN(d)) return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  return null;
}

export default function HolidayUpload({ onImported }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [errors, setErrors] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [done, setDone] = useState(false);
  const fileRef = useRef();

  async function handleFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    setErrors([]);
    setRows([]);
    setDone(false);

    const ext = file.name.split('.').pop().toLowerCase();

    if (ext === 'csv') {
      const text = await file.text();
      parseCSV(text);
    } else {
      // Use base44 ExtractDataFromUploadedFile for xlsx
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const result = await base44.integrations.Core.ExtractDataFromUploadedFile({
        file_url,
        json_schema: {
          type: 'object',
          properties: {
            rows: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  Name: { type: 'string' },
                  Date: { type: 'string' },
                  Type: { type: 'string' },
                  Recurring: { type: 'string' },
                  Notes: { type: 'string' },
                }
              }
            }
          }
        }
      });
      if (result.status === 'success') {
        const extracted = Array.isArray(result.output) ? result.output : (result.output?.rows || []);
        processRows(extracted);
      } else {
        setErrors([`Failed to parse file: ${result.details}`]);
      }
    }
    e.target.value = '';
  }

  function parseCSV(text) {
    const lines = text.trim().split('\n');
    if (lines.length < 2) { setErrors(['File is empty or has no data rows.']); return; }
    const headers = lines[0].split(',').map(h => h.trim());
    const parsed = lines.slice(1).map(line => {
      const vals = line.split(',');
      const obj = {};
      headers.forEach((h, i) => { obj[h] = (vals[i] || '').trim(); });
      return obj;
    });
    processRows(parsed);
  }

  function processRows(rawRows) {
    const valid = [];
    const errs = [];
    rawRows.forEach((r, i) => {
      const name = r.Name || r.name || r['Holiday Name'] || r['Holiday'] || '';
      const rawDate = r.Date || r.date || r['DATE'] || '';
      const type = (r.Type || r.type || 'national').toLowerCase();
      const recurring = String(r.Recurring || r.recurring || 'false').toLowerCase() === 'true';
      const notes = r.Notes || r.notes || '';
      if (!name) { errs.push(`Row ${i + 2}: Missing name`); return; }
      const date = parseDate(rawDate);
      if (!date) { errs.push(`Row ${i + 2}: Invalid date "${rawDate}"`); return; }
      const validTypes = ['national', 'regional', 'company'];
      valid.push({ name, date, type: validTypes.includes(type) ? type : 'national', recurring, notes });
    });
    setRows(valid);
    setErrors(errs);
  }

  async function handleImport() {
    setUploading(true);
    const created = await base44.entities.Holiday.bulkCreate(rows);
    setUploading(false);
    setDone(true);
    onImported && onImported(created);
    setTimeout(() => { setOpen(false); setRows([]); setErrors([]); setDone(false); }, 1500);
  }

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)} className="gap-2">
        <Upload className="w-4 h-4" /> Upload Excel
      </Button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-card border border-border rounded-xl shadow-xl w-full max-w-lg mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="text-sm font-semibold text-foreground">Upload Holidays from Excel / CSV</h3>
          <button onClick={() => { setOpen(false); setRows([]); setErrors([]); setDone(false); }}>
            <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Template download */}
          <div className="flex items-center justify-between bg-muted/40 rounded-lg px-4 py-3">
            <div>
              <p className="text-xs font-medium text-foreground">Download Template</p>
              <p className="text-xs text-muted-foreground mt-0.5">CSV with columns: Name, Date, Type, Recurring, Notes</p>
            </div>
            <Button variant="outline" size="sm" onClick={downloadTemplate} className="gap-1.5">
              <Download className="w-3.5 h-3.5" /> Template
            </Button>
          </div>

          {/* File picker */}
          <div
            className="border-2 border-dashed border-border rounded-lg p-6 text-center cursor-pointer hover:border-primary/50 hover:bg-muted/20 transition-colors"
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-foreground font-medium">Click to upload</p>
            <p className="text-xs text-muted-foreground mt-1">.xlsx or .csv files supported</p>
            <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleFile} />
          </div>

          {/* Errors */}
          {errors.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-1">
              {errors.map((e, i) => (
                <p key={i} className="text-xs text-red-600 flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {e}
                </p>
              ))}
            </div>
          )}

          {/* Preview */}
          {rows.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-foreground mb-2">{rows.length} holiday{rows.length !== 1 ? 's' : ''} ready to import</p>
              <div className="border border-border rounded-lg overflow-hidden max-h-48 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">Name</th>
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">Date</th>
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">Type</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.map((r, i) => (
                      <tr key={i} className="hover:bg-muted/20">
                        <td className="px-3 py-1.5 text-foreground">{r.name}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">{r.date}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">{r.type}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {done && (
            <div className="flex items-center gap-2 text-green-600 text-sm font-medium">
              <CheckCircle className="w-4 h-4" /> Imported successfully!
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
          <Button variant="outline" onClick={() => { setOpen(false); setRows([]); setErrors([]); setDone(false); }}>Cancel</Button>
          <Button onClick={handleImport} disabled={rows.length === 0 || uploading || done}>
            {uploading ? 'Importing...' : `Import ${rows.length > 0 ? rows.length : ''} Holiday${rows.length !== 1 ? 's' : ''}`}
          </Button>
        </div>
      </div>
    </div>
  );
}