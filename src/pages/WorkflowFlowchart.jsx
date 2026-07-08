import { Link } from 'react-router-dom';
import { useState } from 'react';
import Breadcrumb from '@/components/Breadcrumb';
import {
  LayoutDashboard, FolderKanban, Building2, Boxes, DoorOpen,
  CalendarDays, Users, ArrowRight, ArrowDown, ChevronRight,
  Layers, Clock, Map, CalendarClock, HardHat, Factory,
  Wrench, ClipboardList, BarChart3, Truck
} from 'lucide-react';

const STAGE_COLORS = {
  app: { bg: '#1e3a5f', icon: '#60a5fa' },
  project: { bg: '#1e4d3a', icon: '#4ade80' },
  tower: { bg: '#4a1d3a', icon: '#f472b6' },
  config: { bg: '#3a2e1d', icon: '#fbbf24' },
  factory: { bg: '#3a1d1d', icon: '#fb7185' },
  site: { bg: '#1d2e3a', icon: '#38bdf8' },
  report: { bg: '#2d1d3a', icon: '#a78bfa' },
  cross: { bg: '#1d3a3a', icon: '#2dd4bf' },
};

function Node({ icon: Icon, label, sub, color }) {
  return (
    <div
      className="flex items-center gap-3 rounded-lg px-4 py-3 border shadow-sm w-[300px] max-w-full"
      style={{ backgroundColor: color.bg, borderColor: color.bg + '88' }}
    >
      <div
        className="w-10 h-10 rounded-md flex items-center justify-center shrink-0"
        style={{ backgroundColor: color.icon + '22' }}
      >
        <Icon className="w-5 h-5" style={{ color: color.icon }} />
      </div>
      <div className="text-left">
        <p className="text-sm font-semibold text-white leading-tight">{label}</p>
        {sub && <p className="text-[11px] text-white/60 leading-tight mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

function Arrow() {
  return (
    <div className="flex items-center justify-center text-white/30 py-1">
      <ArrowDown className="w-5 h-5" />
    </div>
  );
}

function Card({ title, children, accent }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-5">
      <h3 className="text-sm font-bold uppercase tracking-wider mb-4" style={{ color: accent }}>
        {title}
      </h3>
      {children}
    </div>
  );
}

function Pill({ children, color = '#60a5fa' }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border"
      style={{ backgroundColor: color + '18', borderColor: color + '44', color }}
    >
      {children}
    </span>
  );
}

export default function WorkflowFlowchart() {
  const [dateTab, setDateTab] = useState('slab');
  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 md:p-10">
      <div className="max-w-6xl mx-auto">
        <Breadcrumb items={[{ label: 'Dashboard', href: '/' }, { label: 'Workflow Flowchart' }]} />

        <div className="text-center mb-10">
          <h1 className="text-3xl font-bold mb-2">POD Production Tracker — Workflow Flowchart</h1>
          <p className="text-white/50 text-sm">End-to-end flow from project setup to POD installation</p>
        </div>

        {/* SECTION 1: Main Navigation Flow */}
        <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-950 p-6 md:p-8 mb-8">
          <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-blue-500 rounded-full"></span>
            Application Navigation Flow
          </h2>

          <div className="flex flex-col items-center gap-0">
            <Node icon={LayoutDashboard} label="Dashboard" sub="Global KPIs & overview" color={STAGE_COLORS.app} />
            <Arrow />
            <Node icon={FolderKanban} label="Projects" sub="List / search all projects" color={STAGE_COLORS.project} />
            <Arrow />
            <Node icon={Building2} label="New Project" sub="Setup: client, location, towers, POD types" color={STAGE_COLORS.project} />
            <Arrow />
            <Node icon={Layers} label="Project Detail" sub="Towers · Workflow Stages · Stage Durations" color={STAGE_COLORS.project} />
            <Arrow />
            <Node icon={Building2} label="Tower Detail" sub="Operational hub (8 tabs)" color={STAGE_COLORS.tower} />
            <Arrow />
            <Node icon={DoorOpen} label="Apartment Detail" sub="Individual unit + POD status" color={STAGE_COLORS.tower} />
          </div>
        </div>

        {/* SECTION 2: Tower Detail Modules */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 md:p-8 mb-8">
          <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-pink-500 rounded-full"></span>
            Tower Detail — Module Breakdown
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card accent="#fbbf24" title="Planning & Configuration">
              <div className="flex flex-col gap-3">
                <Node icon={Layers} label="Floor Pours" sub="Pour schedule per floor" color={STAGE_COLORS.config} />
                <Node icon={Boxes} label="POD Configurator" sub="Tower setup, unit schedule, tag generation" color={STAGE_COLORS.config} />
                <Node icon={Map} label="Configuration" sub="Floor Clearance · POD Demand Planning · Platform Configurator" color={STAGE_COLORS.config} />
              </div>
            </Card>

            <Card accent="#38bdf8" title="Tracking & Reports">
              <div className="flex flex-col gap-3">
                <Node icon={HardHat} label="Structural Tracker" sub="Pour progress uploads + slab casting dates" color={STAGE_COLORS.site} />
                <Node icon={CalendarClock} label="Floor Clearance Module" sub="Baseline vs Actual / Forecast" color={STAGE_COLORS.config} />
                <Node icon={Factory} label="Factory Uploads" sub="Factory uploads · Stage Setup · Stage Durations" color={STAGE_COLORS.factory} />
                <Node icon={ClipboardList} label="Site Reports" sub="Site Reports · Installation" color={STAGE_COLORS.site} />
                <Node icon={BarChart3} label="Factory Reports" sub="Factory Reports · Factory Uploads" color={STAGE_COLORS.report} />
              </div>
            </Card>
          </div>

          {/* Factory Reports sub-flow */}
          <div className="mt-6">
            <Card accent="#a78bfa" title="Factory Reports — Sub-Tabs">
              <div className="flex flex-col items-center gap-2">
                <Node icon={BarChart3} label="Factory Reports" sub="Level & typology summaries" color={STAGE_COLORS.report} />
                <Arrow />
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Pill color="#a78bfa"><ChevronRight className="w-3 h-3" /> Level Summary</Pill>
                  <Pill color="#a78bfa"><ChevronRight className="w-3 h-3" /> Typology Summary</Pill>
                  <Pill color="#a78bfa"><ChevronRight className="w-3 h-3" /> Detailed Data</Pill>
                  <Pill color="#a78bfa"><ChevronRight className="w-3 h-3" /> Delivery Sequence</Pill>
                </div>
              </div>
            </Card>
          </div>
        </div>

        {/* SECTION 3: Hierarchical Data Flow */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 md:p-8 mb-8">
          <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-green-500 rounded-full"></span>
            Hierarchical Data Structure
          </h2>
          <div className="flex flex-col md:flex-row items-center justify-center gap-3 md:gap-6">
            <Node icon={FolderKanban} label="Project" color={STAGE_COLORS.project} />
            <ChevronRight className="w-6 h-6 text-white/30 rotate-90 md:rotate-0" />
            <Node icon={Building2} label="Tower" color={STAGE_COLORS.tower} />
            <ChevronRight className="w-6 h-6 text-white/30 rotate-90 md:rotate-0" />
            <Node icon={DoorOpen} label="Apartment" color={STAGE_COLORS.tower} />
            <ChevronRight className="w-6 h-6 text-white/30 rotate-90 md:rotate-0" />
            <Node icon={Boxes} label="POD Unit" color={STAGE_COLORS.config} />
          </div>
          <div className="mt-5 flex justify-center">
            <Pill color="#4ade80">
              <span>POD Unit tracks: Production · Delivery · Installation status</span>
            </Pill>
          </div>
        </div>

        {/* SECTION 4: POD Lifecycle */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 md:p-8 mb-8">
          <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-rose-500 rounded-full"></span>
            POD Unit Lifecycle
          </h2>
          <div className="flex flex-col md:flex-row items-center justify-center gap-3">
            <Pill color="#94a3b8">Not Started</Pill>
            <ArrowRight className="w-5 h-5 text-white/30 rotate-90 md:rotate-0" />
            <Pill color="#fbbf24">In Production</Pill>
            <ArrowRight className="w-5 h-5 text-white/30 rotate-90 md:rotate-0" />
            <Pill color="#38bdf8">Quality Check</Pill>
            <ArrowRight className="w-5 h-5 text-white/30 rotate-90 md:rotate-0" />
            <Pill color="#4ade80">Completed</Pill>
          </div>
          <div className="mt-4 flex justify-center">
            <Pill color="#fb7185">↔ On Hold (any stage)</Pill>
          </div>
        </div>

        {/* SECTION 5: Production Schedule Flow */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 md:p-8 mb-8">
          <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-amber-500 rounded-full"></span>
            Production Schedule Flow (per POD)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-xs uppercase tracking-wider text-white/40 mb-3">Factory Stages</p>
              <div className="flex flex-col gap-2">
                <Pill color="#fb7185"><Factory className="w-3 h-3" /> PODcast</Pill>
                <div className="flex justify-center"><ArrowDown className="w-4 h-4 text-white/20" /></div>
                <Pill color="#fb7185"><Factory className="w-3 h-3" /> Floor Tile</Pill>
                <div className="flex justify-center"><ArrowDown className="w-4 h-4 text-white/20" /></div>
                <Pill color="#fb7185"><Factory className="w-3 h-3" /> Wall Tile</Pill>
                <div className="flex justify-center"><ArrowDown className="w-4 h-4 text-white/20" /></div>
                <Pill color="#fb7185"><Factory className="w-3 h-3" /> Final Finish</Pill>
                <div className="flex justify-center"><ArrowDown className="w-4 h-4 text-white/20" /></div>
                <Pill color="#fb7185"><Truck className="w-3 h-3" /> Dispatch → Delivery</Pill>
              </div>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-white/40 mb-3">Site Stages</p>
              <div className="flex flex-col gap-2">
                <Pill color="#38bdf8"><HardHat className="w-3 h-3" /> Slab Casting</Pill>
                <div className="flex justify-center"><ArrowDown className="w-4 h-4 text-white/20" /></div>
                <Pill color="#38bdf8"><CalendarClock className="w-3 h-3" /> Floor Clearance</Pill>
                <div className="flex justify-center"><ArrowDown className="w-4 h-4 text-white/20" /></div>
                <Pill color="#38bdf8"><Wrench className="w-3 h-3" /> POD Installation Kickoff</Pill>
                <div className="flex justify-center"><ArrowDown className="w-4 h-4 text-white/20" /></div>
                <Pill color="#4ade80"><Wrench className="w-3 h-3" /> Installation Complete</Pill>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 6: Cross-cutting Modules */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 md:p-8 mb-8">
          <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-teal-500 rounded-full"></span>
            Cross-Cutting Modules (app-wide)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Node icon={CalendarDays} label="Holiday Calendar" sub="Holidays + Sundays config" color={STAGE_COLORS.cross} />
            <Node icon={Users} label="User Management" sub="Role-based permissions matrix" color={STAGE_COLORS.cross} />
          </div>
        </div>

        {/* SECTION 7: Date Calculation Logic */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 md:p-8 mb-8">
          <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
            <span className="w-1 h-6 bg-indigo-500 rounded-full"></span>
            Date Calculation Logic
          </h2>

          <div className="flex flex-wrap gap-2 mb-6">
            <button onClick={() => setDateTab('slab')} className={`px-4 py-2 text-xs font-medium rounded-md border transition-colors ${dateTab === 'slab' ? 'border-indigo-400 bg-indigo-500/15 text-indigo-300' : 'border-white/10 text-white/50 hover:text-white hover:bg-white/5'}`}>
              Slab Casting
            </button>
            <button onClick={() => setDateTab('clearance')} className={`px-4 py-2 text-xs font-medium rounded-md border transition-colors ${dateTab === 'clearance' ? 'border-indigo-400 bg-indigo-500/15 text-indigo-300' : 'border-white/10 text-white/50 hover:text-white hover:bg-white/5'}`}>
              Floor Clearance
            </button>
            <button onClick={() => setDateTab('delivery')} className={`px-4 py-2 text-xs font-medium rounded-md border transition-colors ${dateTab === 'delivery' ? 'border-indigo-400 bg-indigo-500/15 text-indigo-300' : 'border-white/10 text-white/50 hover:text-white hover:bg-white/5'}`}>
              POD Delivery
            </button>
            <button onClick={() => setDateTab('installation')} className={`px-4 py-2 text-xs font-medium rounded-md border transition-colors ${dateTab === 'installation' ? 'border-indigo-400 bg-indigo-500/15 text-indigo-300' : 'border-white/10 text-white/50 hover:text-white hover:bg-white/5'}`}>
              POD Installation
            </button>
          </div>

          {dateTab === 'slab' && (
            <div className="space-y-4">
              <p className="text-sm text-white/70">
                Slab casting dates are computed per pour using chain logic across levels, starting from the tower's
                <span className="text-indigo-300 font-medium"> first_floor_start_date</span>.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">First Level (N = start)</p>
                  <p className="text-sm font-mono text-white/80">Start(1, 1) = first_floor_start_date</p>
                  <p className="text-sm font-mono text-white/80 mt-1">Start(1, P) = Finish(1, P−1) + 1</p>
                  <p className="text-xs text-white/40 mt-2">For subsequent pours on the first level, start is the previous pour's finish + 1 day.</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">Nth Level (chain)</p>
                  <p className="text-sm font-mono text-white/80">Start(N, P) = Finish(N−1, P) + 1</p>
                  <p className="text-xs text-white/40 mt-2">Each level starts the day after the previous level's pour finishes, per pour.</p>
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">Finish & Duration</p>
                <p className="text-sm font-mono text-white/80">Finish(N, P) = Start(N, P) + Dur(N, P) − 1</p>
                <p className="text-xs text-white/40 mt-2">
                  Duration per pour = floor(floor_duration_days ÷ pours_per_floor), unless a per-pour override is set.
                  If <span className="font-mono">planned_date</span> is set on a pour record, it overrides the calculated start.
                </p>
              </div>
            </div>
          )}

          {dateTab === 'clearance' && (
            <div className="space-y-4">
              <p className="text-sm text-white/70">
                Floor clearance start depends on slab finish of the current floor <em>and</em> the floor above
                (<span className="text-indigo-300 font-medium">clearance_floors_above</span>), with configurable lags.
              </p>
              <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">Start Formula</p>
                <p className="text-sm font-mono text-white/80">
                  Start(N, P) = Max(
                </p>
                <p className="text-sm font-mono text-white/80 pl-4">
                  SlabFinish(N + clearance_floors_above, P) + clearance_lag_above_floor,
                </p>
                <p className="text-sm font-mono text-white/80 pl-4">
                  SlabFinish(N, P) + clearance_lag_same_floor
                </p>
                <p className="text-sm font-mono text-white/80">)</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-white/50 mb-1">clearance_floors_above</p>
                  <p className="text-xs text-white/70">Number of floors above to consider for clearance readiness.</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-white/50 mb-1">clearance_lag_above_floor</p>
                  <p className="text-xs text-white/70">Days from the above floor's slab finish.</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-white/50 mb-1">clearance_lag_same_floor</p>
                  <p className="text-xs text-white/70">Days from the current floor's slab finish.</p>
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">Finish</p>
                <p className="text-sm font-mono text-white/80">Finish(N, P) = Start(N, P) + Dur(N, P) − 1</p>
              </div>
            </div>
          )}

          {dateTab === 'delivery' && (
            <div className="space-y-4">
              <p className="text-sm text-white/70">
                POD delivery dates depend on floor clearance finish and the installation direction
                (<span className="text-indigo-300 font-medium">top_down</span> or <span className="text-indigo-300 font-medium">bottom_up</span>).
              </p>
              <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">Bottom-Up Direction</p>
                <p className="text-sm font-mono text-white/80">Start(N) = FloorClearanceFinish(N) + sandwich_floor_clearance_lag</p>
                <p className="text-xs text-white/40 mt-2">Each level starts independently after its floor clearance finish + lag.</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">Top-Down — Sandwich Floor</p>
                <p className="text-sm font-mono text-white/80">Start(N) = FloorClearanceFinish(N) + sandwich_floor_clearance_lag</p>
                <p className="text-xs text-white/40 mt-2">Sandwich floors (listed in <span className="font-mono">sandwich_floors</span>) start independently.</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">Top-Down — Non-Sandwich Floor</p>
                <p className="text-sm font-mono text-white/80">Start(N) = Max(</p>
                <p className="text-sm font-mono text-white/80 pl-4">FloorClearanceFinish(N) + sandwich_floor_clearance_lag,</p>
                <p className="text-sm font-mono text-white/80 pl-4">DeliveryStart(N+1) + floor_to_floor_pod_duration</p>
                <p className="text-sm font-mono text-white/80">)</p>
                <p className="text-xs text-white/40 mt-2">Ensures the level above has progressed enough before starting delivery below.</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">Finish</p>
                <p className="text-sm font-mono text-white/80">Finish(N) = Start(N) + ceil(podCount(N) ÷ pod_intake_per_day) − 1</p>
                <p className="text-xs text-white/40 mt-2">Duration depends on how many PODs are on that level and the site's daily intake capacity.</p>
              </div>
            </div>
          )}

          {dateTab === 'installation' && (
            <div className="space-y-4">
              <p className="text-sm text-white/70">
                POD installation dates are derived from delivery dates with fixed offsets.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">Start</p>
                  <p className="text-sm font-mono text-white/80">Start(N) = DeliveryStart(N) + 2 days</p>
                  <p className="text-xs text-white/40 mt-2">Installation begins 2 days after POD delivery starts.</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-wider text-indigo-300 mb-2">Finish</p>
                  <p className="text-sm font-mono text-white/80">Finish(N) = Start(N) + 6 days</p>
                  <p className="text-xs text-white/40 mt-2">Installation is completed 7 days after the delivery start (inclusive).</p>
                </div>
              </div>
              <div className="rounded-lg border border-amber-400/20 bg-amber-500/5 p-4">
                <p className="text-xs text-amber-300/80">
                  <span className="font-semibold">Chain summary:</span> Slab Casting → Floor Clearance → POD Delivery → POD Installation.
                  Each stage's output feeds into the next, so upstream changes automatically cascade downstream.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="text-center text-white/40 text-xs pb-8">
          POD Production Tracker · Workflow Flowchart
        </div>
      </div>
    </div>
  );
}