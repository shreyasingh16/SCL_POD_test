import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Plus, ChevronDown, ChevronRight, Trash2, Check, X, Pencil, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogClose,
} from '@/components/ui/dialog';
import { floorLabel as makeFloorLabel } from '@/lib/floorLabel';

const POUR_STATUSES = ['not_started', 'in_progress', 'completed', 'on_hold'];

function PourSlot({ pourNum, saved, floorNumber, projectId, towerId, onCreated, onDeleted, onStatusChange, onRemoveSlot, onPourRename }) {
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ pour_name: `Pour ${pourNum}` });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [renaming, setRenaming] = useState(false);

  const handleCreate = async () => {
    setSaving(true);
    const created = await base44.entities.Pour.create({
      project_id: projectId,
      tower_id: towerId,
      floor_number: floorNumber,
      pour_number: pourNum,
      pour_name: form.pour_name,
      status: 'not_started',
    });
    setSaving(false);
    setCreating(false);
    onCreated(created);
  };

  const handleDelete = async () => {
    setDeleting(true);
    await base44.entities.Pour.delete(saved.id);
    setDeleting(false);
    onDeleted(saved.id);
  };

  const handleRename = async () => {
    const name = editName.trim();
    if (!name || name === saved.pour_name) { setEditing(false); return; }
    setRenaming(true);
    await base44.entities.Pour.update(saved.id, { pour_name: name });
    setRenaming(false);
    setEditing(false);
    if (onPourRename) onPourRename({ ...saved, pour_name: name });
  };

  if (saved) {
    return (
      <div className="flex items-center justify-between bg-card border border-border rounded-md px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center">
            <span className="text-xs font-bold text-primary">{pourNum}</span>
          </div>
          <div className="min-w-0">
            {editing ? (
              <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                <input
                  autoFocus
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') setEditing(false); }}
                  className="text-sm font-medium px-2 py-0.5 border border-primary/50 rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring w-32"
                />
                <button onClick={handleRename} disabled={renaming} className="p-0.5 text-primary hover:text-primary/80">
                  {renaming ? <div className="w-3.5 h-3.5 border border-primary border-t-transparent rounded-full animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                </button>
                <button onClick={() => setEditing(false)} className="p-0.5 text-muted-foreground hover:text-foreground">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <p className="text-sm font-medium text-foreground truncate">{saved.pour_name}</p>
                <button
                  onClick={() => { setEditName(saved.pour_name); setEditing(true); }}
                  className="p-0.5 text-muted-foreground/50 hover:text-primary transition-colors"
                  title="Rename pour"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
            )}
            <p className="text-xs text-muted-foreground">Pour #{pourNum}</p>
          </div>
        </div>
        <button
          onClick={handleDelete}
          disabled={deleting}
          className="p-1 text-muted-foreground hover:text-destructive transition-colors"
          title="Delete pour"
        >
          {deleting ? <div className="w-3.5 h-3.5 border border-muted-foreground border-t-transparent rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    );
  }

  if (creating) {
    return (
      <div className="bg-card border border-primary/40 rounded-md px-4 py-3 space-y-2">
        <p className="text-xs font-semibold text-muted-foreground">Pour {pourNum}</p>
        <div>
          <label className="text-xs text-muted-foreground mb-1 block">Pour Name *</label>
          <div className="flex items-center border border-border rounded bg-background focus-within:ring-1 focus-within:ring-ring overflow-hidden">
            <span className="px-3 py-1.5 text-sm text-muted-foreground bg-muted border-r border-border whitespace-nowrap">Pour</span>
            <input
              className="flex-1 px-3 py-1.5 text-sm bg-transparent focus:outline-none"
              autoFocus
              value={form.pour_name.startsWith('Pour ') ? form.pour_name.slice(5) : form.pour_name}
              onChange={e => setForm(f => ({ ...f, pour_name: 'Pour ' + e.target.value }))}
            />
          </div>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={handleCreate} disabled={saving || !form.pour_name} className="gap-1.5">
            <Check className="w-3.5 h-3.5" />{saving ? 'Saving...' : 'Save'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setCreating(false)} className="gap-1.5">
            <X className="w-3.5 h-3.5" />Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex items-center gap-3 bg-card border border-dashed border-border rounded-md px-4 py-2.5 hover:border-primary/50 hover:bg-primary/5 transition-colors group text-left">
      <button onClick={() => setCreating(true)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
        <div className="flex-shrink-0 w-6 h-6 rounded-full bg-muted flex items-center justify-center group-hover:bg-primary/10">
          <span className="text-xs font-bold text-muted-foreground group-hover:text-primary">{pourNum}</span>
        </div>
        <div>
          <p className="text-sm font-medium text-muted-foreground group-hover:text-primary">Pour {pourNum}</p>
        </div>
        <Pencil className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary" />
      </button>
      {onRemoveSlot && (
        <button
          onClick={(e) => { e.stopPropagation(); onRemoveSlot(pourNum); }}
          className="p-1 text-muted-foreground hover:text-destructive transition-colors"
          title="Remove slot"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export default function FloorPours({ projectId, towerId, initialPours = [], poursPerFloor = 0, totalFloors = 0, tower = {}, onTowerUpdate, onPourChange }) {
  const [pours, setPours] = useState(initialPours);
  const [expanded, setExpanded] = useState({});
  const [extraSlots, setExtraSlots] = useState({}); // { [floor]: Set<pourNum> }
  const [removedSlots, setRemovedSlots] = useState({}); // { [floor]: Set<pourNum> }
  const [editingFloor, setEditingFloor] = useState(null);
  const [floorNameDraft, setFloorNameDraft] = useState('');
  const [savingFloorName, setSavingFloorName] = useState(false);
  const [appliedCounts, setAppliedCounts] = useState(() => {
    const counts = {};
    const saved = tower?.floor_pour_counts || {};
    Object.entries(saved).forEach(([k, v]) => { counts[Number(k)] = v; });
    return counts;
  }); // { [floor]: committedPourCount }
  const [applyFloor, setApplyFloor] = useState(null); // floor number pending confirmation
  const [applying, setApplying] = useState(false);

  const floorStart = tower?.floor_number_start ?? 1;
  const floorPrefix = tower?.floor_naming_prefix || 'Floor';

  const floorLabel = (floor) => makeFloorLabel(floor, tower);

  const saveFloorName = async (floor) => {
    const name = floorNameDraft.trim();
    if (!name) { setEditingFloor(null); return; }
    setSavingFloorName(true);
    const updatedNames = { ...(tower?.floor_names || {}), [String(floor)]: name };
    await base44.entities.Tower.update(towerId, { floor_names: updatedNames });
    setSavingFloorName(false);
    setEditingFloor(null);
    if (onTowerUpdate) onTowerUpdate({ ...tower, floor_names: updatedNames });
  };

  const byFloor = {};
  pours.forEach(p => {
    const f = p.floor_number;
    if (!byFloor[f]) byFloor[f] = [];
    byFloor[f].push(p);
  });
  Object.keys(byFloor).forEach(f => {
    byFloor[f].sort((a, b) => (a.pour_number || 0) - (b.pour_number || 0));
  });

  const floorNumbers = totalFloors > 0
    ? Array.from({ length: totalFloors }, (_, i) => floorStart + i)
    : [...new Set(Object.keys(byFloor).map(Number))].sort((a, b) => a - b);

  const toggleFloor = (f) => setExpanded(e => ({ ...e, [f]: !e[f] }));

  const resequenceFloor = async (floor, poursList) => {
    const floorPours = poursList
      .filter(p => p.floor_number === floor)
      .sort((a, b) => (a.pour_number || 0) - (b.pour_number || 0));
    const updates = [];
    floorPours.forEach((p, idx) => {
      const newNum = idx + 1;
      if (p.pour_number !== newNum) {
        const newName = `Pour ${newNum}`;
        updates.push(
          base44.entities.Pour.update(p.id, { pour_number: newNum, pour_name: newName })
            .then(() => ({ id: p.id, pour_number: newNum, pour_name: newName }))
        );
      }
    });
    const results = await Promise.all(updates);
    if (results.length > 0) {
      setPours(prev => prev.map(p => {
        const upd = results.find(r => r.id === p.id);
        return upd ? { ...p, ...upd } : p;
      }));
      if (onPourChange) results.forEach(r => onPourChange(r));
    }
    setExtraSlots(prev => { const n = { ...prev }; delete n[floor]; return n; });
    setRemovedSlots(prev => { const n = { ...prev }; delete n[floor]; return n; });
  };

  const handleCreated = async (created) => {
    const updated = [...pours, created];
    setPours(updated);
    if (onPourChange) onPourChange(created);
    await resequenceFloor(created.floor_number, updated);
  };

  const handleDeleted = async (deletedId) => {
    const deleted = pours.find(p => p.id === deletedId);
    const floor = deleted?.floor_number;
    const updated = pours.filter(p => p.id !== deletedId);
    setPours(updated);
    if (onPourChange) onPourChange({ id: deletedId, _deleted: true });
    if (floor !== undefined) {
      await resequenceFloor(floor, updated);
    }
  };
  const handleStatusChange = async (pourId, status) => {
    await base44.entities.Pour.update(pourId, { status });
    setPours(prev => prev.map(p => p.id === pourId ? { ...p, status } : p));
    if (onPourChange) onPourChange({ id: pourId, status });
  };

  const handlePourRename = (updated) => {
    setPours(prev => prev.map(p => p.id === updated.id ? { ...p, pour_name: updated.pour_name } : p));
    if (onPourChange) onPourChange(updated);
  };

  const addExtraSlot = (floor) => {
    const floorPoursList = byFloor[floor] || [];
    const savedNums = new Set(floorPoursList.map(p => p.pour_number));
    const removed = removedSlots[floor] || new Set();
    const currentExtra = extraSlots[floor] || new Set();

    // Active visible pour numbers: saved + planned (not removed) + existing extras
    const activeNums = new Set();
    savedNums.forEach(n => activeNums.add(n));
    for (let n = 1; n <= poursPerFloor; n++) {
      if (!removed.has(n)) activeNums.add(n);
    }
    currentExtra.forEach(n => activeNums.add(n));

    // Find the first available pour number (fills gaps from removed pours)
    let nextNum = 1;
    while (activeNums.has(nextNum)) {
      nextNum++;
    }

    setExtraSlots(prev => {
      const current = new Set(prev[floor] || []);
      current.add(nextNum);
      return { ...prev, [floor]: current };
    });
    // If this number was previously removed, un-remove it so it shows again
    if (removed.has(nextNum)) {
      setRemovedSlots(prev => {
        const current = new Set(prev[floor] || []);
        current.delete(nextNum);
        return { ...prev, [floor]: current };
      });
    }
  };

  const removeSlot = (floor, pourNum) => {
    setRemovedSlots(prev => {
      const current = new Set(prev[floor] || []);
      current.add(pourNum);
      return { ...prev, [floor]: current };
    });
  };

  const handleApply = async (floor, newCount) => {
    setApplying(true);
    try {
      const updatedCounts = { ...(tower?.floor_pour_counts || {}), [String(floor)]: newCount };
      await base44.entities.Tower.update(towerId, { floor_pour_counts: updatedCounts });
      setAppliedCounts(prev => ({ ...prev, [floor]: newCount }));
      if (onTowerUpdate) onTowerUpdate({ ...tower, floor_pour_counts: updatedCounts });
    } finally {
      setApplying(false);
      setApplyFloor(null);
    }
  };

  if (floorNumbers.length === 0) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        No floors defined. Set Total Floors in the Tower Configurator to see floors here.
      </div>
    );
  }

  return (
    <div className="divide-y divide-border">
      {floorNumbers.map(floor => {
        const floorPours = byFloor[floor] || [];
        const isOpen = expanded[floor];
        const completedCount = floorPours.filter(p => p.status === 'completed').length;
        const extra = extraSlots[floor] || new Set();
        const removed = removedSlots[floor] || new Set();
        const savedNums = new Set(floorPours.map(p => p.pour_number));
        const committedCount = appliedCounts[floor] ?? poursPerFloor;

        // Collect all candidate pour numbers: planned slots (1..committedCount), saved pours, and extras
        const candidateNums = new Set();
        for (let n = 1; n <= committedCount; n++) candidateNums.add(n);
        savedNums.forEach(n => candidateNums.add(n));
        extra.forEach(n => candidateNums.add(n));

        const filteredNums = [...candidateNums]
          .sort((a, b) => a - b)
          .filter(n => !(removed.has(n) && !savedNums.has(n)));
        const pendingCount = filteredNums.length;
        const hasPendingChanges = pendingCount !== committedCount;
        let _unsavedIdx = 0;
        const slots = filteredNums.map(n => {
          const saved = floorPours.find(p => p.pour_number === n);
          if (saved) return { pourNum: n, saved, originalNum: n };
          _unsavedIdx++;
          while (savedNums.has(_unsavedIdx)) _unsavedIdx++;
          return { pourNum: _unsavedIdx, saved: null, originalNum: n };
        });

        return (
          <div key={floor}>
            <button
              onClick={() => toggleFloor(floor)}
              className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-muted/30 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                {isOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                {editingFloor === floor ? (
                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                    <input
                      autoFocus
                      value={floorNameDraft}
                      onChange={e => setFloorNameDraft(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') saveFloorName(floor); if (e.key === 'Escape') setEditingFloor(null); }}
                      className="text-sm font-medium px-2 py-0.5 border border-primary/50 rounded bg-background focus:outline-none focus:ring-1 focus:ring-ring w-40"
                    />
                    <button onClick={() => saveFloorName(floor)} disabled={savingFloorName} className="p-0.5 text-primary hover:text-primary/80">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => setEditingFloor(null)} className="p-0.5 text-muted-foreground hover:text-foreground">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="text-sm font-medium text-foreground">{floorLabel(floor)}</span>
                )}
                {committedCount > 0 && (
                  <span className="text-xs text-muted-foreground">({committedCount} pours planned)</span>
                )}
                {editingFloor !== floor && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setFloorNameDraft(floorLabel(floor)); setEditingFloor(floor); }}
                    className="p-0.5 text-muted-foreground/50 hover:text-primary transition-colors"
                    title="Edit level name"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                {floorPours.length > 0 && (
                  <div className="w-20 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-green-500 rounded-full"
                      style={{ width: `${(completedCount / floorPours.length) * 100}%` }}
                    />
                  </div>
                )}
              </div>
            </button>

            {isOpen && (
              <div className="bg-muted/20 px-5 py-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {slots.map(({ pourNum, saved, originalNum }) => (
                    <PourSlot
                      key={`${floor}-${originalNum}`}
                      pourNum={pourNum}
                      saved={saved}
                      floorNumber={floor}
                      projectId={projectId}
                      towerId={towerId}
                      onCreated={handleCreated}
                      onDeleted={handleDeleted}
                      onStatusChange={handleStatusChange}
                      onRemoveSlot={!saved ? () => removeSlot(floor, originalNum) : undefined}
                      onPourRename={handlePourRename}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => addExtraSlot(floor)}
                    className="flex items-center gap-1.5 text-xs text-primary hover:underline"
                  >
                    <Plus className="w-3 h-3" /> Add pour to {floorPrefix} {floor}
                  </button>
                  {hasPendingChanges && (
                    <Button
                      size="sm"
                      onClick={() => setApplyFloor(floor)}
                      disabled={applying}
                      className="gap-1.5"
                    >
                      {applying ? 'Applying...' : 'Apply'}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}

      <Dialog open={applyFloor !== null} onOpenChange={(open) => { if (!open) setApplyFloor(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Confirm Apply
            </DialogTitle>
            <DialogDescription>
              This action will update the planned pour count to {applyFloor !== null ? ((() => {
                const fp = byFloor[applyFloor] || [];
                const extra = extraSlots[applyFloor] || new Set();
                const removed = removedSlots[applyFloor] || new Set();
                const savedNums = new Set(fp.map(p => p.pour_number));
                const committedCount = appliedCounts[applyFloor] ?? poursPerFloor;
                const candidateNums = new Set();
                for (let n = 1; n <= committedCount; n++) candidateNums.add(n);
                savedNums.forEach(n => candidateNums.add(n));
                extra.forEach(n => candidateNums.add(n));
                return [...candidateNums].filter(n => !(removed.has(n) && !savedNums.has(n))).length;
              })()) : 0}. This cannot be reverted.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <DialogClose asChild>
              <Button variant="outline" size="sm" disabled={applying}>Cancel</Button>
            </DialogClose>
            <Button
              size="sm"
              disabled={applying}
              onClick={() => {
                if (applyFloor === null) return;
                const fp = byFloor[applyFloor] || [];
                const extra = extraSlots[applyFloor] || new Set();
                const removed = removedSlots[applyFloor] || new Set();
                const savedNums = new Set(fp.map(p => p.pour_number));
                const committedCount = appliedCounts[applyFloor] ?? poursPerFloor;
                const candidateNums = new Set();
                for (let n = 1; n <= committedCount; n++) candidateNums.add(n);
                savedNums.forEach(n => candidateNums.add(n));
                extra.forEach(n => candidateNums.add(n));
                const newCount = [...candidateNums].filter(n => !(removed.has(n) && !savedNums.has(n))).length;
                handleApply(applyFloor, newCount);
              }}
            >
              {applying ? 'Applying...' : 'Apply Changes'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}