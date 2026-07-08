import { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Download, Upload, RefreshCw, Edit2, Save, X } from 'lucide-react';
import * as XLSX from 'xlsx';

export default function PodInstallationKickoffConfigurator({ project }) {
  const [towers, setTowers] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [selectedTower, setSelectedTower] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetchTowers();
  }, [project?.id]);

  useEffect(() => {
    if (selectedTower) fetchConfigs();
  }, [selectedTower]);

  const fetchTowers = async () => {
    if (!project?.id) return;
    try {
      const data = await base44.entities.Tower.filter({ project_id: project.id }, 'name');
      setTowers(data);
      if (data.length > 0) setSelectedTower(data[0].id);
    } catch (e) {
      setError('Failed to load towers: ' + e.message);
    }
  };

  const fetchConfigs = async () => {
    if (!selectedTower) return;
    setLoading(true);
    setError('');
    try {
      const data = await base44.entities.PodInstallationOffset.filter(
        { project_id: project?.id, tower_id: selectedTower },
        'level'
      );
      setConfigs(data);
    } catch (e) {
      setError('Failed to load offsets: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  const currentTower = towers.find(t => t.id === selectedTower);
  const levels = useMemo(() => {
    if (!currentTower?.total_floors) return [];
    const start = currentTower.floor_number_start || 1;
    const count = currentTower.total_floors;
    const result = [];
    for (let i = 0; i < count; i++) {
      result.push(String(start + i));
    }
    return result;
  }, [currentTower]);

  const filteredConfigs = useMemo(() => {
    if (!selectedLevel) return configs;
    return configs.filter(c => c.level === selectedLevel);
  }, [configs, selectedLevel]);

  const handleEdit = (config) => {
    setEditingId(config.id);
    setEditValue(config.offset_days?.toString() || '');
    setError('');
  };

  const handleCancel = () => {
    setEditingId(null);
    setEditValue('');
  };

  const handleSave = async () => {
    if (!editingId) return;
    setSaving(true);
    try {
      const offset = Number(editValue) || 0;
      await base44.entities.PodInstallationOffset.update(editingId, { offset_days: offset });
      setConfigs(configs.map(c => 
        c.id === editingId ? { ...c, offset_days: offset } : c
      ));
      setEditingId(null);
      setEditValue('');
    } catch (e) {
      setError('Failed to save: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddMissing = async () => {
    if (!currentTower || !levels) return;
    setSaving(true);
    setError('');
    try {
      const existing = new Set(configs.map(c => c.level));
      const toCreate = levels
        .filter(l => !existing.has(l))
        .map(l => ({
          project_id: project.id,
          tower_id: selectedTower,
          level: l,
          offset_days: 0,
        }));
      
      if (toCreate.length > 0) {
        await base44.entities.PodInstallationOffset.bulkCreate(toCreate);
        await fetchConfigs();
      }
    } catch (e) {
      setError('Failed to create offsets: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = () => {
    const rows = filteredConfigs.map((c, idx) => ({
      'S.No': idx + 1,
      'Project': project?.name || '',
      'Tower': currentTower?.name || '',
      'Level': c.level,
      'POD Installation Offset (Days)': c.offset_days || '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 8 },
      { wch: 20 },
      { wch: 15 },
      { wch: 10 },
      { wch: 25 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Kickoff Offsets');
    XLSX.writeFile(wb, `PodKickoffOffsets_${currentTower?.name || 'Tower'}.xlsx`);
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setSaving(true);

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws);

      for (const row of rows) {
        const level = row['Level'];
        if (!level) continue;

        const offset = Number(row['POD Installation Offset (Days)']) || 0;
        let config = configs.find(c => c.level === level);

        if (config) {
          await base44.entities.PodInstallationOffset.update(config.id, { offset_days: offset });
        } else {
          await base44.entities.PodInstallationOffset.create({
            project_id: project.id,
            tower_id: selectedTower,
            level: level,
            offset_days: offset,
          });
        }
      }

      await fetchConfigs();
    } catch (e) {
      setError('Upload failed: ' + e.message);
    } finally {
      setSaving(false);
    }
    e.target.value = '';
  };

  if (!project?.id) return <div className="p-4 text-sm text-muted-foreground">Project not found.</div>;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">POD Installation Kickoff Day</h2>
        <p className="text-sm text-muted-foreground mt-1">Configure offset days from floor clearance to POD installation start for each level.</p>
      </div>

      {error && (
        <div className="p-3 bg-destructive/10 border border-destructive/30 rounded text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 pb-3 border-b border-border">
        <div>
          <label className="text-xs text-muted-foreground block mb-1">Project</label>
          <div className="px-3 py-2 text-sm border border-border rounded bg-muted/40">{project?.name || '—'}</div>
        </div>

        <div>
          <label className="text-xs text-muted-foreground block mb-1">Tower</label>
          <select
            value={selectedTower}
            onChange={e => {
              setSelectedTower(e.target.value);
              setSelectedLevel('');
            }}
            className="px-3 py-2 text-sm border border-border rounded bg-background"
          >
            <option value="">— All —</option>
            {towers.map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs text-muted-foreground block mb-1">Level</label>
          <select
            value={selectedLevel}
            onChange={e => setSelectedLevel(e.target.value)}
            className="px-3 py-2 text-sm border border-border rounded bg-background"
          >
            <option value="">— All —</option>
            {levels.map(l => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </div>

        <Button size="sm" variant="outline" onClick={fetchConfigs} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Reset
        </Button>
        <Button size="sm" variant="outline" onClick={handleDownload} className="gap-1.5" disabled={filteredConfigs.length === 0}>
          <Download className="w-3.5 h-3.5" /> Download
        </Button>
        <label>
          <Button size="sm" variant="outline" className="gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Upload
          </Button>
          <input type="file" accept=".xlsx,.xls" onChange={handleUpload} className="hidden" />
        </label>
      </div>

      {/* Add Missing Levels */}
      {selectedTower && configs.length > 0 && configs.length < levels.length && (
        <div className="p-3 bg-blue-50/50 border border-blue-200 rounded text-sm">
          <p className="text-blue-900 mb-2">Missing offsets for {levels.length - configs.length} level(s).</p>
          <Button size="sm" onClick={handleAddMissing} disabled={saving} className="gap-1.5">
            Create Missing Level Offsets
          </Button>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center p-8">
          <div className="w-6 h-6 border-2 border-border border-t-primary rounded-full animate-spin" />
        </div>
      ) : (
        <div className="border border-border rounded-lg overflow-auto max-h-[500px]">
          <table className="w-full text-sm border-collapse min-w-max">
            <thead className="bg-muted/40 sticky top-0 z-10">
              <tr>
                <th className="px-4 py-2 text-center font-medium text-foreground border-b border-border min-w-[60px]">S.No</th>
                <th className="px-4 py-2 text-left font-medium text-foreground border-b border-border min-w-[120px]">Project</th>
                <th className="px-4 py-2 text-left font-medium text-foreground border-b border-border min-w-[100px]">Tower</th>
                <th className="px-4 py-2 text-left font-medium text-foreground border-b border-border min-w-[80px]">Level</th>
                <th className="px-4 py-2 text-center font-medium text-foreground border-b border-border min-w-[180px]">POD Installation Offset (Days)</th>
                <th className="px-4 py-2 text-center font-medium text-foreground border-b border-border min-w-[100px]">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredConfigs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    {selectedTower ? 'No offsets configured for this tower.' : 'Select a tower.'}
                  </td>
                </tr>
              ) : (
                filteredConfigs.map((config, idx) => (
                  <tr key={config.id} className={idx % 2 === 0 ? 'bg-card' : 'bg-muted/5'}>
                    <td className="px-4 py-2 border-b border-border text-center text-muted-foreground">{idx + 1}</td>
                    <td className="px-4 py-2 border-b border-border">{project?.name || '—'}</td>
                    <td className="px-4 py-2 border-b border-border">{currentTower?.name || '—'}</td>
                    <td className="px-4 py-2 border-b border-border font-medium">{config.level}</td>
                    <td className="px-4 py-2 border-b border-border text-center">
                      {editingId === config.id ? (
                        <input
                          type="number"
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}
                          className="w-20 px-2 py-1 text-sm border border-border rounded bg-background text-center"
                          min="0"
                          autoFocus
                        />
                      ) : (
                        config.offset_days ?? '—'
                      )}
                    </td>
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
      )}
    </div>
  );
}