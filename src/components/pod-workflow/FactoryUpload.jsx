import { useState, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Upload, Download, X, Save, AlertTriangle, FileSpreadsheet, CheckCircle2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  ACTIVITIES, ACTIVITY_LABELS, SINGLE_MAP,
  parseRowToSchedule, matchRecord, mergeSchedule, buildUpdate, generateTemplate,
  SITE_DATA_COLUMNS, POD_FACTORY_COLUMNS, parseDate,
  detectDispatchSheet, parseDispatchRows, buildDispatchUpdates,
} from './factoryTemplateUtils';
import { useUploadWindow } from '@/hooks/useUploadWindow';
import UploadWindowBanner from '@/components/UploadWindowBanner';
import { submitForApproval } from '@/lib/approvalService';
import { fmtDisplay } from './PodWorkflow';

export default function FactoryUpload({ tower, projectName, pours, records, onRefresh }) {
  const [parsed, setParsed] = useState(null); // { matched: [{rec, entry}], unmatched: [] }
  const [parsedMode, setParsedMode] = useState('factory'); // 'factory' | 'dispatch'
  const [error, setError] = useState('');
  const [validationWarnings, setValidationWarnings] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileRef = useRef();
  const { allowed: uploadAllowed, config: uploadConfig } = useUploadWindow(tower?.project_id, 'Factory', 'Factory Upload');

  const linked = records.filter(r => r.factory_tag_number || r.pod_tag || r.factory_schedule);

  const validateTemplate = (wb) => {
    const warnings = [];
    const requiredCols = [
      { label: 'Flat Number / FlatNo', names: ['Flat Number', 'Flat No', 'FlatNo'] },
      { label: 'POD Type / PodTypology', names: ['POD Type', 'PodTypology', 'PodType'] },
      { label: 'Level', names: ['Level', 'LevelCode'] },
    ];
    
    wb.SheetNames.forEach(name => {
      const ws = wb.Sheets[name];
      const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
      if (rows.length === 0) {
        warnings.push(`Sheet "${name}": No data rows found.`);
        return;
      }

      const headers = Object.keys(rows[0]);
      const missingRequired = requiredCols
        .filter(rc => !rc.names.some(n => headers.some(h => h.toLowerCase() === n.toLowerCase())))
        .map(rc => rc.label);
      if (missingRequired.length > 0) {
        warnings.push(`Sheet "${name}": Missing mandatory columns: ${missingRequired.join(', ')}`);
      }

      let rowNum = 2;
      rows.forEach(row => {
        const flat = String(row['Flat Number'] ?? row['Flat No'] ?? row.FlatNo ?? '').trim();
        const typ = String(row['POD Type'] ?? row.PodTypology ?? row.PodType ?? '').trim();
        const lvl = String(row.Level ?? row.LevelCode ?? '').trim();

        if (flat && !typ) warnings.push(`Row ${rowNum}: Unit has no Typology/Pod Type.`);
        if (typ && !flat) warnings.push(`Row ${rowNum}: Typology without Unit (FlatNo).`);

        const dateFields = Object.keys(row).filter(k => k.includes('Dt') || k.includes('Date'));
        dateFields.forEach(field => {
          const val = row[field];
          if (val && val !== '') {
            const parsed = parseDate(val);
            if (!parsed) {
              warnings.push(`Row ${rowNum}: "${field}" = "${val}" is not a valid date.`);
            }
          }
        });

        rowNum++;
      });
    });

    return warnings;
  };

  const handleFile = async (file) => {
    setError('');
    setValidationWarnings([]);
    setSaved(false);
    setParsedMode('factory');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', cellDates: false });

      // Dispatch template detected by SitePodTag column
      if (detectDispatchSheet(wb)) {
        return handleDispatchFile(wb);
      }

      // Validate template structure
      const warnings = validateTemplate(wb);
      if (warnings.length > 0) {
        setValidationWarnings(warnings);
      }

      const entries = {};
      wb.SheetNames.forEach(name => {
        const ws = wb.Sheets[name];
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
        rows.forEach(row => {
          const flat = String(row['Flat Number'] ?? row['Flat No'] ?? row.FlatNo ?? '').trim();
          const typ = String(row['POD Type'] ?? row.PodTypology ?? row.PodType ?? '').trim();
          const lvl = String(row.Level ?? row.LevelCode ?? '').trim();
          if (!flat && !typ) return;
          if (!flat) return;
          const key = `${lvl}|${flat}|${typ}`;
          const p = parseRowToSchedule(row);
          if (!entries[key]) entries[key] = { level: lvl, flat, typ, schedule: {}, meta: {}, source: name };
          entries[key].schedule = mergeSchedule(entries[key].schedule, p.schedule);
          entries[key].meta = { ...entries[key].meta, ...p.meta };
        });
      });

      const matched = [], unmatched = [];
      const matchedKeys = new Set();
      Object.values(entries).forEach(e => {
        const rec = matchRecord({ LevelCode: e.level, FlatNo: e.flat, PodTypology: e.typ }, records);
        if (rec) { matched.push({ rec, entry: e }); matchedKeys.add(`${e.level}|${e.flat}|${e.typ}`); }
        else unmatched.push(e);
      });
      setParsed({ matched, unmatched });

      // On mismatch, show an error and auto-download an annotated copy of the file
      if (unmatched.length > 0) {
        setError(`${unmatched.length} row(s) could not be matched to existing units. An annotated file has been downloaded — see the "Match Status" column.`);
        downloadAnnotated(wb, matchedKeys);
      }
    } catch (e) {
      setError('Failed to parse file: ' + e.message);
    }
  };

  const downloadAnnotated = (wb, matchedKeys) => {
    const annotated = XLSX.utils.book_new();
    wb.SheetNames.forEach(name => {
      const ws = wb.Sheets[name];
      const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
      if (rows.length === 0) {
        XLSX.utils.book_append_sheet(annotated, XLSX.utils.aoa_to_sheet([[]]), name);
        return;
      }
      const annotatedRows = rows.map((row, idx) => {
        const flat = String(row['Flat Number'] ?? row['Flat No'] ?? row.FlatNo ?? '').trim();
        const typ = String(row['POD Type'] ?? row.PodTypology ?? row.PodType ?? '').trim();
        const lvl = String(row.Level ?? row.LevelCode ?? '').trim();
        const key = `${lvl}|${flat}|${typ}`;
        const status = (flat && typ && matchedKeys.has(key)) ? 'Matched' : 'No match';
        return { ...row, 'Match Status': status };
      });
      const newWs = XLSX.utils.json_to_sheet(annotatedRows);
      XLSX.utils.book_append_sheet(annotated, newWs, name);
    });
    const fname = `FactoryUpload_Mismatch_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`;
    XLSX.writeFile(annotated, fname);
  };

  const handleDispatchFile = (wb) => {
    const dispatchRows = parseDispatchRows(wb);
    if (dispatchRows.length === 0) {
      setError('No dispatch rows found. Ensure the file has PodTag and SitePodTag columns.');
      return;
    }
    // Detect unmatched site tags (not found in any record)
    const knownSiteTags = new Set(records.map(r => r.site_prod_pod_tag || r.site_tag_number).filter(Boolean));
    const matched = [];
    const unmatched = [];
    dispatchRows.forEach(r => {
      if (r.siteTag && knownSiteTags.has(r.siteTag)) {
        const rec = records.find(rec => (rec.site_prod_pod_tag || rec.site_tag_number) === r.siteTag);
        matched.push({ rec, podTag: r.podTag, siteTag: r.siteTag, dispatchFinish: r.dispatchFinish });
      } else {
        unmatched.push(r);
      }
    });
    setParsedMode('dispatch');
    setParsed({ matched, unmatched });
    if (unmatched.length > 0) {
      setError(`${unmatched.length} row(s) could not be matched to existing site tags.`);
    }
  };

  const handleSave = async () => {
    if (!parsed?.matched.length) { setError('No matched rows to save.'); return; }
    setSaving(true);
    setError('');
    try {
      const user = await base44.auth.me().catch(() => null);
      const userName = user?.full_name || user?.email || 'Unknown';

      if (parsedMode === 'dispatch') {
        const dispatchRows = parsed.matched.map(m => ({ podTag: m.podTag, siteTag: m.siteTag, dispatchFinish: m.dispatchFinish }));
        const { updates, cleared } = buildDispatchUpdates(dispatchRows, records, userName);
        const preview = parsed.matched.map(m => ({
          'Site Tag': m.rec.site_tag_number,
          'Flat': m.rec.flat_number,
          'Old PodTag': m.rec.pod_tag || '',
          'New PodTag': m.podTag || '',
          'Dispatch Finish': m.dispatchFinish || '',
        }));
        await submitForApproval({
          projectId: tower.project_id,
          projectName: projectName || '',
          towerId: tower.id || '',
          towerName: tower.name || '',
          requestType: 'factory_schedule',
          requestTypeLabel: 'Dispatch Mapping',
          category: 'factory',
          summary: `${updates.length} record(s) — ${cleared.length} PodTag(s) cleared for one-to-one mapping`,
          recordCount: updates.length,
          payload: updates,
          preview,
        });
        setSaving(false);
        setSaved(true);
        setParsed(null);
        return;
      }

      const updates = parsed.matched.map(({ rec, entry }) => ({ id: rec.id, ...buildUpdate(rec, entry, userName) }));
      const preview = parsed.matched.map(({ rec, entry }) => {
        const sch = entry.schedule || {};
        const row = {
          'Level': entry.level,
          'Flat': entry.flat,
          'Typology': entry.typ,
          'Site Tag': rec.site_tag_number,
        };
        ACTIVITIES.forEach(a => {
          const act = sch[a] || {};
          const label = ACTIVITY_LABELS[a];
          if (act.forecast_start) row[`${label} Fc Start`] = fmtDisplay(act.forecast_start);
          if (act.actual_start) row[`${label} Ac Start`] = fmtDisplay(act.actual_start);
        });
        return row;
      });
      await submitForApproval({
        projectId: tower.project_id,
        projectName: projectName || '',
        towerId: tower.id || '',
        towerName: tower.name || '',
        requestType: 'factory_schedule',
        requestTypeLabel: 'Factory Schedule',
        category: 'factory',
        summary: `${updates.length} factory record(s)`,
        recordCount: updates.length,
        payload: updates,
        preview,
      });
      setSaving(false);
      setSaved(true);
      setParsed(null);
    } catch (e) {
      setSaving(false);
      setError('Submit failed: ' + e.message);
    }
  };

  const download = async (type) => {
    let stages = null;
    if (type === 'forecast' && tower?.project_id) {
      try {
        const projectStages = await base44.entities.ProjectWorkflowStage.filter(
          { project_id: tower.project_id, is_active: true },
          'order'
        );
        if (projectStages.length > 0) {
          stages = projectStages.map(s => s.stage_key);
        }
      } catch (e) {
        // fall back to default stages
      }
    }
    generateTemplate(tower, records, type, '', stages);
  };

  const handleScheduleSave = async (rec, activity, plan, bound, value) => {
    const user = await base44.auth.me().catch(() => null);
    const userName = user?.full_name || user?.email || 'Unknown';
    const fieldKey = `${plan}_${bound}`;
    const schedule = mergeSchedule(rec.factory_schedule, { [activity]: { [fieldKey]: value || null } });
    if (!value && rec.factory_schedule?.[activity]) {
      delete schedule[activity][fieldKey];
    }
    const update = { factory_schedule: schedule };
    if (SINGLE_MAP[activity] && bound === 'start') {
      update[SINGLE_MAP[activity][plan]] = value || null;
    }
    update.audit_trail = [...(rec.audit_trail || []), { action: 'factory_schedule_edited', user: userName, timestamp: new Date().toISOString(), details: `${activity}.${fieldKey} = ${value || '(cleared)'}` }];
    await base44.entities.PodWorkflow.update(rec.id, update);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Template downloads + upload */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Factory Data Upload</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Download a template, fill it, and upload to update factory schedule, tags and priorities. Auto-matched by Level / Flat / Pod Typology.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <span className="text-xs text-muted-foreground mr-1">Download template:</span>
          <Button size="sm" variant="outline" onClick={() => download('mapping')} className="gap-1.5">
            <Download className="w-3.5 h-3.5" /> Factory Mapping
          </Button>
          <Button size="sm" variant="outline" onClick={() => download('forecast')} className="gap-1.5">
            <Download className="w-3.5 h-3.5" /> Forecast
          </Button>
          <Button size="sm" variant="outline" onClick={() => download('actual')} className="gap-1.5">
            <Download className="w-3.5 h-3.5" /> Actual
          </Button>
          <Button size="sm" variant="outline" onClick={() => download('dispatch')} className="gap-1.5">
            <Download className="w-3.5 h-3.5" /> Dispatch
          </Button>
          <div className="w-px h-6 bg-border mx-1" />
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={!uploadAllowed} className="gap-1.5">
            <Upload className="w-3.5 h-3.5" /> Upload Factory File
          </Button>
        </div>

        <div className="mt-3">
          <UploadWindowBanner config={uploadConfig} />
        </div>

        <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden"
          onChange={e => { if (e.target.files[0]) handleFile(e.target.files[0]); e.target.value = ''; }} />

        {error && (
          <div className="mt-3 flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />{error}
          </div>
        )}

        {validationWarnings.length > 0 && (
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-start gap-2 text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2.5">
              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium mb-1.5">Template Validation Warnings:</p>
                <ul className="space-y-1 list-disc list-inside">
                  {validationWarnings.map((w, i) => (
                    <li key={i} className="text-amber-700">{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {parsed && (
          <div className="mt-4 border border-border rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 bg-muted/40 border-b border-border">
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5 text-green-600 font-medium"><CheckCircle2 className="w-3.5 h-3.5" /> {parsed.matched.length} matched</span>
                <span className="text-muted-foreground">{parsed.unmatched.length} unmatched</span>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={() => setParsed(null)} className="gap-1.5 h-7">
                  <X className="w-3.5 h-3.5" /> Cancel
                </Button>
                <Button size="sm" onClick={handleSave} disabled={saving || !parsed.matched.length} className="gap-1.5 h-7">
                  <Save className="w-3.5 h-3.5" /> {saving ? 'Submitting...' : 'Submit for Approval'}
                </Button>
              </div>
            </div>
            <div className="overflow-auto max-h-80">
              <table className="w-full text-xs border-collapse min-w-max">
                <thead className="bg-muted sticky top-0 z-10">
                  <tr>
                    {parsedMode === 'dispatch' ? (
                      <>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">Site Tag</th>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">Flat</th>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">Old PodTag</th>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">New PodTag</th>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">Dispatch Finish</th>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">Match</th>
                      </>
                    ) : (
                      <>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">Level</th>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">Flat</th>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">Typology</th>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">Site Tag</th>
                        <th className="text-left px-3 py-1.5 font-medium text-muted-foreground border-b border-border">Match</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {parsedMode === 'dispatch' ? (
                    <>
                      {parsed.matched.map((m, i) => (
                        <tr key={'m' + i} className="bg-card hover:bg-muted/10">
                          <td className="px-3 py-1.5 border-b border-border font-mono text-primary">{m.siteTag}</td>
                          <td className="px-3 py-1.5 border-b border-border">{m.rec.flat_number}</td>
                          <td className="px-3 py-1.5 border-b border-border text-muted-foreground">{m.rec.pod_tag || '—'}</td>
                          <td className="px-3 py-1.5 border-b border-border font-medium text-primary">{m.podTag || '—'}</td>
                          <td className="px-3 py-1.5 border-b border-border">{m.dispatchFinish || '—'}</td>
                          <td className="px-3 py-1.5 border-b border-border text-green-600">Matched</td>
                        </tr>
                      ))}
                      {parsed.unmatched.map((e, i) => (
                        <tr key={'u' + i} className="bg-card hover:bg-muted/10">
                          <td className="px-3 py-1.5 border-b border-border font-mono text-muted-foreground">{e.siteTag || '—'}</td>
                          <td className="px-3 py-1.5 border-b border-border">—</td>
                          <td className="px-3 py-1.5 border-b border-border">—</td>
                          <td className="px-3 py-1.5 border-b border-border">{e.podTag || '—'}</td>
                          <td className="px-3 py-1.5 border-b border-border">{e.dispatchFinish || '—'}</td>
                          <td className="px-3 py-1.5 border-b border-border text-amber-600">No match</td>
                        </tr>
                      ))}
                    </>
                  ) : (
                    <>
                      {parsed.matched.map(({ rec, entry }, i) => (
                        <tr key={'m' + i} className="bg-card hover:bg-muted/10">
                          <td className="px-3 py-1.5 border-b border-border">{entry.level}</td>
                          <td className="px-3 py-1.5 border-b border-border">{entry.flat}</td>
                          <td className="px-3 py-1.5 border-b border-border">{entry.typ}</td>
                          <td className="px-3 py-1.5 border-b border-border font-mono text-primary">{rec.site_tag_number}</td>
                          <td className="px-3 py-1.5 border-b border-border text-green-600">Matched</td>
                        </tr>
                      ))}
                      {parsed.unmatched.map((e, i) => (
                        <tr key={'u' + i} className="bg-card hover:bg-muted/10">
                          <td className="px-3 py-1.5 border-b border-border">{e.level}</td>
                          <td className="px-3 py-1.5 border-b border-border">{e.flat}</td>
                          <td className="px-3 py-1.5 border-b border-border">{e.typ}</td>
                          <td className="px-3 py-1.5 border-b border-border text-muted-foreground">—</td>
                          <td className="px-3 py-1.5 border-b border-border text-amber-600">No match</td>
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Inline schedule editing for linked units */}
      <div className="border-t border-border pt-5">
        <h3 className="text-sm font-semibold text-foreground mb-1">Factory Schedule (Forecast / Actual)</h3>
        <p className="text-xs text-muted-foreground mb-3">Edit per-activity forecast & actual start dates for each linked unit.</p>
        {linked.length === 0 ? (
          <div className="border border-dashed border-border rounded-lg p-6 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
            <FileSpreadsheet className="w-4 h-4" /> No factory data yet. Upload a factory file above.
          </div>
        ) : (
          <div className="overflow-auto border border-border rounded-lg max-h-[32rem]">
            <table className="w-full text-xs border-collapse min-w-max">
              <thead className="bg-muted sticky top-0 z-10">
                <tr>
                  <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground sticky left-0 bg-muted z-30">Site Tag</th>
                  <th className="border border-border px-2 py-1.5 text-left font-medium text-muted-foreground">Flat</th>
                  {ACTIVITIES.map(a => (
                    <th key={a} colSpan={2} className="border border-border px-2 py-1.5 text-center font-medium text-muted-foreground bg-blue-50/60">{ACTIVITY_LABELS[a]}<div className="text-[10px] font-normal text-muted-foreground">Fc / Ac</div></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {linked.map(rec => (
                  <tr key={rec.id} className="bg-card hover:bg-muted/10">
                    <td className="border border-border px-2 py-1.5 font-mono text-primary sticky left-0 bg-card z-20 whitespace-nowrap">{rec.site_tag_number}</td>
                    <td className="border border-border px-2 py-1.5">{rec.flat_number}</td>
                    {ACTIVITIES.map(a => (
                      <SchedulePair key={a} rec={rec} activity={a} onSave={handleScheduleSave} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {saved && !error && <p className="text-xs text-green-600">✓ Submitted for approval. Data will reflect once a manager approves it.</p>}
    </div>
  );
}

function SchedulePair({ rec, activity, onSave }) {
  const sch = rec.factory_schedule || {};
  const f = sch[activity]?.forecast_start || '';
  const a = sch[activity]?.actual_start || '';
  return (
    <>
      <td className="border border-border px-1 py-1 bg-blue-50/20">
        <input type="date" value={f} onChange={e => onSave(rec, activity, 'forecast', 'start', e.target.value)}
          className="w-28 px-1 py-0.5 text-xs border border-border rounded bg-background" title="Forecast start" />
      </td>
      <td className="border border-border px-1 py-1 bg-amber-50/20">
        <input type="date" value={a} onChange={e => onSave(rec, activity, 'actual', 'start', e.target.value)}
          className="w-28 px-1 py-0.5 text-xs border border-border rounded bg-background" title="Actual start" />
      </td>
    </>
  );
}