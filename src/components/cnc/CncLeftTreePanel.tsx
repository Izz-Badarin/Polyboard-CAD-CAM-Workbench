import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Scissors,
  Wrench,
  AlertTriangle,
  Box,
} from "lucide-react";
import type { CncOperationSpec, CncOperationType, CncWorkflowMode, Part, Settings } from "../../types";
import type { NestGroup, Sheet } from "../../lib/nesting";
import type { Toolpath } from "../../lib/toolpath";
import { partCanonicalKey } from "../../lib/camEngine";
import type { AtcOptimizationPlan } from "../../lib/atcTools";
import type { CncSelectionTarget } from "./cncTypes";
import { pathLength } from "./cncTypes";
import { Btn } from "../ui";

const OP_TYPE_SHORT: Record<CncOperationType, string> = {
  profile: "PROF",
  pocket: "PCKT",
  cutout: "CUT",
  groove: "GRV",
  rabbet: "RAB",
  "drill-through": "THRU",
  "drill-blind": "BLND",
  "drill-hinge": "HNG",
  "drill-shelf": "SHLF",
  "drill-edge": "EDGE",
  engrave: "ENGR",
};

export function CncLeftTreePanel({
  mode,
  parts,
  selectedPartKeys,
  onTogglePartSelected,
  onSetAllPartsSelected,
  onToggleCabinetParts,
  groups,
  activeGroup,
  activeSheetIndex,
  onSelectSheet,
  operationsByPart,
  activePartKey,
  selection,
  onSelectTarget,
  onToggleOperationEnabled,
  onAddCustomOperation,
  visiblePaths,
  lockedPlacements,
  onJumpToToolpath,
  onRecalculateNest,
  nestingRunning,
  programName,
  programLineCount,
  programExtension,
  atcPlan,
  onOpenNcView,
}: {
  mode: CncWorkflowMode;
  parts: Part[];
  selectedPartKeys: Set<string>;
  onTogglePartSelected: (partKey: string) => void;
  onSetAllPartsSelected: (selectAll: boolean) => void;
  onToggleCabinetParts: (cabId: string, select: boolean) => void;
  groups: NestGroup[];
  activeGroup: NestGroup | null;
  activeSheetIndex: number;
  onSelectSheet: (groupKey: string, sheetIndex: number) => void;
  operationsByPart: Map<string, CncOperationSpec[]>;
  activePartKey: string | null;
  selection: CncSelectionTarget;
  onSelectTarget: (target: CncSelectionTarget) => void;
  onToggleOperationEnabled: (partKey: string, opId: string, enabled: boolean) => void;
  onAddCustomOperation: (partKey: string, type: CncOperationType) => void;
  visiblePaths: Toolpath[];
  lockedPlacements: Record<string, { sheetIndex: number; x: number; y: number }>;
  onJumpToToolpath: (toolpathId: string) => void;
  onRecalculateNest: () => void;
  nestingRunning: boolean;
  settings: Settings;
  programName?: string;
  programLineCount?: number;
  programExtension?: string;
  atcPlan?: AtcOptimizationPlan;
  onOpenNcView?: () => void;
}) {
  const [search, setSearch] = useState("");
  const [openSections, setOpenSections] = useState({
    parts: true,
    sheets: true,
    ops: true,
    paths: false,
    programs: true,
  });
  const [collapsedCabs, setCollapsedCabs] = useState<Set<string>>(new Set());

  const machinableParts = useMemo(() => parts.filter((p) => !p.reference), [parts]);

  const cabinetsTree = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, { cabId: string; cabName: string; parts: { part: Part; key: string; outdated: boolean }[] }>();
    for (const part of machinableParts) {
      const key = partCanonicalKey(part);
      const ops = operationsByPart.get(key) ?? [];
      const outdated = ops.some((o) => o.outdated);
      if (q && !`${part.name} ${part.cabName} ${part.material}`.toLowerCase().includes(q)) continue;
      const entry = map.get(part.cabId) ?? { cabId: part.cabId, cabName: part.cabName, parts: [] };
      entry.parts.push({ part, key, outdated });
      map.set(part.cabId, entry);
    }
    return [...map.values()];
  }, [machinableParts, operationsByPart, search]);

  const displayedOps = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list: CncOperationSpec[] = [];
    if (activePartKey) {
      list.push(...(operationsByPart.get(activePartKey) ?? []));
    } else {
      for (const part of machinableParts) {
        const key = partCanonicalKey(part);
        if (selectedPartKeys.size === 0 || selectedPartKeys.has(key)) {
          list.push(...(operationsByPart.get(key) ?? []));
        }
      }
    }
    return q ? list.filter((o) => `${o.label} ${o.partName} ${o.type} T${o.toolNumber}`.toLowerCase().includes(q)) : list;
  }, [activePartKey, operationsByPart, machinableParts, selectedPartKeys, search]);

  const selectedCount = machinableParts.filter((p) => selectedPartKeys.size === 0 || selectedPartKeys.has(partCanonicalKey(p))).length;

  const toggleSec = (k: keyof typeof openSections) => setOpenSections((s) => ({ ...s, [k]: !s[k] }));

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden bg-slate-50/80 dark:bg-[#09101a]" aria-label="Manufacturing Project Tree">
      {/* Tree Search */}
      <div className="shrink-0 border-b border-slate-200 dark:border-white/[0.08] p-2">
        <label className="relative flex items-center">
          <Search size={12} className="pointer-events-none absolute left-2 text-ink-400" />
          <input
            type="search"
            className="inp !py-1 !pl-6 !pr-2 text-[11px]"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter cabinets, parts, ops…"
            aria-label="Filter manufacturing tree"
          />
        </label>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-white/[0.08]">
        {/* 1. CABINETS & PARTS */}
        <div>
          <div className="flex items-center justify-between bg-slate-100/80 dark:bg-[#0d1524] px-2.5 py-1.5">
            <button type="button" onClick={() => toggleSec("parts")} className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-ink-200">
              {openSections.parts ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <Box size={12} className="text-sky-600 dark:text-sky-400" />
              Cabinets &amp; Parts
            </button>
            <span className="font-mono text-[10px] text-ink-400 tabular-nums">{selectedCount}/{machinableParts.length}</span>
          </div>
          {openSections.parts && (
            <div className="p-1.5 space-y-1">
              <div className="flex items-center justify-between gap-1 px-1 pb-1">
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => onSetAllPartsSelected(true)} className="rounded-[3px] border border-slate-300 dark:border-white/[0.1] px-1.5 py-0.5 text-[9.5px] font-medium text-ink-200 hover:bg-sky-500/10">
                    Select All
                  </button>
                  <button type="button" onClick={() => onSetAllPartsSelected(false)} className="rounded-[3px] border border-slate-300 dark:border-white/[0.1] px-1.5 py-0.5 text-[9.5px] font-medium text-ink-400 hover:bg-red-500/10">
                    Clear
                  </button>
                </div>
                {mode === "nesting" && (
                  <button type="button" onClick={onRecalculateNest} disabled={nestingRunning} className="inline-flex items-center gap-1 rounded-[3px] border border-slate-300 dark:border-white/[0.1] px-1.5 py-0.5 text-[9.5px] font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-500/10">
                    <RefreshCw size={10} className={nestingRunning ? "animate-spin" : ""} /> Nest
                  </button>
                )}
              </div>
              {cabinetsTree.map((cab) => {
                const isCollapsed = collapsedCabs.has(cab.cabId);
                const cabSelectedCount = cab.parts.filter(({ key }) => selectedPartKeys.size === 0 || selectedPartKeys.has(key)).length;
                const allCabSel = cabSelectedCount === cab.parts.length;
                return (
                  <div key={cab.cabId} className="rounded-[4px] border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0b121e]">
                    <div className="flex items-center justify-between gap-1 px-1.5 py-1 bg-slate-50/70 dark:bg-white/[0.02]">
                      <button
                        type="button"
                        onClick={() => setCollapsedCabs((s) => {
                          const next = new Set(s);
                          if (next.has(cab.cabId)) next.delete(cab.cabId);
                          else next.add(cab.cabId);
                          return next;
                        })}
                        className="flex min-w-0 flex-1 items-center gap-1 text-left text-[11px] font-semibold text-ink-100"
                      >
                        {isCollapsed ? <ChevronRight size={11} /> : <ChevronDown size={11} />}
                        <span className="truncate">{cab.cabName}</span>
                      </button>
                      <input
                        type="checkbox"
                        className="chk !h-3 !w-3 shrink-0"
                        checked={allCabSel}
                        onChange={(e) => onToggleCabinetParts(cab.cabId, e.target.checked)}
                        title={`Toggle all parts in ${cab.cabName}`}
                        aria-label={`Select all parts in ${cab.cabName}`}
                      />
                    </div>
                    {!isCollapsed && (
                      <div className="divide-y divide-slate-200/60 dark:divide-white/[0.04]">
                        {cab.parts.map(({ part, key, outdated }) => {
                          const checked = selectedPartKeys.size === 0 || selectedPartKeys.has(key);
                          const isFocused = selection?.kind === "part" && selection.partKey === key || activePartKey === key;
                          const isLocked = Boolean(lockedPlacements[key]);
                          const opCount = (operationsByPart.get(key) ?? []).filter((o) => o.enabled).length;
                          return (
                            <div
                              key={key}
                              className={`flex items-center gap-1.5 px-2 py-1 text-[10.5px] cursor-pointer ${
                                isFocused
                                  ? "bg-sky-500/[0.12] dark:bg-sky-400/[0.12] text-ink-100"
                                  : "hover:bg-slate-100/80 dark:hover:bg-white/[0.03] text-ink-200"
                              }`}
                              onClick={() => onSelectTarget({ kind: "part", partKey: key })}
                            >
                              <input
                                type="checkbox"
                                className="chk !h-3 !w-3 shrink-0"
                                checked={checked}
                                onClick={(e) => e.stopPropagation()}
                                onChange={() => onTogglePartSelected(key)}
                                aria-label={`Include ${part.name}`}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                  <span className="truncate font-medium">#{part.partNumber ?? "—"} {part.name}</span>
                                  {isLocked && <span title="Locked on sheet" className="shrink-0 text-amber-500"><Lock size={9} /></span>}
                                  {outdated && <span title="Geometry changed" className="shrink-0 text-amber-500"><AlertTriangle size={10} /></span>}
                                </div>
                                <div className="font-mono text-[9px] text-ink-400 tabular-nums">
                                  {Math.round(part.w)}×{Math.round(part.h)}×{part.thickness} · {opCount} ops
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {!cabinetsTree.length && <p className="px-2 py-2 text-[10.5px] text-ink-400">No matching parts.</p>}
            </div>
          )}
        </div>

        {/* 2. SHEETS (NESTING MODE) */}
        {mode === "nesting" && (
          <div>
            <button type="button" onClick={() => toggleSec("sheets")} className="flex w-full items-center justify-between bg-slate-100/80 dark:bg-[#0d1524] px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-ink-200">
              <span className="flex items-center gap-1.5">
                {openSections.sheets ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                <Layers size={12} className="text-sky-600 dark:text-sky-400" />
                Nested Sheets
              </span>
              <span className="font-mono text-[10px] text-ink-400 tabular-nums">
                {groups.reduce((s, g) => s + g.sheets.length, 0)}
              </span>
            </button>
            {openSections.sheets && (
              <div className="p-1.5 space-y-1">
                {groups.map((grp) => (
                  <div key={grp.key} className="space-y-0.5">
                    <div className="px-1 text-[9.5px] font-semibold text-ink-400 flex items-center justify-between">
                      <span className="truncate">{grp.material.toUpperCase()} · {grp.thickness}mm</span>
                      {grp.unplaced > 0 && <span className="text-red-500 font-mono">{grp.unplaced} unplaced</span>}
                    </div>
                    {grp.sheets.map((s: Sheet) => {
                      const isCur = activeGroup?.key === grp.key && activeSheetIndex === s.index;
                      const lockedOnSheet = s.placed.filter((p) => lockedPlacements[partCanonicalKey(p.part)]).length;
                      return (
                        <button
                          key={`${grp.key}:${s.index}`}
                          type="button"
                          onClick={() => {
                            onSelectSheet(grp.key, s.index);
                            onSelectTarget({ kind: "sheet", sheetIndex: s.index });
                          }}
                          className={`flex w-full items-center justify-between rounded-[4px] border px-2 py-1 text-left text-[10.5px] ${
                            isCur
                              ? "border-sky-500/60 bg-sky-500/[0.1] dark:border-sky-400/50 dark:bg-sky-400/[0.12] text-ink-100"
                              : "border-slate-200/70 dark:border-white/[0.06] bg-white dark:bg-[#0b121e] text-ink-300 hover:text-ink-100"
                          }`}
                        >
                          <span className="font-medium">Sheet {s.index + 1}</span>
                          <span className="font-mono text-[9.5px] text-ink-400 tabular-nums">
                            {s.placed.length}p · {(s.util * 100).toFixed(0)}%{lockedOnSheet ? ` · 🔒${lockedOnSheet}` : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
                {!groups.length && <p className="px-2 py-1.5 text-[10px] text-ink-400">No sheets calculated yet.</p>}
              </div>
            )}
          </div>
        )}

        {/* 3. MACHINING OPERATIONS */}
        <div>
          <div className="flex items-center justify-between bg-slate-100/80 dark:bg-[#0d1524] px-2.5 py-1.5">
            <button type="button" onClick={() => toggleSec("ops")} className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-ink-200">
              {openSections.ops ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <Wrench size={12} className="text-sky-600 dark:text-sky-400" />
              Machining Operations
            </button>
            <span className="font-mono text-[10px] text-ink-400 tabular-nums">{displayedOps.length}</span>
          </div>
          {openSections.ops && (
            <div className="p-1.5 space-y-1">
              {activePartKey && (
                <div className="flex flex-wrap gap-1 px-0.5 pb-1">
                  <Btn size="sm" variant="default" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAddCustomOperation(activePartKey, "drill-blind")}><Plus size={10} /> Drill</Btn>
                  <Btn size="sm" variant="default" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAddCustomOperation(activePartKey, "drill-edge")}><Plus size={10} /> Edge</Btn>
                  <Btn size="sm" variant="default" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAddCustomOperation(activePartKey, "pocket")}><Plus size={10} /> Pocket</Btn>
                  <Btn size="sm" variant="default" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAddCustomOperation(activePartKey, "groove")}><Plus size={10} /> Groove</Btn>
                  <Btn size="sm" variant="default" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAddCustomOperation(activePartKey, "engrave")}><Plus size={10} /> Text</Btn>
                </div>
              )}
              <div className="max-h-64 overflow-y-auto space-y-0.5">
                {displayedOps.slice(0, 120).map((op) => {
                  const isSel = selection?.kind === "operation" && selection.operationId === op.id;
                  return (
                    <div
                      key={op.id}
                      onClick={() => onSelectTarget({ kind: "operation", partKey: op.partKey, operationId: op.id })}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelectTarget({ kind: "operation", partKey: op.partKey, operationId: op.id }); } }}
                      className={`flex items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[10.5px] cursor-pointer ${
                        isSel
                          ? "border-sky-500/60 bg-sky-500/[0.12] dark:border-sky-400/50 dark:bg-sky-400/[0.12]"
                          : "border-slate-200/70 dark:border-white/[0.05] bg-white dark:bg-[#0b121e] hover:bg-slate-100 dark:hover:bg-white/[0.03]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="chk !h-3 !w-3 shrink-0"
                        checked={op.enabled}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => onToggleOperationEnabled(op.partKey, op.id, e.target.checked)}
                        aria-label={`Enable ${op.label}`}
                      />
                      <span className="shrink-0 rounded-[3px] border border-slate-300 dark:border-white/[0.12] bg-slate-100 dark:bg-white/[0.06] px-1 py-0.5 font-mono text-[8.5px] font-bold text-ink-200">
                        {OP_TYPE_SHORT[op.type]}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className={`truncate font-medium ${op.enabled ? "text-ink-100" : "text-ink-500 line-through"}`}>
                          {op.label}
                        </div>
                        <div className="truncate font-mono text-[9px] text-ink-400">
                          {!activePartKey ? `${op.partName} · ` : ""}{op.drillSpindleId ? op.drillSpindleId.toUpperCase() : `T${op.toolNumber}`} · Z-{op.depth.toFixed(1)}mm
                        </div>
                      </div>
                      {op.outdated && <span title="Geometry changed" className="shrink-0 text-amber-500"><AlertTriangle size={10} /></span>}
                    </div>
                  );
                })}
                {!displayedOps.length && <p className="px-2 py-2 text-[10px] text-ink-400">Select a part to configure or add operations.</p>}
              </div>
            </div>
          )}
        </div>

        {/* 4. TOOLPATHS */}
        <div>
          <button type="button" onClick={() => toggleSec("paths")} className="flex w-full items-center justify-between bg-slate-100/80 dark:bg-[#0d1524] px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-ink-200">
            <span className="flex items-center gap-1.5">
              {openSections.paths ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <Scissors size={12} className="text-sky-600 dark:text-sky-400" />
              Generated Toolpaths
            </span>
            <span className="font-mono text-[10px] text-ink-400 tabular-nums">{visiblePaths.length}</span>
          </button>
          {openSections.paths && (
            <div className="p-1.5 max-h-52 overflow-y-auto space-y-0.5">
              {visiblePaths.slice(0, 120).map((tp, idx) => (
                <button
                  key={tp.id}
                  type="button"
                  onClick={() => onJumpToToolpath(tp.id)}
                  className="flex w-full items-center justify-between gap-1.5 rounded-[3px] border border-slate-200/70 dark:border-white/[0.05] bg-white dark:bg-[#0b121e] px-2 py-1 text-left text-[10px] hover:bg-sky-500/10"
                >
                  <span className="font-mono text-[9px] text-ink-400 tabular-nums">{String(idx + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1 truncate font-medium text-ink-200">{tp.kind.toUpperCase()} · {tp.id}</span>
                  <span className="shrink-0 font-mono text-[9px] text-sky-700 dark:text-sky-300">T{tp.toolNumber} · {pathLength(tp).toFixed(0)}mm</span>
                </button>
              ))}
              {!visiblePaths.length && <p className="px-2 py-2 text-[10px] text-ink-400">No active toolpaths for current filter.</p>}
            </div>
          )}
        </div>

        {/* 5. CNC PROGRAMS & ATC SEQUENCE */}
        <div>
          <button type="button" onClick={() => toggleSec("programs")} className="flex w-full items-center justify-between bg-slate-100/80 dark:bg-[#0d1524] px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-ink-200">
            <span className="flex items-center gap-1.5">
              {openSections.programs ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <FileCode2 size={12} className="text-sky-600 dark:text-sky-400" />
              CNC Programs
            </span>
            <span className="font-mono text-[10px] text-ink-400 tabular-nums">{programExtension ?? ".TXT"}</span>
          </button>
          {openSections.programs && (
            <div className="p-2 space-y-1.5">
              <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0b121e] px-2 py-1.5 text-[10px]">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate font-mono font-semibold text-ink-100">{programName || "Syntec_Program"}{programExtension ?? ".TXT"}</span>
                  <span className="font-mono text-[9.5px] text-sky-700 dark:text-sky-300 shrink-0">{programLineCount ?? 0}L</span>
                </div>
                {atcPlan && atcPlan.steps.length > 0 && (
                  <div className="mt-1 font-mono text-[9px] text-ink-400">
                    ATC: {atcPlan.steps.map((s) => `T${s.toolNumber}`).join(" → ")} ({atcPlan.toolChangeCount} chg)
                  </div>
                )}
                {onOpenNcView && (
                  <button
                    type="button"
                    onClick={onOpenNcView}
                    className="mt-1.5 w-full rounded-[3px] border border-sky-500/40 bg-sky-500/10 py-0.5 text-[9.5px] font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-500/20"
                  >
                    Inspect NC &amp; Compare K4.TXT
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
