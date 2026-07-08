import { useState, useRef, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Upload, Download, X, Save, AlertTriangle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { fmtDisplay } from './PodWorkflow';

const FIELDS = ['Tower', 'Level', 'Flat No', 'Apt Type', 'Pod Type', 'POD Type', 'Color Code'];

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
  return String(val);
}

// Derive slab casting date for a level from pour records or tower baseline
function deriveSlabDate(level, tower, pours) {
  const numLevel = Number(level);
  if (!isNaN(numLevel)) {
    const firstPour = pours.find(p => p.floor_number === numLevel && p.pour_number === 1);
    if (firstPour?.planned_date) return firstPour.planned_date;
  }
  // Fallback to tower baseline
  if (tower?.first_floor_start_date && tower?.floor_duration_days != null) {
    const start = tower.floor_number_start ?? 1;
    const offset = (numLevel - start) * tower.floor_duration_days;
    if (!isNaN(offset)) {
      const d = new Date(tower.first_floor_start_date + 'T00:00:00');
      d.setDate(d.getDate() + offset);
      return d.toISOString().split('T')[0];
    }
  }
  return '';
}

function shortTowerName(name) {
  return String(name || 'TX').replace(/\s+/g, '').toUpperCase().slice(0, 6);
}

function projectCode(project) {
  const raw = (project?.name || 'PRJ').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return raw.slice(0, 3) || 'PRJ';
}

function pad2(n) { return String(Math.max(0, n)).padStart(2, '0'); }
function pad3(n) { return String(Math.max(0, n)).padStart(3, '0'); }

// Sorted list of POD types that carry a colour code, with a 1-based index per type
function buildColorCodedPodTypes(sources) {
  const seen = new Map();
  sources.forEach(s => {
    const pt = String(s.podType || '').trim();
    const cc = String(s.colour || '').trim();
    if (pt && cc && !seen.has(pt)) seen.set(pt, cc);
  });
  const sorted = [...seen.keys()].sort();
  const index = new Map(sorted.map((k, i) => [k, i + 1]));
  return { index, count: sorted.length };
}

function unitCode(row) {
  const apt = String(row['Apt Type'] || '').trim();
  const flat = String(row['Flat No'] || '').trim();
  const initial = (apt.charAt(0) || 'A').toUpperCase();
  const flatPadded = flat.padStart(4, '0');
  return `${initial}${flatPadded}`;
}

// Standard site tag format: PROJECT-SPcc/tt-TTT-UNIT(COLOR)
//   PROJECT = project code (3 chars from project name)
//   SPcc/tt = "SP" + colour-coded index of this POD type (2-digit) / total colour-coded POD types (2-digit)
//   TTT     = total POD types in the project (3-digit)
//   UNIT    = apartment-type initial + flat number
//   COLOR   = POD Colour Code
function generateSiteTag(project, row, colorCoded, totalPodTypes) {
  const pCode = projectCode(project);
  const podType = String(row['POD Type'] || '').trim();
  const ccIdx = colorCoded.index.get(podType) || 0;
  const seg2 = `SP${pad2(ccIdx)}/${pad2(colorCoded.count)}`;
  const seg3 = pad3(totalPodTypes);
  const seg4 = unitCode(row);
  const color = String(row['Color Code'] || '').trim() || 'NA';
  return `${pCode}-${seg2}-${seg3}-${seg4}(${color})`;
}

export default function SiteMappingUpload({ tower, project, pours, records, onRefresh }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileRef = useRef();

  const existingTags = new Set(records.map(r => r.site_tag_number).filter(Boolean));
  const existingKeys = new Set(records.map(r => `${r.level}|${r.flat_number}|${r.pod_type}`).filter(k => !k.includes('undefined')));

  const colorCoded = useMemo(() => {
    const sources = [
      ...records.map(r => ({ podType: r.pod_type, colour: r.pod_colour_code })),
      ...rows.map(r => ({ podType: r['POD Type'], colour: r['Color Code'] })),
    ];
    return buildColorCodedPodTypes(sources);
  }, [records, rows]);

  const totalPodTypes = useMemo(() => {
    const set = new Set();
    (project?.pod_types || []).forEach(t => t && set.add(String(t).trim()));
    records.forEach(r => r.pod_type && set.add(String(r.pod_type).trim()));
    rows.forEach(r => r['POD Type'] && set.add(String(r['POD Type']).trim()));
    return set.size;
  }, [project, records, rows]);

  const handleFile = async (file) => {
    setError('');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', cellDates: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      // Find header row
      const headerIdx = raw.findIndex(r => FIELDS.every(f => r.some(c => String(c).trim().toLowerCase() === f.toLowerCase())));
      const headers = headerIdx >= 0 ? raw[headerIdx].map(c => String(c).trim()) : FIELDS;
      const colMap = {};
      FIELDS.forEach(f => {
        colMap[f] = headers.findIndex(h => h.toLowerCase() === f.toLowerCase());
      });
      const dataRows = raw.slice(headerIdx + 1).filter(r => r.some(c => String(c).trim() !== ''));
      const parsed = dataRows.map(r => {
        const obj = {};
        FIELDS.forEach(f => { obj[f] = colMap[f] >= 0 ? String(r[colMap[f]] ?? '').trim() : ''; });
        return obj;
      }).filter(r => r['Flat No'] || r['Level']);
      setRows(parsed);
      setSaved(false);
    } catch (e) {
      setError('Failed to parse file: ' + e.message);
    }
  };

  const downloadTemplate = () => {
    const sample = [
      [tower?.name || 'Tower A', '1', '101', '2BHK', 'Bathroom', 'Bathroom POD', 'RED'],
      [tower?.name || 'Tower A', '1', '101', '2BHK', 'Kitchen', 'Kitchen POD', 'BLU'],
      [tower?.name || 'Tower A', '1', '102', '3BHK', 'Bathroom', 'Bathroom POD', 'GRN'],
    ];
    const ws = XLSX.utils.aoa_to_sheet([FIELDS, ...sample]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'POD Mapping');
    XLSX.writeFile(wb, 'pod_site_mapping_template.xlsx');
  };

  const handleSave = async () => {
    setError('');
    // Validation
    const required = ['Level', 'Flat No', 'POD Type'];
    const missing = rows.filter(r => required.some(f => !r[f]));
    if (missing.length) {
      setError(`${missing.length} row(s) missing required fields (Level, Flat Number, POD Type).`);
      return;
    }
    // Duplicate detection within upload + existing
    const seenKeys = new Set();
    const dupTags = [];
    const toCreate = [];
    rows.forEach(r => {
      const key = `${r['Level']}|${r['Flat No']}|${r['POD Type']}`;
      if (existingKeys.has(key) || seenKeys.has(key)) {
        dupTags.push(`${r['Level']}-${r['Flat Number']}-${r['POD Type']}`);
        return;
      }
      seenKeys.add(key);
      toCreate.push(r);
    });

    // Generate site tags + slab dates
    const user = await base44.auth.me().catch(() => null);
    const userName = user?.full_name || user?.email || 'Unknown';
    const prepared = toCreate.map(r => {
      const slab = deriveSlabDate(r['Level'], tower, pours);
      const tag = generateSiteTag(project, r, colorCoded, totalPodTypes);
      return {
        project_id: tower.project_id,
        tower_id: tower.id,
        site_tag_number: tag,
        slab_casting_date: slab,
        level: r['Level'],
        tower_name: r['Tower'] || tower?.name,
        flat_number: r['Flat No'],
        apartment_type: r['Apt Type'],
        pod_type: r['POD Type'],
        type: r['Pod Type'],
        pod_colour_code: r['Color Code'],
        audit_trail: [{ action: 'site_mapping_uploaded', user: userName, timestamp: new Date().toISOString(), details: `Generated ${tag}` }],
      };
    });

    setSaving(true);
    try {
      if (prepared.length) await base44.entities.PodWorkflow.bulkCreate(prepared);
      // Recalculate priorities across all tower records (existing + new)
      const all = await base44.entities.PodWorkflow.filter({ tower_id: tower.id }, 'slab_casting_date', 2000);
      const sorted = [...all].sort((a, b) => {
        const da = a.slab_casting_date || '9999';
        const db = b.slab_casting_date || '9999';
        if (da !== db) return da < db ? -1 : 1;
        return (Number(a.level) || 999) - (Number(b.level) || 999);
      });
      const updates = sorted.map((r, i) => ({ id: r.id, priority: i + 1 }));
      if (updates.length) await base44.entities.PodWorkflow.bulkUpdate(updates);

      setSaving(false);
      setSaved(true);
      setRows([]);
      onRefresh();
      if (dupTags.length) setError(`${dupTags.length} duplicate(s) skipped: ${dupTags.slice(0, 3).join(', ')}${dupTags.length > 3 ? '...' : ''}`);
    } catch (e) {
      setSaving(false);
      setError('Save failed: ' + e.message);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Site Team — Mapping Upload</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Upload unit-level POD mapping. Site Tag & Priority are auto-generated on save.</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={downloadTemplate} className="gap-1.5">
            <Download className="w-3.5 h-3.5" /> Download Template
          </Button>
          <Button size="sm" onClick={() => fileRef.current?.click()} className="gap-1.5">
            <Upload className="w-3.5 h-3.5" /> Upload File
          </Button>
        </div>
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
          <div className="flex items-center justify-between px-3 py-2 bg-muted/30 border-b border-border">
            <p className="text-xs text-muted-foreground">{rows.length} rows parsed · Site Tag & Slab Casting Date shown as preview</p>
            <button onClick={() => { setRows([]); setError(''); }} className="text-xs text-destructive hover:underline flex items-center gap-1">
              <X className="w-3 h-3" /> Clear
            </button>
          </div>
          <table className="w-full text-xs border-collapse min-w-max">
            <thead className="bg-muted sticky top-0 z-10">
              <tr>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground sticky left-0 bg-muted z-20">#</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Site Tag (preview)</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Tower</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Level</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Flat No</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Apt Type</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Pod Type</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">POD Type</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Color Code</th>
                <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Slab Casting Date</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const slab = deriveSlabDate(r['Level'], tower, pours);
                const tag = generateSiteTag(project, r, colorCoded, totalPodTypes);
                return (
                  <tr key={i} className="bg-card hover:bg-muted/10">
                    <td className="border border-border px-2 py-1.5 sticky left-0 bg-card z-10">{i + 1}</td>
                    <td className="border border-border px-2 py-1.5 font-mono text-primary">{tag}</td>
                    <td className="border border-border px-2 py-1.5">{r['Tower']}</td>
                    <td className="border border-border px-2 py-1.5">{r['Level']}</td>
                    <td className="border border-border px-2 py-1.5">{r['Flat No']}</td>
                    <td className="border border-border px-2 py-1.5">{r['Apt Type']}</td>
                    <td className="border border-border px-2 py-1.5">{r['Pod Type']}</td>
                    <td className="border border-border px-2 py-1.5">{r['POD Type']}</td>
                    <td className="border border-border px-2 py-1.5">{r['Color Code']}</td>
                    <td className="border border-border px-2 py-1.5 whitespace-nowrap">{slab ? fmtDisplay(slab) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex justify-end p-3 border-t border-border">
            <Button size="sm" onClick={handleSave} disabled={saving} className="gap-1.5">
              <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save & Generate Tags'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="border border-dashed border-border rounded-lg p-8 text-center text-xs text-muted-foreground">
          No file loaded. Click "Upload File" to load a mapping spreadsheet.
        </div>
      )}

      {saved && !error && (
        <p className="text-xs text-green-600 mt-2">Mapping saved — Site Tags & Priorities generated.</p>
      )}
    </div>
  );
}