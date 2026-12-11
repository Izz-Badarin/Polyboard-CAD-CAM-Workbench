import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Columns2,
  Download,
  FileCode2,
  Info,
  Layers,
  ShieldAlert,
  Timer,
  Wrench,
} from "lucide-react";
import type { CncController, CncWorkflowMode, MachineToolProfile } from "../../types";
import type { CncValidationIssue, CncValidationReport } from "../../lib/cncValidation";
import type { AtcOptimizationPlan } from "../../lib/atcTools";
import type { CncStepId } from "./cncTypes";
import { Btn } from "../ui";

export type CncBottomTab = "issues" | "stats" | "nc" | "export";

function fmtSec(sec: number | null): string {
  if (sec == null || !Number.isFinite(sec)) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m > 0 ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
}

export function CncBottomPanel({
  report,
  collapsed,
  onToggleCollapsed,
  heightPx,
  onChangeHeightPx,
  onJumpToStep,
  onJumpToIssue,
  mode,
  controller,
  profile,
  program,
  programExtension,
  activeLineNumber,
  estimatedSeconds,
  totalCutLengthMm,
  totalRapidLengthMm,
  atcPlan,
  canExport,
  exportLabel,
  onDownloadCurrent,
  onOpenNcCompare,
}: {
  report: CncValidationReport;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  heightPx: number;
  onChangeHeightPx: (h: number) => void;
  onJumpToStep: (step: CncStepId) => void;
  onJumpToIssue: (issue: CncValidationIssue) => void;
  mode: CncWorkflowMode;
  controller: CncController;
  profile: MachineToolProfile | undefined;
  program: string;
  programExtension: string;
  activeLineNumber: number | null;
  estimatedSeconds: number | null;
  totalCutLengthMm: number;
  totalRapidLengthMm: number;
  atcPlan: AtcOptimizationPlan;
  canExport: boolean;
  exportLabel: string;
  onDownloadCurrent: () => void;
  onOpenNcCompare: () => void;
}) {
  const [activeTab, setActiveTab] = useState<CncBottomTab>("issues");

  const startDrag = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = heightPx;
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(120, Math.min(420, startH + (startY - ev.clientY)));
      onChangeHeightPx(next);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const ncLines = useMemo(() => (program ? program.replace(/\r\n/g, "\n").split("\n") : []), [program]);
  const ncWindow = useMemo(() => {
    if (!ncLines.length) return [];
    const anchor = activeLineNumber != null ? Math.max(0, activeLineNumber - 1) : 0;
    const start = Math.max(0, anchor - 3);
    const end = Math.min(ncLines.length, start + 14);
    return ncLines.slice(start, end).map((text, idx) => ({ lineNo: start + idx + 1, text }));
  }, [ncLines, activeLineNumber]);

  const isSyntec = controller === "syntec-atc" || controller === "artcam-atc";

  return (
    <section
      className="shrink-0 border-t border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#09101a]"
      aria-label="CNC Diagnostics, Statistics & NC Console"
    >
      {/* Drag Resize Handle */}
      {!collapsed && (
        <div
          onMouseDown={startDrag}
          title="Drag to resize bottom panel"
          className="h-1 w-full cursor-row-resize bg-transparent hover:bg-sky-500/40 transition-colors"
        />
      )}

      {/* Header Tab Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 bg-slate-50/90 dark:bg-[#0d1524]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-ink-200 hover:text-ink-100 mr-1"
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            <span>Console</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab("issues"); if (collapsed) onToggleCollapsed(); }}
            className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[10px] font-medium transition-colors ${
              activeTab === "issues" && !collapsed
                ? "bg-sky-600 text-white"
                : "text-ink-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.06]"
            }`}
          >
            <span>Diagnostics</span>
            <span className="font-mono text-[9.5px] tabular-nums">
              {report.errors.length > 0 ? `${report.errors.length}E` : "0E"}·{report.warnings.length}W
            </span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab("stats"); if (collapsed) onToggleCollapsed(); }}
            className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[10px] font-medium transition-colors ${
              activeTab === "stats" && !collapsed
                ? "bg-sky-600 text-white"
                : "text-ink-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.06]"
            }`}
          >
            <Timer size={11} />
            <span>Stats &amp; ATC ({atcPlan.toolChangeCount} chg)</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab("nc"); if (collapsed) onToggleCollapsed(); }}
            className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[10px] font-medium transition-colors ${
              activeTab === "nc" && !collapsed
                ? "bg-sky-600 text-white"
                : "text-ink-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.06]"
            }`}
          >
            <FileCode2 size={11} />
            <span>Live NC ({ncLines.length})</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab("export"); if (collapsed) onToggleCollapsed(); }}
            className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[10px] font-medium transition-colors ${
              activeTab === "export" && !collapsed
                ? "bg-sky-600 text-white"
                : "text-ink-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.06]"
            }`}
          >
            <Download size={11} />
            <span>Export Status</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[9.5px] tabular-nums">
          <span className="hidden md:inline text-ink-400">
            Cycle: <b className="text-ink-100">{fmtSec(estimatedSeconds)}</b>
          </span>
          <span className="hidden lg:inline text-ink-400">
            Sequence: <b className="text-sky-700 dark:text-sky-300">{atcPlan.steps.map((s) => `T${s.toolNumber}`).join("→") || "—"}</b>
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[9.5px] font-semibold ${
              report.errors.length === 0
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
            }`}
          >
            {report.errors.length === 0 ? <CheckCircle2 size={10} /> : <AlertCircle size={10} />}
            {report.errors.length === 0 ? `Ready (${programExtension})` : `${report.errors.length} Blocker`}
          </span>
        </div>
      </div>

      {/* Expandable Body */}
      {!collapsed && (
        <div style={{ height: `${heightPx}px` }} className="overflow-y-auto border-t border-slate-200 dark:border-white/[0.06] p-2.5 text-[10.5px]">
          {activeTab === "issues" && (
            <div className="space-y-1.5">
              {/* Honest Simulation Disclaimer */}
              <div className="flex items-start gap-2 rounded-[4px] border border-sky-500/30 bg-sky-50/70 dark:bg-sky-400/[0.06] px-2.5 py-1.5 text-[10px] text-sky-900 dark:text-sky-200">
                <ShieldAlert size={13} className="shrink-0 mt-0.5 text-sky-600 dark:text-sky-300" />
                <span>
                  <strong>Visual Toolpath Preview vs Hardware Check:</strong> The 2D/3D viewport shows programmed tool centerlines and cut depths only — it is <em>not</em> a physical spindle-head, collet, or clamp collision solver. Always verify tool offsets, park coordinates, and dry-run at safe Z on the Syntec E60.
                </span>
              </div>

              {report.issues.map((issue) => (
                <div
                  key={issue.id}
                  className={`flex items-start justify-between gap-2 rounded-[4px] border px-2.5 py-1.5 ${
                    issue.severity === "error"
                      ? "border-red-500/35 bg-red-50/70 dark:bg-red-500/[0.07] text-red-900 dark:text-red-200"
                      : issue.severity === "warning"
                        ? "border-amber-500/35 bg-amber-50/70 dark:bg-amber-400/[0.07] text-amber-900 dark:text-amber-200"
                        : "border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] text-ink-300"
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {issue.severity === "error" ? (
                      <AlertCircle size={13} className="shrink-0 mt-0.5 text-red-500" />
                    ) : issue.severity === "warning" ? (
                      <AlertTriangle size={13} className="shrink-0 mt-0.5 text-amber-500" />
                    ) : (
                      <Info size={13} className="shrink-0 mt-0.5 text-sky-500" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                        <span>{issue.title}</span>
                        <span className="font-mono text-[9px] opacity-70">[{issue.code}]</span>
                      </div>
                      <p className="opacity-90 leading-snug">{issue.message}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Btn size="sm" variant="default" className="!py-0.5 !px-1.5 text-[9.5px]" onClick={() => onJumpToIssue(issue)}>
                      Fix
                    </Btn>
                    <Btn size="sm" variant="ghost" className="!py-0.5 !px-1 text-[9.5px]" onClick={() => onJumpToStep(issue.stepTarget)}>
                      S{issue.stepTarget}
                    </Btn>
                  </div>
                </div>
              ))}
              {!report.issues.length && (
                <div className="flex items-center gap-2 rounded-[4px] border border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/[0.08] px-3 py-2 text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                  All geometric, tool-library, feed/RPM, and clearance checks passed. Ready for Export.
                </div>
              )}
            </div>
          )}

          {activeTab === "stats" && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono tabular-nums">
                <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/25 px-2.5 py-1.5">
                  <div className="text-[9px] text-ink-400">Est. Machining Time</div>
                  <div className="text-sm font-bold text-ink-100">{fmtSec(estimatedSeconds)}</div>
                </div>
                <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/25 px-2.5 py-1.5">
                  <div className="text-[9px] text-ink-400">Cut Path Length</div>
                  <div className="text-sm font-bold text-sky-700 dark:text-sky-300">{(totalCutLengthMm / 1000).toFixed(2)} m</div>
                </div>
                <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/25 px-2.5 py-1.5">
                  <div className="text-[9px] text-ink-400">Rapid Distance</div>
                  <div className="text-sm font-bold text-amber-700 dark:text-amber-300">{(totalRapidLengthMm / 1000).toFixed(2)} m</div>
                </div>
                <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/25 px-2.5 py-1.5">
                  <div className="text-[9px] text-ink-400">Planned Tool Changes</div>
                  <div className="text-sm font-bold text-ink-100">
                    {atcPlan.toolChangeCount}
                    {atcPlan.savedToolChanges > 0 && (
                      <span className="ml-1 text-[9.5px] font-normal text-emerald-600 dark:text-emerald-400">
                        (-{atcPlan.savedToolChanges} saved)
                      </span>
                    )}
                  </div>
                </div>
                <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/25 px-2.5 py-1.5">
                  <div className="text-[9px] text-ink-400">NC Output Size</div>
                  <div className="text-sm font-bold text-ink-100">{ncLines.length} lines</div>
                </div>
              </div>

              <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.08] p-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-ink-100">
                    <Wrench size={12} className="text-sky-600 dark:text-sky-400" />
                    Planned ATC Tool-Change Sequence ({mode === "nesting" ? "Sheet Machining" : "Single Panel"})
                  </span>
                  {atcPlan.steps.length > 1 && isSyntec && (
                    <span className="rounded-[3px] border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[9px] text-amber-700 dark:text-amber-300">
                      Multi-tool TOOLCHANGE configured · verify on machine
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {atcPlan.steps.map((s, idx) => (
                    <div key={`${s.toolNumber}-${idx}`} className="rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0d1626] px-2 py-1 text-[10px]">
                      <div className="font-mono font-semibold text-sky-700 dark:text-sky-300">
                        {idx + 1}. T{s.toolNumber} · {s.toolName}
                      </div>
                      <div className="text-[9px] text-ink-400">
                        {s.operations.length} op{s.operations.length === 1 ? "" : "s"} · {s.spindleRpm} RPM · {s.stage} · {s.holderInfo}
                      </div>
                    </div>
                  ))}
                  {!atcPlan.steps.length && <span className="text-ink-400">No enabled ATC tool operations.</span>}
                </div>
              </div>
            </div>
          )}

          {activeTab === "nc" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-[10px] text-ink-300">
                  <span>{profile?.name ?? "CNC"} · {isSyntec ? "Syntec-MM-Arcs-ATC (*.TXT)" : controller.toUpperCase()}</span>
                  {activeLineNumber != null && <span className="text-amber-600 dark:text-amber-300">Sim Cursor: Line {activeLineNumber}</span>}
                </div>
                <Btn size="sm" variant="default" className="!py-0.5 !px-2 text-[10px]" onClick={onOpenNcCompare}>
                  <Columns2 size={11} /> Open Full NC + K4.TXT Compare
                </Btn>
              </div>
              <pre className="rounded-[4px] border border-slate-300 dark:border-white/[0.1] bg-[#070d16] p-2 font-mono text-[10px] leading-relaxed text-emerald-100 overflow-x-auto">
                {ncWindow.length ? (
                  ncWindow.map(({ lineNo, text }) => (
                    <span
                      key={lineNo}
                      className={`block px-1 ${
                        activeLineNumber === lineNo ? "bg-amber-400/25 text-amber-100 font-semibold" : ""
                      }`}
                    >
                      <span className="mr-3 inline-block w-8 select-none text-right text-slate-500 tabular-nums">{lineNo}</span>
                      {text}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400">No valid NC program generated yet.</span>
                )}
              </pre>
            </div>
          )}

          {activeTab === "export" && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0d1626] p-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-semibold text-ink-100">
                  <Layers size={14} className="text-sky-600 dark:text-sky-400" />
                  <span>{isSyntec ? "Syntec E60 Post-Processor Export Ready" : "NC Program Export Status"}</span>
                  <span className="rounded-[3px] border border-slate-300 dark:border-white/[0.12] px-1.5 py-0.5 font-mono text-[9.5px]">
                    {programExtension} {isSyntec ? "· CRLF" : ""}
                  </span>
                </div>
                <p className="text-[10px] text-ink-400">
                  {canExport
                    ? "All hard blockers clear and operator sign-offs confirmed. Export uses CRLF line endings for Syntec .TXT."
                    : report.errors.length > 0
                      ? `${report.errors.length} validation error(s) must be resolved before exporting.`
                      : "Complete Spindle RPM and Export Checklist sign-offs in Step 6 to enable program download."}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Btn size="sm" variant="default" onClick={() => onJumpToStep(6)}>
                  Review Step 6 Checklist
                </Btn>
                <Btn size="sm" variant="ok" disabled={!canExport || !program} onClick={onDownloadCurrent}>
                  <Download size={12} /> {exportLabel}
                </Btn>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
