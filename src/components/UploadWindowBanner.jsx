import { Lock, CalendarClock } from 'lucide-react';

/**
 * Banner shown when uploads are restricted by the monthly upload window.
 */
export default function UploadWindowBanner({ config }) {
  if (!config || config.from_day == null || config.to_day == null) return null;

  const today = new Date().getDate();
  const isOpen = today >= config.from_day && today <= config.to_day;

  if (isOpen) {
    return (
      <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-3 py-2">
        <CalendarClock className="w-3.5 h-3.5 flex-shrink-0" />
        Upload window is open (Day {config.from_day}–{config.to_day} of each month).
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2">
      <Lock className="w-3.5 h-3.5 flex-shrink-0" />
      Uploads are locked. The monthly upload window is Day {config.from_day}–{config.to_day}. Today is day {today}.
    </div>
  );
}