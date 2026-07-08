import { useState, useMemo } from 'react';
import { Download, Factory } from 'lucide-react';
import { Button } from '@/components/ui/button';
import * as XLSX from 'xlsx';
import { floorLabel as makeFloorLabel, floorPrefixLabel } from '@/lib/floorLabel';

const BASE_HEADERS = [
  'Tower',
  'Flat No.',
  'Apartment Type',
  'Pod Type',
  'Platform ID',
  'Delivery Sequence',
  'Type',
  'POD COLOR CODE',
  'Site Tag Number',
  'POUR',
  'Floorwise start for POD Delivery',
  'PRIORITY',
  'Expected Delivery Month',
  'Delivery Date',
];

function fmtDate(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });
  } catch {
    return '';
  }
}

function fmtMonth(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
  } catch {
    return '';
  }
}

function levelNum(l) {
  const m = String(l || '').match(/(\d+)/);
  return m ? String(parseInt(m[1], 10)) : String(l || '');
}

export default function FactoryDeliveryReport({ tower, records }) {
  const levelLabel = floorPrefixLabel(tower);
  const HEADERS = [levelLabel, ...BASE_HEADERS];
  const rows = useMemo(() => {
    const schedule = tower?.unit_schedule || [];
    const platforms = tower?.platforms || [];
    const platformMapping = tower?.platform_apartment_mapping || {};
    const floorPlatformSeq = tower?.floor_platform_sequence || {};
    const pourMapping = tower?.pour_apartment_mapping || {};
    const internalSeq = tower?.internal_apartment_sequence || {};

    // Build a lookup from PodWorkflow records by level|flat|pod_type
    const recByKey = new Map();
    records.forEach(r => {
      const key = `${levelNum(r.level)}|${String(r.flat_number || '')}|${r.pod_type || ''}`;
      if (!recByKey.has(key)) recByKey.set(key, r);
    });

    const source = schedule.length > 0
      ? schedule.map(row => ({
          level: row['Level'] || '',
          tower: row['Tower'] || tower?.name || '',
          flat: row['Flat No'] || '',
          aptType: row['Apartment Type'] || '',
          pbu: row['POD Type'] || '',
          podType: row['POD Type'] || '',
          type: row['Type'] || '',
          colour: row['Color Code'] || '',
        }))
      : records.map(r => ({
          level: r.level || '',
          tower: r.tower_name || tower?.name || '',
          flat: r.flat_number || '',
          aptType: r.apartment_type || '',
          pbu: r.type || '',
          podType: r.pod_type || '',
          type: r.pod_type || '',
          colour: r.pod_colour_code || '',
        }));

    return source.map(s => {
      const lvl = levelNum(s.level);
      const key = `${lvl}|${s.flat}|${s.podType}`;
      const rec = recByKey.get(key);

      // Platform ID: look up platform name by index from mapping
      let platformId = '';
      const platIdx = platformMapping[lvl]?.[s.flat];
      if (platIdx != null && platforms[platIdx]) {
        platformId = platforms[platIdx].name || `PF${platIdx + 1}`;
      } else if (platIdx != null) {
        platformId = `PF${platIdx + 1}`;
      }

      // Delivery Sequence: from floor_platform_sequence
      const seqIdx = floorPlatformSeq[lvl]?.[s.flat];
      const deliverySeq = seqIdx != null ? `${platformId || 'PF'}.${seqIdx}` : '';

      // POUR: from pour_apartment_mapping (maps apartment series -> pour number)
      const flatSeries = s.flat.replace(/\d+$/, '');
      const pourNum = pourMapping[flatSeries] || pourMapping[s.flat];
      const pour = pourNum != null ? `POUR ${pourNum}` : '';

      // Floorwise start for POD Delivery — use forecast_delivery_date from record
      const floorwiseStart = rec?.forecast_delivery_date || '';

      // Delivery Date
      const deliveryDate = rec?.forecast_delivery_date || rec?.actual_delivery_date || '';

      // Expected Delivery Month
      const expectedMonth = deliveryDate ? fmtMonth(deliveryDate) : '';

      return {
        level: s.level || lvl,
        tower: s.tower,
        flat: s.flat,
        aptType: s.aptType,
        pbu: s.pbu,
        platformId,
        deliverySeq,
        type: s.type,
        colour: s.colour,
        siteTag: rec?.site_tag_number || '',
        pour,
        floorwiseStart,
        priority: rec?.priority ?? '',
        expectedMonth,
        deliveryDate,
      };
    });
  }, [tower, records]);

  const handleDownload = () => {
    const data = rows.map(r => ({
      [levelLabel]: makeFloorLabel(r.level, tower),
      'Tower': r.tower,
      'Flat No.': r.flat,
      'Apartment Type': r.aptType,
      'Pod Type': r.pbu,
      'Platform ID': r.platformId,
      'Delivery Sequence': r.deliverySeq,
      'Type': r.type,
      'POD COLOR CODE': r.colour,
      'Site Tag Number': r.siteTag,
      'POUR': r.pour,
      'Floorwise start for POD Delivery': r.floorwiseStart ? fmtDate(r.floorwiseStart) : '',
      'PRIORITY': r.priority,
      'Expected Delivery Month': r.expectedMonth,
      'Delivery Date': r.deliveryDate ? fmtDate(r.deliveryDate) : '',
    }));

    const ws = XLSX.utils.json_to_sheet(data, { header: HEADERS });
    ws['!cols'] = HEADERS.map(h => ({ wch: h.length + 4 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Factory Delivery');
    XLSX.writeFile(wb, `Factory_Delivery_Report_${tower?.name || 'Tower'}.xlsx`);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Factory className="w-4 h-4 text-primary" />
          <div>
            <h3 className="text-sm font-semibold text-foreground">Factory — POD Delivery Sequence</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{rows.length} POD record{rows.length !== 1 ? 's' : ''}</p>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={handleDownload} className="gap-1.5 border-primary text-primary">
          <Download className="w-3.5 h-3.5" /> Download Excel
        </Button>
      </div>

      <div className="overflow-auto border border-border rounded-lg max-h-[28rem]">
        <table className="w-full text-xs border-collapse min-w-max">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[#D9EAF5]">
              {HEADERS.map(h => (
                <th key={h} className="border border-black/80 px-2 py-2 text-left font-semibold text-black whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="bg-white hover:bg-blue-50/30">
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{makeFloorLabel(r.level, tower)}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.tower || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.flat || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.aptType || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.pbu || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.platformId || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.deliverySeq || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.type || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 text-center whitespace-nowrap">
                  {r.colour ? (
                    <span className="inline-flex items-center gap-1">
                      {r.colour}
                    </span>
                  ) : '—'}
                </td>
                <td className="border border-black/80 px-2 py-1.5 font-mono text-primary whitespace-nowrap">{r.siteTag || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.pour || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.floorwiseStart ? fmtDate(r.floorwiseStart) : '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 text-center font-medium whitespace-nowrap">{r.priority || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.expectedMonth || '—'}</td>
                <td className="border border-black/80 px-2 py-1.5 whitespace-nowrap">{r.deliveryDate ? fmtDate(r.deliveryDate) : '—'}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={HEADERS.length} className="border border-black/80 px-3 py-6 text-center text-muted-foreground">
                  No data — upload site mapping first.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}