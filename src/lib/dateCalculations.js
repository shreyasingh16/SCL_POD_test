import { addDays, parseISO, format } from 'date-fns';

// Add days to an ISO date string, return ISO date string
function addDaysStr(dateStr, days) {
  if (!dateStr) return null;
  const d = parseISO(dateStr);
  return format(addDays(d, days), 'yyyy-MM-dd');
}

// Max of ISO date strings (lexicographic comparison works for yyyy-MM-dd)
function maxDate(...dates) {
  const valid = dates.filter(Boolean).sort();
  return valid[valid.length - 1] || null;
}

// Normalize a level code to its first number as a string (e.g. "Floor 2 Service" → "2")
function normLevel(l) {
  const m = String(l || '').match(/(\d+)/);
  return m ? String(parseInt(m[1], 10)) : String(l || '');
}

// ── Slab Casting Pour Dates ──
// Start(N, P) = Finish(N-1, P) + 1  (chain logic across levels, per pour)
// Finish(N, P) = Start(N, P) + Dur(N, P) - 1
// For 1st level: start date from first_floor_start_date (pour 1); subsequent pours sequential
export function calculateSlabCastingPourDates(tower, pours = []) {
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
        // First level: defined start for pour 1; sequential for subsequent pours
        if (p === 1) {
          start = firstFloorStartDate;
        } else {
          const prevPourFinish = result[levelNum][p - 1]?.finish;
          start = prevPourFinish ? addDaysStr(prevPourFinish, 1) : addDaysStr(firstFloorStartDate, (p - 1) * defaultPourDur);
        }
      } else {
        // Nth level: Start = Finish(N-1) + 1
        start = prevFinish ? addDaysStr(prevFinish, 1) : null;
      }

      // Override with planned_date if set on pour record
      if (pourRec?.planned_date) {
        start = pourRec.planned_date;
      }

      const finish = start ? addDaysStr(start, dur - 1) : null;

      result[levelNum][p] = { start, finish, dur };
      prevFinish = finish;
    }
  }

  return result;
}

// ── Floor Clearance Pour Dates ──
// Start(N, P) = Max(SlabFinish(N + clearance_floors_above, P) + lag_above, SlabFinish(N, P) + lag_same)
// Finish(N, P) = Start(N, P) + Dur(N, P) - 1
export function calculateFloorClearancePourDates(tower, slabDates, pours = []) {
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

// ── Aggregate pour dates to level-level (Report Screen) ──
// Start: Min of all pour starts at level N
// Finish: Max of all pour finishes at level N
export function aggregateToLevel(pourDates) {
  const result = {};
  Object.keys(pourDates).forEach(level => {
    const pourData = pourDates[level];
    const starts = Object.values(pourData).map(p => p.start).filter(Boolean).sort();
    const finishes = Object.values(pourData).map(p => p.finish).filter(Boolean).sort();
    result[normLevel(level)] = {
      start: starts[0] || null,
      finish: finishes[finishes.length - 1] || null,
    };
  });
  return result;
}

// ── POD Delivery Dates per level ──
// Top-Down Sandwich Floor: Start = Floor Clearance Finish + sandwich_lag
// Top-Down Nth lvl: Start = Max(FC Finish + sandwich_lag, POD Delivery Start(N+1) + floor_to_floor_dur)
// Bottom-Up: Start = Floor Clearance Finish + sandwich_lag
// Finish = Start + ceil(podCount / pod_intake_per_day) - 1
export function calculatePodDeliveryDates(tower, floorClearanceLevelDates, podWorkflowRecords = []) {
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
    // Process top to bottom
    const sortedLevels = [...levels].sort((a, b) => b - a);
    let nextLevelDeliveryStart = null; // delivery start of the level above (N+1)

    for (let i = 0; i < sortedLevels.length; i++) {
      const levelNum = sortedLevels[i];
      const fcFinish = floorClearanceLevelDates[String(levelNum)]?.finish;
      const isSandwich = sandwichFloors.includes(levelNum);

      let start;
      if (isSandwich) {
        // Sandwich floor: FC Finish + lag
        start = fcFinish ? addDaysStr(fcFinish, sandwichLag) : null;
      } else {
        // Non-sandwich: Max(FC Finish + lag, Delivery Start(N+1) + floor_to_floor_dur)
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
    // Bottom-up: FC Finish + sandwich_lag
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

// ── POD Installation Dates per level ──
// Start = POD Delivery Start + 2 days
// Finish = Start + 6 days
export function calculatePodInstallationDates(podDeliveryDates) {
  const result = {};
  Object.keys(podDeliveryDates).forEach(level => {
    const deliveryStart = podDeliveryDates[level]?.start;
    const start = deliveryStart ? addDaysStr(deliveryStart, 2) : null;
    const finish = start ? addDaysStr(start, 6) : null;
    result[level] = { start, finish };
  });
  return result;
}

// ── Master calculation: compute all planned dates for a tower ──
export function calculateAllPlannedDates(tower, pours = [], podWorkflowRecords = []) {
  const slabPourDates = calculateSlabCastingPourDates(tower, pours);
  const clearancePourDates = calculateFloorClearancePourDates(tower, slabPourDates, pours);
  const slabLevelDates = aggregateToLevel(slabPourDates);
  const clearanceLevelDates = aggregateToLevel(clearancePourDates);
  const deliveryDates = calculatePodDeliveryDates(tower, clearanceLevelDates, podWorkflowRecords);
  const installationDates = calculatePodInstallationDates(deliveryDates);

  return {
    slabPourDates,
    clearancePourDates,
    slabLevelDates,
    clearanceLevelDates,
    deliveryDates,
    installationDates,
  };
}