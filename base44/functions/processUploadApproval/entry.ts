import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// ── Date utility functions (inlined from dateCalculations.js) ──

function addDaysStr(dateStr, days) {
  if (!dateStr) return null;
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d)) return null;
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function maxDate(...dates) {
  const valid = dates.filter(Boolean).sort();
  return valid[valid.length - 1] || null;
}

function normLevel(l) {
  const m = String(l || '').match(/(\d+)/);
  return m ? String(parseInt(m[1], 10)) : String(l || '');
}

function calculateSlabCastingPourDates(tower, pours) {
  const totalFloors = tower?.total_floors || 0;
  const floorStart = tower?.floor_number_start ?? 1;
  const floorDuration = tower?.floor_duration_days || 7;
  const poursPerFloor = tower?.pours_per_floor || 1;
  const firstFloorStartDate = tower?.first_floor_start_date;
  const defaultPourDur = Math.max(1, Math.floor(floorDuration / poursPerFloor));
  if (!totalFloors || !firstFloorStartDate) return {};
  const levels = Array.from({ length: totalFloors }, (_, i) => floorStart + i);
  const result = {};
  for (let p = 1; p <= poursPerFloor; p++) {
    let prevFinish = null;
    for (let i = 0; i < levels.length; i++) {
      const levelNum = levels[i];
      if (!result[levelNum]) result[levelNum] = {};
      const pourRec = pours.find(pr => pr.floor_number === levelNum && pr.pour_number === p);
      const dur = pourRec?.duration_override ?? defaultPourDur;
      let start;
      if (i === 0) {
        if (p === 1) start = firstFloorStartDate;
        else {
          const prevPourFinish = result[levelNum][p - 1]?.finish;
          start = prevPourFinish ? addDaysStr(prevPourFinish, 1) : addDaysStr(firstFloorStartDate, (p - 1) * defaultPourDur);
        }
      } else {
        start = prevFinish ? addDaysStr(prevFinish, 1) : null;
      }
      if (pourRec?.planned_date) start = pourRec.planned_date;
      const finish = start ? addDaysStr(start, dur - 1) : null;
      result[levelNum][p] = { start, finish, dur };
      prevFinish = finish;
    }
  }
  return result;
}

function aggregateToLevel(pourDates) {
  const result = {};
  Object.keys(pourDates).forEach(level => {
    const pourData = pourDates[level];
    const starts = Object.values(pourData).map(p => p.start).filter(Boolean).sort();
    const finishes = Object.values(pourData).map(p => p.finish).filter(Boolean).sort();
    result[normLevel(level)] = { start: starts[0] || null, finish: finishes[finishes.length - 1] || null };
  });
  return result;
}

function calculateFloorClearancePourDates(tower, slabDates, pours) {
  const totalFloors = tower?.total_floors || 0;
  const floorStart = tower?.floor_number_start ?? 1;
  const poursPerFloor = tower?.pours_per_floor || 1;
  const clearanceFloorsAbove = tower?.clearance_floors_above || 0;
  const lagAbove = tower?.clearance_lag_above_floor || 0;
  const lagSame = tower?.clearance_lag_same_floor || 0;
  const floorClearanceDuration = tower?.floor_clearance_duration;
  const defaultPourDur = floorClearanceDuration || 1;
  const levels = Array.from({ length: totalFloors }, (_, i) => floorStart + i);
  const result = {};
  for (const levelNum of levels) {
    if (!result[levelNum]) result[levelNum] = {};
    const aboveLevel = levelNum + clearanceFloorsAbove;
    for (let p = 1; p <= poursPerFloor; p++) {
      const slabFinishSame = slabDates[levelNum]?.[p]?.finish;
      const slabFinishAbove = slabDates[aboveLevel]?.[p]?.finish;
      const option1 = slabFinishAbove ? addDaysStr(slabFinishAbove, lagAbove) : null;
      const option2 = slabFinishSame ? addDaysStr(slabFinishSame, lagSame) : null;
      const start = maxDate(option1, option2);
      const pourRec = pours.find(pr => pr.floor_number === levelNum && pr.pour_number === p);
      const dur = pourRec?.duration_override ?? defaultPourDur;
      const finish = start ? addDaysStr(start, dur - 1) : null;
      result[levelNum][p] = { start, finish, dur };
    }
  }
  return result;
}

function calculatePodDeliveryDates(tower, floorClearanceLevelDates, podWorkflowRecords) {
  const totalFloors = tower?.total_floors || 0;
  const floorStart = tower?.floor_number_start ?? 1;
  const direction = tower?.pod_installation_direction || 'bottom_up';
  const sandwichFloors = tower?.sandwich_floors || [];
  const sandwichLag = tower?.sandwich_floor_clearance_lag || 0;
  const floorToFloorDur = tower?.floor_to_floor_pod_duration || 7;
  const podIntakePerDay = tower?.pod_intake_per_day || 1;
  const levels = Array.from({ length: totalFloors }, (_, i) => floorStart + i);
  const result = {};
  const countPodsAtLevel = (levelNum) =>
    podWorkflowRecords.filter(r => normLevel(r.level) === String(levelNum)).length;
  if (direction === 'top_down') {
    const sortedLevels = [...levels].sort((a, b) => b - a);
    let nextLevelDeliveryStart = null;
    for (const levelNum of sortedLevels) {
      const fcFinish = floorClearanceLevelDates[String(levelNum)]?.finish;
      const isSandwich = sandwichFloors.includes(levelNum);
      let start;
      if (isSandwich) start = fcFinish ? addDaysStr(fcFinish, sandwichLag) : null;
      else {
        const option1 = fcFinish ? addDaysStr(fcFinish, sandwichLag) : null;
        const option2 = nextLevelDeliveryStart ? addDaysStr(nextLevelDeliveryStart, floorToFloorDur) : null;
        start = maxDate(option1, option2);
      }
      const podCount = countPodsAtLevel(levelNum);
      const daysNeeded = podCount > 0 ? Math.ceil(podCount / podIntakePerDay) : 1;
      const finish = start ? addDaysStr(start, daysNeeded - 1) : null;
      result[String(levelNum)] = { start, finish };
      nextLevelDeliveryStart = start;
    }
  } else {
    const sortedLevels = [...levels].sort((a, b) => a - b);
    for (const levelNum of sortedLevels) {
      const fcFinish = floorClearanceLevelDates[String(levelNum)]?.finish;
      const start = fcFinish ? addDaysStr(fcFinish, sandwichLag) : null;
      const podCount = countPodsAtLevel(levelNum);
      const daysNeeded = podCount > 0 ? Math.ceil(podCount / podIntakePerDay) : 1;
      const finish = start ? addDaysStr(start, daysNeeded - 1) : null;
      result[String(levelNum)] = { start, finish };
    }
  }
  return result;
}

function calculatePodInstallationDates(podDeliveryDates) {
  const result = {};
  Object.keys(podDeliveryDates).forEach(level => {
    const deliveryStart = podDeliveryDates[level]?.start;
    const start = deliveryStart ? addDaysStr(deliveryStart, 2) : null;
    const finish = start ? addDaysStr(start, 6) : null;
    result[level] = { start, finish };
  });
  return result;
}

// Calculate all site-side planned dates for a tower
function calculateAllPlannedDates(tower, pours, podWorkflowRecords) {
  const slabPourDates = calculateSlabCastingPourDates(tower, pours);
  const clearancePourDates = calculateFloorClearancePourDates(tower, slabPourDates, pours);
  const slabLevelDates = aggregateToLevel(slabPourDates);
  const clearanceLevelDates = aggregateToLevel(clearancePourDates);
  const deliveryDates = calculatePodDeliveryDates(tower, clearanceLevelDates, podWorkflowRecords);
  const installationDates = calculatePodInstallationDates(deliveryDates);
  return { slabLevelDates, clearanceLevelDates, deliveryDates, installationDates };
}

const DEFAULT_FACTORY_STAGES = ['podcast', 'floortile', 'walltile', 'finalfn', 'dispatch'];
const DISPATCH_TO_DELIVERY_LAG = 2; // days from dispatch finish to delivery
const DELIVERY_TO_INSTALLATION_LAG = 2; // days from delivery to installation

// Calculate factory stage planned dates backward from the delivery date
// using per-typology stage durations from StageDurationConfig.
// dispatch.planned_finish = deliveryDate - transit lag, then work backward:
//   finalfn.finish = dispatch.start - 1, walltile.finish = finalfn.start - 1, etc.
function calculateFactoryStageDatesBackward(deliveryDate, stageDurations, stageOrder) {
  if (!deliveryDate) return null;
  const result = {};
  let nextFinish = addDaysStr(deliveryDate, -DISPATCH_TO_DELIVERY_LAG);
  const reversed = [...stageOrder].reverse();
  for (const stage of reversed) {
    const dur = stageDurations[stage];
    if (!dur || dur <= 0 || !nextFinish) {
      result[stage] = { planned_start: null, planned_finish: null };
      continue;
    }
    const finish = nextFinish;
    const start = addDaysStr(finish, -(dur - 1));
    result[stage] = { planned_start: start, planned_finish: finish };
    nextFinish = start ? addDaysStr(start, -1) : null;
  }
  return result;
}

// Fetch StageDurationConfig + ProjectWorkflowStage for a project and update
// factory_schedule planned dates (backward from delivery date) on all records.
// Only planned_start/planned_finish are set — forecast/actual are preserved.
async function recalculateFactoryStagePlannedDates(base44, projectId, records) {
  if (!projectId || !records || records.length === 0) return;
  const [durationConfigs, workflowStages] = await Promise.all([
    base44.asServiceRole.entities.StageDurationConfig.filter({ project_id: projectId }),
    base44.asServiceRole.entities.ProjectWorkflowStage.filter({ project_id: projectId, is_active: true }, 'order'),
  ]);
  const stageOrder = workflowStages.length > 0
    ? workflowStages.map(s => s.stage_key).filter(k => DEFAULT_FACTORY_STAGES.includes(k))
    : DEFAULT_FACTORY_STAGES;
  if (stageOrder.length === 0) return;

  const durationMap = new Map();
  durationConfigs.forEach(c => {
    const key = String(c.pod_typology || '').trim().toLowerCase();
    if (key) durationMap.set(key, c.stage_durations || {});
  });
  if (durationMap.size === 0) return;

  const updates = [];
  for (const rec of records) {
    const typology = String(rec.pod_type || rec.type || '').trim().toLowerCase();
    const stageDurations = durationMap.get(typology);
    if (!stageDurations) continue;
    const deliveryDate = rec.forecast_delivery_date;
    if (!deliveryDate) continue;
    const stageDates = calculateFactoryStageDatesBackward(deliveryDate, stageDurations, stageOrder);
    if (!stageDates) continue;
    const schedule = JSON.parse(JSON.stringify(rec.factory_schedule || {}));
    let hasChanges = false;
    for (const [stage, dates] of Object.entries(stageDates)) {
      if (!dates.planned_start) continue;
      if (!schedule[stage]) schedule[stage] = {};
      schedule[stage].planned_start = dates.planned_start;
      schedule[stage].planned_finish = dates.planned_finish;
      // If no actual dates exist for this stage, populate forecast from planned
      const hasActual = schedule[stage].actual_start || schedule[stage].actual_finish;
      if (!hasActual) {
        schedule[stage].forecast_start = dates.planned_start;
        schedule[stage].forecast_finish = dates.planned_finish;
      }
      hasChanges = true;
    }
    if (hasChanges) updates.push({ id: rec.id, factory_schedule: schedule });
  }
  if (updates.length > 0) {
    for (let i = 0; i < updates.length; i += 500) {
      await base44.asServiceRole.entities.PodWorkflow.bulkUpdate(updates.slice(i, i + 500));
    }
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    let user = null;
    try {
      user = await base44.auth.me();
    } catch (_e) {
      // Public app — no authenticated user
    }

    const body = await req.json();
    const { approval_id, action, remarks } = body;

    if (!approval_id || !action) {
      return Response.json({ error: 'Missing approval_id or action' }, { status: 400 });
    }
    if (action !== 'approve' && action !== 'reject') {
      return Response.json({ error: 'Invalid action. Use approve or reject.' }, { status: 400 });
    }

    const approval = await base44.asServiceRole.entities.UploadApproval.get(approval_id);
    if (!approval) return Response.json({ error: 'Approval request not found' }, { status: 404 });
    if (approval.status !== 'pending') return Response.json({ error: 'This request has already been reviewed.' }, { status: 400 });

    const CHUNK_SIZE = 500;
    const chunkedBulkUpdate = async (entity, items) => {
      for (let i = 0; i < items.length; i += CHUNK_SIZE) {
        await base44.asServiceRole.entities[entity].bulkUpdate(items.slice(i, i + CHUNK_SIZE));
      }
    };
    const chunkedBulkCreate = async (entity, items) => {
      for (let i = 0; i < items.length; i += CHUNK_SIZE) {
        await base44.asServiceRole.entities[entity].bulkCreate(items.slice(i, i + CHUNK_SIZE));
      }
    };

    if (action === 'approve') {
      if (approval.request_type === 'slab_casting') {
        // Payload: array of { tower_id, floor_number, pour_number, planned_date, actual_date, ... }
        const towerId = approval.tower_id;
        if (towerId && approval.payload && approval.payload.length > 0) {
          const pours = await base44.asServiceRole.entities.Pour.filter({ tower_id: towerId }, 'floor_number', 5000);
          const pourMap = new Map();
          pours.forEach(p => pourMap.set(`${p.floor_number}-${p.pour_number}`, p));

          const updates = [];
          for (const item of approval.payload) {
            const pour = pourMap.get(`${item.floor_number}-${item.pour_number}`);
            if (pour) {
              const update = { id: pour.id };
              if (item.planned_date) update.planned_date = item.planned_date;
              if (item.actual_date) update.actual_date = item.actual_date;
              updates.push(update);
            }
          }

          if (updates.length > 0) {
            await chunkedBulkUpdate('Pour', updates);
          }

          // Recalculate site-side dates for PodWorkflow records in this tower
          const tower = await base44.asServiceRole.entities.Tower.get(towerId);
          if (tower) {
            const updatedPours = await base44.asServiceRole.entities.Pour.filter({ tower_id: towerId }, 'floor_number', 5000);
            const allRecords = await base44.asServiceRole.entities.PodWorkflow.filter({ tower_id: towerId }, 'priority', 5000);
            const planned = calculateAllPlannedDates(tower, updatedPours, allRecords);
            const dateUpdates = allRecords.map(r => {
              const lvl = normLevel(r.level);
              const slab = planned.slabLevelDates[lvl];
              const clearance = planned.clearanceLevelDates[lvl];
              const delivery = planned.deliveryDates[lvl];
              const installation = planned.installationDates[lvl];
              const u = { id: r.id };
              if (slab?.start) u.slab_casting_date = slab.start;
              if (slab?.start) u.forecast_pour_date = slab.start;
              if (slab?.finish) u.forecast_casting_date = slab.finish;
              if (clearance?.start) u.forecast_platform_date = clearance.start;
              if (delivery?.start) u.forecast_delivery_date = delivery.start;
              if (installation?.start) u.forecast_installation_date = installation.start;
              return u;
            }).filter(u => Object.keys(u).length > 1);
            if (dateUpdates.length > 0) await chunkedBulkUpdate('PodWorkflow', dateUpdates);
            // Sync computed forecast_delivery_date into in-memory records so the
            // backward factory-stage calculation can use them.
            const _duMap = new Map(dateUpdates.map(u => [u.id, u]));
            allRecords.forEach(r => {
              const u = _duMap.get(r.id);
              if (u?.forecast_delivery_date) r.forecast_delivery_date = u.forecast_delivery_date;
            });
            // Recalculate factory stage planned dates backward from delivery date
            await recalculateFactoryStagePlannedDates(base44, tower.project_id, allRecords);
          }
        }
      } else if (approval.request_type === 'unit_schedule') {
        // Payload: array of tower batches, each with unit_schedule, demand_plan, and new_records
        // On approval: update tower, create PodWorkflow records, recalculate priorities & all site-side dates
        if (approval.payload && approval.payload.length > 0) {
          for (const batch of approval.payload) {
            if (!batch.tower_id) continue;

            // Update tower unit_schedule + demand_plan
            await base44.asServiceRole.entities.Tower.update(batch.tower_id, {
              unit_schedule: batch.unit_schedule || [],
              demand_plan: batch.demand_plan || [],
            });

            // Create new PodWorkflow records (site tags + slab dates already computed)
            if (batch.new_records && batch.new_records.length > 0) {
              await chunkedBulkCreate('PodWorkflow', batch.new_records);
            }

            // Fetch tower + pours + all records to recalculate dates
            const tower = await base44.asServiceRole.entities.Tower.get(batch.tower_id);
            const pours = await base44.asServiceRole.entities.Pour.filter({ tower_id: batch.tower_id }, 'floor_number', 5000);
            const all = await base44.asServiceRole.entities.PodWorkflow.filter(
              { tower_id: batch.tower_id }, 'slab_casting_date', 5000
            );

            // Recalculate all planned dates
            const planned = calculateAllPlannedDates(tower, pours, all);

            // Build date updates for every record
            const dateUpdates = all.map(r => {
              const lvl = normLevel(r.level);
              const slab = planned.slabLevelDates[lvl];
              const clearance = planned.clearanceLevelDates[lvl];
              const delivery = planned.deliveryDates[lvl];
              const installation = planned.installationDates[lvl];
              const u = { id: r.id };
              if (slab?.start) u.slab_casting_date = slab.start;
              if (slab?.start) u.forecast_pour_date = slab.start;
              if (slab?.finish) u.forecast_casting_date = slab.finish;
              if (clearance?.start) u.forecast_platform_date = clearance.start;
              if (delivery?.start) u.forecast_delivery_date = delivery.start;
              if (installation?.start) u.forecast_installation_date = installation.start;
              return u;
            }).filter(u => Object.keys(u).length > 1);
            if (dateUpdates.length > 0) await chunkedBulkUpdate('PodWorkflow', dateUpdates);

            // Sync computed forecast_delivery_date into in-memory records so the
            // backward factory-stage calculation can use them.
            const _duMap = new Map(dateUpdates.map(u => [u.id, u]));
            all.forEach(r => {
              const u = _duMap.get(r.id);
              if (u?.forecast_delivery_date) r.forecast_delivery_date = u.forecast_delivery_date;
            });

            // Recalculate factory stage planned dates backward from delivery date
            await recalculateFactoryStagePlannedDates(base44, tower.project_id, all);

            // Recalculate priorities across this tower's records (sorted by slab date then level)
            const sorted = [...all].sort((a, b) => {
              const da = a.slab_casting_date || '9999';
              const db = b.slab_casting_date || '9999';
              if (da !== db) return da < db ? -1 : 1;
              return (Number(a.level) || 999) - (Number(b.level) || 999);
            });
            const priorityUpdates = sorted.map((r, i) => ({ id: r.id, priority: i + 1 }));
            if (priorityUpdates.length > 0) {
              await chunkedBulkUpdate('PodWorkflow', priorityUpdates);
            }
          }
        }
      } else if (approval.request_type === 'factory_schedule') {
        // Payload is array of PodWorkflow update objects (factory_schedule, tags, dates, etc.)
        if (approval.payload && approval.payload.length > 0) {
          await chunkedBulkUpdate('PodWorkflow', approval.payload);

          // After applying factory schedule updates, recalculate delivery & installation dates
          // from the dispatch dates
          const updatedIds = approval.payload.map(p => p.id).filter(Boolean);
          if (updatedIds.length > 0) {
            // Fetch updated records to compute derived dates
            const allRecords = [];
            for (let i = 0; i < updatedIds.length; i += CHUNK_SIZE) {
              const batch = updatedIds.slice(i, i + CHUNK_SIZE);
              const recs = await base44.asServiceRole.entities.PodWorkflow.filter({ id: { $in: batch } }, 'priority', 5000);
              allRecords.push(...recs);
            }

            const dateUpdates = allRecords.map(r => {
              const sch = r.factory_schedule || {};
              const dispatchFc = sch.dispatch?.forecast_finish || sch.dispatch?.forecast_start;
              const dispatchAc = sch.dispatch?.actual_finish || sch.dispatch?.actual_start;
              const u = { id: r.id };
              // Forecast delivery = dispatch forecast + transit lag
              if (dispatchFc) {
                u.forecast_delivery_date = addDaysStr(dispatchFc, DISPATCH_TO_DELIVERY_LAG);
                u.forecast_installation_date = addDaysStr(dispatchFc, DISPATCH_TO_DELIVERY_LAG + DELIVERY_TO_INSTALLATION_LAG);
              }
              // Actual delivery = dispatch actual + transit lag
              if (dispatchAc) {
                u.actual_delivery_date = addDaysStr(dispatchAc, DISPATCH_TO_DELIVERY_LAG);
                u.actual_installation_date = addDaysStr(dispatchAc, DISPATCH_TO_DELIVERY_LAG + DELIVERY_TO_INSTALLATION_LAG);
                u.delivery_status = 'delivered';
              }
              return u;
            }).filter(u => Object.keys(u).length > 1);
            if (dateUpdates.length > 0) await chunkedBulkUpdate('PodWorkflow', dateUpdates);

            // Sync computed forecast_delivery_date into in-memory records then
            // recalculate factory stage planned dates backward from delivery date.
            const _duMap = new Map(dateUpdates.map(u => [u.id, u]));
            allRecords.forEach(r => {
              const u = _duMap.get(r.id);
              if (u?.forecast_delivery_date) r.forecast_delivery_date = u.forecast_delivery_date;
            });
            // Determine project_id from the first record
            const _projectId = allRecords[0]?.project_id;
            if (_projectId) {
              await recalculateFactoryStagePlannedDates(base44, _projectId, allRecords);
            }
          }
        }
      } else {
        // installation: payload is array of PodWorkflow update objects
        if (approval.payload && approval.payload.length > 0) {
          await chunkedBulkUpdate('PodWorkflow', approval.payload);
        }
      }
    }

    await base44.asServiceRole.entities.UploadApproval.update(approval_id, {
      status: action === 'approve' ? 'approved' : 'rejected',
      remarks: remarks || '',
      reviewed_by_name: user?.full_name || user?.email || 'Manager',
      reviewed_by_email: user?.email || '',
      reviewed_by_id: user?.id || '',
      reviewed_date: new Date().toISOString(),
    });

    return Response.json({
      success: true,
      status: action === 'approve' ? 'approved' : 'rejected',
      message: action === 'approve'
        ? 'Approved — data has been applied and dates recalculated.'
        : 'Request rejected.',
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});