import { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Download, Upload, RefreshCw, Edit2, Save, X, Check } from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';

export default function StageDurationConfigurator({ project, towers = [] }) {
  const [activeStages, setActiveStages] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editValues, setEditValues] = useState({});
  const [selectedType, setSelectedType] = useState('');
  const [searchType, setSearchType] = useState('');
  const [selectedStage, setSelectedStage] = useState('');
  const [searchStage, setSearchStage] = useState('');
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');
  const [previewRows, setPreviewRows] = useState([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [applying, setApplying] = useState(false);

  const effectiveStages = useMemo(
    () => activeStages.slice().sort((a, b) => (a.order || 0) - (b.order || 0)),
    [activeStages]
  );

  useEffect(() => {
    fetchConfigs();
  }, [project?.id]);

  const fetchConfigs = async () => {
    if (!project?.id) return;
    setLoading(true);
    try {
      const [data, stagesData] = await Promise.all([
        base44.entities.StageDurationConfig.filter({ project_id: project.id }, '-created_date'),
        base44.entities.ProjectWorkflowStage.filter({ project_id: project.id }, 'order'),
      ]);
      setConfigs(data);
      setActiveStages(stagesData.filter(s => s.is_active !== false));
    } catch (e) {
      setError('Failed to load configurations: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  const podTypes = useMemo(() => {
    const projectTypes = project?.pod_types || [];
    const configTypes = [...new Set(configs.map(c => c.pod_typology).filter(Boolean))];
    const uploadedTypes = [...new Set(
      towers.flatMap(t => (t.unit_schedule || []).map(u => u['POD Type']).filter(Boolean))
    )];
    return [...new Set([...projectTypes, ...configTypes, ...uploadedTypes])].sort();
  }, [project?.pod_types, configs, towers]);

  const filteredConfigs = useMemo(() => {
    // When Search has been clicked, generate rows for all POD types with all stages at 0
    if (searched) {
      const types = searchType ? [searchType] : podTypes;
      return types.map(typology => {
        const existing = configs.find(c => c.pod_typology === typology);
        if (existing) {
          // Fill any missing stages with 0
          const filled = { ...existing.stage_durations };
          effectiveStages.forEach(s => {
            if (filled[s.stage_key] == null) filled[s.stage_key] = 0;
          });
          return { ...existing, stage_durations: filled };
        }
        // New row with all stages at 0
        const zeroDurations = {};
        effectiveStages.forEach(s => { zeroDurations[s.stage_key] = 0; });
        return {
          id: `_temp_${typology}`,
          pod_typology: typology,
          stage_durations: zeroDurations,
        };
      });
    }

    const baseConfigs = searchType ? configs.filter(c => c.pod_typology === searchType) : configs;
    
    // If a POD type is selected but has no config yet, show empty row
    if (searchType && baseConfigs.length === 0) {
      return [{
        id: `_temp_${searchType}`,
        pod_typology: searchType,
        stage_durations: {},
      }];
    }
    return baseConfigs;
  }, [configs, searchType, searched, podTypes, effectiveStages]);

  const visibleStages = useMemo(
    () => searchStage ? effectiveStages.filter(s => s.stage_key === searchStage) : effectiveStages,
    [effectiveStages, searchStage]
  );

  const handleSearch = () => {
    setSearchType(selectedType);
    setSearchStage(selectedStage);
    setSearched(true);
  };

  const handleReset = () => {
    setSelectedType('');
    setSearchType('');
    setSelectedStage('');
    setSearchStage('');
    setSearched(false);
  };

  const handleEdit = (config) => {
    setEditingId(config.id);
    setEditValues({ ...config.stage_durations || {} });
    setError('');
    
    // Store typology for new configs
    if (!config.id || config.id.startsWith('_temp_')) {
      setEditValues({ _typology: config.pod_typology, ...config.stage_durations || {} });
    }
  };

  const handleCancel = () => {
    setEditingId(null);
    setEditValues({});
  };

  const triggerStageDateRecalculation = async () => {
    try {
      await base44.functions.invoke('recalculateStageDates', { project_id: project.id });
    } catch (e) {
      console.error('Stage date recalculation failed:', e);
    }
  };

  const handleSave = async () => {
    if (!editingId) return;
    setSaving(true);
    try {
      const stageDurations = { ...editValues };
      const typology = stageDurations._typology;
      delete stageDurations._typology;

      const config = configs.find(c => c.id === editingId);
      
      if (config) {
        await base44.entities.StageDurationConfig.update(editingId, {
          stage_durations: stageDurations,
        });
        setConfigs(configs.map(c => 
          c.id === editingId ? { ...c, stage_durations: stageDurations } : c
        ));
      } else {
        // Create new config for POD type
        const newConfig = await base44.entities.StageDurationConfig.create({
          project_id: project.id,
          pod_typology: typology,
          stage_durations: stageDurations,
        });
        setConfigs([...configs, newConfig]);
      }

      // Recalculate factory stage planned dates across all PodWorkflow records
      await triggerStageDateRecalculation();
      
      setEditingId(null);
      setEditValues({});
    } catch (e) {
      setError('Failed to save: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = () => {
    if (effectiveStages.length === 0) {
      setError('No active workflow stages configured. Go to the Workflow Stages tab to add stages before setting durations.');
      return;
    }
    // Build headers matching the table exactly: S.No, POD Type, [stage names...], Action
    const headers = ['S.No', 'POD Type', ...effectiveStages.map(s => s.stage_name), 'Action'];
    const data = podTypes.map((typology, idx) => {
      const config = configs.find(c => c.pod_typology === typology);
      const row = [idx + 1, typology];
      effectiveStages.forEach(s => {
        row.push(config?.stage_durations?.[s.stage_key] || '');
      });
      row.push(''); // Action column (blank in template)
      return row;
    });

    const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Durations');
    XLSX.writeFile(wb, `StageDurations_${project?.name || 'Project'}.xlsx`);
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws);

      const parsed = [];
      for (const row of rows) {
        const typology = row['POD Type'] || row['POD_TYPE'] || row['Pod Typology'] || '';
        if (!typology) continue;

        const stageDurations = {};
        effectiveStages.forEach(s => {
          const val = row[s.stage_name];
          if (val !== undefined && val !== '') {
            stageDurations[s.stage_key] = Number(val) || 0;
          }
        });

        parsed.push({ typology: String(typology).trim(), stageDurations });
      }

      if (parsed.length === 0) {
        setError('No valid rows found. Ensure the file has a POD_TYPE column and stage columns matching the downloaded template.');
      } else {
        setPreviewRows(parsed);
        setPreviewOpen(true);
      }
    } catch (e) {
      setError('Upload failed: ' + e.message);
    }
    e.target.value = '';
  };

  const handleConfirmUpload = async () => {
    setApplying(true);
    setError('');
    try {
      for (const row of previewRows) {
        let config = configs.find(c => c.pod_typology === row.typology);
        if (config) {
          await base44.entities.StageDurationConfig.update(config.id, { stage_durations: row.stageDurations });
        } else {
          await base44.entities.StageDurationConfig.create({
            project_id: project.id,
            pod_typology: row.typology,
            stage_durations: row.stageDurations,
          });
        }
      }
      await fetchConfigs();
      // Recalculate factory stage planned dates across all PodWorkflow records
      await triggerStageDateRecalculation();
      setPreviewOpen(false);
      setPreviewRows([]);
    } catch (e) {
      setError('Failed to apply: ' + e.message);
    } finally {
      setApplying(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center p-8"><div className="w-6 h-6 border-2 border-border border-t-primary rounded-full animate-spin" /></div>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Configure Production Stages & Stage Duration</h2>
        <p className="text-sm text-muted-foreground mt-1">Set production duration (in days) for each POD type by stage.</p>
      </div>

      {effectiveStages.length === 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded text-sm text-amber-800">
          No active workflow stages configured. Go to the Workflow Stages tab to add stages before setting durations.
        </div>
      )}

      {error && (
        <div className="p-3 bg-destructive/10 border border-destructive/30 rounded text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 pb-3 border-b border-border">
        <div>
          <label className="text-xs text-muted-foreground block mb-1">Pod Typology</label>
          <select
            value={selectedType}
            onChange={e => setSelectedType(e.target.value)}
            className="px-3 py-2 text-sm border border-border rounded bg-background"
          >
            <option value="">All</option>
            {podTypes.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-muted-foreground block mb-1">Stage</label>
          <select
            value={selectedStage}
            onChange={e => setSelectedStage(e.target.value)}
            className="px-3 py-2 text-sm border border-border rounded bg-background"
          >
            <option value="">All</option>
            {effectiveStages.map(s => (
              <option key={s.stage_key} value={s.stage_key}>{s.stage_name}</option>
            ))}
          </select>
        </div>
        <Button size="sm" onClick={handleSearch} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Search
        </Button>
        <Button size="sm" variant="secondary" onClick={handleReset} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Reset
        </Button>
        <Button size="sm" variant="outline" onClick={handleDownload} className="gap-1.5 border-primary text-primary">
          <Download className="w-3.5 h-3.5" /> Download
        </Button>
        <label className="cursor-pointer">
          <Button size="sm" variant="outline" asChild className="gap-1.5 border-green-600 text-green-600 hover:bg-green-50">
            <span><Upload className="w-3.5 h-3.5" /> Upload</span>
          </Button>
          <input type="file" accept=".xlsx,.xls" onChange={handleUpload} className="hidden" />
        </label>
      </div>

      {/* Table */}
      <div className="border border-border rounded-lg overflow-auto max-h-[500px]">
        <table className="w-full text-sm border-collapse min-w-max">
          <thead className="bg-muted sticky top-0 z-10">
            <tr>
              <th className="px-4 py-2 text-center font-medium text-foreground border-b border-border min-w-[60px]">S.No</th>
              <th className="px-4 py-2 text-left font-medium text-foreground border-b border-border min-w-[120px]">POD Type</th>
              {visibleStages.map(s => (
                <th key={s.stage_key} className="px-4 py-2 text-center font-medium text-foreground border-b border-border min-w-[100px]">
                  {s.stage_name}
                </th>
              ))}
              <th className="px-4 py-2 text-center font-medium text-foreground border-b border-border min-w-[80px]">Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredConfigs.length === 0 ? (
              <tr>
                <td colSpan={visibleStages.length + 3} className="px-4 py-8 text-center text-muted-foreground">
                  No configurations yet.
                </td>
              </tr>
            ) : (
              filteredConfigs.map((config, idx) => (
                <tr key={config.id} className={idx % 2 === 0 ? 'bg-card' : 'bg-muted/5'}>
                  <td className="px-4 py-2 border-b border-border text-center text-muted-foreground">{idx + 1}</td>
                  <td className="px-4 py-2 border-b border-border font-medium">{config.pod_typology}</td>
                  {visibleStages.map(s => (
                    <td key={s.stage_key} className="px-4 py-2 border-b border-border text-center">
                      {editingId === config.id ? (
                        <input
                          type="number"
                          value={editValues[s.stage_key] || ''}
                          onChange={e => setEditValues(prev => ({ ...prev, [s.stage_key]: Number(e.target.value) || '' }))}
                          className="w-16 px-2 py-1 text-xs border border-border rounded bg-background text-center"
                          min="0"
                        />
                      ) : (
                        config.stage_durations?.[s.stage_key] ?? '—'
                      )}
                    </td>
                  ))}
                  <td className="px-4 py-2 border-b border-border text-center">
                    {editingId === config.id ? (
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={handleSave}
                          disabled={saving}
                          className="h-7 w-7 p-0"
                          title="Save"
                        >
                          <Save className="w-3.5 h-3.5 text-green-600" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={handleCancel}
                          className="h-7 w-7 p-0"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5 text-destructive" />
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEdit(config)}
                        className="h-7 gap-1"
                      >
                        <Edit2 className="w-3 h-3" /> Edit
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Upload Preview Dialog */}
      <Dialog open={previewOpen} onOpenChange={(open) => { if (!applying) { setPreviewOpen(open); if (!open) setPreviewRows([]); } }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Preview Upload Data</DialogTitle>
            <DialogDescription>
              Review the parsed stage durations below. Click Apply to save to the database.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[400px] overflow-auto border border-border rounded-lg">
            <table className="w-full text-sm border-collapse min-w-max">
              <thead className="bg-muted sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-foreground border-b border-border">S.No</th>
                  <th className="px-3 py-2 text-left font-medium text-foreground border-b border-border">POD Type</th>
                  {effectiveStages.map(s => (
                    <th key={s.stage_key} className="px-3 py-2 text-center font-medium text-foreground border-b border-border">
                      {s.stage_name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, idx) => (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-card' : 'bg-muted/5'}>
                    <td className="px-3 py-2 border-b border-border text-muted-foreground">{idx + 1}</td>
                    <td className="px-3 py-2 border-b border-border font-medium">{row.typology}</td>
                    {effectiveStages.map(s => (
                      <td key={s.stage_key} className="px-3 py-2 border-b border-border text-center">
                        {row.stageDurations[s.stage_key] ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" size="sm" disabled={applying}>Cancel</Button>
            </DialogClose>
            <Button size="sm" onClick={handleConfirmUpload} disabled={applying} className="gap-1.5">
              {applying ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              {applying ? 'Applying...' : 'Apply'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}