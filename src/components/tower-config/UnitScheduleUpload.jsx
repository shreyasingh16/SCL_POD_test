import { useState, useRef, useMemo, useEffect } from 'react';
import { Upload, Download, X, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { base44 } from '@/api/base44Client';
import { submitForApproval } from '@/lib/approvalService';
import * as XLSX from 'xlsx';
import { floorLabel as makeFloorLabel } from '@/lib/floorLabel';

// Map common header variations to canonical column names
const HEADER_ALIASES = {
  'Tower': ['tower', 'towers', 'towername', 'block', 'building'],
  'Level': ['level', 'floor', 'floorno', 'floorlevel', 'levelno', 'fl'],
  'Flat No': ['flatnumber', 'flatno', 'flat', 'apartmentno', 'aptno', 'unitno', 'apartmentnumber', 'flat#', 'apt#'],
  'Apartment Type': ['apartmenttype', 'apttype', 'unittype', 'apt', 'configuration', 'config'],
  'POD Type': ['pbu', 'podbuildingunit', 'buildingunit', 'podtype', 'podtype'],
  'Type': ['type', 'typeofpod', 'podcategory', 'podkind'],
  'Color Code': ['podcolourcode', 'colorcode', 'colourcode', 'color', 'colour', 'code'],
  'Site Tag': ['sitetag', 'sitetagno', 'sitetagnumber', 'tag', 'sitenumber'],
};

function normalizeHeader(h) {
  return String(h || '').trim().toLowerCase().replace(/[\s_\-]+/g, '');
}

// Build a lookup from normalized header -> canonical column name
const HEADER_LOOKUP = {};
Object.entries(HEADER_ALIASES).forEach(([canonical, aliases]) => {
  HEADER_LOOKUP[normalizeHeader(canonical)] = canonical;
  aliases.forEach(a => { HEADER_LOOKUP[normalizeHeader(a)] = canonical; });
});

// Map raw row keys to canonical column names
function normalizeRowKeys(rawRow) {
  const mapped = {};
  Object.entries(rawRow).forEach(([key, val]) => {
    const canonical = HEADER_LOOKUP[normalizeHeader(key)] || key;
    mapped[canonical] = val;
  });
  return mapped;
}

// Extract numeric floor from a level string e.g. "Level 45" -> 45, "1" -> 1
function levelNumber(level) {
  if (level == null) return NaN;
  const m = String(level).match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
}

// Normalize a tower name for comparison e.g. "Tower A" / "TowerA" / "A" -> "A"
function normalizeTower(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/^tower/i, '')
    .toUpperCase();
}

function normalizeLevel(level) {
  return String(level || '')
    .trim()
    .replace(/\s+/g, '')
    .toLowerCase();
}

// Resolve which tower object a row belongs to.
// Falls back to the primary tower if the row has no Tower column or it's blank.
function resolveTowerForRow(row, primaryTower, allTowers) {
  const rowTower = row['Tower'];
  if (rowTower && allTowers && allTowers.length > 0) {
    const norm = normalizeTower(rowTower);
    const match = allTowers.find(t => normalizeTower(t.name) === norm);
    if (match) return match;
  }
  return primaryTower;
}

// Validate uploaded rows. Rows for a different tower are routed to that tower
// (if it exists in the project) rather than rejected.
function validateRows(rows, tower, allTowers) {
  const perRowErrors = rows.map(() => []);
  if (!tower) return perRowErrors;

  const towers = (allTowers && allTowers.length > 0) ? allTowers : [tower];
  const knownTowerNorms = new Set(towers.map(t => normalizeTower(t.name)));

  rows.forEach((r, idx) => {
    const rowTower = r['Tower'];
    const rowLevel = r['Level'];

    if (rowTower && !knownTowerNorms.has(normalizeTower(rowTower))) {
      perRowErrors[idx].push(
        `Tower "${rowTower}" does not match any tower in this project.`
      );
    }

    // Validate floor range against the row's resolved tower
    const resolved = resolveTowerForRow(r, tower, towers);
    const startFloor = resolved.floor_number_start ?? 1;
    const totalFloors = resolved.total_floors ?? 0;
    const maxFloor = totalFloors ? startFloor + totalFloors - 1 : Infinity;
    const minFloor = startFloor;

    if (!rowLevel) {
      perRowErrors[idx].push('Missing Level.');
    } else {
      const lvl = levelNumber(rowLevel);
      if (isNaN(lvl)) {
        perRowErrors[idx].push(`Level "${rowLevel}" is not a valid number.`);
      } else if (totalFloors) {
        if (lvl < minFloor) {
          perRowErrors[idx].push(`Level ${lvl} is below the starting floor (${minFloor}) for ${resolved.name}.`);
        } else if (lvl > maxFloor) {
          perRowErrors[idx].push(`Level ${lvl} exceeds the total floors (${maxFloor}) for ${resolved.name}.`);
        }
      }
    }
  });

  return perRowErrors;
}

// Build and trigger download of an annotated Excel with an "Errors" column.
function downloadAnnotatedTemplate(rows, perRowErrors, towerName) {
  const wb = XLSX.utils.book_new();
  const annotated = rows.map((r, idx) => {
    const errs = perRowErrors[idx] || [];
    const row = {};
    ALL_COLUMNS.forEach(col => { row[col] = r[col] ?? ''; });
    row['Errors'] = errs.length ? errs.join(' | ') : '';
    return row;
  });
  const ws = XLSX.utils.json_to_sheet(annotated, { header: [...ALL_COLUMNS, 'Errors'] });
  ws['!cols'] = [...ALL_COLUMNS, 'Errors'].map((c, i) => ({ wch: i === ALL_COLUMNS.length ? 60 : 16 }));
  XLSX.utils.book_append_sheet(wb, ws, 'Unit Schedule');
  const fname = `unit_schedule_errors_${(towerName || 'tower').replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fname);
}

const REQUIRED_COLUMNS = ['Tower', 'Level', 'Flat No', 'Apartment Type', 'POD Type', 'Type', 'Color Code'];
const OPTIONAL_COLUMNS = ['Site Tag'];
const ALL_COLUMNS = [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS];

function shortTowerName(name) {
  return String(name || 'TX').replace(/\s+/g, '').toUpperCase().slice(0, 6);
}

// Build a map of Tower|Level|Flat|POD Type -> site tag, including existing records
// and preview tags for rows not yet persisted. Used for both display and save.
// If a row has a "Site Tag" value in the uploaded file, that value is used.
function buildTagMap(rows, records, tower, allTowers) {
  const map = {};
  const existingKeys = new Set();
  (records || []).forEach(r => {
    if (r.site_tag_number && r.level && r.flat_number && r.pod_type) {
      const key = `${r.tower_id || tower?.id}|${r.level}|${r.flat_number}|${r.pod_type}`;
      map[key] = r.site_tag_number;
      existingKeys.add(key);
    }
  });
  const towers = (allTowers && allTowers.length > 0) ? allTowers : (tower ? [tower] : []);
  let seq = existingKeys.size + 1;
  rows.forEach(r => {
    const level = r['Level'];
    const flat = r['Flat No'];
    const pbu = r['POD Type'];
    if (!level || !flat || !pbu) return;
    const resolved = resolveTowerForRow(r, tower, towers);
    const key = `${resolved.id}|${level}|${flat}|${pbu}`;
    if (map[key]) return;
    // Use uploaded Site Tag if provided, otherwise auto-generate
    if (r['Site Tag'] && String(r['Site Tag']).trim()) {
      map[key] = String(r['Site Tag']).trim();
    } else {
      const tShort = shortTowerName(resolved?.name);
      map[key] = `SITE-${tShort}-${level}-${String(seq).padStart(3, '0')}`;
    }
    seq++;
  });
  return map;
}

// Derive slab casting date for a level from pour records or tower baseline
function deriveSlabDate(level, tower, pours) {
  const numLevel = levelNumber(level);
  if (!isNaN(numLevel) && Array.isArray(pours)) {
    const firstPour = pours.find(p => p.floor_number === numLevel && p.pour_number === 1);
    if (firstPour?.planned_date) return firstPour.planned_date;
  }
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

// Download an Excel template pre-filled with saved DB data for the selected project/tower.
// Falls back to example rows when no data is saved yet.
function downloadTemplate(tower, records, allTowers) {
  const wb = XLSX.utils.book_new();
  const savedRows = [];

  // Prefer saved unit_schedule rows on the tower (has exact uploaded columns)
  const scheduleRows = tower?.unit_schedule;
  if (Array.isArray(scheduleRows) && scheduleRows.length > 0) {
    scheduleRows.forEach(r => {
      savedRows.push({
        'Tower': r['Tower'] || tower?.name || '',
        'Level': r['Level'] || '',
        'Flat No': r['Flat No'] || '',
        'Apartment Type': r['Apartment Type'] || '',
        'POD Type': r['POD Type'] || '',
        'Type': r['Type'] || '',
        'Color Code': r['Color Code'] || '',
        'Site Tag': r['Site Tag'] || '',
      });
    });
  } else if (Array.isArray(records) && records.length > 0) {
    // Build from persisted PodWorkflow records
    records.forEach(r => {
      savedRows.push({
        'Tower': r.tower_name || tower?.name || '',
        'Level': r.level || '',
        'Flat No': r.flat_number || '',
        'Apartment Type': r.apartment_type || '',
        'POD Type': r.pod_type || '',
        'Type': r.type || '',
        'Color Code': r.pod_colour_code || '',
        'Site Tag': r.site_tag_number || '',
      });
    });
  }

  let data = savedRows;
  if (data.length === 0) {
    // No saved data — prefill Tower and Level only from tower configuration
    const towerList = (allTowers && allTowers.length > 0) ? allTowers : (tower ? [tower] : []);
    data = [];
    towerList.forEach(t => {
      const start = t?.floor_number_start ?? 1;
      const total = t?.total_floors ?? 0;
      if (total > 0) {
        for (let lvl = start; lvl < start + total; lvl++) {
          data.push({
            'Tower': t?.name || '',
            'Level': makeFloorLabel(lvl, t),
            'Flat No': '',
            'Apartment Type': '',
            'POD Type': '',
            'Type': '',
            'Color Code': '',
            'Site Tag': '',
          });
        }
      }
    });
  }

  const ws = XLSX.utils.json_to_sheet(data, { header: ALL_COLUMNS });
  ws['!cols'] = ALL_COLUMNS.map(c => ({ wch: c === 'Site Tag' ? 22 : 16 }));
  XLSX.utils.book_append_sheet(wb, ws, 'Unit Schedule');
  const towerLabel = (tower?.name || 'tower').replace(/\s+/g, '_');
  XLSX.writeFile(wb, `unit_schedule_template_${towerLabel}.xlsx`);
}

function parseCSV(text) {
  const lines = text.trim().split('\n').filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };
  const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
  const rows = lines.slice(1).map(line => {
    const vals = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
    const obj = {};
    headers.forEach((h, i) => { obj[h] = vals[i] || ''; });
    return obj;
  });
  return { headers, rows };
}

// Parse Excel/XLSX locally using SheetJS — preserves exact headers, no AI extraction
function parseExcelFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buffer = e.target.result;
        const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
        const headers = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
        const rows = rawRows.map(normalizeRowKeys);
        resolve({ headers, rows });
      } catch (err) {
        reject(new Error('Failed to parse Excel file: ' + err.message));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsArrayBuffer(file);
  });
}

export default function UnitScheduleUpload({ tower, project, pours, records = [], onSaved, onTagsGenerated, towers = [] }) {
  const [rows, setRows] = useState(tower?.unit_schedule || []);
  const [error, setError] = useState('');
  const [tagInfo, setTagInfo] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState(null); // null | 'pending' | 'approved' | 'rejected'
  const fileRef = useRef();

  // Sync rows from tower.unit_schedule when it changes (e.g. after parent fetch or save)
  useEffect(() => {
    setRows(tower?.unit_schedule || []);
    setSaved(false);
  }, [tower?.unit_schedule]);

  // Fetch the latest unit_schedule approval for this project to determine button status
  useEffect(() => {
    let cancelled = false;
    const fetchStatus = async () => {
      if (!tower?.project_id) return;
      try {
        const approvals = await base44.entities.UploadApproval.filter(
          { project_id: tower.project_id, request_type: 'unit_schedule' },
          '-created_date',
          1
        );
        if (!cancelled && approvals.length > 0) {
          setApprovalStatus(approvals[0].status);
        }
      } catch { /* ignore */ }
    };
    fetchStatus();
    return () => { cancelled = true; };
  }, [tower?.project_id]);

  // Compute site tags reactively — visible immediately in the preview, before saving.
  const tagMap = useMemo(() => buildTagMap(rows, records, tower, towers), [rows, records, tower, towers]);

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setError('');
    setUploading(true);

    try {
      let parsed = null;
      if (file.name.endsWith('.csv')) {
        const text = await file.text();
        const { headers, rows: csvRows } = parseCSV(text);
        const mappedHeaders = headers.map(h => HEADER_LOOKUP[normalizeHeader(h)] || h);
        const missing = REQUIRED_COLUMNS.filter(c => !mappedHeaders.includes(c));
        if (missing.length > 0) {
          setError(`Missing columns: ${missing.join(', ')}`);
          setUploading(false);
          e.target.value = '';
          return;
        }
        parsed = csvRows.map(normalizeRowKeys);
      } else {
        // Excel: parse locally with SheetJS for reliable header preservation
        const { headers, rows: excelRows } = await parseExcelFile(file);
        const mappedHeaders = headers.map(h => HEADER_LOOKUP[normalizeHeader(h)] || h);
        const missing = REQUIRED_COLUMNS.filter(c => !mappedHeaders.includes(c));
        if (missing.length > 0) {
          setError(`Missing columns: ${missing.join(', ')}. Detected: ${headers.join(', ')}`);
          setUploading(false);
          e.target.value = '';
          return;
        }
        parsed = excelRows;
      }

      if (parsed) {
        const perRowErrors = validateRows(parsed, tower, towers);
        const errorCount = perRowErrors.filter(e => e.length > 0).length;
        if (errorCount > 0) {
          downloadAnnotatedTemplate(parsed, perRowErrors, tower?.name);
          setError(
            `Upload rejected: ${errorCount} validation error${errorCount !== 1 ? 's' : ''} found in Levels/Towers. An annotated file has been downloaded with details.`
          );
          setUploading(false);
          e.target.value = '';
          return;
        }
        setRows(parsed);
        setSaved(false);
      }
    } catch (err) {
      setError(err.message || 'Failed to process file.');
    }
    setUploading(false);
    e.target.value = '';
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    const user = await base44.auth.me().catch(() => null);
    const userName = user?.full_name || user?.email || 'Unknown';

    const allTowers = (towers && towers.length > 0) ? towers : [tower];

    // Group rows by their resolved tower
    const rowsByTower = {};
    rows.forEach(r => {
      const resolved = resolveTowerForRow(r, tower, allTowers);
      if (!rowsByTower[resolved.id]) rowsByTower[resolved.id] = { tower: resolved, rows: [] };
      rowsByTower[resolved.id].rows.push(r);
    });

    const payload = [];
    const previewRows = [];
    let totalNewTags = 0;

    for (const towerId of Object.keys(rowsByTower)) {
      const { tower: t, rows: tRows } = rowsByTower[towerId];

      // Derive Apartment Type × POD Type sequence priority from the uploaded schedule.
      const aptPodMap = {};
      tRows.forEach(r => {
        const apt = r['Apartment Type'];
        const pod = r['POD Type'];
        if (!apt || !pod) return;
        if (!aptPodMap[apt]) aptPodMap[apt] = [];
        if (!aptPodMap[apt].includes(pod)) aptPodMap[apt].push(pod);
      });

      // Merge with any existing demand_plan entries (preserve manually-set priorities)
      const existingDemandPlan = t.demand_plan || [];
      const existingMap = {};
      existingDemandPlan.forEach(dp => {
        if (dp.apt_type && dp.pod_type) {
          existingMap[`${dp.apt_type}|${dp.pod_type}`] = dp.qty;
        }
      });

      const demandPlan = [];
      Object.entries(aptPodMap).forEach(([aptType, podTypes]) => {
        podTypes.forEach((podType, idx) => {
          const key = `${aptType}|${podType}`;
          const existingQty = existingMap[key];
          demandPlan.push({
            apt_type: aptType,
            pod_type: podType,
            qty: existingQty != null ? existingQty : (idx + 1),
          });
        });
      });

      // Determine which rows need new PodWorkflow records
      const existingKeys = new Set(
        (records || []).filter(r => r.tower_id === towerId)
          .map(r => `${r.level}|${r.flat_number}|${r.pod_type}`).filter(k => !k.includes('undefined'))
      );
      const createdKeys = new Set();
      const newRecords = [];
      tRows.forEach(r => {
        const level = r['Level'];
        const flat = r['Flat No'];
        const pbu = r['POD Type'];
        if (!level || !flat || !pbu) return;
        const key = `${level}|${flat}|${pbu}`;
        if (existingKeys.has(key) || createdKeys.has(key)) return;
        createdKeys.add(key);
        const tagKey = `${towerId}|${level}|${flat}|${pbu}`;
        const tag = tagMap[tagKey];
        const slab = deriveSlabDate(level, t, pours);
        newRecords.push({
          project_id: t.project_id,
          tower_id: towerId,
          site_tag_number: tag,
          slab_casting_date: slab,
          level,
          tower_name: r['Tower'] || t?.name,
          flat_number: flat,
          apartment_type: r['Apartment Type'],
          pod_type: pbu,
          type: r['Type'],
          pod_colour_code: r['Color Code'],
          audit_trail: [{ action: 'site_mapping_uploaded', user: userName, timestamp: new Date().toISOString(), details: `Generated ${tag}` }],
        });
        previewRows.push({
          Tower: r['Tower'] || t?.name || '—',
          Level: level,
          'Flat No': flat,
          'POD Type': pbu,
          'Site Tag': tag || '—',
          'Slab Casting Date': slab || '—',
        });
      });

      totalNewTags += newRecords.length;
      payload.push({
        tower_id: towerId,
        tower_name: t?.name || '',
        project_id: t.project_id,
        unit_schedule: tRows,
        demand_plan: demandPlan,
        new_records: newRecords,
      });
    }

    try {
      const towerNames = Object.values(rowsByTower).map(({ tower: t }) => t?.name).filter(Boolean);
      await submitForApproval({
        projectId: tower.project_id,
        projectName: project?.name || '',
        towerId: Object.keys(rowsByTower).length === 1 ? Object.keys(rowsByTower)[0] : '',
        towerName: towerNames.length === 1 ? towerNames[0] : (towerNames.length > 1 ? `${towerNames.length} towers` : ''),
        requestType: 'unit_schedule',
        requestTypeLabel: 'Unit Schedule (POD Configurator)',
        category: 'site',
        summary: `${Object.keys(rowsByTower).length} tower(s) · ${totalNewTags} new site tag(s)`,
        recordCount: totalNewTags,
        payload,
        preview: previewRows,
      });
      setSaving(false);
      setSaved(true);
      setApprovalStatus('pending');
      setRows([]);
      setTagInfo('Submitted for approval. Data will be applied once a manager approves it.');
      onSaved && onSaved();
    } catch (e) {
      setSaving(false);
      setError('Submit failed: ' + e.message);
    }
  };

  const removeRow = (i) => {
    setRows(prev => prev.filter((_, idx) => idx !== i));
    setSaved(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Unit Schedule Upload</p>
          <p className="text-xs text-muted-foreground mt-0.5">Upload an Excel or CSV with columns in this order: Tower, Level, Flat No, Apartment Type, POD Type, Type, Color Code. Site Tag is auto-generated — leave it blank.</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => downloadTemplate(tower, records, towers)} className="gap-1.5 shrink-0">
          <Download className="w-3.5 h-3.5" /> Template
        </Button>
      </div>

      {/* Upload area */}
      <div
        onClick={() => fileRef.current.click()}
        className="border-2 border-dashed border-border rounded-lg px-6 py-8 text-center cursor-pointer hover:border-primary/50 hover:bg-muted/30 transition-colors"
      >
        <Upload className="w-5 h-5 text-muted-foreground mx-auto mb-2" />
        <p className="text-sm text-muted-foreground">
          {uploading ? 'Processing file...' : 'Click to upload Excel (.xlsx) or CSV'}
        </p>
        <p className="text-xs text-muted-foreground/60 mt-1">Columns must match the template</p>
        <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleFile} />
      </div>

      {error && (
        <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/5 border border-destructive/20 rounded px-3 py-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Preview table */}
      {rows.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-muted-foreground">{rows.length} row{rows.length !== 1 ? 's' : ''} loaded</p>
            {saved && (
              <span className="flex items-center gap-1 text-xs text-green-600">
                <CheckCircle className="w-3.5 h-3.5" /> Saved
              </span>
            )}
          </div>
          <div className="border border-border rounded-lg overflow-auto max-h-72">
            <table className="w-full text-xs min-w-max">
              <thead className="bg-muted sticky top-0 z-10">
                <tr>
                  <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Site Tag</th>
                  {REQUIRED_COLUMNS.map(col => (
                    <th key={col} className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">{col}</th>
                  ))}
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row, i) => {
                  const resolved = resolveTowerForRow(row, tower, towers);
                  const key = `${resolved.id}|${row['Level']}|${row['Flat No']}|${row['POD Type']}`;
                  const siteTag = tagMap[key] || '';
                  return (
                    <tr key={i} className="bg-card hover:bg-muted/20">
                      <td className="px-3 py-2 text-primary font-mono text-xs whitespace-nowrap">
                        {siteTag || <span className="text-muted-foreground/40">—</span>}
                      </td>
                      {REQUIRED_COLUMNS.map(col => (
                        <td key={col} className="px-3 py-2 text-foreground whitespace-nowrap">
                          {col === 'Color Code' && row[col] ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-3 h-3 rounded-full border border-border inline-block" style={{ backgroundColor: row[col] }} />
                              {row[col]}
                            </span>
                          ) : row[col] || <span className="text-muted-foreground/40">—</span>}
                        </td>
                      ))}
                      <td className="px-3 py-2">
                        <button onClick={() => removeRow(i)} className="text-muted-foreground hover:text-destructive">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving || approvalStatus === 'pending'}
            className="gap-2 mt-3"
          >
            {saving ? 'Submitting...' :
             approvalStatus === 'pending' ? 'Pending Approval' :
             approvalStatus === 'approved' ? 'Approved' :
             approvalStatus === 'rejected' ? 'Re-submit for Approval' :
             'Submit for Approval'}
          </Button>
          {tagInfo && (
            <p className="text-xs text-green-600 mt-2 flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" /> {tagInfo}
            </p>
          )}
        </div>
      )}
    </div>
  );
}