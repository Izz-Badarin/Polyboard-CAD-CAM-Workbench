import type {
  CncLockedPlacement,
  CncOperationSpec,
  CncWorkflowMode,
  MachineToolProfile,
} from "../../types";
import type { Sheet } from "../../lib/nesting";
import type { Toolpath, WorkOrigin } from "../../lib/toolpath";
import type { CncSimMove } from "../../lib/gcode";
import { conventionalCutPoints } from "../../lib/gcode";
import { toolpathGeometrySignature } from "../../lib/toolpath";

export type CncStepId = 1 | 2 | 3 | 4 | 5 | 6;

export const CNC_WORKFLOW_STEPS: ReadonlyArray<{
  id: CncStepId;
  shortLabel: string;
  label: string;
  description: string;
}> = [
  { id: 1, shortLabel: "1. Parts", label: "Select Parts", description: "Choose cabinet panels to machine" },
  { id: 2, shortLabel: "2. Machine", label: "Select Machine", description: "Configure CNC, ATC & drill unit" },
  { id: 3, shortLabel: "3. Operations", label: "Configure Operations", description: "Assign tools, depths, feeds & custom ops" },
  { id: 4, shortLabel: "4. Toolpaths", label: "Generate Toolpaths", description: "Review nesting, locks & cut order" },
  { id: 5, shortLabel: "5. Simulate", label: "Simulate & Validate", description: "Run 2D/3D simulation & clear checks" },
  { id: 6, shortLabel: "6. Export", label: "Export CNC Files", description: "Post-process & download NC code" },
];

export type CncSelectionTarget =
  | { kind: "part"; partKey: string; placedIndex?: number }
  | { kind: "sheet"; sheetIndex: number }
  | { kind: "operation"; partKey: string; operationId: string }
  | { kind: "toolpath"; toolpathId: string }
  | null;

export interface CncHistorySnapshot {
  selectedPartKeys: string[];
  operationOverrides: Record<string, Partial<CncOperationSpec>>;
  customOperations: Record<string, CncOperationSpec[]>;
  lockedPlacements: Record<string, CncLockedPlacement>;
  partOrderBySheet: Record<number, number[]>;
  layoutBySheet: Record<number, Record<number, { x: number; y: number }>>;
}

export const PATH_COLORS: Record<Toolpath["kind"], string> = {
  profile: "#fb923c",
  cutout: "#c084fc",
  hole: "#ef4444",
  groove: "#ef4444",
};

export const CUT_SWEEP_COLOR = "#22c55e";
export const RAPID_COLOR = "#22c55e";

export function partStartPreferenceKey(part: Sheet["placed"][number]["part"]): string {
  return `${part.name.trim().toLowerCase()}|${toolpathGeometrySignature(part)}`;
}

export function partStartSimilarityPreferenceKey(part: Sheet["placed"][number]["part"]): string {
  const profileNodeCount = part.shape === "poly" ? part.outline.length : 4;
  return `${part.name.trim().toLowerCase()}|${part.shape}|${profileNodeCount}`;
}

export function toolpathPoints(path: Toolpath): [number, number][] {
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

export function hasRenderableToolpath(path: Toolpath): boolean {
  const points = toolpathPoints(path);
  return points.length > 0 && points.every((point) =>
    Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]),
  );
}

export function pathLength(path: Toolpath): number {
  const points = toolpathPoints(path);
  return points.slice(1).reduce(
    (sum, point, index) => sum + Math.hypot(point[0] - points[index][0], point[1] - points[index][1]),
    0,
  );
}

export interface BackplotMove {
  kind: "rapid" | "cut";
  points: [number, number][];
  operationIndex: number;
  passNumber: number;
}

export interface CncSimTimeline {
  startPct: number[];
  endPct: number[];
  lineStartPct: Map<number, number>;
  lineStops: { lineNumber: number; pct: number }[];
}

export interface BackplotState {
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

export function pointAtDistance(points: [number, number][], distance: number): [number, number] {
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

export function partialPoints(points: [number, number][], distance: number): [number, number][] {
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

export function buildBackplot(
  paths: Toolpath[],
  progress: number,
  startPoint: [number, number],
  passCounts: number[],
  origin: WorkOrigin,
): BackplotState {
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
  const lengths = moves.map((move) =>
    pathLength({ points: move.points, closed: false, kind: "profile", id: "", toolNumber: 0, toolDiameter: 0 }),
  );
  const totalDistance = lengths.reduce((sum, length) => sum + length, 0);
  const traveledDistance = (totalDistance * Math.max(0, Math.min(100, progress))) / 100;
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
    moves,
    completed,
    activeMove,
    activePoints,
    position,
    activeOperationIndex,
    activePassNumber,
    totalDistance,
    traveledDistance,
    operationProgress,
    lineProgress,
    completedLineCount: completedLineCount < 0 ? lineProgress.length : completedLineCount,
  };
}

export function toolpathPassCount(
  path: Toolpath,
  thickness: number,
  grooveDepth: number,
  profile: MachineToolProfile,
): number {
  const tool = profile.tools.find((candidate) => candidate.toolNumber === path.toolNumber);
  const depth = path.depth ?? (path.kind === "groove" ? grooveDepth : thickness);
  return tool && tool.maxStepDown > 0 ? Math.max(1, Math.ceil(depth / tool.maxStepDown)) : 0;
}

export function buildGeometryPreviewMoves(
  backplotMoves: BackplotMove[],
  paths: Toolpath[],
  thickness: number,
  profile: MachineToolProfile,
  grooveDepth: number,
  passCounts: number[],
  startPoint: [number, number],
): CncSimMove[] {
  const moves: CncSimMove[] = [];
  const clearanceZ = Math.max(5, Math.min(20, thickness));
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
    const configuredDepth = path.depth ?? (path.kind === "groove" ? grooveDepth : thickness);
    const depth = Math.max(0.1, Math.min(thickness, Number.isFinite(configuredDepth) ? configuredDepth : thickness));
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

export function formatWorkflowModeLabel(mode: CncWorkflowMode): string {
  return mode === "nesting" ? "Nesting CNC" : "Point-to-Point CNC";
}
