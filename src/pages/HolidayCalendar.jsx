import { useEffect, useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { CalendarDays, Plus, Trash2, ChevronLeft, ChevronRight, X, Save, Send, Pencil, History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import SundayPicker from '@/components/SundayPicker';
import WeeklyHolidayPicker from '@/components/WeeklyHolidayPicker';
import HolidayUpload from '@/components/HolidayUpload';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const TYPE_COLORS = {
  national: 'bg-red-100 text-red-700 border-red-200',
  regional: 'bg-blue-100 text-blue-700 border-blue-200',
  company: 'bg-purple-100 text-purple-700 border-purple-200',
  sunday: 'bg-slate-100 text-slate-500 border-slate-200',
};

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}
function getFirstDayOfMonth(year, month) {
  return new Date(year, month, 1).getDay();
}
function getSundaysInMonth(year, month) {
  const days = [];
  const total = getDaysInMonth(year, month);
  for (let d = 1; d <= total; d++) {
    if (new Date(year, month, d).getDay() === 0) days.push(d);
  }
  return days;
}
function toDateStr(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export default function HolidayCalendar() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [holidays, setHolidays] = useState([]);
  const [selectedSundays, setSelectedSundays] = useState([]);
  const [weeklyHolidays, setWeeklyHolidays] = useState([]);
  const [weeklyExclusions, setWeeklyExclusions] = useState([]);
  const [savedSundays, setSavedSundays] = useState([]);
  const [savedWeeklyHolidays, setSavedWeeklyHolidays] = useState([]);
  const [savedWeeklyExclusions, setSavedWeeklyExclusions] = useState([]);
  const [status, setStatus] = useState('draft');
  const [auditLog, setAuditLog] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsId, setSettingsId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', date: '', type: 'national', recurring: false, notes: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const user = await base44.auth.me().catch(() => null);
      setCurrentUser(user);
      const [h, s] = await Promise.all([
        base44.entities.Holiday.list('-date', 500),
        base44.entities.HolidaySettings.filter({ year }),
      ]);
      setHolidays(h);
      if (s.length > 0) {
        setSelectedSundays(s[0].selected_sundays || []);
        setWeeklyHolidays(s[0].weekly_holidays || []);
        setWeeklyExclusions(s[0].weekly_holiday_exclusions || []);
        setSavedSundays(s[0].selected_sundays || []);
        setSavedWeeklyHolidays(s[0].weekly_holidays || []);
        setSavedWeeklyExclusions(s[0].weekly_holiday_exclusions || []);
        setStatus(s[0].status || 'draft');
        setAuditLog(s[0].audit_log || []);
        setSettingsId(s[0].id);
      } else {
        setSelectedSundays([]);
        setWeeklyHolidays([]);
        setWeeklyExclusions([]);
        setSavedSundays([]);
        setSavedWeeklyHolidays([]);
        setSavedWeeklyExclusions([]);
        setStatus('draft');
        setAuditLog([]);
        setSettingsId(null);
      }
      setLoading(false);
    }
    load();
  }, [year]);

  function updateSundays(sundays) { setSelectedSundays(sundays); }
  function updateWeeklyHolidays(days) { setWeeklyHolidays(days); }
  function toggleWeeklyExclusion(dateStr) {
    const next = new Set(weeklyExclusions);
    if (next.has(dateStr)) next.delete(dateStr);
    else next.add(dateStr);
    setWeeklyExclusions([...next].sort());
  }

  function describeChanges(oldS, newS, oldW, newW, oldE, newE) {
    const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const parts = [];
    const sAdded = newS.filter(x => !oldS.includes(x));
    const sRemoved = oldS.filter(x => !newS.includes(x));
    if (sAdded.length) parts.push(`+${sAdded.length} Sunday(s)`);
    if (sRemoved.length) parts.push(`-${sRemoved.length} Sunday(s)`);
    const wAdded = newW.filter(x => !oldW.includes(x)).map(d => dayNames[d]);
    const wRemoved = oldW.filter(x => !newW.includes(x)).map(d => dayNames[d]);
    if (wAdded.length) parts.push(`+weekly: ${wAdded.join(', ')}`);
    if (wRemoved.length) parts.push(`-weekly: ${wRemoved.join(', ')}`);
    const eAdded = newE.filter(x => !oldE.includes(x));
    const eRemoved = oldE.filter(x => !newE.includes(x));
    if (eAdded.length) parts.push(`+${eAdded.length} exclusion(s)`);
    if (eRemoved.length) parts.push(`-${eRemoved.length} exclusion(s)`);
    return parts.length ? parts.join('; ') : 'No changes';
  }

  async function persistSettings(newStatus, actionLabel, detailsOverride) {
    setSavingSettings(true);
    try {
      const details = detailsOverride || describeChanges(savedSundays, selectedSundays, savedWeeklyHolidays, weeklyHolidays, savedWeeklyExclusions, weeklyExclusions);
      const entry = { action: actionLabel, user: currentUser?.full_name || currentUser?.email || 'System', timestamp: new Date().toISOString(), details };
      const newLog = [...auditLog, entry];
      const data = {
        selected_sundays: selectedSundays,
        weekly_holidays: weeklyHolidays,
        weekly_holiday_exclusions: weeklyExclusions,
        status: newStatus,
        audit_log: newLog,
        year,
      };
      if (settingsId) {
        await base44.entities.HolidaySettings.update(settingsId, data);
      } else {
        const rec = await base44.entities.HolidaySettings.create(data);
        setSettingsId(rec.id);
      }
      setSavedSundays([...selectedSundays]);
      setSavedWeeklyHolidays([...weeklyHolidays]);
      setSavedWeeklyExclusions([...weeklyExclusions]);
      setStatus(newStatus);
      setAuditLog(newLog);
    } catch (e) {
      console.error(e);
    }
    setSavingSettings(false);
  }

  function handleSave() { persistSettings('draft', 'save'); }
  function handleSubmit() { persistSettings('submitted', 'submit'); }
  async function handleEdit() {
    setSavingSettings(true);
    try {
      const entry = { action: 'edit', user: currentUser?.full_name || currentUser?.email || 'System', timestamp: new Date().toISOString(), details: 'Reverted to draft for editing' };
      const newLog = [...auditLog, entry];
      if (settingsId) {
        await base44.entities.HolidaySettings.update(settingsId, { status: 'draft', audit_log: newLog });
      }
      setStatus('draft');
      setAuditLog(newLog);
    } catch (e) { console.error(e); }
    setSavingSettings(false);
  }

  async function addHoliday() {
    if (!form.name || !form.date) return;
    setSaving(true);
    const created = await base44.entities.Holiday.create(form);
    setHolidays(prev => [...prev, created]);
    setForm({ name: '', date: '', type: 'national', recurring: false, notes: '' });
    setShowForm(false);
    setSaving(false);
  }

  async function deleteHoliday(id) {
    await base44.entities.Holiday.delete(id);
    setHolidays(prev => prev.filter(h => h.id !== id));
  }

  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const isSubmitted = status === 'submitted';
  const isDirty = JSON.stringify([...selectedSundays].sort()) !== JSON.stringify([...savedSundays].sort()) ||
    JSON.stringify([...weeklyHolidays].sort()) !== JSON.stringify([...savedWeeklyHolidays].sort()) ||
    JSON.stringify([...weeklyExclusions].sort()) !== JSON.stringify([...savedWeeklyExclusions].sort());

  // Build holiday map for current month
  const holidayMap = useMemo(() => {
    const map = {};
    holidays.forEach(h => {
      const d = new Date(h.date + 'T00:00:00');
      const hYear = h.recurring ? year : d.getFullYear();
      const hMonth = d.getMonth();
      const hDay = d.getDate();
      if (hYear === year && hMonth === month) {
        map[hDay] = map[hDay] || [];
        map[hDay].push(h);
      }
    });
    const sundaySet = new Set(selectedSundays);
    getSundaysInMonth(year, month).forEach(d => {
      const dateStr = toDateStr(year, month, d);
      if (sundaySet.has(dateStr)) {
        const alreadySunday = (map[d] || []).some(h => h.type === 'sunday');
        if (!alreadySunday) {
          map[d] = map[d] || [];
          map[d].push({ id: `sun-${d}`, name: 'Sunday', type: 'sunday', date: dateStr });
        }
      }
    });
    const weeklySet = new Set(weeklyHolidays);
    const exclSet = new Set(weeklyExclusions);
    if (weeklySet.size > 0) {
      for (let d = 1; d <= getDaysInMonth(year, month); d++) {
        const dow = new Date(year, month, d).getDay();
        if (weeklySet.has(dow)) {
          const dateStr = toDateStr(year, month, d);
          if (exclSet.has(dateStr)) continue;
          const dayName = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][dow];
          const already = (map[d] || []).some(h => h.name === dayName && h.type === 'sunday');
          if (!already) {
            map[d] = map[d] || [];
            map[d].push({ id: `wk-${d}`, name: dayName, type: 'sunday', date: dateStr, isWeekly: true });
          }
        }
      }
    }
    return map;
  }, [holidays, year, month, selectedSundays, weeklyHolidays, weeklyExclusions]);

  // Holidays list for sidebar (entire year)
  const yearHolidays = useMemo(() => {
    const list = [];
    holidays.forEach(h => {
      const d = new Date(h.date + 'T00:00:00');
      const hYear = h.recurring ? year : d.getFullYear();
      if (hYear === year) list.push({ ...h, _date: d });
    });
    const sundaySet = new Set(selectedSundays);
    if (sundaySet.size > 0) {
      for (let m = 0; m < 12; m++) {
        getSundaysInMonth(year, m).forEach(day => {
          const dateStr = toDateStr(year, m, day);
          if (sundaySet.has(dateStr)) {
            list.push({ id: `sun-${m}-${day}`, name: 'Sunday', type: 'sunday', date: dateStr, _date: new Date(year, m, day) });
          }
        });
      }
    }
    const weeklySet = new Set(weeklyHolidays);
    const exclSet = new Set(weeklyExclusions);
    if (weeklySet.size > 0) {
      const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
      for (let m = 0; m < 12; m++) {
        const total = getDaysInMonth(year, m);
        for (let d = 1; d <= total; d++) {
          const dow = new Date(year, m, d).getDay();
          if (weeklySet.has(dow)) {
            const dateStr = toDateStr(year, m, d);
            if (exclSet.has(dateStr)) continue;
            if (!list.some(h => h.date === dateStr && h.type === 'sunday')) {
              list.push({ id: `wk-${m}-${d}`, name: dayNames[dow], type: 'sunday', date: dateStr, _date: new Date(year, m, d) });
            }
          }
        }
      }
    }
    list.sort((a, b) => a._date - b._date);
    return list;
  }, [holidays, year, selectedSundays, weeklyHolidays, weeklyExclusions]);

  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const totalHolidays = yearHolidays.length;

  function prevMonth() {
    if (month === 0) { setMonth(11); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  }
  function nextMonth() {
    if (month === 11) { setMonth(0); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground font-heading flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-primary" /> Holiday Calendar
          </h1>
          <p className="text-sm text-muted-foreground mt-1">{totalHolidays} holidays in {year}</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <WeeklyHolidayPicker selected={weeklyHolidays} onChange={updateWeeklyHolidays} disabled={isSubmitted} />
          <SundayPicker year={year} selectedSundays={selectedSundays} onChange={updateSundays} disabled={isSubmitted} />
          {/* Year selector */}
          <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
            <SelectTrigger className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[year - 1, year, year + 1, year + 2].map(y => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <HolidayUpload onImported={newHolidays => setHolidays(prev => [...prev, ...newHolidays])} />
          <Button onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4" /> Add Holiday
          </Button>
        </div>
      </div>

      {/* Settings toolbar */}
      {isSubmitted ? (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 mb-4 flex items-center justify-between">
          <span className="text-sm text-amber-800 font-medium">Holiday settings are submitted and locked.</span>
          <Button variant="outline" size="sm" onClick={handleEdit} disabled={savingSettings}>
            <Pencil className="w-3.5 h-3.5" /> Edit
          </Button>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg px-4 py-2.5 mb-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Draft mode — changes can be made for any date.</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleSave} disabled={savingSettings || !isDirty}>
              <Save className="w-3.5 h-3.5" /> {savingSettings ? 'Saving...' : 'Save'}
            </Button>
            <Button size="sm" onClick={handleSubmit} disabled={savingSettings}>
              <Send className="w-3.5 h-3.5" /> Submit
            </Button>
          </div>
        </div>
      )}

      {/* Add Holiday Form */}
      {showForm && (
        <div className="bg-card border border-border rounded-lg p-5 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-foreground">New Holiday</h3>
            <button onClick={() => setShowForm(false)}><X className="w-4 h-4 text-muted-foreground hover:text-foreground" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Label className="text-xs mb-1 block">Holiday Name *</Label>
              <Input placeholder="e.g. Republic Day" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Date *</Label>
              <Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Type</Label>
              <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="national">National</SelectItem>
                  <SelectItem value="regional">Regional</SelectItem>
                  <SelectItem value="company">Company</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs mb-1 block">Notes</Label>
              <Input placeholder="Optional notes" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>
          <div className="flex items-center gap-4 mt-4">
            <div className="flex items-center gap-2">
              <Switch id="recurring" checked={form.recurring} onCheckedChange={v => setForm(f => ({ ...f, recurring: v }))} />
              <Label htmlFor="recurring" className="text-sm cursor-pointer">Recurring annually</Label>
            </div>
            <div className="flex gap-2 ml-auto">
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button onClick={addHoliday} disabled={saving || !form.name || !form.date}>
                {saving ? 'Saving...' : 'Save Holiday'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar */}
        <div className="lg:col-span-2 bg-card border border-border rounded-lg overflow-hidden">
          {/* Month nav */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <button onClick={prevMonth} className="p-1 hover:bg-muted rounded"><ChevronLeft className="w-4 h-4" /></button>
            <h2 className="text-sm font-semibold text-foreground">{MONTHS[month]} {year}</h2>
            <button onClick={nextMonth} className="p-1 hover:bg-muted rounded"><ChevronRight className="w-4 h-4" /></button>
          </div>
          {/* Day headers */}
          <div className="grid grid-cols-7 border-b border-border">
            {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => (
              <div key={d} className="text-center text-xs font-medium text-muted-foreground py-2">{d}</div>
            ))}
          </div>
          {/* Days grid */}
          <div className="grid grid-cols-7">
            {Array.from({ length: firstDay }).map((_, i) => (
              <div key={`e${i}`} className="min-h-[80px] border-b border-r border-border/50 bg-muted/20" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const dateStr = toDateStr(year, month, day);
              const dow = new Date(year, month, day).getDay();
              const isToday = year === today.getFullYear() && month === today.getMonth() && day === today.getDate();
              const isSun = dow === 0;
              const dayHolidays = holidayMap[day] || [];
              const isHoliday = dayHolidays.length > 0;
              const isExcludedWeekly = weeklyHolidays.includes(dow) && weeklyExclusions.includes(dateStr);
              return (
                <div
                  key={day}
                  className={`min-h-[80px] border-b border-r border-border/50 p-1.5 ${isHoliday ? 'bg-red-50/60' : ''} ${(firstDay + i + 1) % 7 === 0 ? 'border-r-0' : ''}`}
                >
                  <span className={`text-xs font-medium inline-flex items-center justify-center w-6 h-6 rounded-full ${isToday ? 'bg-primary text-primary-foreground' : isSun ? 'text-red-500' : 'text-foreground'}`}>
                    {day}
                  </span>
                  {isExcludedWeekly && !isSubmitted && (
                    <button
                      type="button"
                      onClick={() => toggleWeeklyExclusion(dateStr)}
                      className="mt-0.5 text-[9px] text-amber-600 hover:text-amber-700 underline"
                      title="This date was excluded from weekly holidays — click to restore"
                    >
                      restore
                    </button>
                  )}
                  <div className="mt-0.5 space-y-0.5">
                    {dayHolidays.slice(0, 2).map((h, idx) => (
                      <div key={idx} className={`text-[10px] px-1 py-0.5 rounded border truncate flex items-center gap-0.5 ${TYPE_COLORS[h.type] || TYPE_COLORS.national}`}>
                        <span className="truncate flex-1">{h.name}</span>
                        {h.isWeekly && !isSubmitted && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); toggleWeeklyExclusion(h.date); }}
                            className="shrink-0 hover:text-red-600 transition-colors"
                            title={`Remove ${h.date} from weekly holidays`}
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    {dayHolidays.length > 2 && <div className="text-[10px] text-muted-foreground">+{dayHolidays.length - 2} more</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Holiday List */}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h3 className="text-sm font-semibold text-foreground">All Holidays — {year}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{holidays.filter(h => { const d = new Date(h.date+'T00:00:00'); return h.recurring ? true : d.getFullYear() === year; }).length} manual{selectedSundays.length > 0 ? ` + ${selectedSundays.length} Sunday${selectedSundays.length !== 1 ? 's' : ''}` : ''}{weeklyHolidays.length > 0 ? ` + ${weeklyHolidays.length} weekly day${weeklyHolidays.length !== 1 ? 's' : ''}` : ''}</p>
          </div>
          <div className="overflow-y-auto max-h-[500px] divide-y divide-border">
            {loading ? (
              <div className="p-4 text-sm text-muted-foreground text-center">Loading...</div>
            ) : yearHolidays.length === 0 ? (
              <div className="p-6 text-sm text-muted-foreground text-center">No holidays added yet.</div>
            ) : yearHolidays.map((h, idx) => (
              <div key={h.id || idx} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/30">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{h.name}</p>
                  <p className="text-xs text-muted-foreground">{new Date(h.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                  <span className={`inline-block text-[10px] px-1.5 py-0.5 rounded border mt-0.5 ${TYPE_COLORS[h.type] || TYPE_COLORS.national}`}>
                    {h.type}{h.recurring ? ' · recurring' : ''}
                  </span>
                </div>
                {h.type !== 'sunday' && (
                  <button onClick={() => deleteHoliday(h.id)} className="text-muted-foreground hover:text-red-500 mt-0.5">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Change Log */}
      {auditLog.length > 0 && (
        <div className="bg-card border border-border rounded-lg overflow-hidden mt-6">
          <div className="px-5 py-3 border-b border-border flex items-center gap-2">
            <History className="w-4 h-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">Change Log</h3>
          </div>
          <div className="divide-y divide-border max-h-60 overflow-y-auto">
            {[...auditLog].reverse().map((entry, idx) => (
              <div key={idx} className="px-4 py-2.5 flex items-start gap-3">
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                  entry.action === 'submit' ? 'bg-green-100 text-green-700' :
                  entry.action === 'save' ? 'bg-blue-100 text-blue-700' :
                  'bg-amber-100 text-amber-700'
                }`}>
                  {entry.action === 'submit' ? 'Submitted' : entry.action === 'save' ? 'Saved' : 'Edited'}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-foreground">{entry.details}</p>
                  <p className="text-[10px] text-muted-foreground">{entry.user} · {new Date(entry.timestamp).toLocaleString()}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}