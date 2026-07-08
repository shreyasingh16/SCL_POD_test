import { useMemo } from 'react';
import { floorLabel as makeFloorLabel } from '@/lib/floorLabel';

export default function FloorPlatformGrid({ tower, platforms, floorSeq, onFloorSeqChange }) {
  const totalFloors = tower?.total_floors || 0;
  const floorStart = tower?.floor_number_start ?? 1;
  const floorPrefix = tower?.floor_naming_prefix || 'Floor';
  const flatsPerFloor = tower?.flats_per_floor || 0;

  const floors = useMemo(
    () => Array.from({ length: totalFloors }, (_, i) => floorStart + i),
    [totalFloors, floorStart]
  );

  // Derive apartment numbers for a floor: prefer uploaded unit schedule, else generate from flats_per_floor
  const getApartments = (floor) => {
    const schedule = tower?.unit_schedule || [];
    const floorStr = String(floor);
    const apts = schedule
      .filter(row => {
        const raw = String(row.Level ?? '').trim();
        if (raw === floorStr) return true;
        // Extract numeric part to handle "Level 50", "L50", "FL-50" etc.
        const num = raw.replace(/[^0-9]/g, '');
        return num === floorStr;
      })
      .map(row => row['Flat Number'])
      .filter(Boolean);
    if (apts.length > 0) return [...new Set(apts)];

    if (flatsPerFloor > 0) {
      return Array.from({ length: flatsPerFloor }, (_, i) =>
        `${floor}${String(i + 1).padStart(2, '0')}`
      );
    }
    return [];
  };

  const getFloorData = (floor) => {
    const raw = floorSeq?.[floor];
    return typeof raw === 'object' && raw !== null ? raw : {};
  };

  const toggleCell = (floor, apt, platformIdx) => {
    const floorData = { ...getFloorData(floor) };
    if (floorData[apt] === platformIdx) {
      delete floorData[apt];
    } else {
      floorData[apt] = platformIdx;
    }
    onFloorSeqChange({ ...floorSeq, [floor]: floorData });
  };

  if (floors.length === 0) {
    return (
      <p className="text-xs text-muted-foreground italic">
        Configure Total Floors in Tower Configurator to enable the floor platform grid.
      </p>
    );
  }

  if (platforms.length === 0) {
    return (
      <p className="text-xs text-muted-foreground italic">
        Add platforms above to enable apartment-to-platform assignment.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {[...floors].reverse().map(floor => {
        const apts = getApartments(floor);
        const floorData = getFloorData(floor);
        return (
          <div key={floor} className="border border-border rounded-lg overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-muted/40">
                  <th className="border border-border px-3 py-2 text-left font-medium text-foreground whitespace-nowrap" rowSpan={2}>
                    {makeFloorLabel(floor, tower)}
                  </th>
                  <th colSpan={Math.max(apts.length, 1)} className="border border-border px-3 py-2 text-center font-medium text-muted-foreground">
                    Apartment Numbers
                  </th>
                  <th className="border border-border px-3 py-2 text-center font-medium text-muted-foreground w-20" rowSpan={2}>Platform</th>
                </tr>
                <tr className="bg-muted/20">
                  {apts.length > 0 ? apts.map(apt => (
                    <th key={apt} className="border border-border px-2 py-1 text-center font-mono text-muted-foreground min-w-[3rem]">
                      {apt}
                    </th>
                  )) : (
                    <th className="border border-border px-2 py-1 text-center text-muted-foreground italic">No apartments</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {platforms.map((pf, pIdx) => (
                  <tr key={pIdx} className="hover:bg-muted/10">
                    <td className="border border-border bg-muted/20"></td>
                    {apts.map(apt => {
                      const isSelected = floorData[apt] === pIdx;
                      return (
                        <td
                          key={apt}
                          className={`border border-border px-2 py-1.5 text-center cursor-pointer select-none transition-colors ${isSelected ? 'bg-green-50' : ''}`}
                          onClick={() => toggleCell(floor, apt, pIdx)}
                        >
                          {isSelected ? (
                            <span className="text-green-600 font-semibold">Yes</span>
                          ) : (
                            <span className="text-transparent">·</span>
                          )}
                        </td>
                      );
                    })}
                    {apts.length === 0 && <td className="border border-border"></td>}
                    <td className="border border-border px-2 py-1.5 text-center font-medium text-foreground whitespace-nowrap">
                      PF {pf.priority}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}