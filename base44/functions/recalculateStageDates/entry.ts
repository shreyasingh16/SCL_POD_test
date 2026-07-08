import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const DEFAULT_FACTORY_STAGES = ['podcast', 'floortile', 'walltile', 'finalfn', 'dispatch'];
const DISPATCH_TO_DELIVERY_LAG = 2;
const DELIVERY_TO_INSTALLATION_LAG = 2;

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

// ── Site-side date calculations (inlined from dateCalculations.js) ──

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
    const start = deliveryStart ? addDaysStr(deliveryStart, DELIVERY_TO_INSTALLATION_LAG) : null;
    const finish = start ? addDaysStr(start, 6) : null;
    result[level] = { start, finish };
  });
  return result;
}

function calculateAllPlannedDates(tower, pours, podWorkflowRecords) {
  const slabPourDates = calculateSlabCastingPourDates(tower, pours);
  const clearancePourDates = calculateFloorClearancePourDates(tower, slabPourDates, pours);
  const slabLevelDates = aggregateToLevel(slabPourDates);
  const clearanceLevelDates = aggregateToLevel(clearancePourDates);
  const deliveryDates = calculatePodDeliveryDates(tower, clearanceLevelDates, podWorkflowRecords);
  const installationDates = calculatePodInstallationDates(deliveryDates);
  return { slabLevelDates, clearanceLevelDates, deliveryDates, installationDates };
}

// ── Factory stage backward calculation ──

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

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    let user = null;
    try {
      user = await base44.auth.me();
    } catch (_e) { /* public app */ }

    const body = await req.json();
    const { project_id } = body;

    if (!project_id) {
      return Response.json({ error: 'Missing project_id' }, { status: 400 });
    }

    const CHUNK_SIZE = 500;

    // Fetch duration configs and workflow stages
    const [durationConfigs, workflowStages] = await Promise.all([
      base44.asServiceRole.entities.StageDurationConfig.filter({ project_id }),
      base44.asServiceRole.entities.ProjectWorkflowStage.filter({ project_id, is_active: true }, 'order'),
    ]);

    const stageOrder = workflowStages.length > 0
      ? workflowStages.map(s => s.stage_key).filter(k => DEFAULT_FACTORY_STAGES.includes(k))
      : DEFAULT_FACTORY_STAGES;
    if (stageOrder.length === 0) {
      return Response.json({ success: true, updated: 0, message: 'No active factory stages found.' });
    }

    const durationMap = new Map();
    durationConfigs.forEach(c => {
      const key = String(c.pod_typology || '').trim().toLowerCase();
      if (key) durationMap.set(key, c.stage_durations || {});
    });

    // Fetch all towers for this project
    const towers = await base44.asServiceRole.entities.Tower.filter({ project_id });

    let siteDateUpdates = 0;
    let factoryStageUpdates = 0;
    const allFactoryUpdates = [];

    for (const tower of towers) {
      // Fetch pours and PodWorkflow records for this tower
      const pours = await base44.asServiceRole.entities.Pour.filter({ tower_id: tower.id }, 'floor_number', 5000);
      let towerRecords = [];
      let hasMore = true;
      while (hasMore) {
        const batch = await base44.asServiceRole.entities.PodWorkflow.filter(
          { tower_id: tower.id }, 'priority', CHUNK_SIZE, towerRecords.length
        );
        towerRecords.push(...batch);
        hasMore = batch.length === CHUNK_SIZE;
      }

      if (towerRecords.length === 0) continue;

      // 1. Calculate all site-side planned dates (slab → clearance → delivery → installation)
      const planned = calculateAllPlannedDates(tower, pours, towerRecords);

      // 2. Update site-side dates on records
      const siteUpdates = towerRecords.map(r => {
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

      if (siteUpdates.length > 0) {
        for (let i = 0; i < siteUpdates.length; i += CHUNK_SIZE) {
          await base44.asServiceRole.entities.PodWorkflow.bulkUpdate(siteUpdates.slice(i, i + CHUNK_SIZE));
        }
        siteDateUpdates += siteUpdates.length;
      }

      // Sync delivery dates into in-memory records for factory stage calculation
      const duMap = new Map(siteUpdates.map(u => [u.id, u]));
      towerRecords.forEach(r => {
        const u = duMap.get(r.id);
        if (u?.forecast_delivery_date) r.forecast_delivery_date = u.forecast_delivery_date;
      });

      // 3. Calculate factory stage planned dates backward from delivery date
      if (durationMap.size === 0) continue;

      for (const rec of towerRecords) {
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
        if (hasChanges) allFactoryUpdates.push({ id: rec.id, factory_schedule: schedule });
      }
    }

    // Apply all factory stage updates
    for (let i = 0; i < allFactoryUpdates.length; i += CHUNK_SIZE) {
      const chunk = allFactoryUpdates.slice(i, i + CHUNK_SIZE);
      await base44.asServiceRole.entities.PodWorkflow.bulkUpdate(chunk);
      factoryStageUpdates += chunk.length;
    }

    return Response.json({
      success: true,
      site_date_updates: siteDateUpdates,
      factory_stage_updates: factoryStageUpdates,
      message: `Recalculated site dates for ${siteDateUpdates} record(s) and factory stage dates for ${factoryStageUpdates} record(s).`,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});