/**
 * Returns the display label for a floor/level number using the tower's
 * configured prefix (e.g. "Floor", "Level", "Story") and any per-floor
 * custom name from tower.floor_names.
 *
 * @param {number|string} floor - The floor number
 * @param {object} tower - The tower object with floor_naming_prefix and floor_names
 * @returns {string} e.g. "Floor 5", "Level 10", or a custom name like "Ground Floor"
 */
export function floorPrefixLabel(tower) {
  return tower?.floor_naming_prefix || 'Floor';
}

export function floorLabel(floor, tower) {
  if (floor == null || floor === '') return '—';
  const floorNames = tower?.floor_names || {};
  const custom = floorNames[String(floor)];
  if (custom) return custom;
  const prefix = tower?.floor_naming_prefix || 'Floor';
  // Strip any existing prefix (Level, Floor, Story, FL, Lvl, etc.) from the value
  const stripped = String(floor).replace(/^(Level|Floor|Story|Storey|Fl|Lvl|L)\s*/i, '');
  return `${prefix} ${stripped}`;
}