import { ACTIVITIES, ACTIVITY_LABELS, typology } from '@/components/pod-workflow/factoryTemplateUtils';

export { ACTIVITIES, ACTIVITY_LABELS, typology };

export const fmt = (d) => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : '—';

// Normalize a level code to its trailing number with leading zeros stripped,
// so config levels ("1".."20") and uploaded levels ("Level 01".."Level 20") merge.
export function levelNum(l) {
  const m = String(l || '').match(/(\d+)/);
  return m ? String(parseInt(m[1], 10)) : String(l || '');
}

export function sortLevels(levels) {
  const num = (l) => parseInt(String(l).match(/(\d+)/)?.[1], 10);
  return [...levels].sort((a, b) => {
    const na = num(a), nb = num(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return String(a).localeCompare(String(b));
  });
}

export function recStatus(r) {
  if (!r) return 'not_started';
  if (r.delivery_status === 'delivered' || r.actual_dispatch_date || r.factory_schedule?.dispatch?.actual_start) return 'dispatched';
  if (r.production_status === 'completed') return 'completed';
  if (r.production_status === 'in_progress') return 'in_progress';
  return 'not_started';
}

export function isDone(r) {
  const s = recStatus(r);
  return s === 'completed' || s === 'dispatched';
}

export const STATUS_META = {
  not_started: { label: 'Not Started', dot: 'bg-gray-400', text: 'text-gray-600', chip: 'bg-gray-100 text-gray-600 border-gray-300' },
  in_progress: { label: 'In Progress', dot: 'bg-orange-500', text: 'text-orange-600', chip: 'bg-orange-100 text-orange-700 border-orange-300' },
  completed: { label: 'Completed', dot: 'bg-green-500', text: 'text-green-600', chip: 'bg-green-100 text-green-700 border-green-300' },
  dispatched: { label: 'Dispatched', dot: 'bg-blue-500', text: 'text-blue-600', chip: 'bg-blue-100 text-blue-700 border-blue-300' },
};

export function badgeClass(cell) {
  const present = new Set(cell.map(recStatus));
  if ([...present].every(s => s === 'dispatched')) return 'bg-blue-100 text-blue-700 border-blue-300';
  if ([...present].every(s => s === 'completed' || s === 'dispatched')) return 'bg-green-100 text-green-700 border-green-300';
  if (present.has('in_progress')) return 'bg-orange-100 text-orange-700 border-orange-300';
  return 'bg-gray-100 text-gray-600 border-gray-300';
}

// Build one enriched row per uploaded Unit Schedule row, overlaid with the
// matching PodWorkflow record (factory mapping) when available. Falls back to
// records alone when no unit schedule has been uploaded.
export function enrichSchedule(tower, records) {
  const schedule = tower?.unit_schedule || [];
  const recByKey = new Map();
  records.forEach(r => {
    const key = `${levelNum(r.level)}|${String(r.flat_number || '')}|${r.pod_type || ''}`;
    if (!recByKey.has(key)) recByKey.set(key, r);
  });

  if (schedule.length === 0) {
    return records.map(r => ({
      lvl: levelNum(r.level),
      flat: String(r.flat_number || ''),
      typ: typology(r),
      aptType: r.apartment_type || '',
      type: r.type || '',
      colour: r.pod_colour_code || '',
      rec: r,
    }));
  }

  return schedule.map(row => {
    const lvl = levelNum(row['Level']);
    const flat = String(row['Flat No'] || row['Flat Number'] || '');
    const typ = row['POD Type'] || '';
    const key = `${lvl}|${flat}|${typ}`;
    return {
      lvl,
      flat,
      typ,
      aptType: row['Apartment Type'] || '',
      type: row['Type'] || '',
      colour: row['Color Code'] || row['POD Colour Code'] || '',
      rec: recByKey.get(key) || null,
    };
  });
}