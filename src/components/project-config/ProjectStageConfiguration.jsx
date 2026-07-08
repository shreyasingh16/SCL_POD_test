import { useState, useEffect } from 'react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Plus, Save, Trash2, GripVertical } from 'lucide-react';

const DEFAULT_STAGES = [
  { stage_key: 'podcast', stage_name: 'Casting', description: 'POD casting process', order: 1 },
  { stage_key: 'floortile', stage_name: 'Floor Tile', description: 'Floor tiling work', order: 2 },
  { stage_key: 'walltile', stage_name: 'Wall Tile', description: 'Wall tiling work', order: 3 },
  { stage_key: 'finalfn', stage_name: 'Final Finish', description: 'Final finishing touches', order: 4 },
  { stage_key: 'dispatch', stage_name: 'Dispatch', description: 'POD dispatch from factory', order: 5 },
];

const INPUT = "w-full px-3 py-2 text-sm border border-border rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring";
const LABEL = "text-xs text-muted-foreground mb-1 block";

export default function ProjectStageConfiguration({ project }) {
  const [stages, setStages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [newStage, setNewStage] = useState({ stage_key: '', stage_name: '', description: '', order: 6 });
  const [error, setError] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const existing = await base44.entities.ProjectWorkflowStage.filter(
          { project_id: project.id },
          'order'
        );
        if (existing.length === 0) {
          setStages(
            DEFAULT_STAGES.map(s => ({ ...s, project_id: project.id, is_active: true }))
          );
        } else {
          setStages(existing);
        }
      } catch (e) {
        setError(e.message || String(e));
        setStages(DEFAULT_STAGES.map(s => ({ ...s, project_id: project.id, is_active: true })));
      }
      setLoading(false);
    }
    load();
  }, [project.id]);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      const existing = await base44.entities.ProjectWorkflowStage.filter({ project_id: project.id });
      const existingIds = new Set(existing.map(s => s.id));
      const incomingIds = new Set(stages.filter(s => s.id).map(s => s.id));

      // Delete removed stages
      for (const stage of existing) {
        if (!incomingIds.has(stage.id)) {
          await base44.entities.ProjectWorkflowStage.delete(stage.id);
        }
      }

      // Upsert stages
      for (const stage of stages) {
        if (stage.id && existingIds.has(stage.id)) {
          await base44.entities.ProjectWorkflowStage.update(stage.id, {
            stage_name: stage.stage_name,
            description: stage.description,
            order: stage.order,
            is_active: stage.is_active,
          });
        } else if (!stage.id) {
          await base44.entities.ProjectWorkflowStage.create({
            project_id: project.id,
            stage_key: stage.stage_key,
            stage_name: stage.stage_name,
            description: stage.description,
            order: stage.order,
            is_active: true,
          });
        }
      }

      setSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setSaving(false);
      alert('Error saving stages: ' + e.message);
    }
  };

  const addStage = () => {
    if (!newStage.stage_key || !newStage.stage_name) {
      alert('Stage key and name are required');
      return;
    }
    setStages([...stages, { ...newStage, order: Math.max(...stages.map(s => s.order), 0) + 1 }]);
    setNewStage({ stage_key: '', stage_name: '', description: '', order: 6 });
  };

  const removeStage = (idx) => {
    setStages(stages.filter((_, i) => i !== idx));
  };

  const onDragEnd = (result) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    const reordered = [...stages];
    const [moved] = reordered.splice(result.source.index, 1);
    reordered.splice(result.destination.index, 0, moved);
    setStages(reordered.map((s, i) => ({ ...s, order: i + 1 })));
  };

  if (loading) return <div className="text-center py-8 text-muted-foreground">Loading...</div>;

  return (
    <div className="p-6 max-w-3xl space-y-6">
      {error && (
        <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2">
          Could not load saved stages — showing defaults. ({error})
        </div>
      )}
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-1">Workflow Stages</h3>
        <p className="text-xs text-muted-foreground">
          Define the workflow stages applicable to PODs in this project. These stages will be used to track factory and installation progress.
        </p>
      </div>

      {/* Existing stages */}
      {stages.length > 0 && (
        <div className="border border-border rounded-lg overflow-hidden">
          <div className="bg-muted/40 px-4 py-3 border-b border-border">
            <p className="text-xs font-medium text-muted-foreground">Configured Stages — drag to reorder</p>
          </div>
          <DragDropContext onDragEnd={onDragEnd}>
            <Droppable droppableId="stages">
              {(provided) => (
                <div ref={provided.innerRef} {...provided.droppableProps} className="divide-y divide-border">
                  {stages.map((stage, idx) => (
                    <Draggable key={stage.stage_key} draggableId={stage.stage_key} index={idx}>
                      {(p) => (
                        <div
                          ref={p.innerRef}
                          {...p.draggableProps}
                          className="flex items-center gap-4 p-4 hover:bg-muted/20 transition-colors bg-card"
                        >
                          <span {...p.dragHandleProps} className="cursor-grab active:cursor-grabbing flex-shrink-0">
                            <GripVertical className="w-4 h-4 text-muted-foreground" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono text-muted-foreground">{idx + 1}.</span>
                              <p className="text-sm font-medium text-foreground">{stage.stage_name}</p>
                              <code className="text-xs bg-muted px-1.5 py-0.5 rounded text-muted-foreground">{stage.stage_key}</code>
                            </div>
                            {stage.description && <p className="text-xs text-muted-foreground mt-0.5">{stage.description}</p>}
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={stage.is_active !== false}
                                onChange={e => {
                                  const updated = [...stages];
                                  updated[idx].is_active = e.target.checked;
                                  setStages(updated);
                                }}
                                className="w-4 h-4"
                              />
                              <span className="text-xs text-muted-foreground">Active</span>
                            </label>
                            {stages.length > 1 && (
                              <button
                                onClick={() => removeStage(idx)}
                                className="p-1 text-destructive hover:bg-destructive/10 rounded transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        </div>
      )}

      {/* Add new stage */}
      <div className="border border-dashed border-border rounded-lg p-4 space-y-3">
        <p className="text-xs font-medium text-muted-foreground">Add Custom Stage</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL}>Stage Key (unique identifier)</label>
            <input
              type="text"
              value={newStage.stage_key}
              onChange={e => setNewStage({ ...newStage, stage_key: e.target.value.toLowerCase().replace(/\s+/g, '_') })}
              placeholder="e.g. custom_stage"
              className={INPUT}
            />
          </div>
          <div>
            <label className={LABEL}>Stage Name (display label)</label>
            <input
              type="text"
              value={newStage.stage_name}
              onChange={e => setNewStage({ ...newStage, stage_name: e.target.value })}
              placeholder="e.g. Custom Stage"
              className={INPUT}
            />
          </div>
        </div>
        <div>
          <label className={LABEL}>Description (optional)</label>
          <input
            type="text"
            value={newStage.description}
            onChange={e => setNewStage({ ...newStage, description: e.target.value })}
            placeholder="What does this stage involve?"
            className={INPUT}
          />
        </div>
        <Button size="sm" onClick={addStage} className="gap-2">
          <Plus className="w-4 h-4" /> Add Stage
        </Button>
      </div>

      {/* Save button */}
      <div className="flex items-center gap-3">
        <Button onClick={handleSave} disabled={saving} className="gap-2">
          <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Stages'}
        </Button>
        {saved && <p className="text-xs text-green-600">Stages saved successfully.</p>}
      </div>
    </div>
  );
}