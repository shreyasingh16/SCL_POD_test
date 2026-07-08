import * as XLSX from 'xlsx';

export const ACTIVITIES = ['podcast', 'floortile', 'walltile', 'finalfn', 'dispatch'];
export const ACTIVITY_LABELS = {
  podcast: 'POD Cast',
  floortile: 'Floor Tile',
  walltile: 'Wall Tile',
  finalfn: 'Final Finish',
  dispatch: 'Dispatch',
};

const ACTIVITY_PREFIXES = [
  { key: 'podcast', prefixes: ['PodCast'] },
  { key: 'floortile', prefixes: ['PodFloorTile'] },
  { key: 'walltile', prefixes: ['PodWallTile'] },
  { key: 'finalfn', prefixes: ['PodFinalFn', 'PodFinalfn'] },
  { key: 'dispatch', prefixes: ['PodDispatch'] },
  { key: 'site_requirement', prefixes: ['SiteRequirement'] },
];

const SUFFIX_MAP = {
  plannedstartdt: 'planned_start',
  plannedfinishdt: 'planned_finish',
  forecaststartdt: 'forecast_start',
  forecastfinishdt: 'forecast_finish',
  actualstartdt: 'actual_start',
  actualfinishdt: 'actual_finish',
};

// Maps template activity start dates to legacy single-date fields (backward compat)
export const SINGLE_MAP = {
  podcast: { forecast: 'forecast_casting_date', actual: 'actual_casting_date' },
  finalfn: { forecast: 'forecast_qc_date', actual: 'actual_qc_date' },
  dispatch: { forecast: 'forecast_dispatch_date', actual: 'actual_dispatch_date' },
};

const PG_MAP = {
  'not started': 'not_started',
  'in progress': 'in_progress',
  'completed': 'completed',
  'on hold': 'on_hold',
};

export function parseDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return v.toISOString().split('T')[0];
  const s = String(v).trim();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n > 20000 && n < 90000) {
      const d = new Date(Math.round((n - 25569) * 86400 * 1000));
      return d.toISOString().split('T')[0];
    }
  }
  const d = new Date(s);
  if (!isNaN(d)) return d.toISOString().split('T')[0];
  return null;
}

function norm(col) {
  return String(col || '').replace(/[\s_]/g, '').toLowerCase();
}

export function typology(r) {
  return (r.type && String(r.type).trim()) ? r.type : r.pod_type || '—';
}

export function parseRowToSchedule(row) {
  const schedule = {};
  const meta = {};
  Object.entries(row).forEach(([col, val]) => {
    const c = norm(col);
    if (c === 'podtag') meta.pod_tag = val ? String(val).trim() : null;
    else if (c === 'siteprodpodtag') meta.site_prod_pod_tag = val ? String(val).trim() : null;
    else if (c === 'sitepriority') meta.site_priority = (val !== '' && val != null) ? Number(val) : null;
    else if (c === 'factorypriority') meta.factory_priority = (val !== '' && val != null) ? Number(val) : null;
    else if (c === 'pg_status' || c === 'pgstatus') meta.pg_status = val ? String(val).trim() : null;
    else if (c === 'podcolourcode' || c === 'podcolorcode' || c === 'colorcode') meta.pod_colour_code = val ? String(val).trim() : null;
    else {
      const found = ACTIVITY_PREFIXES.find(a => a.prefixes.some(p => c.startsWith(p.toLowerCase())));
      if (found) {
        const prefix = found.prefixes.find(p => c.startsWith(p.toLowerCase()));
        const rest = c.slice(prefix.length);
        const field = SUFFIX_MAP[rest];
        if (field) {
          const d = parseDate(val);
          if (d) {
            if (!schedule[found.key]) schedule[found.key] = {};
            schedule[found.key][field] = d;
          }
        }
      }
    }
  });
  return { schedule, meta };
}

function numLevel(lvl) {
  const m = String(lvl || '').match(/(\d+)$/);
  return m ? m[1] : String(lvl || '');
}

export function levelMatches(recLevel, code) {
  if (!code) return false;
  const a = String(recLevel), b = String(code);
  if (a === b) return true;
  return numLevel(a) === numLevel(b);
}

export function matchRecord(row, records) {
  const flat = String(row['Flat Number'] ?? row['Flat No'] ?? row.FlatNo ?? '').trim();
  const typ = String(row['POD Type'] ?? row.PodTypology ?? row.PodType ?? '').trim();
  if (!flat || !typ) return null;
  return records.find(r =>
    String(r.flat_number) === flat &&
    (String(r.pod_type) === typ || String(r.type) === typ || typology(r) === typ) &&
    levelMatches(r.level, row.Level ?? row.LevelCode)
  );
}

export function mergeSchedule(existing, incoming) {
  const next = JSON.parse(JSON.stringify(existing || {}));
  Object.entries(incoming || {}).forEach(([act, fields]) => {
    if (!next[act]) next[act] = {};
    Object.entries(fields).forEach(([k, v]) => { if (v) next[act][k] = v; });
  });
  return next;
}

export function buildUpdate(rec, entry, userName) {
  const schedule = mergeSchedule(rec.factory_schedule, entry.schedule);
  const update = { factory_schedule: schedule };
  const meta = entry.meta || {};
  if (meta.pod_tag) { update.pod_tag = meta.pod_tag; update.factory_tag_number = meta.pod_tag; }
  if (meta.site_prod_pod_tag) update.site_prod_pod_tag = meta.site_prod_pod_tag;
  if (meta.site_priority != null) update.site_priority = meta.site_priority;
  if (meta.factory_priority != null) update.factory_priority = meta.factory_priority;
  if (meta.pg_status) {
    update.pg_status = meta.pg_status;
    const mapped = PG_MAP[meta.pg_status.toLowerCase()];
    if (mapped) update.production_status = mapped;
  }
  if (meta.pod_colour_code) update.pod_colour_code = meta.pod_colour_code;
  Object.entries(SINGLE_MAP).forEach(([act, { forecast, actual }]) => {
    if (schedule[act]?.forecast_start) update[forecast] = schedule[act].forecast_start;
    if (schedule[act]?.actual_start) update[actual] = schedule[act].actual_start;
  });
  if (schedule.dispatch?.actual_start) update.delivery_status = 'delivered';
  update.audit_trail = [...(rec.audit_trail || []), { action: 'factory_template_uploaded', user: userName, timestamp: new Date().toISOString(), details: `Updated via factory template (${entry.source || 'upload'})` }];
  return update;
}

// --- Template column definitions ---

export const SITE_DATA_COLUMNS = [
  'ProjectCode', 'TowerCode', 'LevelCode', 'UnitCode', 'FlatNo', 'FlatType', 'PodTypology', 'PodType', 'PodColourCode', 'PodTag', 'SiteProdPodTag', 'SitePriority', 'FactoryPriority', 'PG_Status',
  'PodCastPlannedStartDt', 'PodCastPlannedFinishDt', 'PodFloorTilePlannedStartDt', 'PodFloorTilePlannedFinishDt', 'PodWallTilePlannedStartDt', 'PodWallTilePlannedFinishDt', 'PodFinalFnPlannedStartDt', 'PodFinalFnPlannedFinishDt', 'PodDispatchPlannedStartDt', 'PodDispatchPlannedFinishDt', 'SiteRequirementPlannedStartDt', 'SiteRequirementPlannedFinishDt',
  'PodCastForecastStartDt', 'PodCastForecastFinishDt', 'PodFloorTileForecastStartDt', 'PodFloorTileForecastFinishDt', 'PodWallTileForecastStartDt', 'PodWallTileForecastFinishDt', 'PodFinalFnForecastStartDt', 'PodFinalFnForecastFinishDt', 'PodDispatchForecastStartDt', 'PodDispatchForecastFinishDt', 'SiteRequirementForecastStartDt', 'SiteRequirementForecastFinishDt',
];

export const DISPATCH_COLUMNS = ['ProjectCode', 'PodTag', 'SitePodTag', 'PodDispatchActualFinishDt'];

export const POD_FACTORY_COLUMNS = {
  mapping: ['ProjectCode', 'PodTypology', 'PodType', 'PodColorCode', 'PodTag'],
  forecast: ['ProjectCode', 'PodTypology', 'PodType', 'PodColorCode', 'PodTag', 'PodCastForecastStartDt', 'PodCastForecastFinishDt', 'PodFloorTileForecastStartDt', 'PodFloorTileForecastFinishDt', 'PodWallTileForecastStartDt', 'PodWallTileForecastFinishDt', 'PodFinalFnForecastStartDt', 'PodFinalFnForecastFinishDt', 'PodDispatchForecastStartDt', 'PodDispatchForecastFinishDt'],
  actual: ['ProjectCode', 'TowerCode', 'LevelCode', 'FlatType', 'FlatNo', 'UnitCode', 'PodTypology', 'PodType', 'PodColorCode', 'PodTag', 'PodCastActualStartDt', 'PodCastActualFinishDt', 'PodFloorTileActualStartDt', 'PodFloorTileActualFinishDt', 'PodWallTileActualStartDt', 'PodWallTileActualFinishDt', 'PodFinalfnActualStartDt', 'PodFinalfnActualFinishDt', 'PodDispatchActualStartDt', 'PodDispatchActualFinishDt'],
};

const ACT_PREFIX = {
  podcast: 'PodCast', floortile: 'PodFloorTile', walltile: 'PodWallTile', finalfn: 'PodFinalFn', dispatch: 'PodDispatch', site_requirement: 'SiteRequirement',
};
const PLAN_SUF = {
  planned_start: 'PlannedStartDt', planned_finish: 'PlannedFinishDt',
  forecast_start: 'ForecastStartDt', forecast_finish: 'ForecastFinishDt',
  actual_start: 'ActualStartDt', actual_finish: 'ActualFinishDt',
};

function siteDataRow(rec, projectCode, towerCode) {
  const sch = rec.factory_schedule || {};
  const row = {};
  row['ProjectCode'] = projectCode || '';
  row['TowerCode'] = towerCode || '';
  row['LevelCode'] = rec.level || '';
  row['UnitCode'] = '';
  row['FlatNo'] = rec.flat_number || '';
  row['FlatType'] = rec.apartment_type || '';
  row['PodTypology'] = typology(rec);
  row['PodType'] = rec.pod_type || '';
  row['PodColourCode'] = rec.pod_colour_code || '';
  row['PodTag'] = rec.pod_tag || rec.factory_tag_number || '';
  row['SiteProdPodTag'] = rec.site_prod_pod_tag || rec.site_tag_number || '';
  row['SitePriority'] = rec.site_priority ?? rec.priority ?? '';
  row['FactoryPriority'] = rec.factory_priority ?? '';
  row['PG_Status'] = rec.pg_status || '';
  [...ACTIVITIES, 'site_requirement'].forEach(act => {
    ['planned_start', 'planned_finish', 'forecast_start', 'forecast_finish'].forEach(f => {
      row[`${ACT_PREFIX[act]}${PLAN_SUF[f]}`] = sch[act]?.[f] || '';
    });
  });
  return row;
}

function dispatchFactoryRow(rec, projectCode) {
  const sch = rec.factory_schedule || {};
  return {
    'ProjectCode': projectCode || '',
    'PodTag': rec.pod_tag || rec.factory_tag_number || '',
    'SitePodTag': rec.site_prod_pod_tag || rec.site_tag_number || '',
    'PodDispatchActualFinishDt': sch?.dispatch?.actual_finish || '',
  };
}

function baseDataRow(rec, projectCode, towerCode) {
  return {
    'Site Tag': rec.site_tag_number || '',
    'Level': rec.level || '',
    'Tower': rec.tower_name || towerCode || '',
    'Flat Number': rec.flat_number || '',
    'Apartment Type': rec.apartment_type || '',
    'POD Type': rec.pod_type || '',
    'Type': rec.type || '',
    'POD Colour Code': rec.pod_colour_code || '',
  };
}

function actualFactoryRow(rec, projectCode, towerCode) {
  const sch = rec.factory_schedule || {};
  const row = baseDataRow(rec, projectCode, towerCode);
  ACTIVITIES.forEach(act => {
    row[`${ACT_PREFIX[act]}ActualStartDt`] = sch[act]?.actual_start || '';
    row[`${ACT_PREFIX[act]}ActualFinishDt`] = sch[act]?.actual_finish || '';
  });
  return row;
}

function forecastFactoryRow(rec, projectCode, towerCode) {
  const sch = rec.factory_schedule || {};
  const row = baseDataRow(rec, projectCode, towerCode);
  ACTIVITIES.forEach(act => {
    row[`${ACT_PREFIX[act]}ForecastStartDt`] = sch[act]?.forecast_start || '';
    row[`${ACT_PREFIX[act]}ForecastFinishDt`] = sch[act]?.forecast_finish || '';
  });
  return row;
}

function typologySummaryRows(records, projectCode, withForecast, stages) {
  const seen = {};
  records.forEach(r => {
    const t = typology(r);
    if (!seen[t]) seen[t] = { PodTypology: t, PodType: r.pod_type || t, PodColorCode: r.pod_colour_code || '', PodTag: r.pod_tag || r.factory_tag_number || '' };
  });
  const activeStages = (stages && stages.length > 0) ? stages : ACTIVITIES;
  return Object.values(seen).map(s => {
    const row = { ProjectCode: projectCode || '', PodTypology: s.PodTypology, PodType: s.PodType, PodColorCode: s.PodColorCode, PodTag: s.PodTag };
    if (withForecast) {
      // Aggregate existing forecast dates across all records of this typology
      const typologyRecords = records.filter(r => typology(r) === s.PodTypology);
      activeStages.forEach(act => {
        const starts = typologyRecords.map(r => r.factory_schedule?.[act]?.forecast_start).filter(Boolean).sort();
        const finishes = typologyRecords.map(r => r.factory_schedule?.[act]?.forecast_finish).filter(Boolean).sort();
        row[`${ACT_PREFIX[act]}ForecastStartDt`] = starts[0] || '';
        row[`${ACT_PREFIX[act]}ForecastFinishDt`] = finishes[0] || '';
      });
    }
    return row;
  });
}

export function generateTemplate(tower, records, type, projectCode, stages) {
  const towerCode = tower?.name || '';
  const wb = XLSX.utils.book_new();

  const baseColumns = ['Site Tag', 'Level', 'Tower', 'Flat Number', 'Apartment Type', 'POD Type', 'Type', 'POD Colour Code'];
  let pfRows;
  let columns;
  const activeStages = (stages && stages.length > 0)
    ? stages.filter(s => ACT_PREFIX[s])
    : ACTIVITIES;

  if (type === 'actual') {
    pfRows = records.map(r => actualFactoryRow(r, projectCode, towerCode));
    columns = [
      ...baseColumns,
      ...activeStages.flatMap(act => [
        `${ACT_PREFIX[act]}ActualStartDt`,
        `${ACT_PREFIX[act]}ActualFinishDt`,
      ]),
    ];
  } else if (type === 'forecast') {
    pfRows = records.map(r => forecastFactoryRow(r, projectCode, towerCode));
    columns = [
      ...baseColumns,
      ...activeStages.flatMap(act => [
        `${ACT_PREFIX[act]}ForecastStartDt`,
        `${ACT_PREFIX[act]}ForecastFinishDt`,
      ]),
    ];
  } else if (type === 'dispatch') {
    pfRows = records
      .filter(r => r.factory_schedule?.dispatch?.actual_finish || r.actual_dispatch_date)
      .map(r => dispatchFactoryRow(r, projectCode));
    columns = DISPATCH_COLUMNS;
  } else {
    // Mapping template: Tower, Level, Flat No, Apartment Type, POD Type, Type, Color Code, Site Tag, POD Tag
    pfRows = records.map(r => ({
      'Tower': r.tower_name || towerCode || '',
      'Level': r.level || '',
      'Flat No': r.flat_number || '',
      'Apartment Type': r.apartment_type || '',
      'POD Type': r.pod_type || '',
      'Type': r.type || '',
      'Color Code': r.pod_colour_code || '',
      'Site Tag': r.site_tag_number || '',
      'POD Tag': '',
    }));
    columns = ['Tower', 'Level', 'Flat No', 'Apartment Type', 'POD Type', 'Type', 'Color Code', 'Site Tag', 'POD Tag'];
  }

  const pfSheet = XLSX.utils.json_to_sheet(pfRows, { header: columns });
  pfSheet['!cols'] = columns.map(() => ({ wch: 14 }));
  XLSX.utils.book_append_sheet(wb, pfSheet, type === 'mapping' ? 'Unit Mapping' : 'POD Factory');

  if (type !== 'mapping' && type !== 'dispatch') {
    const siteRows = records.map(r => siteDataRow(r, projectCode, towerCode));
    const siteSheet = XLSX.utils.json_to_sheet(siteRows, { header: SITE_DATA_COLUMNS });
    XLSX.utils.book_append_sheet(wb, siteSheet, 'Site Data');
  }

  const fname = `PODFactory_${type.toUpperCase()}_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`;
  XLSX.writeFile(wb, fname);
}

// --- Dispatch template parsing & one-to-one tag mapping ---

export function detectDispatchSheet(wb) {
  return wb.SheetNames.some(name => {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
    return rows.length > 0 && Object.keys(rows[0]).some(k => norm(k) === 'sitepodtag');
  });
}

export function parseDispatchRows(wb) {
  const rows = [];
  wb.SheetNames.forEach(name => {
    const ws = wb.Sheets[name];
    const sheetRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
    sheetRows.forEach(row => {
      const podTag = String(row['PodTag'] ?? '').trim();
      const siteTag = String(row['SitePodTag'] ?? row['SiteProdPodTag'] ?? '').trim();
      if (!podTag && !siteTag) return;
      const dispatchFinish = parseDate(row['PodDispatchActualFinishDt']);
      rows.push({ podTag, siteTag, dispatchFinish, source: name });
    });
  });
  return rows;
}

export function buildDispatchUpdates(dispatchRows, records, userName) {
  // Build authoritative mapping from upload: siteTag -> { podTag, dispatchFinish }
  const uploadMap = {};
  const usedPodTags = new Set();
  dispatchRows.forEach(r => {
    if (r.siteTag) {
      uploadMap[r.siteTag] = { podTag: r.podTag, dispatchFinish: r.dispatchFinish };
      if (r.podTag) usedPodTags.add(r.podTag);
    }
  });

  const updates = [];
  const matched = [];
  const cleared = [];

  records.forEach(rec => {
    const siteKey = rec.site_prod_pod_tag || rec.site_tag_number;
    const inUpload = siteKey && uploadMap[siteKey];

    if (inUpload) {
      const { podTag, dispatchFinish } = inUpload;
      const schedule = JSON.parse(JSON.stringify(rec.factory_schedule || {}));
      if (dispatchFinish) {
        if (!schedule.dispatch) schedule.dispatch = {};
        schedule.dispatch.actual_finish = dispatchFinish;
      }
      const update = {
        id: rec.id,
        factory_schedule: schedule,
        pod_tag: podTag || null,
        factory_tag_number: podTag || null,
        site_prod_pod_tag: siteKey,
      };
      if (dispatchFinish) {
        update.actual_dispatch_date = dispatchFinish;
        update.delivery_status = 'delivered';
      }
      update.audit_trail = [...(rec.audit_trail || []), {
        action: 'dispatch_template_uploaded',
        user: userName,
        timestamp: new Date().toISOString(),
        details: `PodTag=${podTag || '(none)'}, SiteTag=${siteKey}, DispatchFinish=${dispatchFinish || '(none)'}`,
      }];
      updates.push(update);
      matched.push({ rec, podTag, siteTag: siteKey, dispatchFinish });
    } else if (rec.pod_tag && usedPodTags.has(rec.pod_tag)) {
      // Record not in upload but its PodTag is claimed by an upload row — clear to maintain one-to-one
      const update = {
        id: rec.id,
        pod_tag: null,
        factory_tag_number: null,
        audit_trail: [...(rec.audit_trail || []), {
          action: 'pod_tag_cleared',
          user: userName,
          timestamp: new Date().toISOString(),
          details: `Cleared PodTag "${rec.pod_tag}" to maintain one-to-one PodTag↔SiteTag mapping`,
        }],
      };
      updates.push(update);
      cleared.push({ rec, oldPodTag: rec.pod_tag });
    }
  });

  return { updates, matched, cleared };
}