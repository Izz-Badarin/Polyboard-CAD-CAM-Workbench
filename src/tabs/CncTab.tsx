import { useEffect, useMemo, useRef, useState, type PointerEvent as PointerEventType } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Cpu, Download, Play, Pause, RotateCcw, Minus, Maximize2, ZoomIn, Eye, EyeOff, Clipboard, Check, Search, SkipBack, SkipForward, X, Box, Layers } from "lucide-react";
import type { Cabinet, CncController, CncHoldDownMode, CncParkMode, CncWorkOffset, PanelItem, Settings } from "../types";
import { allPartsMerged, type CutListOverrides, type GrainOverrides, type RotationOverrides, type SizeOverrides, type SkipNestOverrides } from "../lib/model";
import { DEFAULT_SETTINGS, partMatName } from "../lib/defaults";
import { NEST_ORIGIN_EDGE_CLEARANCE, NEST_OTHER_EDGE_CLEARANCE, runNesting, placedOutline, type NestRunProgress, type PlacedPart, type Sheet } from "../lib/nesting";
import { canMoveCncPart, cncProfileStartNodePoints, cncProgramExtension, cncProgramFormatLabel, cncRestoreProfileStartNodePoints, cncSheetClampHoleLocations, cncSheetDefaultStartNodes, cncSheetPartOrder, conventionalCutPoints, generateCncSheetProgram, generateCncSheetToolpaths, type CncSimMove } from "../lib/gcode";
import { ATC_CLAMP_HOLE_DEFAULT_DEPTH, ATC_CLAMP_HOLE_DIAMETER, ATC_OPERATION_TOOLING_RULES_ID } from "../lib/atcTools";
import { toolpathGeometrySignature, type Toolpath, type ToolpathSetup, type WorkOrigin } from "../lib/toolpath";
import { downloadBlob, downloadRaw } from "../lib/export";
import { Btn, Empty } from "../components/ui";
import { CncCut3DCanvas } from "../components/CncCut3DCanvas";
import { useUiTheme } from "../lib/theme";

const EMPTY_NEST_PROGRESS: NestRunProgress = { running: false, phase: "Waiting to nest", done: 0, total: 0, groups: [] };
const EMPTY_PART_LAYOUT: Record<number, { x: number; y: number }> = {};
const PATH_COLORS: Record<Toolpath["kind"], string> = {
  profile: "#fb923c",
  cutout: "#c084fc",
  hole: "#ef4444",
  groove: "#ef4444",
};
const CUT_SWEEP_COLOR = "#22c55e";
const RAPID_COLOR = "#22c55e";

function partStartPreferenceKey(part: Sheet["placed"][number]["part"]): string {
  return `${part.name.trim().toLowerCase()}|${toolpathGeometrySignature(part)}`;
}

function partStartSimilarityPreferenceKey(part: Sheet["placed"][number]["part"]): string {
  const profileNodeCount = part.shape === "poly" ? part.outline.length : 4;
  return `${part.name.trim().toLowerCase()}|${part.shape}|${profileNodeCount}`;
}

function summarizeCncIssues(issues: string[]): { message: string; affectedParts: string[] }[] {
  const groups = new Map<string, Set<string>>();
  for (const issue of new Set(issues)) {
    const match = issue.match(/^Part \d+ \((.+)\): (.+)$/);
    const message = match?.[2] ?? issue;
    const affectedParts = groups.get(message) ?? new Set<string>();
    if (match) affectedParts.add(match[1]);
    groups.set(message, affectedParts);
  }
  return [...groups].map(([message, affectedParts]) => ({ message, affectedParts: [...affectedParts] }));
}

function toolpathPoints(path: Toolpath): [number, number][] {
  if (path.center && path.radius != null) {
    if (path.radius <= 0) return [path.center];
    return Array.from({ length: 49 }, (_, index) => {
      const angle = (index / 48) * Math.PI * 2;
      return [path.center![0] + Math.cos(angle) * path.radius!, path.center![1] + Math.sin(angle) * path.radius!];
    });
  }
  const points = path.points ?? [];
  return path.closed && points.length > 2 ? [...points, points[0]] : points;
}

function hasRenderableToolpath(path: Toolpath): boolean {
  const points = toolpathPoints(path);
  return points.length > 0 && points.every((point) =>
    Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]),
  );
}

function pathLength(path: Toolpath): number {
  const points = toolpathPoints(path);
  return points.slice(1).reduce(
    (sum, point, index) => sum + Math.hypot(point[0] - points[index][0], point[1] - points[index][1]), 0,
  );
}

interface BackplotMove {
  kind: "rapid" | "cut";
  points: [number, number][];
  operationIndex: number;
  passNumber: number;
}

interface BackplotState {
  moves: BackplotMove[];
  completed: BackplotMove[];
  activeMove: BackplotMove | null;
  activePoints: [number, number][];
  position: [number, number] | null;
  activeOperationIndex: number;
  activePassNumber: number;
  totalDistance: number;
  traveledDistance: number;
  operationProgress: number[];
  lineProgress: number[];
  completedLineCount: number;
}

function pointAtDistance(points: [number, number][], distance: number): [number, number] {
  let remaining = distance;
  for (let index = 1; index < points.length; index++) {
    const start = points[index - 1];
    const end = points[index];
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (remaining <= length || index === points.length - 1) {
      const ratio = length === 0 ? 0 : Math.min(1, remaining / length);
      return [start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio];
    }
    remaining -= length;
  }
  return points.at(-1) ?? [0, 0];
}

function partialPoints(points: [number, number][], distance: number): [number, number][] {
  if (points.length < 2) return points;
  let remaining = Math.max(0, distance);
  const result = [points[0]];
  for (let index = 1; index < points.length; index++) {
    const start = points[index - 1];
    const end = points[index];
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (remaining >= length) {
      result.push(end);
      remaining -= length;
      continue;
    }
    const ratio = length === 0 ? 0 : remaining / length;
    result.push([start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio]);
    break;
  }
  return result;
}

function buildBackplot(paths: Toolpath[], progress: number, startPoint: [number, number], passCounts: number[], origin: WorkOrigin): BackplotState {
  const moves: BackplotMove[] = [];
  let previous = startPoint;
  paths.forEach((path, operationIndex) => {
    const points = conventionalCutPoints(path, toolpathPoints(path), origin);
    if (!points.length) return;
    if (Math.hypot(previous[0] - points[0][0], previous[1] - points[0][1]) > 0.01) {
      moves.push({ kind: "rapid", points: [previous, points[0]], operationIndex, passNumber: 1 });
    }
    const passCount = Math.max(1, passCounts[operationIndex] ?? 1);
    for (let pass = 1; pass <= passCount; pass++) {
      if (points.length > 1 || (path.kind === "hole" && path.radius === 0)) {
        moves.push({ kind: "cut", points, operationIndex, passNumber: pass });
      }
      previous = points.at(-1) ?? previous;
      if (pass < passCount && Math.hypot(previous[0] - points[0][0], previous[1] - points[0][1]) > 0.01) {
        moves.push({ kind: "rapid", points: [previous, points[0]], operationIndex, passNumber: pass + 1 });
      }
    }
  });
  const lengths = moves.map((move) => pathLength({ points: move.points, closed: false, kind: "profile", id: "", toolNumber: 0, toolDiameter: 0 }));
  const totalDistance = lengths.reduce((sum, length) => sum + length, 0);
  const traveledDistance = totalDistance * Math.max(0, Math.min(100, progress)) / 100;
  const operationProgress: number[] = [];
  const lineProgress: number[] = [];
  let distanceBeforeMove = 0;
  moves.forEach((move) => {
    if (move.kind === "cut" && operationProgress[move.operationIndex] == null) {
      operationProgress[move.operationIndex] = totalDistance > 0 ? (distanceBeforeMove / totalDistance) * 100 : 0;
    }
    for (let pointIndex = 1; pointIndex < move.points.length; pointIndex++) {
      const start = move.points[pointIndex - 1];
      const end = move.points[pointIndex];
      const segmentLength = Math.hypot(end[0] - start[0], end[1] - start[1]);
      if (segmentLength > 0 && totalDistance > 0) {
        lineProgress.push(((distanceBeforeMove + segmentLength) / totalDistance) * 100);
        distanceBeforeMove += segmentLength;
      }
    }
  });
  let remaining = traveledDistance;
  let position: [number, number] | null = moves[0]?.points[0] ?? null;
  let activeMove: BackplotMove | null = moves[0] ?? null;
  let activePoints = position ? [position] : [];
  const completed: BackplotMove[] = [];
  let activeOperationIndex = moves[0]?.operationIndex ?? 0;
  let activePassNumber = moves[0]?.passNumber ?? 1;
  for (let index = 0; index < moves.length; index++) {
    const move = moves[index];
    const length = lengths[index];
    if (length === 0 && remaining > 1e-7) continue;
    if (length > 0 && remaining >= length - 1e-7) {
      completed.push(move);
      remaining = Math.max(0, remaining - length);
      position = move.points.at(-1) ?? position;
      activeMove = moves[index + 1] ?? move;
      activePoints = activeMove === move ? move.points : [position, activeMove.points[0]];
      activeOperationIndex = activeMove.operationIndex;
      activePassNumber = activeMove.passNumber;
      continue;
    }
    activeMove = move;
    activeOperationIndex = move.operationIndex;
    activePassNumber = move.passNumber;
    activePoints = partialPoints(move.points, remaining);
    position = pointAtDistance(move.points, remaining);
    break;
  }
  if (progress >= 100 && moves.length) {
    const last = moves.at(-1)!;
    position = last.points.at(-1) ?? position;
    activeMove = last;
    activeOperationIndex = last.operationIndex;
    activePassNumber = last.passNumber;
    activePoints = last.points;
    completed.splice(0, completed.length, ...moves);
  }
  const completedLineCount = lineProgress.findIndex((lineEnd) => lineEnd > progress + 1e-7);
  return {
    moves, completed, activeMove, activePoints, position, activeOperationIndex, activePassNumber,
    totalDistance, traveledDistance, operationProgress, lineProgress,
    completedLineCount: completedLineCount < 0 ? lineProgress.length : completedLineCount,
  };
}

function toolpathPassCount(path: Toolpath, sheet: Sheet, grooveDepth: number, profile: NonNullable<Settings["machineProfiles"]>[number]): number {
  const tool = profile.tools.find((candidate) => candidate.toolNumber === path.toolNumber);
  const depth = path.depth ?? (path.kind === "groove" ? grooveDepth : sheet.thickness);
  return tool && tool.maxStepDown > 0 ? Math.max(1, Math.ceil(depth / tool.maxStepDown)) : 0;
}

function buildGeometryPreviewMoves(
  backplotMoves: BackplotMove[],
  paths: Toolpath[],
  sheet: Sheet,
  profile: NonNullable<Settings["machineProfiles"]>[number],
  grooveDepth: number,
  passCounts: number[],
  startPoint: [number, number],
): CncSimMove[] {
  const moves: CncSimMove[] = [];
  const clearanceZ = Math.max(5, Math.min(20, sheet.thickness));
  let position: CncSimMove["from"] = [startPoint[0], startPoint[1], clearanceZ];
  const append = (
    kind: CncSimMove["kind"],
    from: CncSimMove["from"],
    to: CncSimMove["to"],
    path: Toolpath,
    passNumber: number,
    totalPasses: number,
  ) => {
    const distanceMm = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    if (distanceMm <= 1e-6) return;
    moves.push({
      lineNumber: moves.length + 1,
      kind,
      operationKind: path.kind,
      operationId: path.id,
      toolNumber: path.toolNumber,
      toolDiameter: path.toolDiameter,
      passNumber,
      totalPasses,
      from: [...from],
      to: [...to],
      feedRate: profile.tools.find((tool) => tool.toolNumber === path.toolNumber)?.feedRate ?? 0,
      distanceMm,
    });
    position = [...to];
  };

  for (const move of backplotMoves) {
    const path = paths[move.operationIndex];
    if (!path || !move.points.length) continue;
    const totalPasses = Math.max(1, passCounts[move.operationIndex] ?? 1);
    if (move.kind === "rapid") {
      if (position[2] < clearanceZ) {
        append("retract", position, [position[0], position[1], clearanceZ], path, move.passNumber, totalPasses);
      }
      const target = move.points.at(-1)!;
      append("rapid", position, [target[0], target[1], clearanceZ], path, move.passNumber, totalPasses);
      continue;
    }

    const first = move.points[0];
    if (position[2] < clearanceZ) {
      append("retract", position, [position[0], position[1], clearanceZ], path, move.passNumber, totalPasses);
    }
    append("rapid", position, [first[0], first[1], clearanceZ], path, move.passNumber, totalPasses);
    append("rapid", position, [first[0], first[1], 0], path, move.passNumber, totalPasses);
    const configuredDepth = path.depth ?? (path.kind === "groove" ? grooveDepth : sheet.thickness);
    const depth = Math.max(0.1, Math.min(sheet.thickness, Number.isFinite(configuredDepth) ? configuredDepth : sheet.thickness));
    const passDepth = depth * (move.passNumber / totalPasses);
    const cutZ = -passDepth;
    append("plunge", position, [first[0], first[1], cutZ], path, move.passNumber, totalPasses);
    for (let pointIndex = 1; pointIndex < move.points.length; pointIndex++) {
      const point = move.points[pointIndex];
      append("cut", position, [point[0], point[1], cutZ], path, move.passNumber, totalPasses);
    }
    append("retract", position, [position[0], position[1], clearanceZ], path, move.passNumber, totalPasses);
  }
  return moves;
}

function outlineForSheet(placed: PlacedPart, margin: number): [number, number][] {
  return placedOutline(placed).map(([x, y]) => [x + placed.x + margin, y + placed.y + margin]);
}

export function CncTab({
  cabinets,
  settings,
  setSettings,
  grain = {},
  panels = [],
  rotation = {},
  skipNest = {},
  sizeOverride = {},
  cutListOverrides = {},
}: {
  cabinets: Cabinet[];
  settings: Settings;
  setSettings: (settings: Settings) => void;
  grain?: GrainOverrides;
  panels?: PanelItem[];
  rotation?: RotationOverrides;
  skipNest?: SkipNestOverrides;
  sizeOverride?: SizeOverrides;
  cutListOverrides?: CutListOverrides;
}) {
  const parts = useMemo(
    () => allPartsMerged(cabinets, settings, grain, panels, rotation, skipNest, sizeOverride, cutListOverrides)
      .map((part, index) => Number.isFinite(part.partNumber) ? part : { ...part, partNumber: index + 1 }),
    [cabinets, settings, grain, panels, rotation, skipNest, sizeOverride, cutListOverrides],
  );
  const [nestProgress, setNestProgress] = useState<NestRunProgress>(EMPTY_NEST_PROGRESS);
  const [nestError, setNestError] = useState<string | null>(null);
  const [groupKey, setGroupKey] = useState("");
  const [sheetIndex, setSheetIndex] = useState(0);
  const [runId, setRunId] = useState(0);
  const [query, setQuery] = useState("");
  const [partSearch, setPartSearch] = useState("");
  const [partTarget, setPartTarget] = useState<{ groupKey: string; sheetIndex: number; partIndex: number } | null>(null);
  const [startNodePreferences, setStartNodePreferences] = useState<Record<string, number>>({});
  const profile = settings.machineProfiles?.find((item) => item.id === settings.activeMachineProfileId) ?? settings.machineProfiles?.[0];
  const cncMargin = settings.sheetMargin;
  const cncNestingSettings = settings;
  const clampAxis = settings.nestDirection === "Y" ? "Y" : "X";

  useEffect(() => {
    let cancelled = false;
    setNestError(null);
    setNestProgress((current) => ({ ...current, running: true, phase: "Preparing project boards…", done: 0 }));
    void runNesting(parts, cncNestingSettings, (progress) => {
      if (!cancelled) setNestProgress((current) => ({ ...progress, groups: current.groups }));
    }, () => cancelled).then((groups) => {
      if (!cancelled) {
        setNestProgress({ running: false, phase: "Nesting complete", done: groups.length, total: groups.length, groups });
      }
    }).catch((error: unknown) => {
      if (!cancelled) {
        setNestError(`Could not calculate sheet nesting: ${error instanceof Error ? error.message : String(error)}`);
        setNestProgress({ ...EMPTY_NEST_PROGRESS, phase: "Nesting failed" });
      }
    });
    return () => { cancelled = true; };
  }, [parts, settings, runId]);

  const groups = nestProgress.groups;
  const filteredGroups = groups.filter((group) =>
    !query.trim() || `${partMatName(settings, { material: group.material, matId: group.matId })} ${group.thickness}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const partSearchResults = useMemo(() => {
    const needle = partSearch.trim().toLowerCase();
    if (!needle) return [];
    return groups.flatMap((group) => group.sheets.flatMap((sheet) => sheet.placed.flatMap((placed, partIndex) =>
      `${placed.part.name} ${placed.part.cabName}`.toLowerCase().includes(needle)
        ? [{ groupKey: group.key, sheetIndex: sheet.index, partIndex, part: placed.part, group }]
        : [],
    ))).slice(0, 12);
  }, [groups, partSearch]);
  const activeGroup = filteredGroups.find((group) => group.key === groupKey) ?? filteredGroups[0] ?? null;
  const activeSheet = activeGroup?.sheets[sheetIndex] ?? activeGroup?.sheets[0] ?? null;
  const activeSheetIndex = activeGroup?.sheets[sheetIndex] ? sheetIndex : 0;

  useEffect(() => {
    if (filteredGroups.some((group) => group.key === groupKey)) return;
    if (filteredGroups[0]) {
      setGroupKey(filteredGroups[0].key);
      setSheetIndex(0);
    } else {
      setGroupKey("");
      setSheetIndex(0);
    }
  }, [filteredGroups, groupKey]);

  if (!parts.length) {
    return (
      <div className="cad-pane flex flex-1 min-h-0 items-center justify-center p-6">
        <Empty title="No project boards" sub="Add cabinets or raw panels before generating nested sheets for CNC simulation." icon={<Cpu size={26} />} />
      </div>
    );
  }

  return (
    <div className="cad-pane flex flex-1 min-h-0 flex-col overflow-hidden bg-ink-900 dark:bg-[#0b121e] anim-rise">
      {/* Docked CAM Header */}
      <div className="cad-pane-header shrink-0 flex-wrap gap-y-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu size={14} className="text-sky-600 dark:text-sky-400 shrink-0" />
          <span className="font-display font-semibold text-ink-100 truncate">Sheet CNC Simulation &amp; G-code</span>
          {activeGroup && activeSheet && (
            <div className="hidden sm:flex items-center gap-1.5 font-mono text-[10.5px] font-normal tabular-nums text-ink-400">
              <span className="rounded-[3px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.04] px-1.5 py-0.5 text-ink-200">
                {activeSheet.sheetW} × {activeSheet.sheetH} × {activeSheet.thickness} mm
              </span>
              <span className="rounded-[3px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.04] px-1.5 py-0.5 text-ink-200">
                {activeSheet.placed.length} boards
              </span>
              <span className="rounded-[3px] border border-sky-500/30 dark:border-sky-400/25 bg-sky-50 dark:bg-sky-400/10 px-1.5 py-0.5 text-sky-800 dark:text-sky-200">
                {(activeSheet.util * 100).toFixed(1)}% used
              </span>
              <span className={`rounded-[3px] border px-1.5 py-0.5 ${activeGroup.unplaced ? "border-red-500/30 bg-red-50 dark:bg-red-400/10 text-red-700 dark:text-red-300" : "border-teal-500/30 bg-teal-50 dark:bg-teal-400/10 text-teal-800 dark:text-teal-300"}`}>
                {activeGroup.unplaced} unplaced
              </span>
            </div>
          )}
        </div>
        <Btn size="sm" onClick={() => setRunId((value) => value + 1)} disabled={nestProgress.running}>
          <RotateCcw size={12} /> {nestProgress.running ? `${nestProgress.phase}` : "Recalculate sheets"}
        </Btn>
      </div>

      {/* CAD Toolbar: Material group selector, material filter, and part search */}
      <div className="cad-toolbar shrink-0 gap-2">
        <label className="flex items-center gap-1.5 text-[11px] font-medium text-ink-300">
          <span className="shrink-0">Group</span>
          <select
            className="inp !w-auto min-w-[200px] !py-1 !px-2 text-[11.5px]"
            value={activeGroup?.key ?? ""}
            onChange={(event) => { setGroupKey(event.target.value); setSheetIndex(0); }}
          >
            {filteredGroups.map((group) => (
              <option key={group.key} value={group.key}>
                {partMatName(settings, { material: group.material, matId: group.matId })} · {group.thickness}mm · {group.sheets.length} sheet(s)
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1.5 text-[11px] font-medium text-ink-300">
          <span className="shrink-0">Material</span>
          <input
            className="inp !w-[130px] !py-1 !px-2 text-[11.5px]"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter material…"
          />
        </label>

        <div className="relative flex-1 min-w-[200px] max-w-md">
          <label className="flex items-center gap-1.5 text-[11px] text-ink-300">
            <Search size={13} className="shrink-0 text-sky-600 dark:text-sky-400" />
            <span className="sr-only">Find a cabinet part on a CNC nesting sheet</span>
            <input
              className="inp !py-1 !px-2 text-[11.5px]"
              value={partSearch}
              onChange={(event) => {
                setPartSearch(event.target.value);
                setPartTarget(null);
              }}
              placeholder="Find part or cabinet across all sheets…"
              aria-label="Find a part or cabinet across all CNC sheets"
            />
          </label>
          {partSearch.trim() && (
            <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-52 overflow-auto rounded-[4px] border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-[#09101a] p-1 shadow-lg" role="listbox" aria-label="Matching parts on CNC sheets">
              {partSearchResults.length ? partSearchResults.map(({ groupKey: resultGroupKey, sheetIndex: resultSheetIndex, partIndex, part, group }) => (
                <button
                  type="button"
                  key={`${resultGroupKey}:${resultSheetIndex}:${partIndex}`}
                  role="option"
                  aria-selected={partTarget?.groupKey === resultGroupKey && partTarget.sheetIndex === resultSheetIndex && partTarget.partIndex === partIndex}
                  className="block w-full rounded-[3px] px-2 py-1 text-left text-[11px] text-ink-200 hover:bg-sky-500/[0.1] dark:hover:bg-sky-400/[0.1]"
                  onClick={() => {
                    setPartTarget({ groupKey: resultGroupKey, sheetIndex: resultSheetIndex, partIndex });
                    setGroupKey(resultGroupKey);
                    setSheetIndex(resultSheetIndex);
                    setQuery("");
                  }}
                >
                  <span className="font-semibold">{part.name}</span>
                  <span className="text-ink-400"> · {part.cabName} · {partMatName(settings, { material: group.material, matId: group.matId })} {group.thickness}mm · Sheet {resultSheetIndex + 1}</span>
                </button>
              )) : <p className="px-2 py-1.5 text-[11px] text-ink-400">No matching parts on the calculated sheets.</p>}
            </div>
          )}
        </div>
      </div>

      {nestError && (
        <p className="shrink-0 border-b border-red-500/35 dark:border-red-400/25 bg-red-50 dark:bg-red-400/[0.06] px-3 py-1.5 text-[11px] text-red-800 dark:text-red-200" role="alert">
          {nestError}
        </p>
      )}
      {nestProgress.running && (
        <div className="shrink-0 border-b border-sky-500/35 dark:border-sky-400/20 bg-sky-50 dark:bg-sky-400/[0.05] px-3 py-1.5 text-[11px] font-medium text-sky-900 dark:text-sky-100" role="status">
          {nestProgress.phase} · {nestProgress.done}/{nestProgress.total || "…"} material groups
        </div>
      )}

      {activeGroup && activeSheet && profile && (
        <SheetCncSimulation
          key={`${activeGroup.key}:${runId}:${profile.id}:${profile.controller}`}
          sheet={activeSheet}
          allSheets={activeGroup.sheets}
          activeSheetIndex={activeSheetIndex}
          onSheetIndexChange={setSheetIndex}
          profile={profile}
          unplacedCount={activeGroup.unplaced}
          nestingRunning={nestProgress.running}
          clampAxis={activeGroup.clampAxis ?? clampAxis}
          margin={cncMargin}
          partClearance={settings.partClearance}
          settings={settings}
          setSettings={setSettings}
          groupKey={activeGroup.key}
          focusPartIndex={partTarget?.groupKey === activeGroup.key && partTarget.sheetIndex === activeSheetIndex ? partTarget.partIndex : null}
          startNodePreferences={startNodePreferences}
          onRememberStartNodes={(updates) => setStartNodePreferences((current) => ({ ...current, ...updates }))}
        />
      )}

      {!nestProgress.running && (!activeGroup || !activeSheet || !profile) && !nestError && (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="rounded-[5px] border border-amber-500/35 dark:border-amber-400/25 bg-amber-50 dark:bg-amber-400/[0.05] p-4 text-[12px] text-amber-900 dark:text-amber-100 max-w-md text-center">
            {profile ? "No nested sheet is available for this project." : "Add a CNC machine/tool profile in Settings → Workshop to simulate and export G-code."}
          </div>
        </div>
      )}

      <div className="shrink-0 border-t border-slate-200 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#09101a] px-3 py-1.5 text-[10px] leading-snug text-ink-400">
        CNC nesting uses origin-packed placements ({NEST_ORIGIN_EDGE_CLEARANCE}mm on X0/Y0 clamp edge, {NEST_OTHER_EDGE_CLEARANCE}mm or margin elsewhere). CNC coordinates are millimeters; Syntec vacuum is manual. Verify sheet, clamps, tooling, stock, RPM, and work origin before cycle start.
      </div>
    </div>
  );
}

function SheetCncSimulation({
  sheet,
  allSheets,
  activeSheetIndex,
  onSheetIndexChange,
  profile,
  unplacedCount,
  nestingRunning,
  clampAxis,
  margin,
  partClearance,
  settings,
  setSettings,
  groupKey,
  focusPartIndex,
  startNodePreferences,
  onRememberStartNodes,
}: {
  sheet: Sheet;
  allSheets: Sheet[];
  activeSheetIndex: number;
  onSheetIndexChange: (index: number) => void;
  profile: NonNullable<Settings["machineProfiles"]>[number];
  unplacedCount: number;
  nestingRunning: boolean;
  clampAxis: "X" | "Y";
  margin: number;
  partClearance: number;
  settings: Settings;
  setSettings: (settings: Settings) => void;
  groupKey: string;
  focusPartIndex: number | null;
  startNodePreferences: Record<string, number>;
  onRememberStartNodes: (updates: Record<string, number>) => void;
}) {
  const isDark = useUiTheme() === "dark";
  const simCfg = settings.cncSimulation;
  const [postController, setPostController] = useState<CncController>(() => simCfg.controller ?? profile.controller ?? "syntec-atc");
  const [artcamToolNumber, setArtcamToolNumber] = useState<number>(() => profile.activeCutToolNumber || 4);
  const [workOffset, setWorkOffset] = useState<CncWorkOffset>(() => simCfg.workOffset ?? "G54");
  const [rampEnabled, setRampEnabled] = useState<boolean>(() => simCfg.rampEnabled ?? true);
  const [rampLengthMm, setRampLengthMm] = useState<number>(() => simCfg.rampLengthMm ?? 20);
  const [holdDownMode, setHoldDownMode] = useState<CncHoldDownMode>(() => simCfg.holdDownMode ?? "tabs");
  const [onionSkinMm, setOnionSkinMm] = useState<number>(() => simCfg.onionSkinMm ?? 0.5);
  const [useCannedDrill, setUseCannedDrill] = useState<boolean>(() => simCfg.useCannedDrill ?? false);
  const [vacuumControl, setVacuumControl] = useState<boolean>(() => simCfg.vacuumControl ?? false);
  const [parkMode, setParkMode] = useState<CncParkMode>(() => simCfg.parkMode ?? "safe-z");
  const [optimizeRapids, setOptimizeRapids] = useState<boolean>(() => simCfg.optimizeRapids ?? true);
  const [viewMode, setViewMode] = useState<"2d" | "3d">(() => simCfg.viewMode ?? "2d");
  const isBottomRefPost = postController === "syntec-atc" || postController === "artcam-atc";
  const [machineHomeX, setMachineHomeX] = useState(simCfg.machineHomeX ?? 0);
  const [machineHomeY, setMachineHomeY] = useState(simCfg.machineHomeY ?? 3000);
  const [machineParkZ, setMachineParkZ] = useState(simCfg.machineParkZ ?? 100);

  const [safeZ, setSafeZ] = useState(() => simCfg.safeZ > sheet.thickness
    ? simCfg.safeZ
    : Math.max(DEFAULT_SETTINGS.cncSimulation.safeZ, sheet.thickness + 1));
  const [origin, setOrigin] = useState<WorkOrigin>(simCfg.origin);
  const [screwHolesEnabled, setScrewHolesEnabled] = useState(false);
  const [screwHoleDepth, setScrewHoleDepth] = useState(() =>
    Math.min(ATC_CLAMP_HOLE_DEFAULT_DEPTH, Math.max(0.1, sheet.thickness - 0.1)),
  );
  const clampDrillTools = useMemo(
    () => profile.tools.filter((tool) => tool.enabled && tool.kind === "drill" && Math.abs(tool.diameter - ATC_CLAMP_HOLE_DIAMETER) <= 0.1),
    [profile.tools],
  );
  const [screwHoleToolNumber, setScrewHoleToolNumber] = useState(clampDrillTools[0]?.toolNumber ?? 0);
  const [screwDrillVerified, setScrewDrillVerified] = useState(false);
  const [applyStartNodeToSimilar, setApplyStartNodeToSimilar] = useState(false);
  const [grooveDepth, setGrooveDepth] = useState(simCfg.grooveDepth);
  const [tabCount, setTabCount] = useState(simCfg.tabCount);
  const [tabWidth, setTabWidth] = useState(simCfg.tabWidth);
  const [tabThickness, setTabThickness] = useState(simCfg.tabThickness);
  const [partOrderBySheet, setPartOrderBySheet] = useState<Record<number, number[]>>({});
  const [layoutBySheet, setLayoutBySheet] = useState<Record<number, Record<number, { x: number; y: number }>>>({});
  const partLayout = layoutBySheet[sheet.index] ?? EMPTY_PART_LAYOUT;
  const placedSheet = useMemo(() => ({
    ...sheet,
    placed: sheet.placed.map((placed, index) => partLayout[index] ? { ...placed, ...partLayout[index] } : placed),
  }), [sheet, partLayout]);
  const screwHoles = useMemo(() => screwHolesEnabled && screwHoleToolNumber > 0
    ? cncSheetClampHoleLocations(placedSheet, margin, ATC_CLAMP_HOLE_DIAMETER, Math.max(5, partClearance), origin, clampAxis).map(([x, y]) => ({
      x, y, diameter: ATC_CLAMP_HOLE_DIAMETER, depth: screwHoleDepth, toolNumber: screwHoleToolNumber,
    }))
    : [], [screwHolesEnabled, screwHoleToolNumber, placedSheet, margin, partClearance, origin, clampAxis, screwHoleDepth]);
  const defaultPartOrder = useMemo(
    () => cncSheetPartOrder(placedSheet, screwHoles.map((hole) => [hole.x, hole.y]), margin),
    [placedSheet, screwHoles, margin],
  );
  const partOrder = postController === "syntec-atc" ? defaultPartOrder : partOrderBySheet[sheet.index] ?? defaultPartOrder;
  const defaultStartNodes = useMemo(
    () => cncSheetDefaultStartNodes(placedSheet, profile, margin, partOrder),
    [placedSheet, profile, margin, partOrder],
  );
  const startNodesByPart = useMemo(() => Object.fromEntries(placedSheet.placed.map((placed, index) => [
    index,
    startNodePreferences[`${groupKey}:${partStartPreferenceKey(placed.part)}`] ??
      startNodePreferences[`${groupKey}:similar:${partStartSimilarityPreferenceKey(placed.part)}`] ??
      defaultStartNodes[index] ?? 0,
  ])), [placedSheet, groupKey, startNodePreferences, defaultStartNodes]);
  const cutSequenceByPart = useMemo(
    () => new Map(partOrder.map((partIndex, orderIndex) => [partIndex, orderIndex + 1])),
    [partOrder],
  );
  const cncProfile = profile;
  const [spindleRpm, setSpindleRpm] = useState(profile.spindleSpeed);
  const [rpmVerified, setRpmVerified] = useState(false);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(simCfg.playbackSpeed);
  const [zoom, setZoom] = useState(1);
  const [fullSheetOpen, setFullSheetOpen] = useState(false);
  const [full3DOpen, setFull3DOpen] = useState(false);
  const [fullSheetZoom, setFullSheetZoom] = useState(1);
  const sheetSvgRef = useRef<SVGSVGElement>(null);
  const fullSheetRef = useRef<HTMLDivElement>(null);
  const codePreRef = useRef<HTMLPreElement>(null);
  const activeLineElRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    const sheetEl = sheetSvgRef.current;
    if (!sheetEl) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setZoom((value) => Math.min(4, Math.max(0.4, Number((value * (event.deltaY < 0 ? 1.1 : 1 / 1.1)).toFixed(2)))));
    };
    sheetEl.addEventListener("wheel", onWheel, { passive: false });
    return () => sheetEl.removeEventListener("wheel", onWheel);
  }, [viewMode]);
  const [focusBoard, setFocusBoard] = useState<number | null>(null);
  useEffect(() => {
    setFocusBoard(focusPartIndex);
  }, [sheet.index, focusPartIndex]);
  const [showToolEnvelope, setShowToolEnvelope] = useState(simCfg.showToolEnvelope);
  const [showTabMarkers, setShowTabMarkers] = useState(simCfg.showTabMarkers);
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [codeSearch, setCodeSearch] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const [toolFilter, setToolFilter] = useState<number | "all">("all");
  const [visibleKinds, setVisibleKinds] = useState<Record<Toolpath["kind"], boolean>>({
    profile: true,
    cutout: true,
    hole: true,
    groove: true,
  });
  const [placementMessage, setPlacementMessage] = useState("");
  const [batchExportMessage, setBatchExportMessage] = useState("");
  const [batchAcknowledged, setBatchAcknowledged] = useState(false);
  useEffect(() => {
    if (isBottomRefPost && (!Number.isFinite(safeZ) || safeZ <= sheet.thickness)) {
      setSafeZ(Math.max(DEFAULT_SETTINGS.cncSimulation.safeZ, sheet.thickness + 1));
      setAcknowledged(false);
      setBatchAcknowledged(false);
    }
  }, [safeZ, sheet.thickness, isBottomRefPost]);
  const dragState = useRef<{ index: number; pointerId: number; clientX: number; clientY: number; x: number; y: number; moved: boolean } | null>(null);
  const profileSignature = JSON.stringify(profile);
  const paths = useMemo(() => generateCncSheetToolpaths(placedSheet, profile, margin, grooveDepth, partOrder, startNodesByPart, screwHoles), [placedSheet, profile, margin, grooveDepth, partOrder, startNodesByPart, screwHoles]);
  const toolNumbers = [...new Set(paths.map((path) => path.toolNumber))].sort((a, b) => a - b);
  useEffect(() => {
    if (toolNumbers.length && !toolNumbers.includes(artcamToolNumber)) {
      setArtcamToolNumber(toolNumbers.includes(profile.activeCutToolNumber) ? profile.activeCutToolNumber : toolNumbers[0]);
    }
  }, [toolNumbers, artcamToolNumber, profile.activeCutToolNumber]);

  const invalidPaths = paths.filter((path) => !hasRenderableToolpath(path));
  const visiblePaths = useMemo(() => paths.filter((path) => hasRenderableToolpath(path)).filter((path) => {
    const ownerIndex = Number(path.id.match(/^part-(\d+)-/)?.[1] ?? 0) - 1;
    return visibleKinds[path.kind] && (path.id.startsWith("sheet-screw-hole-") || focusBoard === null || ownerIndex === focusBoard) &&
      (toolFilter === "all" || path.toolNumber === toolFilter);
  }), [paths, visibleKinds, focusBoard, toolFilter]);
  const simulationPaths = visiblePaths;
  const setup: ToolpathSetup = {
    stockWidth: placedSheet.sheetW,
    stockHeight: placedSheet.sheetH,
    stockThickness: placedSheet.thickness,
    safeZ,
    origin,
    clamps: [],
  };
  const configuredProfile = {
    ...cncProfile,
    spindleSpeed: spindleRpm,
    spindleSpeedConfigured: cncProfile.spindleSpeedConfigured,
    tools: cncProfile.tools.map((tool) => ({ ...tool, spindleSpeed: spindleRpm })),
  };
  const postProfile = { ...configuredProfile, controller: postController };
  const options = {
    grooveDepth,
    tabCount,
    tabWidth,
    tabThickness,
    sheetMargin: margin,
    partOrder,
    startNodesByPart,
    screwHoles,
    requireClampHoles: screwHolesEnabled,
    screwHolePartClearance: Math.max(5, partClearance),
    toolNumber: postController === "artcam-atc" ? artcamToolNumber : undefined,
    emitMetricG21: true,
    workOffset,
    rampEnabled,
    rampLengthMm,
    holdDownMode,
    onionSkinMm,
    useCannedDrill,
    vacuumControl,
    parkMode,
    optimizeRapids: postController === "syntec-atc" ? false : optimizeRapids,
    machineHomeX,
    machineHomeY,
    machineParkZ,
  };
  const generatedCnc = useMemo(
    () => generateCncSheetProgram(placedSheet, postProfile, setup, options, unplacedCount),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [placedSheet, postController, artcamToolNumber, spindleRpm, rpmVerified, safeZ, origin, grooveDepth, tabCount, tabWidth, tabThickness, margin, partOrder, startNodesByPart, screwHoles, screwHolesEnabled, partClearance, unplacedCount, workOffset, rampEnabled, rampLengthMm, holdDownMode, onionSkinMm, useCannedDrill, vacuumControl, parkMode, optimizeRapids, machineHomeX, machineHomeY, machineParkZ, profileSignature],
  );
  const screwToolIssues = screwHolesEnabled && !clampDrillTools.some((tool) => tool.toolNumber === screwHoleToolNumber)
    ? [`Choose an enabled Ø${ATC_CLAMP_HOLE_DIAMETER}mm drill in the machine profile before adding clamp holes.`]
    : screwHolesEnabled && (!Number.isFinite(screwHoleDepth) || screwHoleDepth <= 0 || screwHoleDepth >= sheet.thickness)
      ? ["Clamp-hole depth must be greater than zero and less than the stock thickness."]
    : screwHolesEnabled && !screwDrillVerified
      ? ["Confirm the selected clamp drill and shallow hole depth against the physical setup before exporting."]
      : [];
  const cncBase = nestingRunning
    ? { program: "", issues: ["Nesting is recalculating; wait for the sheet layout to finish before exporting."], moves: [] as CncSimMove[] }
    : invalidPaths.length
    ? { program: "", issues: [...generatedCnc.issues, `Backplot blocked: invalid geometry in ${invalidPaths.map((path) => path.id).join(", ")}.`], moves: [] as CncSimMove[] }
    : screwToolIssues.length
    ? { program: "", issues: [...new Set([...generatedCnc.issues, ...screwToolIssues])], moves: [] as CncSimMove[] }
    : generatedCnc;
  const cnc = rpmVerified ? cncBase : {
    ...cncBase,
    issues: [...new Set([...cncBase.issues, "Verify the spindle RPM against the actual machine/controller before exporting."])],
  };
  const cncIssueGroups = summarizeCncIssues(cnc.issues);

  const simMoves = useMemo(
    () => (cnc.moves ?? []).filter((m) =>
      m.operationKind === "system" ||
      (visibleKinds[m.operationKind] &&
        (toolFilter === "all" || m.toolNumber === toolFilter) &&
        (focusBoard === null || m.operationId.startsWith("sheet-screw-hole-") || m.operationId.startsWith(`part-${focusBoard + 1}-`))),
    ),
    [cnc.moves, visibleKinds, toolFilter, focusBoard],
  );

  // Synced progress -> active CncSimMove & G-code line mapping
  const simTimeline = useMemo(() => {
    const weights = simMoves.map((m) => Math.max(0.25, m.distanceMm));
    const totalW = weights.reduce((a, b) => a + b, 0);
    const startPct: number[] = [];
    const endPct: number[] = [];
    const lineStartPct = new Map<number, number>();
    const lineStops: { lineNumber: number; pct: number }[] = [];
    let acc = 0;
    for (let i = 0; i < simMoves.length; i++) {
      const s = totalW > 0 ? (acc / totalW) * 100 : 0;
      acc += weights[i];
      const e = totalW > 0 ? (acc / totalW) * 100 : 100;
      startPct.push(s);
      endPct.push(e);
      const ln = simMoves[i].lineNumber;
      if (!lineStartPct.has(ln)) {
        lineStartPct.set(ln, s);
        lineStops.push({ lineNumber: ln, pct: e });
      } else {
        lineStops[lineStops.length - 1].pct = e;
      }
    }
    return { totalW, startPct, endPct, lineStartPct, lineStops };
  }, [simMoves]);

  const activeSimState = useMemo(() => {
    if (!simMoves.length) return null;
    const clamped = Math.max(0, Math.min(100, progress));
    let idx = simMoves.length - 1;
    for (let i = 0; i < simMoves.length; i++) {
      if (clamped <= simTimeline.endPct[i] + 1e-6 || i === simMoves.length - 1) {
        idx = i;
        break;
      }
    }
    const s = simTimeline.startPct[idx];
    const e = simTimeline.endPct[idx];
    const f = e > s ? Math.max(0, Math.min(1, (clamped - s) / (e - s))) : 1;
    const m = simMoves[idx];
    const pos3d: [number, number, number] = [
      m.from[0] + (m.to[0] - m.from[0]) * f,
      m.from[1] + (m.to[1] - m.from[1]) * f,
      m.from[2] + (m.to[2] - m.from[2]) * f,
    ];
    return { moveIndex: idx, frac: f, activeMove: m, pos3d };
  }, [simMoves, simTimeline, progress]);

  const startPoint: [number, number] = [origin.includes("right") ? sheet.sheetW : 0, origin.includes("top") ? sheet.sheetH : 0];
  const simulationPassCounts = useMemo(
    () => simulationPaths.map((path) => toolpathPassCount(path, placedSheet, grooveDepth, cncProfile)),
    [simulationPaths, placedSheet, grooveDepth, cncProfile],
  );
  const backplot = buildBackplot(simulationPaths, progress, startPoint, simulationPassCounts, origin);
  const geometryBackplotMoves = useMemo(
    () => buildBackplot(simulationPaths, 0, startPoint, simulationPassCounts, origin).moves,
    [simulationPaths, simulationPassCounts, startPoint[0], startPoint[1], origin],
  );
  const geometryPreviewMoves = useMemo(
    () => buildGeometryPreviewMoves(geometryBackplotMoves, simulationPaths, placedSheet, cncProfile, grooveDepth, simulationPassCounts, startPoint),
    [geometryBackplotMoves, simulationPaths, placedSheet, cncProfile, grooveDepth, simulationPassCounts, startPoint[0], startPoint[1]],
  );
  const threeDMoves = cnc.program ? simMoves : geometryPreviewMoves;
  const useSimBackplot = simMoves.length > 0 && activeSimState !== null;
  const toolPosition: [number, number] | null = useSimBackplot
    ? [activeSimState.pos3d[0], activeSimState.pos3d[1]]
    : backplot.position;
  const activeToolZ: number | null = useSimBackplot ? activeSimState.pos3d[2] : null;
  const activeOperation = useSimBackplot && activeSimState.activeMove.operationKind !== "system"
    ? simulationPaths.find((p) => p.id === activeSimState.activeMove.operationId) ?? simulationPaths[backplot.activeOperationIndex] ?? null
    : simulationPaths[backplot.activeOperationIndex] ?? null;
  const activeOperationIdx = activeOperation ? Math.max(0, simulationPaths.indexOf(activeOperation)) : backplot.activeOperationIndex;
  const activeLineNumber = activeSimState?.activeMove.lineNumber ?? null;

  useEffect(() => {
    if (!playing || !activeLineElRef.current || !codePreRef.current) return;
    activeLineElRef.current.scrollIntoView({ block: "nearest" });
  }, [playing, activeLineNumber]);

  const cutTool = cncProfile.tools.find((tool) => tool.toolNumber === cncProfile.activeCutToolNumber);
  const activeTool = activeOperation
    ? cncProfile.tools.find((tool) => tool.toolNumber === activeOperation.toolNumber)
    : cutTool;
  const displayWidthScale = 2.5;
  const scale = Math.min(560 / sheet.sheetH, 900 / sheet.sheetW);
  const sheetX = (1400 - sheet.sheetH * scale * displayWidthScale) / 2;
  const sheetY = (1000 - sheet.sheetW * scale) / 2;
  const sx = (y: number) => sheetX + y * scale * displayWidthScale;
  const sy = (x: number) => sheetY + (sheet.sheetW - x) * scale;
  const originX = sx(origin.includes("top") ? sheet.sheetH : 0);
  const originY = sy(origin.includes("right") ? sheet.sheetW : 0);
  const totalCutLength = visiblePaths.reduce((sum, path) => sum + pathLength(path), 0);
  const totalPasses = simulationPassCounts.reduce((sum, count) => sum + count, 0);
  const canEstimateCutTime = simulationPaths.length > 0 && simulationPaths.every((path, index) => {
    const tool = profile.tools.find((candidate) => candidate.toolNumber === path.toolNumber);
    return tool && Number.isFinite(tool.feedRate) && tool.feedRate > 0 && simulationPassCounts[index] > 0;
  });
  const estimatedCutSeconds = canEstimateCutTime ? simulationPaths.reduce((sum, path, index) => {
    const tool = profile.tools.find((candidate) => candidate.toolNumber === path.toolNumber)!;
    return sum + (pathLength(path) * simulationPassCounts[index] / tool.feedRate) * 60;
  }, 0) : null;
  const estimateUnavailableReason = simulationPaths.length === 0
    ? "No paths"
    : simulationPassCounts.some((count) => count <= 0) ? "Set step-down" : "Set feeds";
  const activePassCount = useSimBackplot
    ? activeSimState?.activeMove.totalPasses ?? 0
    : simulationPassCounts[backplot.activeOperationIndex] ?? 0;
  const activePassNumber = useSimBackplot
    ? activeSimState?.activeMove.passNumber ?? 0
    : backplot.activePassNumber;
  const operationAt = (index: number) => {
    const op = simulationPaths[index];
    if (op && useSimBackplot) {
      const mIdx = simMoves.findIndex((m) => m.operationId === op.id);
      if (mIdx >= 0) {
        setPlaying(false);
        setProgress(simTimeline.startPct[mIdx]);
        return;
      }
    }
    const targetProgress = backplot.operationProgress[index];
    if (targetProgress != null) {
      setPlaying(false);
      setProgress(targetProgress);
    }
  };
  const stepLine = (direction: -1 | 1) => {
    if (useSimBackplot && simTimeline.lineStops.length) {
      const curLn = activeLineNumber ?? simTimeline.lineStops[0].lineNumber;
      const curStopIdx = simTimeline.lineStops.findIndex((s) => s.lineNumber === curLn);
      const nextIdx = Math.max(0, Math.min(simTimeline.lineStops.length - 1, (curStopIdx < 0 ? 0 : curStopIdx) + direction));
      setPlaying(false);
      const targetLn = simTimeline.lineStops[nextIdx].lineNumber;
      const pct = direction > 0 && curStopIdx === simTimeline.lineStops.length - 1
        ? 100
        : (simTimeline.lineStartPct.get(targetLn) ?? 0) + 0.001;
      setProgress(Math.min(100, pct));
      return;
    }
    const targetLine = direction > 0
      ? backplot.completedLineCount
      : backplot.completedLineCount - 2;
    setPlaying(false);
    setProgress(targetLine >= 0 ? backplot.lineProgress[targetLine] ?? 100 : 0);
  };
  const jumpToCodeLine = (lineNumber1Based: number) => {
    const directPct = simTimeline.lineStartPct.get(lineNumber1Based);
    if (directPct != null) {
      setPlaying(false);
      setProgress(Math.min(100, directPct + 0.001));
      return;
    }
    // Nearest next move on or after clicked line
    const nextStop = simTimeline.lineStops.find((s) => s.lineNumber >= lineNumber1Based);
    if (nextStop) {
      const pct = simTimeline.lineStartPct.get(nextStop.lineNumber) ?? 0;
      setPlaying(false);
      setProgress(Math.min(100, pct + 0.001));
    }
  };
  const copyProgram = async () => {
    try {
      await navigator.clipboard.writeText(cnc.program);
      setCopyMessage("Program copied to clipboard.");
    } catch (error) {
      setCopyMessage(`Copy failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const codeLines = cnc.program.split(/\r?\n/);
  const matchingCodeLines = codeLines
    .map((text, index) => ({ text, index }))
    .filter(({ text }) => !codeSearch.trim() || text.toLowerCase().includes(codeSearch.trim().toLowerCase()));
  const tabMarkers = showTabMarkers && tabCount > 0
    ? visiblePaths.filter((path) => path.closed && path.kind !== "hole").flatMap((path) => {
      const points = toolpathPoints(path);
      const length = pathLength(path);
      const markerCount = Math.min(24, Math.max(0, Math.floor(tabCount)));
      return Array.from({ length: markerCount }, (_, index) => ({
        id: `${path.id}-tab-${index + 1}`,
        point: pointAtDistance(points, ((index + 0.5) * length) / markerCount),
      }));
    })
    : [];
  const field = (label: string, value: number, onChange: (value: number) => void, min = 0.1, step = 1) => (
    <label className="text-[9.5px] text-ink-400">{label}
      <input className="inp mt-1 !py-1 text-[10px]" type="number" min={min} step={step} value={value}
        onChange={(event) => { onChange(event.target.value === "" ? 0 : Number(event.target.value)); setAcknowledged(false); setBatchAcknowledged(false); }} />
    </label>
  );
  const movePart = (index: number, offset: -1 | 1) => {
    setPartOrderBySheet((allOrders) => {
      const current = allOrders[sheet.index] ?? defaultPartOrder;
      const position = current.indexOf(index);
      const target = position + offset;
      if (position < 0 || target < 0 || target >= current.length) return allOrders;
      const next = [...current];
      [next[position], next[target]] = [next[target], next[position]];
      return { ...allOrders, [sheet.index]: next };
    });
    setAcknowledged(false);
    setBatchAcknowledged(false);
    setProgress(0);
    setPlaying(false);
  };
  const restoreNestOrder = () => {
    setPartOrderBySheet((current) => {
      const next = { ...current };
      delete next[sheet.index];
      return next;
    });
    setAcknowledged(false);
    setBatchAcknowledged(false);
    setProgress(0);
    setPlaying(false);
  };
  const setPartStartNode = (partIndex: number, nodeIndex: number) => {
    const placed = placedSheet.placed[partIndex];
    if (!placed) return;
    const updates: Record<string, number> = {
      [`${groupKey}:${partStartPreferenceKey(placed.part)}`]: nodeIndex,
    };
    if (applyStartNodeToSimilar) {
      const similarityKey = partStartSimilarityPreferenceKey(placed.part);
      updates[`${groupKey}:similar:${similarityKey}`] = nodeIndex;
      for (const candidateSheet of allSheets) {
        for (const candidate of candidateSheet.placed) {
          if (partStartSimilarityPreferenceKey(candidate.part) === similarityKey) {
            updates[`${groupKey}:${partStartPreferenceKey(candidate.part)}`] = nodeIndex;
          }
        }
      }
    }
    onRememberStartNodes(updates);
    setAcknowledged(false);
    setBatchAcknowledged(false);
    setProgress(0);
    setPlaying(false);
  };
  const setPartPlacement = (partIndex: number, x: number, y: number) => {
    if (!canMoveCncPart(placedSheet, partIndex, x, y, margin, partClearance, origin, clampAxis)) {
      setPlacementMessage("That position is outside the sheet or overlaps another part. Placement unchanged.");
      return false;
    }
    setLayoutBySheet((current) => ({
      ...current,
      [sheet.index]: { ...(current[sheet.index] ?? {}), [partIndex]: { x, y } },
    }));
    setPlacementMessage("");
    setAcknowledged(false);
    setBatchAcknowledged(false);
    setProgress(0);
    setPlaying(false);
    return true;
  };
  const restoreNestLayout = () => {
    setLayoutBySheet((current) => {
      const next = { ...current };
      delete next[sheet.index];
      return next;
    });
    setPlacementMessage("Restored the original origin-packed nesting positions.");
    setAcknowledged(false);
    setBatchAcknowledged(false);
    setProgress(0);
    setPlaying(false);
  };
  const beginPartDrag = (event: PointerEventType<SVGGElement>, partIndex: number) => {
    const placed = placedSheet.placed[partIndex];
    dragState.current = { index: partIndex, pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, x: placed.x, y: placed.y, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const updatePartDrag = (event: PointerEventType<SVGGElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const svg = event.currentTarget.ownerSVGElement;
    const bounds = svg?.getBoundingClientRect();
    if (!bounds || !scale) return;
    const dx = -(event.clientY - drag.clientY) * (1000 / bounds.height) / (scale * zoom);
    const dy = (event.clientX - drag.clientX) * (1400 / bounds.width) / (scale * displayWidthScale * zoom);
    if (!drag.moved && Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) >= 8) {
      drag.moved = true;
      setFocusBoard(drag.index);
      setPlacementMessage("Drag the selected board. It will only move if sheet bounds and part clearance remain valid.");
    }
    if (!drag.moved) return;
    setPartPlacement(drag.index, drag.x + dx, drag.y - dy);
  };
  const endPartDrag = (event: PointerEventType<SVGGElement>) => {
    const drag = dragState.current;
    if (drag?.pointerId !== event.pointerId) return;
    dragState.current = null;
    if (!drag.moved) {
      const nextFocus = focusBoard === drag.index ? null : drag.index;
      setFocusBoard(nextFocus);
      setPlacementMessage(nextFocus === null
        ? "Showing the whole sheet."
        : `Focused board ${drag.index + 1}; click it again or show the whole sheet to return to the default view.`);
    }
  };
  const saveTabSettings = () => {
    setSettings({
      ...settings,
      cncSimulation: {
        safeZ,
        origin,
        grooveDepth,
        tabCount,
        tabWidth,
        tabThickness,
        playbackSpeed,
        showToolEnvelope,
        showTabMarkers,
        controller: postController,
        emitMetricG21: true,
        workOffset,
        rampEnabled,
        rampLengthMm,
        holdDownMode,
        onionSkinMm,
        useCannedDrill,
        vacuumControl,
        parkMode,
        optimizeRapids,
        viewMode,
        machineHomeX,
        machineHomeY,
        machineParkZ,
      },
    });
    setBatchExportMessage("CNC tab & post-processor settings saved for this browser profile.");
  };
  const exportAllSheets = () => {
    if (nestingRunning) {
      setBatchExportMessage("Batch export is blocked while nesting recalculates.");
      return;
    }
    if (!rpmVerified) {
      setBatchExportMessage("Batch export blocked: verify spindle RPM against the actual machine/controller first.");
      return;
    }
    if (screwToolIssues.length) {
      setBatchExportMessage(`Batch export blocked: ${screwToolIssues.join(" ")}`);
      return;
    }
    const files: { name: string; content: string }[] = [];
    const issues: string[] = [];
    const usedNames = new Set<string>();
    for (const candidate of allSheets) {
      const candidateLayout = layoutBySheet[candidate.index] ?? {};
      const candidateSheet: Sheet = {
        ...candidate,
        placed: candidate.placed.map((placed, index) => candidateLayout[index] ? { ...placed, ...candidateLayout[index] } : placed),
      };
      const candidateStarts = Object.fromEntries(candidateSheet.placed.flatMap((placed, index) => {
        const node = startNodePreferences[`${groupKey}:${partStartPreferenceKey(placed.part)}`] ??
          startNodePreferences[`${groupKey}:similar:${partStartSimilarityPreferenceKey(placed.part)}`];
        return node == null ? [] : [[index, node]];
      }));
      const candidateScrewHoles = screwHolesEnabled && screwHoleToolNumber > 0
        ? cncSheetClampHoleLocations(candidateSheet, margin, ATC_CLAMP_HOLE_DIAMETER, Math.max(5, partClearance), origin, clampAxis).map(([x, y]) => ({
          x, y, diameter: ATC_CLAMP_HOLE_DIAMETER, depth: screwHoleDepth, toolNumber: screwHoleToolNumber,
        }))
        : [];
      const candidateOrder = postController === "syntec-atc"
        ? cncSheetPartOrder(candidateSheet, candidateScrewHoles.map((hole) => [hole.x, hole.y]), margin)
        : partOrderBySheet[candidate.index] ?? cncSheetPartOrder(candidateSheet, candidateScrewHoles.map((hole) => [hole.x, hole.y]), margin);
      const candidateOptions = {
        ...options,
        partOrder: candidateOrder,
        startNodesByPart: candidateStarts,
        screwHoles: candidateScrewHoles,
      };
      const result = generateCncSheetProgram(
        candidateSheet,
        postProfile,
        { ...setup, stockWidth: candidate.sheetW, stockHeight: candidate.sheetH, stockThickness: candidate.thickness, clamps: [] },
        candidateOptions,
        unplacedCount,
      );
      if (result.issues.length) {
        issues.push(`Sheet ${candidate.index + 1}: ${result.issues.join(" ")}`);
        continue;
      }
      const baseName = `${sheet.material}-${sheet.thickness}mm-sheet-${candidate.index + 1}-${postController}`
        .replace(/[^\w.-]+/g, "_");
      let filename = `${baseName}${cncProgramExtension(postController)}`;
      let counter = 2;
      while (usedNames.has(filename)) filename = `${baseName}-${counter++}${cncProgramExtension(postController)}`;
      usedNames.add(filename);
      files.push({ name: filename, content: result.program });
    }
    if (issues.length) {
      setBatchExportMessage(`Export blocked: ${issues.slice(0, 3).join(" · ")}${issues.length > 3 ? ` · and ${issues.length - 3} more issue(s)` : ""}`);
      return;
    }
    if (!files.length) {
      setBatchExportMessage("No toolpaths were found on the sheets in this material group.");
      return;
    }
    try {
      files.forEach(({ name, content }) => downloadBlob(name, new Blob([content], { type: "text/plain;charset=utf-8" })));
      setBatchExportMessage(`Started ${files.length} separate CNC file downloads. If prompted, allow multiple downloads in your browser.`);
    } catch (error) {
      setBatchExportMessage(`Batch export failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  useEffect(() => {
    if (!playing) return;
    if (progress >= 100) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setProgress((value) => Math.min(100, value + 0.5 * playbackSpeed)), 35);
    return () => window.clearTimeout(timer);
  }, [playing, progress, playbackSpeed]);

  useEffect(() => {
    if (!fullSheetOpen || !sheetSvgRef.current || !fullSheetRef.current) return;
    const zoomedSvg = sheetSvgRef.current.cloneNode(true) as SVGSVGElement;
    const { width: viewWidth, height: viewHeight } = zoomedSvg.viewBox.baseVal;
    const fitSheet = () => {
      const scroller = fullSheetRef.current?.parentElement;
      if (!scroller || !viewWidth || !viewHeight) return;
      const availableWidth = Math.max(1, scroller.clientWidth - 16);
      const availableHeight = Math.max(1, scroller.clientHeight - 16);
      const fitWidth = Math.min(availableWidth / viewWidth, availableHeight / viewHeight) * viewWidth;
      zoomedSvg.style.width = `${fitWidth * fullSheetZoom}px`;
    };
    fitSheet();
    zoomedSvg.style.height = "auto";
    zoomedSvg.style.maxWidth = "none";
    fullSheetRef.current.replaceChildren(zoomedSvg);
    window.addEventListener("resize", fitSheet);
    return () => window.removeEventListener("resize", fitSheet);
  }, [fullSheetOpen, fullSheetZoom]);

  useEffect(() => {
    if (!fullSheetOpen) return;
    const sourceOverlay = sheetSvgRef.current?.querySelector("[data-simulation-overlay]");
    const previewOverlay = fullSheetRef.current?.querySelector("[data-simulation-overlay]");
    if (sourceOverlay && previewOverlay) previewOverlay.replaceWith(sourceOverlay.cloneNode(true));
  }, [fullSheetOpen, fullSheetZoom, progress]);

  useEffect(() => {
    if (!fullSheetOpen && !full3DOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFullSheetOpen(false);
        setFull3DOpen(false);
        setPlaying(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [fullSheetOpen, full3DOpen]);

  useEffect(() => {
    setAcknowledged(false);
    setBatchAcknowledged(false);
    setSpindleRpm(profile.spindleSpeed);
    setRpmVerified(false);
  }, [profileSignature]);

  const toggleKind = (kind: Toolpath["kind"]) => {
    if (kind === "profile" && !visibleKinds.profile && toolFilter !== "all") setToolFilter("all");
    setVisibleKinds((current) => ({ ...current, [kind]: !current[kind] }));
  };
  const totalOperations = simulationPaths.length;
  const zoomTransform = `translate(${700 * (1 - zoom)} ${500 * (1 - zoom)}) scale(${zoom})`;

  return (
    <section className="flex flex-1 min-h-0 flex-col overflow-hidden" aria-label="Full sheet CNC simulation">
      {/* Slim sheet sub-bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.08] bg-slate-100/70 dark:bg-[#0d1524] px-3 py-1">
        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-semibold text-ink-100 tabular-nums">{sheet.material.toUpperCase()} · {sheet.thickness}mm · Sheet {sheet.index + 1}</span>
          <span className="text-ink-400">· {profile.name} · {cncProgramFormatLabel(postController)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums">
          <span className="rounded-[3px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] px-1.5 py-0.5 text-ink-200">{sheet.placed.length} boards</span>
          <span className="rounded-[3px] border border-sky-500/30 dark:border-sky-400/25 bg-sky-50 dark:bg-sky-400/[0.08] px-1.5 py-0.5 text-sky-800 dark:text-sky-200">{(sheet.util * 100).toFixed(1)}% used</span>
          <span className={`rounded-[3px] border px-1.5 py-0.5 ${cnc.issues.length ? "border-red-500/35 dark:border-red-400/25 bg-red-50 dark:bg-red-400/[0.08] text-red-700 dark:text-red-200" : "border-teal-500/35 dark:border-teal-400/25 bg-teal-50 dark:bg-teal-400/[0.08] text-teal-800 dark:text-teal-200"}`}>
            {cnc.issues.length ? `Not ready · ${cncIssueGroups.length} blocker${cncIssueGroups.length === 1 ? "" : "s"}` : "Ready to review"}
          </span>
        </div>
      </div>

      {/* Main Docked Split: Left CAM Setup & Operations Rail | Right Simulation Canvas + Playback Deck */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left CAM Inspector & Program Rail */}
        <aside className="lg:w-[375px] xl:w-[405px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-white/[0.08] bg-slate-50/60 dark:bg-[#09101a] overflow-y-auto divide-y divide-slate-200 dark:divide-white/[0.08]">
          {/* Section 1: Machine Setup, Post-Processor & Milling Strategies */}
          <details className="group">
            <summary className="cad-prop-header cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-1.5">
                <ChevronDown size={12} className="text-ink-400 transition-transform group-open:rotate-180" />
                Machine &amp; Safety Setup
              </span>
              <span className="max-w-[210px] truncate text-right font-mono text-[10px] font-normal text-ink-400">
                {`${postController === "syntec-atc" ? "Syntec" : cncProgramFormatLabel(postController)} · T${profile.activeCutToolNumber} · ${spindleRpm > 0 ? `${Math.round(spindleRpm)} RPM` : "RPM unset"} · Z${safeZ}`}
              </span>
            </summary>
            <div className="p-2.5 space-y-2.5 bg-white dark:bg-[#0b121e]">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <label className="col-span-2 sm:col-span-3 text-[9.5px] text-ink-400">Post-processor (metric units)
                  <select className="inp mt-1 !py-1 text-[10px]" value={postController} onChange={(event) => {
                    const next = event.target.value as CncController;
                    setPostController(next);
                    if ((next === "syntec-atc" || next === "artcam-atc") && safeZ <= sheet.thickness) {
                      setSafeZ(Math.max(50, sheet.thickness + 10));
                    } else if (next !== "syntec-atc" && next !== "artcam-atc" && safeZ === 50) {
                      setSafeZ(10);
                    }
                    setAcknowledged(false);
                    setBatchAcknowledged(false);
                  }}>
                    <option value="syntec-atc">Syntec-MM-Arcs-ATC (*.TXT · mm)</option>
                    <option value="artcam-atc">ArtCAM ATC · single tool (*.TXT · mm)</option>
                    <option value="iso-tap">ISO G-code (*.tap · mm)</option>
                    <option value="grbl">GRBL (*.nc · mm)</option>
                    <option value="mach3">Mach3 (*.nc · mm)</option>
                    <option value="linuxcnc">LinuxCNC (*.nc · mm)</option>
                  </select>
                </label>
                {postController === "artcam-atc" && (
                  <label className="col-span-2 sm:col-span-3 text-[9.5px] text-ink-400">ArtCAM single-tool selection
                    <select className="inp mt-1 !py-1 text-[10px]" value={artcamToolNumber} onChange={(event) => {
                      setArtcamToolNumber(Number(event.target.value));
                      setAcknowledged(false);
                      setBatchAcknowledged(false);
                    }}>
                      {toolNumbers.map((tn) => {
                        const tool = profile.tools.find((c) => c.toolNumber === tn);
                        return <option key={tn} value={tn}>T{tn} · {tool?.name ?? "Tool"} (Ø{tool?.diameter ?? 0}mm)</option>;
                      })}
                    </select>
                  </label>
                )}
                {field("Safe Z (mm)", safeZ, setSafeZ, isBottomRefPost ? sheet.thickness + 0.1 : 1, 0.5)}
                <label className="text-[9.5px] text-ink-400">Spindle RPM
                  <input className="inp mt-1 !py-1 text-[10px]" type="number" min="1" step="100" value={spindleRpm}
                    onChange={(event) => {
                      setSpindleRpm(event.target.value === "" ? 0 : Number(event.target.value));
                      setRpmVerified(false);
                      setAcknowledged(false);
                      setBatchAcknowledged(false);
                    }} />
                </label>
                {field("Groove depth (mm)", grooveDepth, setGrooveDepth)}
                <label className="text-[9.5px] text-ink-400">Hold-down mode
                  <select className="inp mt-1 !py-1 text-[10px]" value={holdDownMode} onChange={(event) => {
                    setHoldDownMode(event.target.value as CncHoldDownMode);
                    setAcknowledged(false);
                    setBatchAcknowledged(false);
                  }}>
                    <option value="tabs">Holding Tabs</option>
                    <option value="onion-skin">Onion-Skin</option>
                    <option value="both">Tabs + Onion-Skin</option>
                  </select>
                </label>
                {(holdDownMode === "onion-skin" || holdDownMode === "both") &&
                  field("Onion skin (mm)", onionSkinMm, setOnionSkinMm, 0.1, 0.1)}
                {(holdDownMode === "tabs" || holdDownMode === "both") && (
                  <>
                    {field("Tabs / contour", tabCount, setTabCount, 2)}
                    {field("Tab width (mm)", tabWidth, setTabWidth)}
                    {field("Tab thickness (mm)", tabThickness, setTabThickness)}
                  </>
                )}
                <label className="text-[9.5px] text-ink-400">Work origin
                  <select className="inp mt-1 !py-1 text-[10px]" value={origin} onChange={(event) => { setOrigin(event.target.value as WorkOrigin); setAcknowledged(false); setBatchAcknowledged(false); }}>
                    <option value="bottom-left">Bottom left</option><option value="bottom-right">Bottom right</option>
                    <option value="top-left">Top left</option><option value="top-right">Top right</option>
                  </select>
                </label>
                <label className="text-[9.5px] text-ink-400">Work offset
                  <select className="inp mt-1 !py-1 text-[10px]" value={workOffset} onChange={(event) => { setWorkOffset(event.target.value as CncWorkOffset); setAcknowledged(false); setBatchAcknowledged(false); }}>
                    {(["G54", "G55", "G56", "G57", "G58", "G59"] as const).map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
                <label className="text-[9.5px] text-ink-400">End park
                  <select className="inp mt-1 !py-1 text-[10px]" value={parkMode} disabled={postController === "syntec-atc"} onChange={(event) => { setParkMode(event.target.value as CncParkMode); setAcknowledged(false); setBatchAcknowledged(false); }}>
                    <option value="safe-z">Safe Z</option>
                    <option value="g28">G28 Home Z</option>
                    <option value="g53-z0">G53 Z0</option>
                  </select>
                </label>
                {postController === "syntec-atc" && (
                  <>
                    {field("Home X (mm)", machineHomeX, setMachineHomeX, -100000)}
                    {field("Home Y (mm)", machineHomeY, setMachineHomeY, -100000)}
                    {field("Park Z (mm)", machineParkZ, setMachineParkZ, sheet.thickness + 0.1)}
                  </>
                )}
              </div>
              <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.07] bg-slate-50/80 dark:bg-black/20 p-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-[9.5px] text-ink-200">
                    <input type="checkbox" className="chk !h-3 !w-3" checked={rampEnabled}
                      onChange={(e) => { setRampEnabled(e.target.checked); setAcknowledged(false); setBatchAcknowledged(false); }} />
                    Ramp lead-in &amp; helical bore
                  </label>
                  {rampEnabled && (
                    <label className="flex items-center gap-1 text-[9px] text-ink-400">
                      Len (mm)
                      <input className="inp !w-14 !py-0.5 !px-1 text-[9.5px]" type="number" min={2} max={80} step={2} value={rampLengthMm}
                        onChange={(e) => { setRampLengthMm(Number(e.target.value) || 20); setAcknowledged(false); setBatchAcknowledged(false); }} />
                    </label>
                  )}
                </div>
                <label className="flex items-center gap-1.5 text-[9.5px] text-ink-200">
                  <input type="checkbox" className="chk !h-3 !w-3" checked={useCannedDrill}
                    onChange={(e) => { setUseCannedDrill(e.target.checked); setAcknowledged(false); setBatchAcknowledged(false); }} />
                  Canned drill cycles (G81 / G83 peck)
                </label>
                {postController === "syntec-atc" ? (
                  <p className="text-[9.5px] text-cyan-800 dark:text-cyan-200">Syntec vacuum is manual: this post never emits M8/M9.</p>
                ) : (
                  <label className="flex items-center gap-1.5 text-[9.5px] text-ink-200">
                    <input type="checkbox" className="chk !h-3 !w-3" checked={vacuumControl}
                      onChange={(e) => { setVacuumControl(e.target.checked); setAcknowledged(false); setBatchAcknowledged(false); }} />
                    Vacuum / dust hood output (M8 / M9)
                  </label>
                )}
                <label className="flex items-center gap-1.5 text-[9.5px] text-ink-200">
                  <input type="checkbox" className="chk !h-3 !w-3" checked={optimizeRapids}
                    disabled={postController === "syntec-atc"}
                    onChange={(e) => { setOptimizeRapids(e.target.checked); setAcknowledged(false); setBatchAcknowledged(false); }} />
                  {postController === "syntec-atc" ? "Rapid optimization off to preserve piece-number order" : "Nearest-neighbor rapid travel optimization"}
                </label>
              </div>
              <p className="text-[9px] text-ink-500 leading-snug">
                {isBottomRefPost
                  ? `Bottom-referenced Z (Z0 = spoilboard). Safe Z must exceed sheet thickness (${sheet.thickness}mm).`
                  : `Top-referenced Z (Z0 = stock top, negative into material).`} Strategy: {sheet.strategy}.
              </p>
              {profile.operationToolingId === ATC_OPERATION_TOOLING_RULES_ID && (
                <p className="rounded-[4px] border border-sky-500/30 dark:border-sky-400/20 bg-sky-50 dark:bg-sky-400/[0.05] px-2 py-1.5 text-[9.5px] leading-snug text-sky-900 dark:text-sky-100/90">
                  Built-in machining rules assign T5 (5mm end mill) to grooves and T4 (4mm end mill) to profiles/part features. Ø10mm clamp holes use a separately selected, verified drill—not a fixed ATC slot.
                </p>
              )}
              <label className="flex items-start gap-2 text-[9.5px] leading-snug text-amber-900 dark:text-amber-100/85">
                <input type="checkbox" className="chk mt-0.5 !h-3 !w-3" checked={rpmVerified}
                  disabled={!Number.isFinite(spindleRpm) || spindleRpm <= 0}
                  onChange={(event) => { setRpmVerified(event.target.checked); setAcknowledged(false); setBatchAcknowledged(false); }} />
                I verified this RPM against the actual machine/controller setup.
              </label>
              <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.07] bg-slate-50/80 dark:bg-black/20 p-2 space-y-1.5">
                <label className="flex items-start gap-2 text-[9.5px] leading-snug text-sky-900 dark:text-sky-100/85">
                  <input type="checkbox" className="chk mt-0.5 !h-3 !w-3" checked={screwHolesEnabled} disabled={!clampDrillTools.length}
                    onChange={(event) => { setScrewHolesEnabled(event.target.checked); setAcknowledged(false); setBatchAcknowledged(false); }} />
                  Add Ø{ATC_CLAMP_HOLE_DIAMETER}mm clamp holes outside the parts along the selected sheet edge.
                </label>
                {!clampDrillTools.length ? (
                  <p className="pl-5 text-[9px] text-amber-800 dark:text-amber-200">No enabled Ø10mm drill is configured. Set the correct physical tool diameter/type in Settings → Workshop first.</p>
                ) : screwHolesEnabled ? (
                  <>
                    <label className="ml-5 block text-[9.5px] text-ink-400">Clamp drill
                      <select className="inp mt-1 !py-1 text-[10px]" value={screwHoleToolNumber} onChange={(event) => {
                        setScrewHoleToolNumber(Number(event.target.value));
                        setScrewDrillVerified(false);
                        setAcknowledged(false);
                        setBatchAcknowledged(false);
                      }}>
                        {clampDrillTools.map((tool) => <option key={tool.toolNumber} value={tool.toolNumber}>T{tool.toolNumber} · {tool.name} · Ø{tool.diameter}mm</option>)}
                      </select>
                    </label>
                    <label className="ml-5 block text-[9.5px] text-ink-400">Shallow clamp depth (mm)
                      <input className="inp mt-1 !py-1 text-[10px]" type="number" min="0.1" max={sheet.thickness - 0.1} step="0.5" value={screwHoleDepth}
                        onChange={(event) => {
                          setScrewHoleDepth(event.target.value === "" ? 0 : Number(event.target.value));
                          setScrewDrillVerified(false);
                          setAcknowledged(false);
                          setBatchAcknowledged(false);
                        }} />
                    </label>
                  </>
                ) : null}
                {screwHolesEnabled && (
                  <label className="flex items-start gap-2 text-[9.5px] leading-snug text-amber-900 dark:text-amber-100/85">
                    <input type="checkbox" className="chk mt-0.5 !h-3 !w-3" checked={screwDrillVerified}
                      onChange={(event) => { setScrewDrillVerified(event.target.checked); setAcknowledged(false); setBatchAcknowledged(false); }} />
                    I verified the selected tool is physically Ø10mm and the depth is safe for this setup.
                  </label>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[9px] text-ink-500">Save setup &amp; post defaults</span>
                <Btn size="sm" variant="default" onClick={saveTabSettings}>Save CNC defaults</Btn>
              </div>
            </div>
          </details>

          {/* Section 2: Part Position & Cut Order */}
          <details className="group">
            <summary className="cad-prop-header cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-1.5">
                <ChevronDown size={12} className="text-ink-400 transition-transform group-open:rotate-180" />
                Cut Order &amp; Part Placement
              </span>
              <span className="font-mono text-[10px] font-normal text-ink-400">{postController === "syntec-atc" ? "printed piece number" : "manual order"} · {partOrder.length}</span>
            </summary>
            <div className="p-2.5 space-y-2 bg-white dark:bg-[#0b121e]">
              <div className="grid grid-cols-2 gap-1.5 rounded-[4px] border border-slate-200 dark:border-white/[0.07] bg-slate-50/80 dark:bg-black/15 p-2">
                <label className="col-span-2 text-[9.5px] text-ink-400">Rearrange part · drag on sheet or edit position
                  <select className="inp mt-1 !py-1 text-[10px]" value={focusBoard ?? 0}
                    onChange={(event) => setFocusBoard(Number(event.target.value))} aria-label="Select part to rearrange">
                    {placedSheet.placed.map((placed, index) => <option key={`${placed.part.name}-${index}`} value={index}>#{placed.part.partNumber ?? "—"} · {placed.part.name}</option>)}
                  </select>
                </label>
                {(() => {
                  const selected = placedSheet.placed[focusBoard ?? 0];
                  return (
                    <>
                      <label className="text-[9.5px] text-ink-400">X (mm)
                        <input className="inp mt-1 !py-1 text-[10px]" type="number" step="0.1" value={selected?.x ?? 0}
                          onChange={(event) => setPartPlacement(focusBoard ?? 0, Number(event.target.value), selected?.y ?? 0)} />
                      </label>
                      <label className="text-[9.5px] text-ink-400">Y (mm)
                        <input className="inp mt-1 !py-1 text-[10px]" type="number" step="0.1" value={selected?.y ?? 0}
                          onChange={(event) => setPartPlacement(focusBoard ?? 0, selected?.x ?? 0, Number(event.target.value))} />
                      </label>
                      <div className="col-span-2 flex items-center justify-between pt-1">
                        <Btn size="sm" variant="ghost" onClick={restoreNestLayout}>Restore nesting</Btn>
                        <Btn size="sm" variant="ghost" onClick={restoreNestOrder}>Restore cut order</Btn>
                      </div>
                    </>
                  );
                })()}
              </div>
              {placementMessage && <p className="text-[9.5px] text-sky-700 dark:text-sky-200" role="status">{placementMessage}</p>}
              <label className="flex items-start gap-1.5 px-1 text-[9px] text-ink-400">
                <input type="checkbox" className="chk mt-0.5 !h-3 !w-3" checked={applyStartNodeToSimilar}
                  onChange={(event) => setApplyStartNodeToSimilar(event.target.checked)} />
                Apply a chosen start point to similar parts in this material group
              </label>
              <div className="max-h-52 overflow-auto rounded-[4px] border border-slate-200 dark:border-white/[0.07] divide-y divide-slate-200/70 dark:divide-white/[0.05]">
                {partOrder.map((partIndex, orderIndex) => {
                  const placed = placedSheet.placed[partIndex];
                  const prefix = `part-${partIndex + 1}-`;
                  const boardPaths = paths.filter((path) => path.id.startsWith(prefix));
                  const toolsForBoard = [...new Set(boardPaths.map((path) => path.toolNumber))].sort((a, b) => a - b);
                  const profilePath = boardPaths.find((path) => path.kind === "profile");
                  const nodeCount = profilePath?.points?.length
                    ? cncProfileStartNodePoints(profilePath.points).length
                    : 0;
                  const selectedNode = (startNodesByPart[partIndex] ?? 0) % Math.max(1, nodeCount);
                  return (
                    <div key={`${placed.part.name}-${partIndex}`}
                      className={`grid grid-cols-[24px_minmax(0,1fr)_auto_auto] items-center gap-1.5 px-2 py-1.5 ${focusBoard === partIndex ? "bg-sky-500/[0.1] dark:bg-sky-400/[0.08]" : "hover:bg-slate-50 dark:hover:bg-white/[0.025]"}`}>
                      <span className="font-mono text-[9.5px] font-semibold text-sky-700 dark:text-sky-300 tabular-nums">{String(orderIndex + 1).padStart(2, "0")}</span>
                      <button type="button" onClick={() => setFocusBoard((current) => current === partIndex ? null : partIndex)}
                        aria-pressed={focusBoard === partIndex} className="min-w-0 text-left">
                        <span className="flex items-center gap-1">
                          <span className="block truncate text-[10.5px] font-medium text-ink-100">#{placed.part.partNumber ?? "—"} · {placed.part.name}</span>
                          {orderIndex === partOrder.length - 1 && <span className="shrink-0 rounded-[3px] border border-red-500/35 dark:border-red-400/25 bg-red-50 dark:bg-red-400/[0.06] px-1 text-[7.5px] text-red-700 dark:text-red-200">LAST</span>}
                        </span>
                        <span className="block text-[9px] text-ink-400 tabular-nums">{placed.w}×{placed.h}mm{placed.rotated ? " · rot" : ""} · {boardPaths.length} ops ({toolsForBoard.map((t) => `T${t}`).join(",")})</span>
                        {nodeCount > 0 && (
                          <span className="block text-[8.5px] text-ink-500">
                            {`Start Node ${selectedNode + 1}`}
                          </span>
                        )}
                      </button>
                      {focusBoard === partIndex ? <Eye size={11} className="text-sky-600 dark:text-sky-300" /> : <EyeOff size={11} className="text-ink-500" />}
                      <span className="flex">
                        <Btn size="sm" variant="ghost" className="!px-1 !py-0.5" disabled={postController === "syntec-atc" || orderIndex === 0} title={postController === "syntec-atc" ? "Syntec follows printed piece numbers" : `Cut ${placed.part.name} earlier`} ariaLabel={`Move ${placed.part.name} earlier`} onClick={() => movePart(partIndex, -1)}><ChevronUp size={12} /></Btn>
                        <Btn size="sm" variant="ghost" className="!px-1 !py-0.5" disabled={postController === "syntec-atc" || orderIndex === partOrder.length - 1} title={postController === "syntec-atc" ? "Syntec follows printed piece numbers" : `Cut ${placed.part.name} later`} ariaLabel={`Move ${placed.part.name} later`} onClick={() => movePart(partIndex, 1)}><ChevronDown size={12} /></Btn>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </details>

          {/* Section 3: Operation Navigator */}
          <details className="group">
            <summary className="cad-prop-header cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-1.5">
                <ChevronDown size={12} className="text-ink-400 transition-transform group-open:rotate-180" />
                Operation Navigator
              </span>
              <span className="font-mono text-[10px] font-normal text-ink-400">{visiblePaths.length} ops</span>
            </summary>
            <div className="max-h-56 overflow-auto bg-white dark:bg-[#0b121e] divide-y divide-slate-200/70 dark:divide-white/[0.05]">
              {simulationPaths.map((path, index) => {
                const depth = path.depth ?? (path.kind === "groove" ? grooveDepth : sheet.thickness);
                const passCount = toolpathPassCount(path, sheet, grooveDepth, profile);
                const isActive = index === activeOperationIdx;
                const boardName = path.id.match(/^part-\d+-/)?.[0] ?? "";
                return (
                  <button type="button" key={path.id} onClick={() => operationAt(index)}
                    aria-pressed={isActive}
                    className={`grid w-full grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-1.5 text-left ${isActive ? "bg-sky-500/[0.1] dark:bg-sky-400/[0.1]" : "hover:bg-slate-50 dark:hover:bg-white/[0.025]"}`}>
                    <span className="font-mono text-[9px] text-ink-500 tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-[10px] font-medium text-ink-200">{path.kind.toUpperCase()} · {path.id.replace(boardName, `Board ${Number(boardName.match(/\d+/)?.[0] ?? 0)} · `)}</span>
                      <span className="block text-[8.5px] text-ink-500">Ø{path.toolDiameter}mm · Z-{depth}mm · {passCount ? `${passCount}p` : "unset"}</span>
                    </span>
                    <span className="font-mono text-[9px] text-ink-400 tabular-nums">{pathLength(path).toFixed(0)}mm</span>
                  </button>
                );
              })}
              {!visiblePaths.length && <p className="p-3 text-[10px] text-ink-500">No operations match the current filters.</p>}
            </div>
          </details>

          {/* Section 4: Machine Program & Export */}
          <details open className="group">
            <summary className="cad-prop-header cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-1.5">
                <ChevronDown size={12} className="text-ink-400 transition-transform group-open:rotate-180" />
                CNC G-code &amp; Export
              </span>
              <span className="font-mono text-[10px] font-normal text-ink-400">{cncProgramExtension(postController)} · mm</span>
            </summary>
            <div className="p-2.5 space-y-2 bg-white dark:bg-[#0b121e]">
              {cnc.issues.length > 0 && (
                <div className="rounded-[4px] border border-red-500/35 bg-red-50 dark:bg-red-400/[0.06] p-2 space-y-1" role="alert" aria-label="Sheet G-code export checks">
                  <p className="text-[9.5px] font-semibold text-red-800 dark:text-red-200">
                    Not ready · {cncIssueGroups.length} issue type{cncIssueGroups.length === 1 ? "" : "s"}
                  </p>
                  {cncIssueGroups.map(({ message, affectedParts }) => (
                    <div key={message}>
                      <p className="text-[9.5px] text-red-700 dark:text-red-300">
                        BLOCKED · {message}{affectedParts.length ? ` · affects ${affectedParts.length} part${affectedParts.length === 1 ? "" : "s"}` : ""}
                      </p>
                      {affectedParts.length > 0 && (
                        <details className="ml-3 text-[9px] text-red-700/80 dark:text-red-300/80">
                          <summary className="cursor-pointer">Show affected parts</summary>
                          <p>{affectedParts.join(", ")}</p>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <label className="flex items-start gap-2 text-[9.5px] leading-snug text-amber-900 dark:text-amber-100/85">
                <input type="checkbox" className="chk mt-0.5 !h-3 !w-3" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} />
                I checked the {postController} post, sheet placement, work offset ({workOffset}), tools, safe Z, home/park coordinates, and hold-down/clamp setup; I will backplot and air-run this sheet first.
              </label>
              <label className="flex items-start gap-2 text-[9.5px] leading-snug text-amber-900 dark:text-amber-100/85">
                <input type="checkbox" className="chk mt-0.5 !h-3 !w-3" checked={batchAcknowledged}
                  onChange={(event) => setBatchAcknowledged(event.target.checked)} />
                I checked every sheet layout, vacuum area, and screw-hole location for batch export.
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <Btn size="sm" variant="primary" disabled={!cnc.program || cnc.issues.length > 0 || !acknowledged} title={cnc.issues[0] ?? "Download selected sheet G-code"} onClick={() => {
                  const filename = `${sheet.material}-${sheet.thickness}mm-sheet-${sheet.index + 1}-${postController}`.replace(/[^\w.-]+/g, "_");
                  downloadRaw(`${filename}${cncProgramExtension(postController)}`, cnc.program, "text/plain");
                }}><Download size={11} /> Download sheet</Btn>
                <Btn size="sm" disabled={!rpmVerified || !batchAcknowledged} title="Download validated toolpaths for every sheet in this group"
                  onClick={exportAllSheets}><Download size={11} /> All {allSheets.length} sheets</Btn>
                <Btn size="sm" variant="ghost" disabled={!cnc.program || cnc.issues.length > 0} onClick={() => void copyProgram()}>
                  {copyMessage.startsWith("Program copied") ? <Check size={11} /> : <Clipboard size={11} />} Copy
                </Btn>
                <Btn size="sm" variant="ghost" disabled={!cnc.program} onClick={() => setShowLineNumbers((value) => !value)}>
                  {showLineNumbers ? "Hide #" : "Show #"}
                </Btn>
              </div>
              {batchExportMessage && <p className={`text-[9.5px] ${batchExportMessage.startsWith("Export blocked") ? "text-red-700 dark:text-red-300" : "text-sky-700 dark:text-sky-200"}`} role="status">{batchExportMessage}</p>}
              {copyMessage && <p className={`text-[9.5px] ${copyMessage.startsWith("Copy failed") ? "text-red-700 dark:text-red-300" : "text-teal-700 dark:text-teal-300"}`} role="status">{copyMessage}</p>}
              {spindleRpm !== profile.spindleSpeed && <p className="text-[9px] text-sky-700 dark:text-sky-200">Temporary RPM override active; saved settings are unchanged.</p>}
              {cnc.program && (
                <div className="flex items-center justify-between gap-2 text-[9px] text-ink-400">
                  <span className="tabular-nums">{codeLines.length} lines · {new TextEncoder().encode(cnc.program).length.toLocaleString()} bytes</span>
                  <label className="flex items-center gap-1">
                    <Search size={10} />
                    <input className="inp !w-36 !py-0.5 !px-1.5 text-[9.5px]" type="search" value={codeSearch}
                      onChange={(event) => setCodeSearch(event.target.value)} placeholder="Find in G-code…" aria-label="Find text in G-code" />
                  </label>
                </div>
              )}
              {cnc.program
                ? <pre ref={codePreRef} className="max-h-60 overflow-auto whitespace-pre rounded-[4px] bg-slate-900 dark:bg-black/40 p-2 font-mono text-[9px] leading-relaxed text-emerald-100" aria-label="Sheet G-code preview; click any line to jump simulation">
                  {matchingCodeLines.length ? matchingCodeLines.map(({ text, index }) => {
                    const lineNumber1Based = index + 1;
                    const searchIndex = codeSearch.trim() ? text.toLowerCase().indexOf(codeSearch.trim().toLowerCase()) : -1;
                    const isExactActiveLine = activeLineNumber != null && lineNumber1Based === activeLineNumber;
                    const isActiveOpComment = !isExactActiveLine && activeOperation != null && text.includes(`(${activeOperation.kind}: ${activeOperation.id})`);
                    const isJumpable = simTimeline.lineStartPct.has(lineNumber1Based) || simTimeline.lineStops.some((s) => s.lineNumber >= lineNumber1Based);
                    return (
                      <span
                        key={index}
                        ref={isExactActiveLine ? (el) => { activeLineElRef.current = el; } : undefined}
                        onClick={() => isJumpable && jumpToCodeLine(lineNumber1Based)}
                        title={isJumpable ? `Jump simulation to line ${lineNumber1Based}` : undefined}
                        className={`block rounded-[2px] px-0.5 ${isJumpable ? "cursor-pointer hover:bg-white/[0.08]" : ""} ${
                          isExactActiveLine
                            ? "bg-amber-400/30 text-amber-100 font-semibold ring-1 ring-amber-400/60"
                            : isActiveOpComment
                              ? "bg-sky-400/20 text-sky-100"
                              : ""
                        }`}
                      >
                        {showLineNumbers && <span className="mr-3 inline-block w-8 select-none text-right text-slate-400">{lineNumber1Based}</span>}
                        {searchIndex >= 0
                          ? <>{text.slice(0, searchIndex)}<mark className="bg-amber-300/30 text-amber-100">{text.slice(searchIndex, searchIndex + codeSearch.trim().length)}</mark>{text.slice(searchIndex + codeSearch.trim().length)}</>
                          : text}
                      </span>
                    );
                  }) : <span className="text-amber-200">No G-code lines match “{codeSearch}”.</span>}
                </pre>
                : <p className="text-[9.5px] text-ink-400">Complete sheet program appears when CNC setup and tool checks pass.</p>}
            </div>
          </details>
        </aside>

        {/* Right Center CAM Simulation Viewport & Playback Deck */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {!cnc.program && (
            <div className="shrink-0 border-b border-amber-500/30 bg-amber-50 px-3 py-1.5 text-[10px] text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/[0.06] dark:text-amber-100" role="status">
              <strong>Geometry preview only.</strong> The 2D/3D path is not a G-code backplot; export stays blocked until setup checks pass.
            </div>
          )}
          {cnc.program && !rpmVerified && (
            <div className="shrink-0 border-b border-amber-500/30 bg-amber-50 px-3 py-1.5 text-[10px] text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/[0.06] dark:text-amber-100" role="status">
              G-code backplot is available for review. Export and copy stay locked until you verify the spindle RPM against the machine.
            </div>
          )}
          {/* Viewport Filter, View Mode & Sheet Pagination Toolbar */}
          <div className="cad-toolbar shrink-0 justify-between">
            <div className="flex flex-wrap items-center gap-1">
              <div className="inline-flex rounded-[4px] border border-slate-300 dark:border-white/[0.12] bg-slate-100 dark:bg-black/30 p-0.5 mr-1" role="group" aria-label="Simulation viewport mode">
                <button
                  type="button"
                  onClick={() => setViewMode("2d")}
                  aria-pressed={viewMode === "2d"}
                  className={`flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${viewMode === "2d" ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950" : "text-ink-300 hover:text-ink-100"}`}
                >
                  <Layers size={11} /> 2D Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("3d")}
                  aria-pressed={viewMode === "3d"}
                  className={`flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${viewMode === "3d" ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950" : "text-ink-300 hover:text-ink-100"}`}
                >
                  <Box size={11} /> 3D Cut Preview
                </button>
              </div>
              {Object.entries(PATH_COLORS).map(([kind, color]) => (
                <button type="button" key={kind} aria-pressed={visibleKinds[kind as Toolpath["kind"]]}
                  onClick={() => toggleKind(kind as Toolpath["kind"])}
                  className={`cad-toolbtn !text-[10.5px] capitalize ${visibleKinds[kind as Toolpath["kind"]] ? "active" : ""}`}>
                  <i className="inline-block w-2.5 border-t-2" style={{ borderColor: color }} />{kind === "profile" ? "Profile" : kind}
                </button>
              ))}
              <button type="button" aria-pressed={focusBoard !== null}
                onClick={() => setFocusBoard(null)}
                className={`cad-toolbtn !text-[10.5px] ${focusBoard !== null ? "active" : ""}`}>
                {focusBoard === null ? "Whole sheet" : "Show whole sheet"}
              </button>
              <button type="button" onClick={() => setVisibleKinds({ profile: true, cutout: true, hole: true, groove: true })}
                className="cad-toolbtn !text-[10.5px]">All paths</button>
              {viewMode === "2d" && (
                <>
                  <button type="button" aria-pressed={showToolEnvelope} onClick={() => setShowToolEnvelope((value) => !value)}
                    className={`cad-toolbtn !text-[10.5px] ${showToolEnvelope ? "active" : ""}`}>
                    {showToolEnvelope ? "Envelope ON" : "Centerline"}
                  </button>
                  <button type="button" aria-pressed={showTabMarkers} onClick={() => setShowTabMarkers((value) => !value)}
                    className={`cad-toolbtn !text-[10.5px] ${showTabMarkers ? "active" : ""}`}>
                    {showTabMarkers ? `Tabs (${Math.min(24, Math.max(0, Math.floor(tabCount)))})` : "Tabs OFF"}
                  </button>
                </>
              )}
              <label className="flex items-center gap-1 pl-1 text-[10.5px] text-ink-300">
                Tool
                <select className="inp !w-auto !py-0.5 !px-1.5 text-[10.5px]" value={toolFilter}
                  onChange={(event) => setToolFilter(event.target.value === "all" ? "all" : Number(event.target.value))}
                  aria-label="Filter by CNC tool">
                  <option value="all">All</option>
                  {toolNumbers.map((tool) => <option key={tool} value={tool}>T{tool}</option>)}
                </select>
              </label>
            </div>
            <div className="flex items-center gap-1">
              <Btn size="sm" variant="ghost" title="Previous sheet" disabled={activeSheetIndex <= 0} onClick={() => onSheetIndexChange(Math.max(0, activeSheetIndex - 1))}><ChevronLeft size={13} /></Btn>
              <div className="min-w-[78px] text-center font-mono text-[10.5px] text-ink-200 tabular-nums">
                Sheet {activeSheetIndex + 1}/{allSheets.length}
              </div>
              <Btn size="sm" variant="ghost" title="Next sheet" disabled={activeSheetIndex >= allSheets.length - 1} onClick={() => onSheetIndexChange(Math.min(allSheets.length - 1, activeSheetIndex + 1))}><ChevronRight size={13} /></Btn>
              {viewMode === "2d" && (
                <>
                  <div className="h-4 w-px bg-slate-200 dark:bg-white/[0.1] mx-0.5" />
                  <Btn size="sm" variant="ghost" title="Zoom out" ariaLabel="Zoom out" disabled={zoom <= 0.4} onClick={() => setZoom((value) => Math.max(0.4, Number((value - 0.15).toFixed(2))))}><Minus size={12} /></Btn>
                  <span className="min-w-[34px] text-center font-mono text-[10px] text-ink-300 tabular-nums">{Math.round(zoom * 100)}%</span>
                  <Btn size="sm" variant="ghost" title="Zoom in" ariaLabel="Zoom in" disabled={zoom >= 4} onClick={() => setZoom((value) => Math.min(4, Number((value + 0.15).toFixed(2))))}><ZoomIn size={12} /></Btn>
                  <input
                    type="range"
                    min={40}
                    max={400}
                    step={5}
                    value={Math.round(zoom * 100)}
                    onChange={(event) => setZoom(Number(event.target.value) / 100)}
                    className="h-1 w-14 cursor-pointer accent-sky-600 dark:accent-sky-400"
                    aria-label="CNC simulation zoom"
                    title="Adjust simulation zoom"
                  />
                  <Btn size="sm" variant="ghost" title="Fit sheet" ariaLabel="Fit sheet" onClick={() => setZoom(1)}><Maximize2 size={12} /></Btn>
                  <Btn size="sm" variant="default" title="Magnify full sheet" onClick={() => { setPlaying(false); setFullSheetZoom(1); setFullSheetOpen(true); }}><Eye size={12} /> Full sheet</Btn>
                </>
              )}
              {viewMode === "3d" && (
                <Btn size="sm" variant="default" title="Open full-screen 3D preview" ariaLabel="Open full-screen 3D preview"
                  onClick={() => { setPlaying(false); setFull3DOpen(true); }}>
                  <Maximize2 size={12} /> Full screen
                </Btn>
              )}
            </div>
          </div>

          {/* Viewport Content: 2D SVG Canvas or 3D Material Cut Preview */}
          <div className="flex-1 min-h-0 overflow-auto blueprint-grid p-2 flex flex-col items-center justify-center">
            {viewMode === "3d" ? (
              full3DOpen ? (
                <div className="flex min-h-[300px] w-full flex-1 items-center justify-center rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-100/70 dark:bg-[#060a10]/70 text-xs text-ink-400">
                  3D preview is open in full-screen mode.
                </div>
              ) : (
                <CncCut3DCanvas
                  sheet={placedSheet}
                  margin={margin}
                  moves={threeDMoves}
                  progress={progress}
                  playing={playing}
                  theme={isDark ? "dark" : "light"}
                  screwHoles={screwHoles}
                  activeToolDiameter={cutTool?.diameter ?? 6}
                  originCorner={origin}
                />
              )
            ) : (
            <svg
              ref={sheetSvgRef}
              viewBox="0 0 1400 1000"
              className="mx-auto block h-full max-h-full w-auto max-w-full rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#060a10] shadow-sm"
              role="img"
              aria-label={`Portrait toolpath simulation for sheet ${sheet.index + 1}, visually widened 2.5 times; X increases upward, Y increases rightward`}
            >
              <defs><marker id="start-arrow" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" fill={PATH_COLORS.profile} /></marker></defs>
              <g transform={zoomTransform}>
              <rect x={sheetX} y={sheetY} width={sheet.sheetH * scale * displayWidthScale} height={sheet.sheetW * scale} fill={isDark ? "#162233" : "#e2e8f0"} stroke={isDark ? "#94a3b8" : "#475569"} strokeWidth="1.5" />
              <text x={sheetX + 6} y={sheetY - 6} fill={isDark ? "#94a3b8" : "#475569"} fontSize="8">{sheet.sheetH} × {sheet.sheetW} mm · portrait view (2.5× display scale)</text>
              {placedSheet.placed.map((placed, index) => {
                const outline = outlineForSheet(placed, margin);
                const polygon = outline.map(([x, y]) => `${sx(y)},${sy(x)}`).join(" ");
                const isFocused = focusBoard === null || focusBoard === index;
                const cutSequence = cutSequenceByPart.get(index) ?? index + 1;
                const centerX = sx(placed.y + margin + placed.h / 2);
                const centerY = sy(placed.x + margin + placed.w / 2);
                const badgeWidth = Math.max(19, String(cutSequence).length * 7 + 7);
                const visualBoardWidth = placed.h * scale * displayWidthScale;
                const visualBoardHeight = placed.w * scale;
                return (
                  <g key={`${placed.part.name}-${index}`} role="button" tabIndex={0} aria-label={`Toggle focus for board ${index + 1}: ${placed.part.name}`}
                    onPointerDown={(event) => beginPartDrag(event, index)}
                    onPointerMove={updatePartDrag}
                    onPointerUp={endPartDrag}
                    onPointerCancel={endPartDrag}
                    onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setFocusBoard((current) => current === index ? null : index); } }}
                    style={{ cursor: "grab", touchAction: "none" }}>
                    <polygon points={polygon} fill={focusBoard === index ? (isDark ? "#334155" : "#cbd5e1") : (isDark ? "#17212e" : "#ffffff")} fillOpacity={focusBoard === index ? (isDark ? 0.46 : 0.72) : (isDark ? 0.28 : 0.85)}
                      stroke={isDark ? "#f8fafc" : "#0f172a"} strokeWidth={focusBoard === index ? "2.2" : "1.7"} opacity={isFocused ? 1 : 0.35} />
                    <title>{`Cut ${cutSequence} · ${placed.part.name} · ${placed.w} × ${placed.h}mm`}</title>
                    <g pointerEvents="none" opacity={isFocused ? 1 : 0.35}>
                      <rect x={centerX - badgeWidth / 2} y={centerY - 17} width={badgeWidth} height="16" rx="3" fill={isDark ? "#111827" : "#fef3c7"} stroke={isDark ? "#fbbf24" : "#b45309"} strokeWidth="1" />
                      <text x={centerX} y={centerY - 6} fill={isDark ? "#fcd34d" : "#92400e"} fontSize="9" fontWeight="700" textAnchor="middle">
                        {String(cutSequence).padStart(2, "0")}
                      </text>
                    </g>
                    {visualBoardWidth >= 70 && visualBoardHeight >= 24 && (
                      <text x={centerX} y={centerY + 10} fill={isFocused ? (isDark ? "#f8fafc" : "#0f172a") : (isDark ? "#8390a3" : "#64748b")} fontSize="9" fontWeight="600" textAnchor="middle" pointerEvents="none">
                        {placed.part.name.slice(0, Math.max(4, Math.floor(visualBoardWidth / 6)))}
                      </text>
                    )}
                  </g>
                );
              })}
              {visiblePaths.map((path) => {
                const isSheetClampHole = path.id.startsWith("sheet-screw-hole-");
                const color = isSheetClampHole ? "#ef4444" : PATH_COLORS[path.kind];
                const ownerIndex = Number(path.id.match(/^part-(\d+)-/)?.[1] ?? 0) - 1;
                const dimmed = !isSheetClampHole && focusBoard !== null && focusBoard !== ownerIndex;
                const pathTransform = `matrix(${scale * displayWidthScale} 0 0 ${-scale} ${sheetX} ${sheetY + sheet.sheetW * scale})`;
                if (path.center && path.radius === 0) {
                  return (
                    <g key={path.id} transform={pathTransform} opacity={dimmed ? 0.12 : 0.95}>
                      {showToolEnvelope && <circle cx={path.center[1]} cy={path.center[0]} r={path.toolDiameter / 2 + 0.8}
                        fill={CUT_SWEEP_COLOR} fillOpacity="0.22" stroke="#86efac" strokeWidth="0.35" />}
                      <circle cx={path.center[1]} cy={path.center[0]} r={showToolEnvelope ? path.toolDiameter / 2 : 1.2 / scale}
                        fill={color} fillOpacity="0.92" stroke={color} strokeWidth={showToolEnvelope ? 0.45 : 1.2}>
                        <title>{`${isSheetClampHole ? `T${path.toolNumber} Ø${path.toolDiameter}mm sheet clamp hole` : `T${path.toolNumber} ${path.kind}`} · ${path.id} · X${path.center[0].toFixed(2)} Y${path.center[1].toFixed(2)} mm`}</title>
                      </circle>
                    </g>
                  );
                }
                if (path.center && path.radius != null && path.radius > 0) {
                  return (
                    <g key={path.id} transform={pathTransform} opacity={dimmed ? 0.12 : 0.9}>
                      {showToolEnvelope && <circle cx={path.center[1]} cy={path.center[0]} r={path.radius + path.toolDiameter / 2}
                        fill="none" stroke={CUT_SWEEP_COLOR} strokeOpacity="0.3" strokeWidth={path.toolDiameter} />}
                      <circle cx={path.center[1]} cy={path.center[0]} r={path.radius}
                        fill="none" stroke={color} strokeWidth={showToolEnvelope ? "0.7" : 1.2 / scale}>
                        <title>T{path.toolNumber} {path.kind} · {path.id}</title>
                      </circle>
                    </g>
                  );
                }
                const points = toolpathPoints(path);
                if (showToolEnvelope && points.length > 1) {
                  return (
                    <g key={path.id} transform={pathTransform}
                      opacity={dimmed ? 0.12 : 0.9}>
                      <polyline points={points.map(([x, y]) => `${y},${x}`).join(" ")}
                        fill="none" stroke={CUT_SWEEP_COLOR} strokeOpacity="0.2" strokeWidth={path.toolDiameter} strokeLinejoin="round" strokeLinecap="round" />
                      <polyline points={points.map(([x, y]) => `${y},${x}`).join(" ")}
                        fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
                        <title>T{path.toolNumber} {path.kind} · {path.id}</title>
                      </polyline>
                    </g>
                  );
                }
                return <polyline key={path.id} points={points.map(([x, y]) => `${sx(y)},${sy(x)}`).join(" ")}
                  fill="none" stroke={color} strokeWidth="1.5" opacity={dimmed ? 0.12 : 0.9} strokeLinejoin="round" strokeLinecap="round"><title>T{path.toolNumber} {path.kind} · {path.id}</title></polyline>;
              })}
              {paths.filter((path) => visibleKinds.profile && path.kind === "profile" && path.points?.length && (toolFilter === "all" || path.toolNumber === toolFilter)).map((path) => {
                const ownerIndex = Number(path.id.match(/^part-(\d+)-/)?.[1] ?? 0) - 1;
                const requestedNode = startNodesByPart[ownerIndex] ?? 0;
                const points = path.closed
                  ? cncProfileStartNodePoints(cncRestoreProfileStartNodePoints(path.points!, requestedNode))
                  : path.points!;
                const selectedNode = ((Math.trunc(requestedNode) % points.length) + points.length) % points.length;
                const start = points[selectedNode];
                const next = points[(selectedNode + 1) % points.length] ?? start;
                const showNodes = focusBoard === ownerIndex;
                const showStart = focusBoard === null || focusBoard === ownerIndex;
                return (
                  <g key={`start-${path.id}`}>
                    {showStart && <>
                      <line x1={sx(start[1])} y1={sy(start[0])} x2={sx(start[1] + (next[1] - start[1]) * 0.35)} y2={sy(start[0] + (next[0] - start[0]) * 0.35)}
                        stroke={PATH_COLORS.profile} strokeWidth="2" markerEnd="url(#start-arrow)" pointerEvents="none" />
                      <circle cx={sx(start[1])} cy={sy(start[0])} r="5" fill={PATH_COLORS.profile} stroke={isDark ? "#fff7ed" : "#0f172a"} strokeWidth="1.5" pointerEvents="none">
                        <title>{`Board ${ownerIndex + 1} first cut point · Node ${selectedNode + 1} · X${start[0].toFixed(2)} Y${start[1].toFixed(2)} mm`}</title>
                      </circle>
                      <text x={sx(start[1]) + 6} y={sy(start[0]) - 5} fill={isDark ? "#86efac" : "#15803d"} fontSize="7" pointerEvents="none">START</text>
                    </>}
                    {showNodes && points.map((point, nodeIndex) => {
                      return (
                        <circle key={`node-${nodeIndex}`} cx={sx(point[1])} cy={sy(point[0])}
                          r={nodeIndex === selectedNode ? 4.5 : 3.2}
                          fill={nodeIndex === selectedNode ? PATH_COLORS.profile : (isDark ? "#0f172a" : "#ffffff")}
                          stroke={nodeIndex === selectedNode ? (isDark ? "#fff7ed" : "#0f172a") : (isDark ? "#fbbf24" : "#b45309")} strokeWidth="1.3"
                          className="cursor-pointer"
                          role="button" tabIndex={0}
                          aria-label={`Set board ${ownerIndex + 1} start node ${nodeIndex + 1}`}
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => { event.stopPropagation(); setPartStartNode(ownerIndex, nodeIndex); }}
                          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); setPartStartNode(ownerIndex, nodeIndex); } }}>
                          <title>{`Node ${nodeIndex + 1} · X${point[0].toFixed(2)} Y${point[1].toFixed(2)} mm · click to use as start`}</title>
                        </circle>
                      );
                    })}
                  </g>
                );
              })}
              {tabMarkers.map(({ id, point }) => (
                <circle key={id} cx={sx(point[1])} cy={sy(point[0])} r="3" fill={isDark ? "#060a10" : "#ffffff"} stroke={isDark ? "#22d3ee" : "#0284c7"} strokeWidth="1.5">
                  <title>Holding tab {id.slice(id.lastIndexOf("-tab-") + 5)} · preview location only</title>
                </circle>
              ))}
              <g data-simulation-overlay>
                {useSimBackplot ? (
                  <>
                    {simMoves.slice(0, activeSimState!.moveIndex).map((m, index) => {
                      if (Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]) < 1e-4) return null;
                      const isRapidLike = m.kind === "rapid" || m.kind === "retract";
                      const stroke = isRapidLike
                        ? RAPID_COLOR
                        : m.kind === "ramp"
                          ? "#38bdf8"
                          : m.operationKind === "system"
                            ? RAPID_COLOR
                            : PATH_COLORS[m.operationKind];
                      return (
                        <line key={`sim-done-${index}`}
                          x1={sx(m.from[1])} y1={sy(m.from[0])}
                          x2={sx(m.to[1])} y2={sy(m.to[0])}
                          stroke={stroke}
                          strokeWidth={isRapidLike ? 1.6 : 2.5}
                          strokeDasharray={isRapidLike ? "4 4" : undefined}
                          strokeLinecap="round"
                          opacity={isRapidLike ? 0.78 : 0.95}
                        />
                      );
                    })}
                    {(() => {
                      const m = activeSimState!.activeMove;
                      const [tx, ty] = activeSimState!.pos3d;
                      if (Math.hypot(tx - m.from[0], ty - m.from[1]) < 1e-4) return null;
                      const isRapidLike = m.kind === "rapid" || m.kind === "retract";
                      const stroke = isRapidLike
                        ? RAPID_COLOR
                        : m.kind === "ramp"
                          ? "#38bdf8"
                          : m.operationKind === "system"
                            ? RAPID_COLOR
                            : PATH_COLORS[m.operationKind];
                      return (
                        <line
                          x1={sx(m.from[1])} y1={sy(m.from[0])}
                          x2={sx(ty)} y2={sy(tx)}
                          stroke={stroke}
                          strokeWidth={isRapidLike ? 2 : 3.2}
                          strokeDasharray={isRapidLike ? "4 4" : undefined}
                          strokeLinecap="round"
                        />
                      );
                    })()}
                  </>
                ) : (
                  <>
                    {backplot.completed.map((move, index) => move.points.length > 1 && (
                      <polyline key={`done-${index}`} points={move.points.map(([x, y]) => `${sx(y)},${sy(x)}`).join(" ")}
                        fill="none"
                        stroke={move.kind === "rapid" ? RAPID_COLOR : PATH_COLORS[simulationPaths[move.operationIndex]?.kind ?? "profile"]}
                        strokeWidth={move.kind === "cut" ? 2.5 : 1.8}
                        strokeDasharray={move.kind === "rapid" ? "4 4" : undefined}
                        strokeLinejoin="round" strokeLinecap="round" opacity={move.kind === "cut" ? 0.95 : 0.8} />
                    ))}
                    {backplot.activeMove && backplot.activePoints.length > 1 && (
                      <polyline points={backplot.activePoints.map(([x, y]) => `${sx(y)},${sy(x)}`).join(" ")}
                        fill="none"
                        stroke={backplot.activeMove.kind === "rapid" ? RAPID_COLOR : PATH_COLORS[simulationPaths[backplot.activeMove.operationIndex]?.kind ?? "profile"]}
                        strokeWidth={backplot.activeMove.kind === "cut" ? 3.2 : 2}
                        strokeDasharray={backplot.activeMove.kind === "rapid" ? "4 4" : undefined}
                        strokeLinejoin="round" strokeLinecap="round" />
                    )}
                  </>
                )}
                {toolPosition && <circle cx={sx(toolPosition[1])} cy={sy(toolPosition[0])} r={Math.max(3, (activeTool?.diameter ?? 4) * scale / 2)} fill="#fbbf24" stroke="#111827" strokeWidth="1.5" />}
              </g>
              <path d={`M ${originX} ${originY} l 0 ${origin.includes("right") ? 14 : -14} M ${originX} ${originY} l ${origin.includes("top") ? -14 : 14} 0`}
                stroke="#ef4444" strokeWidth="3" strokeLinecap="square" />
              <circle cx={originX} cy={originY} r="2" fill="#ef4444" />
              <text x={originX + (origin.includes("top") ? -18 : 18)} y={originY + (origin.includes("right") ? 11 : -8)}
                fill={isDark ? "#f87171" : "#b91c1c"} fontSize="7" fontWeight="700" textAnchor={origin.includes("top") ? "end" : "start"}>MACHINE ZERO</text>
              <text x={originX + (origin.includes("top") ? -18 : 18)} y={originY + (origin.includes("right") ? 20 : -17)}
                fill={isDark ? "#fca5a5" : "#dc2626"} fontSize="7" textAnchor={origin.includes("top") ? "end" : "start"}>X0 Y0</text>
              </g>
            </svg>
            )}
          </div>

          {/* Bottom Docked Playback & Telemetry Deck */}
          <div className="shrink-0 border-t border-slate-200 dark:border-white/[0.08] bg-slate-50/95 dark:bg-[#0f1826] px-2.5 py-2 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Btn size="sm" variant="primary" onClick={() => { if (progress >= 100) setProgress(0); setPlaying((value) => !value); }}>
                {playing ? <Pause size={11} /> : <Play size={11} />} {playing ? "Pause" : "Simulate"}
              </Btn>
              <Btn size="sm" variant="ghost" onClick={() => { setPlaying(false); setProgress(0); }}>Reset</Btn>
              <Btn size="sm" variant="ghost" title="Previous simulation line" ariaLabel="Previous simulation line"
                disabled={useSimBackplot ? activeLineNumber == null || activeLineNumber <= (simTimeline.lineStops[0]?.lineNumber ?? 0) : backplot.completedLineCount <= 0}
                onClick={() => stepLine(-1)}><SkipBack size={11} /> Prev line</Btn>
              <Btn size="sm" variant="ghost" title="Next simulation line" ariaLabel="Next simulation line"
                disabled={useSimBackplot ? progress >= 100 : backplot.completedLineCount >= backplot.lineProgress.length}
                onClick={() => stepLine(1)}><SkipForward size={11} /> Next line</Btn>
              <span className="rounded-[3px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-black/20 px-1.5 py-0.5 font-mono text-[10px] text-ink-300 tabular-nums" aria-live="polite">
                {useSimBackplot
                  ? `G-code L${activeLineNumber ?? "—"} · ${activeSimState.moveIndex + 1}/${simMoves.length}`
                  : `Geometry move ${backplot.completedLineCount}/${backplot.lineProgress.length}`}
              </span>
              <Btn size="sm" variant="ghost" title="Previous operation" disabled={activeOperationIdx <= 0} onClick={() => operationAt(Math.max(0, activeOperationIdx - 1))}><SkipBack size={11} /> Prev op</Btn>
              <Btn size="sm" variant="ghost" title="Next operation" disabled={activeOperationIdx >= totalOperations - 1} onClick={() => operationAt(Math.min(totalOperations - 1, activeOperationIdx + 1))}><SkipForward size={11} /> Next op</Btn>
              <label className="flex items-center gap-1 text-[10px] text-ink-400">
                Speed
                <select className="inp !w-auto !py-0.5 !px-1.5 text-[10px]" value={playbackSpeed} onChange={(event) => setPlaybackSpeed(Number(event.target.value))} aria-label="Simulation speed">
                  <option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option>
                </select>
              </label>
              <label className="flex min-w-[140px] flex-1 items-center gap-2 text-[10px] font-mono text-ink-300 tabular-nums">
                <input className="w-full accent-sky-600 dark:accent-sky-400" type="range" min="0" max="100" step="0.1" value={progress}
                  onChange={(event) => { setPlaying(false); setProgress(Number(event.target.value)); }} aria-label="Full sheet toolpath progress" />
                {Math.round(progress)}%
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-[9.5px] tabular-nums">
              <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-black/20 px-2 py-1 text-ink-400 truncate">
                Op: <b className="text-ink-100">{activeOperation ? `${activeOperationIdx + 1}/${totalOperations} ${activeOperation.kind}` : "None"}</b>
                {(useSimBackplot ? activeSimState?.activeMove : backplot.activeMove) && (
                  <span className="ml-1 text-ink-500">
                    {activePassCount > 0 ? `p${activePassNumber}/${activePassCount}` : "passes unset"}
                  </span>
                )}
              </div>
              <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-black/20 px-2 py-1 text-ink-400 truncate">
                Tool: <b className="text-sky-700 dark:text-sky-300">{activeOperation ? `T${activeOperation.toolNumber} Ø${activeOperation.toolDiameter}` : `T${toolNumbers.join(",")}`}</b>
                {useSimBackplot && activeSimState?.activeMove.feedRate ? <span className="ml-1 text-ink-500">F{Math.round(activeSimState.activeMove.feedRate)}</span> : null}
              </div>
              <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-black/20 px-2 py-1 text-ink-400 truncate">
                {toolPosition
                  ? `X${toolPosition[0].toFixed(1)} Y${toolPosition[1].toFixed(1)}${activeToolZ != null ? ` Z${activeToolZ.toFixed(1)}` : ""}`
                  : "Pos —"} · {useSimBackplot ? activeSimState?.activeMove.kind : (backplot.activeMove?.kind === "rapid" ? "rapid" : "cut")}
              </div>
              <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-black/20 px-2 py-1 text-ink-400 truncate">
                Est: <b className="text-ink-100">{estimatedCutSeconds == null ? estimateUnavailableReason : `${Math.floor(estimatedCutSeconds / 60)}m${Math.round(estimatedCutSeconds % 60)}s`}</b> · {(totalCutLength / 1000).toFixed(1)}m ({totalPasses > 0 ? `${totalPasses}p` : "passes unset"})
              </div>
            </div>
          </div>
        </div>
      </div>

      {fullSheetOpen && createPortal(
        <div className="fixed inset-0 z-[120] flex flex-col bg-slate-900/80 dark:bg-[#070b12]/95 p-3 sm:p-5"
          role="dialog" aria-modal="true" aria-label={`Magnified CNC sheet ${sheet.index + 1}`}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0a0f18] p-2.5">
            <div className="text-sm font-semibold text-ink-100 tabular-nums">
              {sheet.material.toUpperCase()} · {sheet.thickness}mm · Sheet {sheet.index + 1} · {sheet.sheetW} × {sheet.sheetH} mm
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => {
                if (progress >= 100) {
                  setProgress(0);
                  setPlaying(true);
                } else {
                  setPlaying((value) => !value);
                }
              }} className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 hover:text-ink-100"
                aria-label={playing ? "Pause full-screen simulation" : "Play full-screen simulation"}>
                {playing ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button type="button" onClick={() => { setPlaying(false); setProgress(0); }}
                className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 hover:text-ink-100" aria-label="Reset full-screen simulation">
                <RotateCcw size={15} />
              </button>
              <button type="button" onClick={() => stepLine(-1)} disabled={backplot.completedLineCount <= 0}
                className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 disabled:opacity-40" aria-label="Previous simulation line">
                <SkipBack size={15} />
              </button>
              <button type="button" onClick={() => stepLine(1)} disabled={backplot.completedLineCount >= backplot.lineProgress.length}
                className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 disabled:opacity-40" aria-label="Next simulation line">
                <SkipForward size={15} />
              </button>
              <span className="whitespace-nowrap text-xs font-mono text-ink-300 tabular-nums" aria-live="polite">
                {cnc.program ? `Line ${backplot.completedLineCount}/${backplot.lineProgress.length}` : `Geometry move ${backplot.completedLineCount}/${backplot.lineProgress.length}`}
              </span>
              <button type="button" onClick={() => setFullSheetZoom((value) => Math.max(1, value - 0.25))} disabled={fullSheetZoom <= 1}
                className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 disabled:opacity-40" aria-label="Zoom out full sheet"><Minus size={15} /></button>
              <span className="min-w-12 text-center font-mono text-xs text-ink-300 tabular-nums">{Math.round(fullSheetZoom * 100)}%</span>
              <button type="button" onClick={() => setFullSheetZoom((value) => Math.min(4, value + 0.25))} disabled={fullSheetZoom >= 4}
                className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 hover:text-ink-100" aria-label="Zoom in full sheet"><ZoomIn size={15} /></button>
              <button type="button" onClick={() => setFullSheetZoom(1)} className="rounded-[4px] border border-slate-300 dark:border-white/15 px-2 py-1.5 text-xs text-ink-300">Fit</button>
              <button type="button" onClick={() => setFullSheetOpen(false)} className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 hover:text-ink-100" aria-label="Close magnified CNC sheet">
                <X size={15} />
              </button>
            </div>
          </div>
          <label className="mb-2 flex items-center gap-2 rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0a0f18] px-3 py-1.5 text-[11px] text-ink-300 font-mono tabular-nums">
            Progress
            <input className="min-w-0 flex-1 accent-sky-600 dark:accent-sky-400" type="range" min="0" max="100" step="0.1" value={progress}
              onChange={(event) => { setPlaying(false); setProgress(Number(event.target.value)); }}
              aria-label="Full-screen CNC simulation progress" />
            {Math.round(progress)}%
          </label>
          <div className="min-h-0 flex-1 overflow-auto rounded-[5px] border border-slate-200 dark:border-white/10 blueprint-grid p-2">
            <div ref={fullSheetRef} className="min-h-full min-w-full" />
          </div>
        </div>,
        document.body,
      )}
      {full3DOpen && createPortal(
        <div className="fixed inset-0 z-[130] flex flex-col bg-slate-900/90 dark:bg-[#070b12]/[0.98] p-2 sm:p-4"
          role="dialog" aria-modal="true" aria-label={`Full-screen 3D CNC simulation for sheet ${sheet.index + 1}`}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0a0f18] p-2">
            <div className="min-w-0 text-xs sm:text-sm font-semibold text-ink-100 tabular-nums">
              3D CNC Preview · {sheet.material.toUpperCase()} · {sheet.thickness}mm · Sheet {sheet.index + 1} · {sheet.sheetW} × {sheet.sheetH} mm
              <span className={`ml-2 inline-block rounded-[3px] px-1.5 py-0.5 text-[9px] align-middle ${cnc.program ? "bg-sky-100 text-sky-800 dark:bg-sky-400/10 dark:text-sky-200" : "bg-amber-100 text-amber-900 dark:bg-amber-400/10 dark:text-amber-100"}`}>
                {cnc.program ? "G-code backplot" : "Geometry-only"}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => {
                if (progress >= 100) {
                  setProgress(0);
                  setPlaying(true);
                } else {
                  setPlaying((value) => !value);
                }
              }} className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 hover:text-ink-100"
                aria-label={playing ? "Pause full-screen 3D simulation" : "Play full-screen 3D simulation"}>
                {playing ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button type="button" onClick={() => { setPlaying(false); setProgress(0); }}
                className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 hover:text-ink-100" aria-label="Reset full-screen 3D simulation">
                <RotateCcw size={15} />
              </button>
              <button type="button" onClick={() => stepLine(-1)}
                disabled={useSimBackplot ? !simTimeline.lineStops.length || progress <= 0 : backplot.completedLineCount <= 0}
                className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 disabled:opacity-40" aria-label="Previous 3D simulation move">
                <SkipBack size={15} />
              </button>
              <button type="button" onClick={() => stepLine(1)}
                disabled={useSimBackplot ? !simTimeline.lineStops.length || progress >= 100 : backplot.completedLineCount >= backplot.lineProgress.length}
                className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 disabled:opacity-40" aria-label="Next 3D simulation move">
                <SkipForward size={15} />
              </button>
              <span className="hidden sm:inline whitespace-nowrap text-[10px] font-mono text-ink-300 tabular-nums" aria-live="polite">
                {useSimBackplot ? `Line ${activeLineNumber ?? 0}/${simTimeline.lineStops.length}` : `Move ${backplot.completedLineCount}/${backplot.lineProgress.length}`}
              </span>
              <button type="button" onClick={() => { setPlaying(false); setFull3DOpen(false); }}
                className="rounded-[4px] border border-slate-300 dark:border-white/15 p-1.5 text-ink-200 hover:text-ink-100" aria-label="Close full-screen 3D simulation">
                <X size={15} />
              </button>
            </div>
          </div>
          {!cnc.program && (
            <p className="mb-2 rounded-[4px] border border-amber-500/30 bg-amber-50 px-3 py-1.5 text-[10px] text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/[0.06] dark:text-amber-100" role="status">
              Geometry-only motion preview; this is not machine-validated G-code and must not be used to approve a production cut.
            </p>
          )}
          <div className="min-h-0 flex-1">
            <CncCut3DCanvas
              sheet={placedSheet}
              margin={margin}
              moves={threeDMoves}
              progress={progress}
              playing={playing}
              theme={isDark ? "dark" : "light"}
              screwHoles={screwHoles}
              activeToolDiameter={cutTool?.diameter ?? 6}
              originCorner={origin}
            />
          </div>
          <label className="mt-2 flex shrink-0 items-center gap-2 rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0a0f18] px-3 py-2 text-[10px] text-ink-300 font-mono tabular-nums">
            Progress
            <input className="min-w-0 flex-1 accent-sky-600 dark:accent-sky-400" type="range" min="0" max="100" step="0.1" value={progress}
              onChange={(event) => { setPlaying(false); setProgress(Number(event.target.value)); }}
              aria-label="Full-screen 3D simulation progress" />
            {Math.round(progress)}%
          </label>
        </div>,
        document.body,
      )}
    </section>
  );
}
