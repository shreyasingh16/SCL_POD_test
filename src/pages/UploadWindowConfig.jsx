import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Lock, ChevronUp, ChevronDown, ChevronsUpDown, ChevronsDownUp, ArrowLeft, Save } from 'lucide-react';
import Breadcrumb from '@/components/Breadcrumb';

const CATEGORIES = [
  {
    name: 'Site',
    items: ['Slab Casting', 'Installation'],
  },
  {
    name: 'Factory',
    items: ['Factory Upload'],
  },
];

export default function UploadWindowConfig() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [configs, setConfigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState({});
  const [drafts, setDrafts] = useState({});
  const [savingKey, setSavingKey] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    load();
  }, [projectId]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [projList, configList] = await Promise.all([
        base44.entities.Project.filter({ id: projectId }),
        base44.entities.UploadWindowConfig.filter({ project_id: projectId }),
      ]);
      setProject(projList[0] || null);
      setConfigs(configList);

      // Initialize drafts from saved configs
      const draftMap = {};
      configList.forEach(c => {
        const key = `${c.category}__${c.sub_item}`;
        draftMap[key] = {
          from_day: c.from_day != null ? String(c.from_day) : '',
          to_day: c.to_day != null ? String(c.to_day) : '',
          id: c.id,
        };
      });
      setDrafts(draftMap);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const getConfig = (category, subItem) => {
    return configs.find(c => c.category === category && c.sub_item === subItem);
  };

  const getDraft = (category, subItem) => {
    const key = `${category}__${subItem}`;
    return drafts[key] || { from_day: '', to_day: '' };
  };

  const updateDraft = (category, subItem, field, value) => {
    const key = `${category}__${subItem}`;
    setDrafts(prev => ({
      ...prev,
      [key]: { ...prev[key], [field]: value },
    }));
  };

  const isConfigured = (category, subItem) => {
    const d = getDraft(category, subItem);
    return d.from_day !== '' && d.to_day !== '';
  };

  const saveRow = async (category, subItem) => {
    const key = `${category}__${subItem}`;
    setSavingKey(key);
    setError('');
    try {
      const draft = getDraft(category, subItem);
      const existing = getConfig(category, subItem);
      const payload = {
        project_id: projectId,
        category,
        sub_item: subItem,
        from_day: draft.from_day !== '' ? Number(draft.from_day) : undefined,
        to_day: draft.to_day !== '' ? Number(draft.to_day) : undefined,
      };
      if (existing) {
        const updated = await base44.entities.UploadWindowConfig.update(existing.id, payload);
        setConfigs(prev => prev.map(c => c.id === existing.id ? updated : c));
      } else {
        const created = await base44.entities.UploadWindowConfig.create(payload);
        setConfigs(prev => [...prev, created]);
      }
    } catch (e) {
      setError('Failed to save: ' + e.message);
    } finally {
      setSavingKey(null);
    }
  };

  const expandAll = () => setCollapsed({});
  const collapseAll = () => {
    const all = {};
    CATEGORIES.forEach(c => { all[c.name] = true; });
    setCollapsed(all);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <Breadcrumb items={[
        { label: 'Projects', href: '/projects' },
        { label: project?.name || 'Project', href: `/projects/${projectId}` },
        { label: 'Upload Window Config' },
      ]} />

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
            <Lock className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-foreground font-heading">Monthly Upload Window Configuration</h1>
            <p className="text-xs text-muted-foreground">Restrict data uploads to specific day ranges per month</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={expandAll} className="gap-1.5">
            <ChevronsUpDown className="w-3.5 h-3.5" /> Expand All
          </Button>
          <Button size="sm" variant="outline" onClick={collapseAll} className="gap-1.5">
            <ChevronsDownUp className="w-3.5 h-3.5" /> Collapse All
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-md text-sm text-destructive mb-4">
          {error}
        </div>
      )}

      {/* Category Sections */}
      <div className="space-y-4">
        {CATEGORIES.map(cat => {
          const isCollapsed = collapsed[cat.name];
          return (
            <div key={cat.name} className="bg-card border border-border rounded-lg overflow-hidden">
              {/* Section Header */}
              <button
                onClick={() => setCollapsed(prev => ({ ...prev, [cat.name]: !prev[cat.name] }))}
                className="flex items-center justify-between w-full px-5 py-3 bg-[#1f2233] text-white"
              >
                <span className="text-sm font-semibold">{cat.name}</span>
                {isCollapsed
                  ? <ChevronDown className="w-4 h-4" />
                  : <ChevronUp className="w-4 h-4" />}
              </button>

              {/* Rows */}
              {!isCollapsed && (
                <div className="divide-y divide-border">
                  {cat.items.map(subItem => {
                    const key = `${cat.name}__${subItem}`;
                    const draft = getDraft(cat.name, subItem);
                    const configured = isConfigured(cat.name, subItem);
                    return (
                      <div key={key} className="flex items-center gap-4 px-5 py-3 flex-wrap">
                        {/* Label */}
                        <span className="text-sm font-medium text-foreground flex-1 min-w-[140px]">{subItem}</span>

                        {/* From Day */}
                        <div className="flex items-center gap-1.5">
                          <label className="text-xs text-muted-foreground whitespace-nowrap">From Day</label>
                          <Input
                            type="number"
                            min="1"
                            max="31"
                            placeholder="—"
                            value={draft.from_day}
                            onChange={e => updateDraft(cat.name, subItem, 'from_day', e.target.value)}
                            className="w-16 h-8 text-sm text-center"
                          />
                        </div>

                        {/* To Day */}
                        <div className="flex items-center gap-1.5">
                          <label className="text-xs text-muted-foreground whitespace-nowrap">To Day</label>
                          <Input
                            type="number"
                            min="1"
                            max="31"
                            placeholder="—"
                            value={draft.to_day}
                            onChange={e => updateDraft(cat.name, subItem, 'to_day', e.target.value)}
                            className="w-16 h-8 text-sm text-center"
                          />
                        </div>

                        {/* Status Badge */}
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold text-white ${
                            configured ? 'bg-[#28a745]' : 'bg-[#6c757d]'
                          }`}
                        >
                          {configured ? 'Open' : 'Not Configured'}
                        </span>

                        {/* Save Button */}
                        <Button
                          size="sm"
                          onClick={() => saveRow(cat.name, subItem)}
                          disabled={savingKey === key}
                          className="bg-[#343a40] hover:bg-[#495057] text-white gap-1.5"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingKey === key ? 'Saving...' : 'Save'}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Back link */}
      <div className="mt-6">
        <Link to={`/projects/${projectId}`}>
          <Button size="sm" variant="ghost" className="gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Project
          </Button>
        </Link>
      </div>
    </div>
  );
}