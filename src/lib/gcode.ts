import type {
  CncController,
  CncHoldDownMode,
  CncParkMode,
  CncWorkOffset,
  MachineToolProfile,
  Part,
} from "../types";
import { nestSheetEdgeMargins, type Sheet, type PlacedPart } from "./nesting";
import { generateToolpaths, validateToolpathSetup, type Toolpath, type ToolpathSetup } from "./toolpath";
import {
  ATC_CLAMP_HOLE_DIAMETER,
  ATC_OPERATION_TOOLING_RULES_ID,
} from "./atcTools";

const CNC_CLAMP_HOLE_EDGE_CLEARANCE = 10;

export interface CncSimMove {
  lineNumber: number; // 1-based line in program
  kind: "rapid" | "plunge" | "ramp" | "cut" | "retract" | "dwell";
  operationKind: "hole" | "groove" | "cutout" | "profile" | "system";
  operationId: string;
  toolNumber: number;
  toolDiameter: number;
  passNumber: number;
  totalPasses: number;
  /** Sheet-space coordinates (mm): X=[0..W], Y=[0..H], Z relative to sheet top (0=top, <0=cut depth, >0=clearance) */
  from: [number, number, number];
  to: [number, number, number];
  feedRate: number;
  distanceMm: number;
}

export interface CncProgramOptions {
  grooveDepth: number;
  tabCount: number;
  tabWidth: number;
  tabThickness: number;
  toolNumber?: number;
  startNodesByPart?: Record<number, number>;
  emitMetricG21?: boolean;
  workOffset?: CncWorkOffset;
  rampEnabled?: boolean;
  rampLengthMm?: number;
  holdDownMode?: CncHoldDownMode;
  onionSkinMm?: number;
  useCannedDrill?: boolean;
  vacuumControl?: boolean;
  parkMode?: CncParkMode;
  optimizeRapids?: boolean;
  machineHomeX?: number;
  machineHomeY?: number;
  machineParkZ?: number;
  pieceNumbersByPartIndex?: Record<number, number | null>;
}

export interface CncProgramResult {
  program: string;
  issues: string[];
  moves?: CncSimMove[];
  extension?: ".nc" | ".TXT" | ".tap";
}

function validateSyntecMachineCoordinates(options: CncProgramOptions, stockThickness: number): string[] {
  if (options.machineHomeX != null && !Number.isFinite(options.machineHomeX) ||
    options.machineHomeY != null && !Number.isFinite(options.machineHomeY)) {
    return ["Syntec home X and Y coordinates must be finite values."];
  }
  const parkZ = options.machineParkZ ?? 100;
  return !Number.isFinite(parkZ) || parkZ <= stockThickness
    ? [`Syntec park Z must be a finite value above the stock thickness (${number(stockThickness)}mm).`]
    : [];
}

export interface CncSheetOptions extends CncProgramOptions {
  sheetMargin: number;
  partOrder?: number[];
  screwHoles?: { x: number; y: number; diameter: number; depth: number; toolNumber: number }[];
  requireClampHoles?: boolean;
  screwHolePartClearance?: number;
}

function controllerName(controller: CncController): string {
  if (controller === "grbl") return "GRBL";
  if (controller === "mach3") return "Mach3";
  if (controller === "linuxcnc") return "LinuxCNC";
  if (controller === "iso-tap") return "ISO G-code (mm)";
  if (controller === "artcam-atc") return "ArtCAM ATC reference";
  return "Syntec-MM-Arcs-ATC";
}

export function cncProgramExtension(controller: CncController): ".nc" | ".TXT" | ".tap" {
  if (controller === "syntec-atc" || controller === "artcam-atc") return ".TXT";
  if (controller === "iso-tap") return ".tap";
  return ".nc";
}

export function cncProgramFormatLabel(controller: CncController): string {
  if (controller === "syntec-atc") return "Syntec-MM-Arcs-ATC (*.TXT)";
  if (controller === "artcam-atc") return "ArtCAM ATC reference · one tool (*.TXT)";
  if (controller === "iso-tap") return "ISO G-code · mm (*.tap)";
  return `${controllerName(controller)} (*.nc)`;
}

function safeComment(value: string): string {
  return value.replace(/[()\r\n]/g, " ").replace(/[^\x20-\x7E]/g, "?").trim().slice(0, 100);
}

function number(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function artcamNumber(value: number): string {
  return value.toFixed(4);
}

function contourPoints(path: Toolpath): [number, number][] {
  if (path.center && path.radius != null) {
    if (path.radius <= 0) return [path.center];
    const segments = Math.max(48, Math.ceil(Math.PI * 2 * path.radius / 2));
    return Array.from({ length: segments + 1 }, (_, index) => {
      const angle = (index / segments) * Math.PI * 2;
      return [path.center![0] + Math.cos(angle) * path.radius!, path.center![1] + Math.sin(angle) * path.radius!];
    });
  }
  const points = path.points ?? [];
  if (path.closed && points.length > 2) return [...points, points[0]];
  return points;
}

function pathDepth(part: Part, path: Toolpath, options: CncProgramOptions): number {
  if (Number.isFinite(path.depth)) return path.depth!;
  if (path.kind === "hole") {
    const index = Number(path.id.slice("hole-".length).split("-")[0]);
    return part.holes[index]?.depth ?? 0;
  }
  if (path.kind === "groove") return options.grooveDepth;
  return part.thickness;
}

function xyAtOrigin(
  [x, y]: [number, number],
  setup: ToolpathSetup,
  stockLeft: number,
  stockBottom: number,
): [number, number] {
  const localX = x - stockLeft;
  const localY = y - stockBottom;
  return [
    setup.origin.includes("right") ? setup.stockWidth - localX : localX,
    setup.origin.includes("top") ? setup.stockHeight - localY : localY,
  ];
}

function pathLength(points: [number, number][]): number {
  return points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point[0] - points[index][0], point[1] - points[index][1]), 0);
}

function cumulativeDistances(points: [number, number][]): number[] {
  const distances = [0];
  for (let index = 1; index < points.length; index++) {
    distances.push(distances[index - 1] + Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
  }
  return distances;
}

export function conventionalCutPoints(
  path: Toolpath,
  points: [number, number][],
  origin: ToolpathSetup["origin"],
): [number, number][] {
  if (!path.closed || path.kind === "groove" || points.length < 3) return points;
  const [firstX, firstY] = points[0];
  const [lastX, lastY] = points[points.length - 1];
  const contour = points.length > 3 && Math.hypot(firstX - lastX, firstY - lastY) < 1e-8
    ? points.slice(0, -1)
    : points;
  const area = contour.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = contour[(index + 1) % contour.length];
    return sum + x * nextY - nextX * y;
  }, 0) / 2;
  if (Math.abs(area) < 1e-8) return points;

  const machineDirection = path.kind === "profile" ? -1 : 1;
  const originMirrorsDirection = origin.includes("right") !== origin.includes("top");
  const desiredDirection = machineDirection * (originMirrorsDirection ? -1 : 1);
  if (Math.sign(area) === desiredDirection) return points;

  const reversed = [contour[0], ...contour.slice(1).reverse()];
  if (contour.length !== points.length) reversed.push(contour[0]);
  return reversed;
}

function pointAtDistance(points: [number, number][], distance: number): [number, number] {
  let remaining = distance;
  for (let index = 1; index < points.length; index++) {
    const start = points[index - 1];
    const end = points[index];
    const segmentLength = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (remaining <= segmentLength || index === points.length - 1) {
      const ratio = segmentLength === 0 ? 0 : Math.min(1, remaining / segmentLength);
      return [start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio];
    }
    remaining -= segmentLength;
  }
  return points[points.length - 1];
}

function contourBreaks(points: [number, number][], tabCount: number, tabWidth: number): number[] {
  const length = pathLength(points);
  const breaks = new Set<number>([0, length]);
  let travelled = 0;
  for (let index = 1; index < points.length; index++) {
    travelled += Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]);
    breaks.add(travelled);
  }
  for (let index = 0; index < tabCount; index++) {
    const center = ((index + 0.5) * length) / tabCount;
    breaks.add(Math.max(0, center - tabWidth / 2));
    breaks.add(Math.min(length, center + tabWidth / 2));
  }
  return [...breaks].sort((a, b) => a - b);
}

export function generateCncProgram(
  part: Part,
  profile: MachineToolProfile,
  setup: ToolpathSetup,
  options: CncProgramOptions,
): CncProgramResult {
  const paths = generateToolpaths(part, profile);
  const issues = validateToolpathSetup(part, profile, setup, paths)
    .filter((issue) => issue.level === "error")
    .map((issue) => issue.message);
  const cutTool = profile.tools?.find((tool) => tool.toolNumber === profile.activeCutToolNumber);
  const drillTool = profile.activeDrillToolNumber === 0
    ? undefined
    : profile.tools?.find((tool) => tool.toolNumber === profile.activeDrillToolNumber);
  const isSupportedController =
    profile.controller === "grbl" ||
    profile.controller === "mach3" ||
    profile.controller === "linuxcnc" ||
    profile.controller === "iso-tap" ||
    profile.controller === "syntec-atc" ||
    profile.controller === "artcam-atc";
  if (!isSupportedController) {
    issues.push("Choose a supported CNC post-processor in Settings → Workshop.");
  }
  if (!cutTool?.enabled || cutTool.kind !== "router") issues.push("The active cutting tool must be enabled and configured as a router/end mill.");
  if (profile.activeDrillToolNumber !== 0 && (!drillTool?.enabled || drillTool.kind !== "drill")) {
    issues.push("The active drilling tool must be enabled and configured as a drill, or disable the drill assignment to route holes with the cutter.");
  }
  for (const [label, tool] of [["cutter", cutTool], ...(drillTool ? [["drill", drillTool] as const] : [])] as const) {
    if (tool && [tool.diameter, tool.maxStepDown, tool.feedRate, tool.plungeRate].some((value) => !Number.isFinite(value) || value <= 0)) {
      issues.push(`The active ${label} must have positive finite diameter, step-down, cutting feed, and plunge feed values.`);
    }
  }
  part.holes.forEach((hole, index) => {
    const holePath = paths.find((path) => path.id === `hole-${index}` || path.id.startsWith(`hole-${index}-`));
    const holeDepth = holePath?.depth ?? hole.depth;
    if (!Number.isFinite(holeDepth) || holeDepth <= 0 || holeDepth > part.thickness) {
      issues.push(`Hole ${index + 1} depth must be greater than zero and no deeper than the part.`);
    }
    const holeTool = holePath ? profile.tools.find((tool) => tool.toolNumber === holePath.toolNumber) : undefined;
    if (holeTool?.kind === "drill" && Math.abs(hole.dia - holeTool.diameter) > 0.1) {
      issues.push(`Hole ${index + 1} is Ø${number(hole.dia)}mm but T${holeTool.toolNumber} is Ø${number(holeTool.diameter)}mm; direct drilling will not create the specified diameter.`);
    }
    if (holeTool?.kind === "router" && holeTool.diameter >= hole.dia) {
      issues.push(`Hole ${index + 1} is too small to area-clear with T${holeTool.toolNumber} (Ø${number(holeTool.diameter)}mm).`);
    }
  });
  if (part.grooves.length > 0 && profile.operationToolingId !== ATC_OPERATION_TOOLING_RULES_ID &&
    (!Number.isFinite(options.grooveDepth) || options.grooveDepth <= 0 || options.grooveDepth > part.thickness)) {
    issues.push("Groove depth must be greater than zero and no deeper than the part thickness.");
  }
  const holdDownMode = options.holdDownMode ?? "tabs";
  const usesTabs = holdDownMode === "tabs" || holdDownMode === "both";
  const usesOnionSkin = holdDownMode === "onion-skin" || holdDownMode === "both";
  if (usesTabs) {
    if (!Number.isInteger(options.tabCount) || options.tabCount < 2) issues.push("Use at least two holding tabs on each closed contour.");
    if (!Number.isFinite(options.tabWidth) || options.tabWidth <= 0) issues.push("Tab width must be greater than zero.");
    if (!Number.isFinite(options.tabThickness) || options.tabThickness <= 0 || options.tabThickness >= part.thickness) {
      issues.push("Tab thickness must be greater than zero and less than the part thickness.");
    }
  }
  if (usesOnionSkin) {
    const skin = options.onionSkinMm ?? 0;
    if (!Number.isFinite(skin) || skin <= 0 || skin >= part.thickness) {
      issues.push("Onion-skin thickness must be greater than zero and less than the part thickness.");
    }
  }
  if (profile.controller === "artcam-atc") {
    if (!Number.isInteger(options.toolNumber)) issues.push("Select one tool for the ArtCAM-reference single-tool file.");
    else if (!profile.tools.some((tool) => tool.toolNumber === options.toolNumber && tool.enabled)) {
      issues.push(`T${options.toolNumber} must be an enabled tool in the active machine profile.`);
    }
    if (!paths.some((path) => path.toolNumber === options.toolNumber)) issues.push(`No part operations use T${options.toolNumber ?? "(selected tool)"}.`);
    if (setup.safeZ <= setup.stockThickness) issues.push("ArtCAM-reference safe Z must be above the sheet top surface (stock thickness).");
  }
  if (profile.controller === "syntec-atc" && setup.safeZ <= setup.stockThickness) {
    issues.push("Syntec safe Z must be above the sheet top surface (stock thickness) because this post uses bottom-referenced Z.");
  }
  if (profile.controller === "syntec-atc") {
    issues.push(...validateSyntecMachineCoordinates(options, setup.stockThickness));
  }
  if (usesTabs) {
    for (const path of paths.filter((candidate) => candidate.closed && candidate.kind !== "hole")) {
      const length = pathLength(contourPoints(path));
      if (options.tabCount > 0 && options.tabWidth * options.tabCount >= length) {
        issues.push(`${path.id}: tab width/count exceed the contour length.`);
      }
      if (options.tabWidth <= path.toolDiameter) {
        issues.push(`${path.id}: holding tab width must exceed the ${number(path.toolDiameter)}mm cutter diameter.`);
      }
    }
  }
  for (const issue of validateToolpathSetup(part, profile, setup, paths)) {
    if (issue.level === "warning" && issue.message.startsWith("Clamp ") && issue.message.includes("extends outside")) {
      issues.push(issue.message);
    }
  }
  if (issues.length) return { program: "", issues: [...new Set(issues)], moves: [] };

  const outputPaths = profile.controller === "artcam-atc"
    ? paths.filter((path) => path.toolNumber === options.toolNumber)
    : paths;
  return renderProgram(part, profile, setup, options, outputPaths, (part.w - setup.stockWidth) / 2, (part.h - setup.stockHeight) / 2);
}

function placedPoint(placed: PlacedPart, margin: number, [x, y]: [number, number]): [number, number] {
  const local: [number, number] = placed.rotated ? [y, placed.part.w - x] : [x, y];
  return [placed.x + margin + local[0], placed.y + margin + local[1]];
}

export function cncProfileStartNodePoints(points: [number, number][]): [number, number][] {
  if (points.length < 2) return points;
  return points.flatMap((point, index) => {
    const next = points[(index + 1) % points.length];
    return [point, [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2] as [number, number]];
  });
}

export function cncRestoreProfileStartNodePoints(
  rotatedPoints: [number, number][],
  selectedNode: number,
): [number, number][] {
  if (!rotatedPoints.length || !Number.isFinite(selectedNode)) return rotatedPoints;
  const offset = ((Math.trunc(selectedNode) % rotatedPoints.length) + rotatedPoints.length) % rotatedPoints.length;
  return rotatedPoints.map((_, index) =>
    rotatedPoints[(index - offset + rotatedPoints.length) % rotatedPoints.length],
  );
}

export function cncSheetPartOrder(
  sheet: Sheet,
  _clampHoles: [number, number][] = [],
  margin = 0,
): number[] {
  if (!sheet.placed.length) return [];
  const parts = sheet.placed.map((placed, index) => ({
    index,
    partNumber: placed.part.partNumber,
    originDistance: Math.hypot(placed.x + margin, placed.y + margin),
    area: placed.w * placed.h,
    x: placed.x,
    y: placed.y,
  }));
  if (parts.some((part) => Number.isFinite(part.partNumber))) {
    return parts
      .sort((a, b) => {
        const aNumber = Number.isFinite(a.partNumber) ? a.partNumber! : Number.POSITIVE_INFINITY;
        const bNumber = Number.isFinite(b.partNumber) ? b.partNumber! : Number.POSITIVE_INFINITY;
        return aNumber - bNumber || a.index - b.index;
      })
      .map((placed) => placed.index);
  }
  return parts
    .sort((a, b) =>
      b.originDistance - a.originDistance ||
      a.area - b.area ||
      b.y - a.y || b.x - a.x || a.index - b.index,
    )
    .map((placed) => placed.index);
}

export function cncSheetDefaultStartNodes(
  sheet: Sheet,
  profile: MachineToolProfile,
  margin: number,
  partOrder: number[],
): Record<number, number> {
  void partOrder;
  return Object.fromEntries(sheet.placed.flatMap((placed, index) => {
    const profilePath = generateToolpaths(placed.part, profile)
      .find((path) => path.kind === "profile" && path.closed && path.points?.length);
    if (!profilePath?.points) return [];
    const nodes = cncProfileStartNodePoints(profilePath.points);
    const placedNodes = nodes.map((point) => placedPoint(placed, margin, point));
    const minY = Math.min(...placedNodes.map(([, y]) => y));
    const centerX = (Math.min(...placedNodes.map(([x]) => x)) + Math.max(...placedNodes.map(([x]) => x))) / 2;
    const bottomEdgeMidpoints = placedNodes
      .map((point, node) => ({ point, node }))
      .filter(({ node, point }) => node % 2 === 1 && point[1] <= minY + 1e-5);
    const candidates = bottomEdgeMidpoints.length
      ? bottomEdgeMidpoints
      : placedNodes.map((point, node) => ({ point, node })).filter(({ node }) => node % 2 === 1);
    const nodeIndex = candidates.sort((a, b) =>
      Math.abs(a.point[0] - centerX) - Math.abs(b.point[0] - centerX) || a.node - b.node,
    )[0]?.node ?? 0;
    return [[index, nodeIndex]];
  }));
}

export function generateCncSheetToolpaths(
  sheet: Sheet,
  profile: MachineToolProfile,
  margin: number,
  grooveDepth: number,
  partOrder?: number[],
  startNodesByPart: Record<number, number> = {},
  screwHoles: CncSheetOptions["screwHoles"] = [],
): Toolpath[] {
  const indexes = Array.from({ length: sheet.placed.length }, (_, index) => index);
  const requestedOrder = partOrder ?? cncSheetPartOrder(sheet);
  const orderIndexes = [...new Set(requestedOrder.filter((index) => Number.isInteger(index) && index >= 0 && index < indexes.length))];
  const orderedIndexes = [...orderIndexes, ...indexes.filter((index) => !orderIndexes.includes(index))];
  const defaultStartNodes = cncSheetDefaultStartNodes(sheet, profile, margin, orderedIndexes);
  const partRanks = new Map(orderedIndexes.map((index, rank) => [index, rank]));
  const operationPriority: Record<Toolpath["kind"], number> = { hole: 0, groove: 1, cutout: 2, profile: 3 };
  const partPaths = orderedIndexes.flatMap((index) => {
    const placed = sheet.placed[index];
    const cncPart = drawerSlideGrooveForCnc(placed.part, profile);
    return generateToolpaths(cncPart, profile)
      .map((path, operationIndex) => ({ path, operationIndex }))
      .map(({ path, operationIndex }) => {
        const requestedNode = startNodesByPart[index] ?? defaultStartNodes[index] ?? 0;
        const profilePoints = path.kind === "profile" && path.closed && path.points?.length
          ? cncProfileStartNodePoints(path.points)
          : path.points;
        const pointCount = profilePoints?.length ?? 0;
        const nodeIndex = pointCount && Number.isFinite(requestedNode)
          ? ((Math.trunc(requestedNode) % pointCount) + pointCount) % pointCount
          : 0;
        const points = path.kind === "profile" && path.closed && profilePoints?.length
          ? profilePoints.map((_, pointIndex) => profilePoints[(pointIndex + nodeIndex) % profilePoints.length])
          : path.points;
        return {
          path: {
            ...path,
            id: `part-${index + 1}-${path.id}`,
            ...(path.center ? { center: placedPoint(placed, margin, path.center) } : {}),
            ...(points ? { points: points.map((point) => placedPoint(placed, margin, point)) } : {}),
            depth: path.depth ?? (path.kind === "groove" ? grooveDepth : placed.part.thickness),
          },
          operationIndex,
          partIndex: index,
        };
      });
    
  }).sort((a, b) =>
    operationPriority[a.path.kind] - operationPriority[b.path.kind] ||
    (partRanks.get(a.partIndex) ?? 0) - (partRanks.get(b.partIndex) ?? 0) ||
    a.operationIndex - b.operationIndex,
  ).map(({ path }) => path);
  const screwHolePaths: Toolpath[] = (screwHoles ?? []).map((hole, index) => ({
    id: `sheet-screw-hole-${index + 1}`,
    kind: "hole",
    center: [hole.x, hole.y],
    radius: 0,
    closed: false,
    toolNumber: hole.toolNumber,
    toolDiameter: hole.diameter,
    depth: hole.depth,
  }));
  return [...screwHolePaths, ...partPaths];
}

function drawerSlideGrooveForCnc(part: Part, profile: MachineToolProfile): Part {
  const slideLength = part.drawerSlideLengthMm;
  if (typeof slideLength !== "number" || !Number.isFinite(slideLength) || slideLength <= 0 || !part.grooves.length) return part;
  const drawerGrooveTool = profile.tools.find((tool) => tool.toolNumber === 3);
  return {
    ...part,
    grooves: part.grooves.map((groove) => {
      if (groove.kind === "slot") return groove;
      const horizontal = part.drawerSlideAxis
        ? part.drawerSlideAxis === "x"
        : Math.abs(groove.x2 - groove.x1) >= Math.abs(groove.y2 - groove.y1);
      const sideLength = horizontal ? part.w : part.h;
      if (sideLength <= 0) return groove;
      const grooveLength = slideLength;
      const acrossOffset = horizontal
        ? (Math.min(groove.y1, groove.y2) + Math.max(groove.y1, groove.y2)) / 2
        : (Math.min(groove.x1, groove.x2) + Math.max(groove.x1, groove.x2)) / 2;
      const start = (sideLength - grooveLength) / 2;
      const end = start + grooveLength;
      const width = Math.max(groove.width, drawerGrooveTool?.diameter ?? 6);
      if (horizontal) {
        return {
          ...groove,
          x1: start,
          y1: acrossOffset - width / 2,
          x2: end,
          y2: acrossOffset + width / 2,
          width,
        };
      }
      return {
        ...groove,
        x1: acrossOffset - width / 2,
        y1: start,
        x2: acrossOffset + width / 2,
        y2: end,
        width,
      };
    }),
  };
}

export function cncSheetClampHoleLocations(
  sheet: Sheet,
  margin: number,
  diameter = ATC_CLAMP_HOLE_DIAMETER,
  partClearance = 5,
  origin: ToolpathSetup["origin"] = "bottom-left",
  clampAxis: "X" | "Y" = "X",
): [number, number][] {
  if (!sheet.placed.length || ![margin, diameter, partClearance].every(Number.isFinite) || margin < 0 || diameter <= 0 || partClearance < 0) return [];
  const holeRadius = diameter / 2;
  const edgeSafe = holeRadius + CNC_CLAMP_HOLE_EDGE_CLEARANCE;
  const sideX = origin.includes("left") ? edgeSafe : sheet.sheetW - edgeSafe;
  const sideY = origin.includes("bottom") ? edgeSafe : sheet.sheetH - edgeSafe;
  const candidates: [number, number][] = [];
  const positionsAlong = (length: number) => {
    const start = edgeSafe;
    const end = length - edgeSafe;
    if (end < start) return [];
    const intervals = Math.max(2, Math.ceil((end - start) / 250));
    return Array.from({ length: intervals + 1 }, (_, index) => start + (end - start) * index / intervals);
  };
  if (clampAxis === "X") positionsAlong(sheet.sheetH).forEach((y) => candidates.push([sideX, y]));
  else positionsAlong(sheet.sheetW).forEach((x) => candidates.push([x, sideY]));
  const validHole = ([x, y]: [number, number]) => sheet.placed.every((placed) => {
    const left = placed.x + margin;
    const right = left + placed.w;
    const bottom = placed.y + margin;
    const top = bottom + placed.h;
    const dx = Math.max(left - x, 0, x - right);
    const dy = Math.max(bottom - y, 0, y - top);
    return Math.hypot(dx, dy) >= holeRadius + partClearance;
  });
  const holes: [number, number][] = [];
  for (const candidate of candidates) {
    if (!validHole(candidate) || holes.some(([x, y]) => Math.hypot(x - candidate[0], y - candidate[1]) < 30)) continue;
    holes.push(candidate);
  }
  return holes;
}

export function canMoveCncPart(
  sheet: Sheet,
  partIndex: number,
  x: number,
  y: number,
  margin: number,
  clearance: number,
  origin: ToolpathSetup["origin"] = "bottom-left",
  clampAxis: "X" | "Y" = "X",
): boolean {
  const moving = sheet.placed[partIndex];
  if (!moving || ![x, y, margin, clearance].every(Number.isFinite) || margin < 0 || clearance < 0) return false;
  const { left: leftMargin, right: rightMargin, bottom: bottomMargin, top: topMargin } =
    nestSheetEdgeMargins(margin, clearance, origin, clampAxis);
  if (x + margin < leftMargin || y + margin < bottomMargin ||
    x + moving.w + margin > sheet.sheetW - rightMargin ||
    y + moving.h + margin > sheet.sheetH - topMargin) return false;
  return sheet.placed.every((other, otherIndex) => {
    if (otherIndex === partIndex) return true;
    const separated = x + moving.w + clearance <= other.x ||
      other.x + other.w + clearance <= x ||
      y + moving.h + clearance <= other.y ||
      other.y + other.h + clearance <= y;
    return separated;
  });
}

export function generateCncSheetProgram(
  sheet: Sheet,
  profile: MachineToolProfile,
  setup: ToolpathSetup,
  options: CncSheetOptions,
  unplacedCount = 0,
): CncProgramResult {
  const issues: string[] = [];
  if (!sheet.placed.length) issues.push("The selected sheet has no placed parts.");
  if (unplacedCount > 0) issues.push(`${unplacedCount} part(s) remain unplaced in this material group; resolve nesting before generating a sheet program.`);
  if (Math.abs(setup.stockWidth - sheet.sheetW) > 0.01 || Math.abs(setup.stockHeight - sheet.sheetH) > 0.01) {
    issues.push("Simulation stock dimensions must match the selected nested sheet.");
  }
  if ((profile.controller === "artcam-atc" || profile.controller === "syntec-atc") && Math.abs(setup.stockThickness - sheet.thickness) > 0.01) {
    issues.push(`${profile.controller === "syntec-atc" ? "Syntec" : "ArtCAM-reference"} stock thickness must match the selected nested sheet for bottom-referenced Z output.`);
  }
  if (!Number.isFinite(options.sheetMargin) || options.sheetMargin < 0) issues.push("Sheet margin must be a finite non-negative value.");
  if (options.requireClampHoles && (options.screwHoles?.length ?? 0) < 3) {
    issues.push(`At least 3 clamp holes must fit along the selected X0 or Y0 edge; adjust the layout or disable clamp holes.`);
  }
  const holdDownMode = options.holdDownMode ?? "tabs";
  const usesTabs = holdDownMode === "tabs" || holdDownMode === "both";
  const usesOnionSkin = holdDownMode === "onion-skin" || holdDownMode === "both";
  if (usesTabs) {
    if (!Number.isInteger(options.tabCount) || options.tabCount < 2) issues.push("Use at least two holding tabs on each closed contour.");
    if (!Number.isFinite(options.tabWidth) || options.tabWidth <= 0) issues.push("Tab width must be greater than zero.");
    if (!Number.isFinite(options.tabThickness) || options.tabThickness <= 0 || options.tabThickness >= sheet.thickness) {
      issues.push("Tab thickness must be greater than zero and less than the sheet thickness.");
    }
  }
  if (usesOnionSkin) {
    const skin = options.onionSkinMm ?? 0;
    if (!Number.isFinite(skin) || skin <= 0 || skin >= sheet.thickness) {
      issues.push("Onion-skin thickness must be greater than zero and less than the sheet thickness.");
    }
  }

  const activeCutTool = profile.tools.find((tool) => tool.toolNumber === profile.activeCutToolNumber);
  const activeDrillTool = profile.activeDrillToolNumber === 0
    ? undefined
    : profile.tools.find((tool) => tool.toolNumber === profile.activeDrillToolNumber);
  if (!activeCutTool?.enabled || activeCutTool.kind !== "router") issues.push("The active cutting tool must be enabled and configured as a router/end mill.");
  if (profile.activeDrillToolNumber !== 0 && (!activeDrillTool?.enabled || activeDrillTool.kind !== "drill")) {
    issues.push("The active drilling tool must be enabled and configured as a drill, or disable the drill assignment to route holes with the cutter.");
  }
  const isSupportedController =
    profile.controller === "grbl" ||
    profile.controller === "mach3" ||
    profile.controller === "linuxcnc" ||
    profile.controller === "iso-tap" ||
    profile.controller === "syntec-atc" ||
    profile.controller === "artcam-atc";
  if (!isSupportedController) {
    issues.push("Choose a supported CNC post-processor in Settings → Workshop.");
  }
  if (!sheet.placed.length) return { program: "", issues: [...new Set(issues)], moves: [] };
  if (profile.controller === "artcam-atc") {
    if (!Number.isInteger(options.toolNumber)) issues.push("Select one tool for the ArtCAM-reference single-tool file.");
    else if (!profile.tools.some((tool) => tool.toolNumber === options.toolNumber && tool.enabled)) {
      issues.push(`T${options.toolNumber} must be an enabled tool in the active machine profile.`);
    }
    if (setup.safeZ <= sheet.thickness) issues.push("ArtCAM-reference safe Z must be above the sheet top surface (stock thickness).");
  }
  if (profile.controller === "syntec-atc" && setup.safeZ <= sheet.thickness) {
    issues.push("Syntec safe Z must be above the sheet top surface (stock thickness) because this post uses bottom-referenced Z.");
  }
  if (profile.controller === "syntec-atc") {
    issues.push(...validateSyntecMachineCoordinates(options, sheet.thickness));
  }
  if (issues.length) return { program: "", issues: [...new Set(issues)], moves: [] };

  const paths = generateCncSheetToolpaths(
    sheet, profile, options.sheetMargin, options.grooveDepth, options.partOrder, options.startNodesByPart, options.screwHoles,
  );
  for (const path of paths) {
    if (path.kind !== "groove" || !path.points?.length) continue;
    const ownerIndex = Number(path.id.match(/^part-(\d+)-/)?.[1]) - 1;
    const owner = sheet.placed[ownerIndex]?.part;
    if (!owner || typeof owner.drawerSlideLengthMm !== "number") continue;
    const radius = path.toolDiameter / 2;
    const minX = Math.min(...path.points.map(([x]) => x)) - radius;
    const maxX = Math.max(...path.points.map(([x]) => x)) + radius;
    const minY = Math.min(...path.points.map(([, y]) => y)) - radius;
    const maxY = Math.max(...path.points.map(([, y]) => y)) + radius;
    if (minX < 0 || minY < 0 || maxX > sheet.sheetW || maxY > sheet.sheetH) {
      issues.push(`${path.id}: selected slide groove cutter envelope extends outside the sheet; reposition the part or use a shorter slide.`);
      continue;
    }
    const collision = sheet.placed.find((placed, index) => {
      if (index === ownerIndex) return false;
      const left = placed.x + options.sheetMargin;
      const right = left + placed.w;
      const bottom = placed.y + options.sheetMargin;
      const top = bottom + placed.h;
      return minX < right && maxX > left && minY < top && maxY > bottom;
    });
    if (collision) {
      issues.push(`${path.id}: selected slide groove cutter envelope would cut neighboring part "${collision.part.name}"; move the part or use a shorter slide.`);
    }
  }
  for (const [index, hole] of (options.screwHoles ?? []).entries()) {
    if (![hole.x, hole.y, hole.diameter, hole.depth].every(Number.isFinite) || hole.diameter <= 0 ||
      hole.depth <= 0 || hole.depth > sheet.thickness) {
      issues.push(`Screw hole ${index + 1} must have finite coordinates and a positive depth no greater than the sheet thickness.`);
      continue;
    }
    if (hole.depth >= sheet.thickness) {
      issues.push(`Sheet clamping hole ${index + 1} must not pass through the sheet.`);
    }
    if (Math.abs(hole.diameter - ATC_CLAMP_HOLE_DIAMETER) > 0.1) {
      issues.push(`Sheet clamping hole ${index + 1} must be Ø${ATC_CLAMP_HOLE_DIAMETER}mm.`);
    }
    const holeRadius = hole.diameter / 2;
    if (hole.x < holeRadius + CNC_CLAMP_HOLE_EDGE_CLEARANCE ||
      sheet.sheetW - hole.x < holeRadius + CNC_CLAMP_HOLE_EDGE_CLEARANCE ||
      hole.y < holeRadius + CNC_CLAMP_HOLE_EDGE_CLEARANCE ||
      sheet.sheetH - hole.y < holeRadius + CNC_CLAMP_HOLE_EDGE_CLEARANCE) {
      issues.push(`Screw hole ${index + 1} must keep at least ${CNC_CLAMP_HOLE_EDGE_CLEARANCE}mm between the hole edge and the sheet edge.`);
    }
    const tool = profile.tools.find((candidate) => candidate.toolNumber === hole.toolNumber);
    if (!tool?.enabled || tool.kind !== "drill" || Math.abs(tool.diameter - hole.diameter) > 0.1) {
      issues.push(`Screw hole ${index + 1} requires an enabled T${hole.toolNumber} drill matching the Ø${number(hole.diameter)}mm hole.`);
    }
    for (const placed of sheet.placed) {
      const left = placed.x + options.sheetMargin;
      const right = left + placed.w;
      const bottom = placed.y + options.sheetMargin;
      const top = bottom + placed.h;
      const dx = Math.max(left - hole.x, 0, hole.x - right);
      const dy = Math.max(bottom - hole.y, 0, hole.y - top);
      const minDistance = hole.diameter / 2 + (options.screwHolePartClearance ?? 0);
      if (Math.hypot(dx, dy) < minDistance) {
        issues.push(`Screw hole ${index + 1} is too close to part "${placed.part.name}"; move the part or disable screw holes.`);
        break;
      }
    }
  }
  if (profile.controller === "artcam-atc" && !paths.some((path) => path.toolNumber === options.toolNumber)) {
    issues.push(`No sheet operations use T${options.toolNumber ?? "(selected tool)"}.`);
  }
  if (issues.length) return { program: "", issues: [...new Set(issues)], moves: [] };
  const sheetPart: Part = {
    ...sheet.placed[0].part,
    cabName: "Nested sheet",
    name: `Sheet ${sheet.index + 1}`,
    w: sheet.sheetW,
    h: sheet.sheetH,
    thickness: sheet.thickness,
    qty: 1,
    shape: "rect",
    outline: [],
    holes: [],
    grooves: [],
    cutouts: [],
  };
  for (const [index, placed] of sheet.placed.entries()) {
    const partPaths = generateToolpaths(placed.part, profile);
    const allowance = Math.max(options.sheetMargin, (activeCutTool?.diameter ?? 0) / 2) + 1;
    const localSetup: ToolpathSetup = {
      ...setup,
      stockWidth: placed.part.w + allowance * 2,
      stockHeight: placed.part.h + allowance * 2,
      stockThickness: sheet.thickness,
      clamps: [],
    };
    issues.push(...validateToolpathSetup(placed.part, profile, localSetup, partPaths)
      .filter((issue) => issue.level === "error")
      .map((issue) => `Part ${index + 1} (${placed.part.name}): ${issue.message}`));
    if (placed.part.grooves.length > 0 &&
      (!Number.isFinite(options.grooveDepth) || options.grooveDepth <= 0 || options.grooveDepth > placed.part.thickness)) {
      issues.push(`Part ${index + 1} (${placed.part.name}): groove depth must be greater than zero and no deeper than the part.`);
    }
  }
  issues.push(...validateToolpathSetup(sheetPart, profile, setup, paths)
    .filter((issue) => issue.level === "error")
    .map((issue) => issue.message));
  if (usesTabs) {
    for (const path of paths.filter((candidate) => candidate.closed && candidate.kind !== "hole")) {
      const length = pathLength(contourPoints(path));
      if (options.tabCount > 0 && options.tabWidth * options.tabCount >= length) issues.push(`${path.id}: tab width/count exceed the contour length.`);
      if (activeCutTool && options.tabWidth <= activeCutTool.diameter) issues.push(`${path.id}: holding tab width must exceed the ${number(activeCutTool.diameter)}mm cutter diameter.`);
    }
  }
  if (issues.length) return { program: "", issues: [...new Set(issues)], moves: [] };

  let outputPaths = profile.controller === "artcam-atc"
    ? paths.filter((path) => path.toolNumber === options.toolNumber)
    : paths;
  if (options.optimizeRapids && profile.controller !== "syntec-atc") {
    const requestedOrder = options.partOrder ?? cncSheetPartOrder(sheet);
    const lastPartIdx = requestedOrder.at(-1);
    const lastProfileId = lastPartIdx != null ? `part-${lastPartIdx + 1}-part-profile` : undefined;
    outputPaths = optimizeSheetPathOrder(outputPaths, setup.origin, lastProfileId);
  }
  const pieceNumbersByPartIndex = Object.fromEntries(
    sheet.placed.map((placed, index) => [index, Number.isFinite(placed.part.partNumber) ? placed.part.partNumber! : null]),
  );
  return renderProgram(
    sheetPart,
    profile,
    setup,
    { ...options, pieceNumbersByPartIndex },
    outputPaths,
    0,
    0,
  );
}

function pathAnchorPoints(path: Toolpath, origin: ToolpathSetup["origin"]): { start: [number, number]; end: [number, number] } {
  const pts = conventionalCutPoints(path, contourPoints(path), origin);
  if (!pts.length) return { start: [0, 0], end: [0, 0] };
  return { start: pts[0], end: pts[pts.length - 1] };
}

function optimizeSheetPathOrder(
  paths: Toolpath[],
  origin: ToolpathSetup["origin"],
  lastProfileId?: string,
): Toolpath[] {
  const screwHoles = paths.filter((p) => p.id.startsWith("sheet-screw-hole-"));
  const rest = paths.filter((p) => !p.id.startsWith("sheet-screw-hole-"));
  const ordered: Toolpath[] = [];
  let cursor: [number, number] = [0, 0];

  const pickNearest = (pool: Toolpath[], pinnedLastId?: string) => {
    const remaining = [...pool];
    let pinned: Toolpath | undefined;
    if (pinnedLastId) {
      const idx = remaining.findIndex((p) => p.id === pinnedLastId);
      if (idx >= 0) pinned = remaining.splice(idx, 1)[0];
    }
    while (remaining.length) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const { start } = pathAnchorPoints(remaining[i], origin);
        const d = Math.hypot(start[0] - cursor[0], start[1] - cursor[1]);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const chosen = remaining.splice(bestIdx, 1)[0];
      ordered.push(chosen);
      cursor = pathAnchorPoints(chosen, origin).end;
    }
    if (pinned) {
      ordered.push(pinned);
      cursor = pathAnchorPoints(pinned, origin).end;
    }
  };

  if (screwHoles.length) pickNearest(screwHoles);
  const kinds: Toolpath["kind"][] = ["hole", "groove", "cutout", "profile"];
  for (const kind of kinds) {
    const bucket = rest.filter((p) => p.kind === kind);
    if (!bucket.length) continue;
    const toolOrder: number[] = [];
    for (const p of bucket) {
      if (!toolOrder.includes(p.toolNumber)) toolOrder.push(p.toolNumber);
    }
    for (let ti = 0; ti < toolOrder.length; ti++) {
      const tn = toolOrder[ti];
      const sub = bucket.filter((p) => p.toolNumber === tn);
      const pinId = kind === "profile" && lastProfileId && sub.some((p) => p.id === lastProfileId)
        ? lastProfileId
        : undefined;
      pickNearest(sub, pinId);
    }
  }
  return ordered;
}

interface PassStep {
  passDepth: number;
  useTabs: boolean;
}

function buildPassSchedule(
  path: Toolpath,
  depth: number,
  stepDown: number,
  options: CncProgramOptions,
  isArtcamReference: boolean,
  pointCount: number,
): PassStep[] {
  const isTabbedCapable =
    path.kind !== "hole" &&
    (!isArtcamReference || path.kind === "profile") &&
    path.closed &&
    pointCount > 2;
  const holdDownMode = options.holdDownMode ?? "tabs";
  const onionSkin = options.onionSkinMm ?? 0;

  if (
    path.kind === "profile" &&
    isTabbedCapable &&
    (holdDownMode === "onion-skin" || holdDownMode === "both") &&
    Number.isFinite(onionSkin) &&
    onionSkin > 0 &&
    onionSkin < depth
  ) {
    const roughDepth = depth - onionSkin;
    const roughPasses = Math.max(1, Math.ceil(roughDepth / stepDown));
    const schedule: PassStep[] = [];
    for (let pass = 1; pass <= roughPasses; pass++) {
      schedule.push({ passDepth: Math.min(pass * stepDown, roughDepth), useTabs: false });
    }
    schedule.push({ passDepth: depth, useTabs: holdDownMode === "both" });
    return schedule;
  }

  const passCount = Math.ceil(depth / stepDown);
  return Array.from({ length: passCount }, (_, index) => {
    const pass = index + 1;
    return {
      passDepth: Math.min(pass * stepDown, depth),
      useTabs: holdDownMode !== "onion-skin" && isTabbedCapable && pass === passCount,
    };
  });
}

function buildRampPrefix(
  sheetPts: [number, number][],
  rampLength: number,
): { rampPts: [number, number][]; rampDistances: number[]; rampEndIndex: number; remainingStartDist: number } {
  const dists = cumulativeDistances(sheetPts);
  const totalLen = dists[dists.length - 1] ?? 0;
  if (sheetPts.length < 2 || totalLen <= 1e-6) {
    return { rampPts: sheetPts.slice(0, 1), rampDistances: [0], rampEndIndex: 0, remainingStartDist: 0 };
  }
  const target = Math.max(0.5, Math.min(rampLength, totalLen));
  const rampPts: [number, number][] = [sheetPts[0]];
  const rampDistances: number[] = [0];
  let endIndex = 1;
  for (let i = 1; i < sheetPts.length; i++) {
    if (dists[i] <= target + 1e-6) {
      rampPts.push(sheetPts[i]);
      rampDistances.push(dists[i]);
      endIndex = i;
      if (Math.abs(dists[i] - target) <= 1e-6) break;
    } else {
      const segLen = dists[i] - dists[i - 1];
      const ratio = segLen > 0 ? (target - dists[i - 1]) / segLen : 1;
      const ix = sheetPts[i - 1][0] + (sheetPts[i][0] - sheetPts[i - 1][0]) * ratio;
      const iy = sheetPts[i - 1][1] + (sheetPts[i][1] - sheetPts[i - 1][1]) * ratio;
      rampPts.push([ix, iy]);
      rampDistances.push(target);
      endIndex = i - 1;
      break;
    }
  }
  return { rampPts, rampDistances, rampEndIndex: endIndex, remainingStartDist: rampDistances[rampDistances.length - 1] };
}

function renderProgram(
  part: Part,
  profile: MachineToolProfile,
  setup: ToolpathSetup,
  options: CncProgramOptions,
  paths: Toolpath[],
  stockLeft: number,
  stockBottom: number,
): CncProgramResult {
  const activeCutTool = profile.tools.find((tool) => tool.toolNumber === profile.activeCutToolNumber);
  if (!activeCutTool) return { program: "", issues: ["The active cutting tool is not configured."], moves: [] };
  const toolRuns: { toolNumber: number; paths: Toolpath[] }[] = [];
  for (const path of paths) {
    const currentRun = toolRuns.at(-1);
    if (currentRun?.toolNumber === path.toolNumber) currentRun.paths.push(path);
    else toolRuns.push({ toolNumber: path.toolNumber, paths: [path] });
  }
  const isArtcamReference = profile.controller === "artcam-atc";
  const isSyntec = profile.controller === "syntec-atc";
  const isBottomReferenced = isArtcamReference || isSyntec;
  const workOffset: CncWorkOffset = options.workOffset ?? "G54";
  const parkMode: CncParkMode = options.parkMode ?? "safe-z";
  const vacuumControl = options.vacuumControl === true && !isSyntec;
  const emitMetricG21 = options.emitMetricG21 === true;
  const useCannedDrill = options.useCannedDrill === true;
  const rampEnabled = options.rampEnabled === true;
  const rampLengthMm = Math.max(2, Math.min(80, options.rampLengthMm ?? 20));
  const useArcForAllPosts = true;
  const clearanceTopRel = isBottomReferenced ? setup.safeZ - setup.stockThickness : setup.safeZ;
  const machineHomeX = options.machineHomeX ?? 0;
  const machineHomeY = options.machineHomeY ?? 3000;
  const machineParkZ = options.machineParkZ ?? 100;

  const firstTool = toolRuns[0] && profile.tools.find((candidate) => candidate.toolNumber === toolRuns[0].toolNumber);
  if (isArtcamReference && (!options.toolNumber || toolRuns.length !== 1 || !firstTool)) {
    return { program: "", issues: ["ArtCAM-reference output requires exactly one configured tool per file."], moves: [] };
  }

  const lines: string[] = [];
  const moves: CncSimMove[] = [];
  let curPos: [number, number, number] = [0, 0, clearanceTopRel];

  const emitLine = (text: string) => {
    lines.push(text);
    return lines.length; // 1-based line index
  };

  const recordMove = (
    lineNumber: number,
    spec: {
      kind: CncSimMove["kind"];
      operationKind: CncSimMove["operationKind"];
      operationId: string;
      toolNumber: number;
      toolDiameter: number;
      passNumber: number;
      totalPasses: number;
      to: [number, number, number];
      feedRate: number;
    },
  ) => {
    const from: [number, number, number] = [curPos[0], curPos[1], curPos[2]];
    const to: [number, number, number] = [spec.to[0], spec.to[1], spec.to[2]];
    const distanceMm = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    moves.push({
      lineNumber,
      kind: spec.kind,
      operationKind: spec.operationKind,
      operationId: spec.operationId,
      toolNumber: spec.toolNumber,
      toolDiameter: spec.toolDiameter,
      passNumber: spec.passNumber,
      totalPasses: spec.totalPasses,
      from,
      to,
      feedRate: spec.feedRate,
      distanceMm,
    });
    curPos = to;
  };

  const emitArcSubMoves = (
    lineNumber: number,
    center: [number, number],
    fromPt: [number, number],
    toPt: [number, number],
    fromZ: number,
    toZ: number,
    clockwise: boolean,
    opKind: CncSimMove["operationKind"],
    opId: string,
    toolNumber: number,
    toolDiameter: number,
    passNumber: number,
    totalPasses: number,
    feedRate: number,
  ) => {
    const r = Math.hypot(fromPt[0] - center[0], fromPt[1] - center[1]);
    const a1 = Math.atan2(fromPt[1] - center[1], fromPt[0] - center[0]);
    let a2 = Math.atan2(toPt[1] - center[1], toPt[0] - center[0]);
    if (clockwise) {
      while (a2 >= a1 - 1e-6) a2 -= Math.PI * 2;
    } else {
      while (a2 <= a1 + 1e-6) a2 += Math.PI * 2;
    }
    const steps = 16;
    const isRamp = toZ < fromZ - 1e-5;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const ang = a1 + (a2 - a1) * t;
      const px = s === steps ? toPt[0] : center[0] + Math.cos(ang) * r;
      const py = s === steps ? toPt[1] : center[1] + Math.sin(ang) * r;
      const pz = fromZ + (toZ - fromZ) * t;
      recordMove(lineNumber, {
        kind: isRamp ? "ramp" : "cut",
        operationKind: opKind,
        operationId: opId,
        toolNumber,
        toolDiameter,
        passNumber,
        totalPasses,
        to: [px, py, pz],
        feedRate,
      });
    }
  };

  if (isArtcamReference && firstTool) {
    emitLine(`(CNC-PRO ${controllerName(profile.controller)} program - single tool)`);
    emitLine(`(STOCK) (X=${setup.stockWidth.toFixed(3)}, Y=${setup.stockHeight.toFixed(3)}, Z=${setup.stockThickness.toFixed(3)})`);
    emitLine(`(XY work zero: ${setup.origin}; Z0: bottom of stock; verify ${workOffset} setup)`);
    emitLine(`(Verify the controller, tool length offset, spindle direction, workholding and clearances before cycle start)`);
    if (emitMetricG21) emitLine("G21");
    emitLine(`G90 G80 ${workOffset}`);
    emitLine(`T${firstTool.toolNumber}`);
    emitLine(`G43 H${firstTool.toolNumber}`);
    emitLine(`(TOOL NUMBER:${firstTool.toolNumber}) (${firstTool.diameter.toFixed(3)} mm dia. ${safeComment(firstTool.name)})`);
    emitLine(`G0 Z${artcamNumber(setup.safeZ)}`);
    emitLine(`M3 S${artcamNumber(firstTool.spindleSpeed > 0 ? firstTool.spindleSpeed : profile.spindleSpeed)}`);
    if (vacuumControl) emitLine("M8");
  } else if (isSyntec) {
    emitLine(`(${safeComment(part.name)})`);
    emitLine(`(STOCK) (X=${setup.stockWidth.toFixed(3)}, Y=${setup.stockHeight.toFixed(3)}, Z=${setup.stockThickness.toFixed(3)})`);
    emitLine(`G90 G80 ${workOffset}`);
  } else {
    emitLine(`(CNC-PRO ${controllerName(profile.controller)} program)`);
    emitLine(`(${safeComment(part.cabName)} - ${safeComment(part.name)})`);
    emitLine(`(Units: mm; XY work zero: ${setup.origin}; Z0: top of stock)`);
    emitLine(`(Verify tooling, work offsets, workholding, spindle direction and clearances before cycle start)`);
    emitLine("G21");
    emitLine("G90");
    emitLine("G17");
    emitLine("G94");
    emitLine(workOffset);
    emitLine(`G0 Z${number(setup.safeZ)}`);
  }

  let directionCommentAdded = false;
  for (const [runIndex, { toolNumber, paths: toolPaths }] of toolRuns.entries()) {
    const tool = profile.tools.find((candidate) => candidate.toolNumber === toolNumber) ?? activeCutTool;
    const spindleSpeed = tool.spindleSpeed > 0 ? tool.spindleSpeed : profile.spindleSpeed;
    const rapidRate = profile.rapidRate > 0 ? profile.rapidRate : 6000;

    if (isArtcamReference) {
      if (toolNumber !== options.toolNumber) return { program: "", issues: ["ArtCAM-reference output cannot mix tools in one file."], moves: [] };
    } else if (isSyntec) {
      if (runIndex > 0) {
        const rLine = emitLine(`G0 Z${artcamNumber(machineParkZ)}`);
        recordMove(rLine, {
          kind: "retract",
          operationKind: "system",
          operationId: `tool-change-${toolNumber}`,
          toolNumber,
          toolDiameter: tool.diameter,
          passNumber: 1,
          totalPasses: 1,
          to: [curPos[0], curPos[1], machineParkZ],
          feedRate: rapidRate,
        });
        emitLine("M5");
        emitLine("G49");
      }
      emitLine(`T${toolNumber}`);
      emitLine(`(TOOL NUMBER:${toolNumber}) (${safeComment(tool.name)})`);
      emitLine(`G43 H${toolNumber}`);
      if (runIndex === 0) {
        emitLine(`G0 X${artcamNumber(machineHomeX)} Y${artcamNumber(machineHomeY)} M3 S${Math.round(spindleSpeed)}`);
      } else {
        const homeLine = emitLine(`G0 X${artcamNumber(machineHomeX)} Y${artcamNumber(machineHomeY)}`);
        recordMove(homeLine, {
          kind: "rapid",
          operationKind: "system",
          operationId: `tool-change-home-${toolNumber}`,
          toolNumber,
          toolDiameter: tool.diameter,
          passNumber: 1,
          totalPasses: 1,
          to: [machineHomeX, machineHomeY, machineParkZ],
          feedRate: rapidRate,
        });
        emitLine(`M3 S${Math.round(spindleSpeed)}`);
      }
    } else {
      emitLine("");
      emitLine(`(Tool T${toolNumber}: ${safeComment(tool.name)} dia ${number(tool.diameter)} mm)`);
      if (vacuumControl && runIndex > 0) emitLine("M9");
      emitLine("M5");
      if (profile.controller === "grbl") {
        emitLine(`M0 (Install T${toolNumber} - ${safeComment(tool.name)} - then resume)`);
      } else {
        emitLine(`T${toolNumber} M6`);
      }
      emitLine(`S${number(spindleSpeed)} M3`);
      emitLine("G4 P2");
      if (vacuumControl) emitLine("M8");
    }

    const format = isBottomReferenced ? artcamNumber : number;
    const clearanceZ = format(setup.safeZ);
    const plungeFeedStr = isSyntec ? String(Math.round(tool.plungeRate)) : format(tool.plungeRate);
    const cutFeedStr = isSyntec ? String(Math.round(tool.feedRate)) : format(tool.feedRate);
    const zCoord = (topRelDepth: number) =>
      isBottomReferenced ? artcamNumber(setup.stockThickness + topRelDepth) : number(topRelDepth);

    for (const path of toolPaths) {
      const depth = pathDepth(part, path, options);
      const stepDown = tool.maxStepDown;
      if (!Number.isFinite(depth) || depth <= 0 || !Number.isFinite(stepDown) || stepDown <= 0) {
        return { program: "", issues: [`${path.id}: operation depth and tool step-down must be positive finite values.`], moves: [] };
      }
      const rawSheetPts = conventionalCutPoints(path, contourPoints(path), setup.origin);
      if (!rawSheetPts.length) continue;
      if (!directionCommentAdded) {
        emitLine("(Cut direction: conventional; external profiles CW, internal contours CCW)");
        directionCommentAdded = true;
      }
      emitLine("");
      emitLine(`(${safeComment(path.kind)}: ${safeComment(path.id)})`);
      const ownerNumber = Number(path.id.match(/^part-(\d+)-/)?.[1]);
      const pieceNumber = ownerNumber > 0 ? options.pieceNumbersByPartIndex?.[ownerNumber - 1] : null;
      if (pieceNumber != null && Number.isFinite(pieceNumber)) emitLine(`(PIECE NUMBER: ${pieceNumber})`);

      const isDirectDrill = path.kind === "hole" && path.radius === 0;
      if (isDirectDrill && useCannedDrill) {
        const sheetPt = rawSheetPts[0];
        const mPt = xyAtOrigin(sheetPt, setup, stockLeft, stockBottom);
        const rTopRel = Math.min(clearanceTopRel, 2);
        const rZ = isBottomReferenced ? artcamNumber(setup.stockThickness + rTopRel) : number(rTopRel);
        const targetZ = zCoord(-depth);

        const lClear = emitLine(`G0 Z${clearanceZ}`);
        recordMove(lClear, {
          kind: "retract", operationKind: path.kind, operationId: path.id,
          toolNumber, toolDiameter: path.toolDiameter, passNumber: 1, totalPasses: 1,
          to: [curPos[0], curPos[1], clearanceTopRel], feedRate: rapidRate,
        });
        const lRapid = emitLine(`G0 X${format(mPt[0])} Y${format(mPt[1])}`);
        recordMove(lRapid, {
          kind: "rapid", operationKind: path.kind, operationId: path.id,
          toolNumber, toolDiameter: path.toolDiameter, passNumber: 1, totalPasses: 1,
          to: [sheetPt[0], sheetPt[1], clearanceTopRel], feedRate: rapidRate,
        });

        const isPeck = depth > stepDown + 1e-5;
        const drillLine = isPeck
          ? `G83 X${format(mPt[0])} Y${format(mPt[1])} Z${targetZ} R${rZ} Q${format(stepDown)} F${plungeFeedStr}`
          : `G81 X${format(mPt[0])} Y${format(mPt[1])} Z${targetZ} R${rZ} F${plungeFeedStr}`;
        const lDrill = emitLine(drillLine);
        recordMove(lDrill, {
          kind: "plunge", operationKind: path.kind, operationId: path.id,
          toolNumber, toolDiameter: path.toolDiameter, passNumber: 1, totalPasses: 1,
          to: [sheetPt[0], sheetPt[1], -depth], feedRate: tool.plungeRate,
        });
        recordMove(lDrill, {
          kind: "retract", operationKind: path.kind, operationId: path.id,
          toolNumber, toolDiameter: path.toolDiameter, passNumber: 1, totalPasses: 1,
          to: [sheetPt[0], sheetPt[1], rTopRel], feedRate: rapidRate,
        });
        emitLine("G80");
        const lExit = emitLine(`G0 Z${clearanceZ}`);
        recordMove(lExit, {
          kind: "retract", operationKind: path.kind, operationId: path.id,
          toolNumber, toolDiameter: path.toolDiameter, passNumber: 1, totalPasses: 1,
          to: [sheetPt[0], sheetPt[1], clearanceTopRel], feedRate: rapidRate,
        });
        continue;
      }

      const schedule = buildPassSchedule(path, depth, stepDown, options, isArtcamReference, rawSheetPts.length);
      const totalPasses = schedule.length;
      const originalDistances = cumulativeDistances(rawSheetPts);
      const contourLength = originalDistances[originalDistances.length - 1];
      const tabCenters = Array.from({ length: options.tabCount }, (_, index) => (index + 0.5) * contourLength / options.tabCount);

      let prevPassDepth = 0;
      for (let passIdx = 0; passIdx < totalPasses; passIdx++) {
        const passNumber = passIdx + 1;
        const { passDepth, useTabs } = schedule[passIdx];
        const distances = useTabs ? contourBreaks(rawSheetPts, options.tabCount, options.tabWidth) : originalDistances;
        const sheetPassPts = useTabs ? distances.map((distance) => pointAtDistance(rawSheetPts, distance)) : rawSheetPts;
        const xy = sheetPassPts.map((point) => xyAtOrigin(point, setup, stockLeft, stockBottom));

        const lClear = emitLine(`G0 Z${clearanceZ}`);
        recordMove(lClear, {
          kind: "retract", operationKind: path.kind, operationId: path.id,
          toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
          to: [curPos[0], curPos[1], clearanceTopRel], feedRate: rapidRate,
        });
        const lRapid = emitLine(`G0 X${format(xy[0][0])} Y${format(xy[0][1])}`);
        recordMove(lRapid, {
          kind: "rapid", operationKind: path.kind, operationId: path.id,
          toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
          to: [sheetPassPts[0][0], sheetPassPts[0][1], clearanceTopRel], feedRate: rapidRate,
        });

        const cutZ = isBottomReferenced ? artcamNumber(setup.stockThickness - passDepth) : `-${number(passDepth)}`;
        const useArc = useArcForAllPosts && path.center && path.radius != null && path.radius > 0 && !useTabs;

        if (isDirectDrill) {
          const lPlunge = emitLine(`G1 Z${cutZ} F${plungeFeedStr}`);
          recordMove(lPlunge, {
            kind: "plunge", operationKind: path.kind, operationId: path.id,
            toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
            to: [sheetPassPts[0][0], sheetPassPts[0][1], -passDepth], feedRate: tool.plungeRate,
          });
          const lRetract = emitLine(`G0 Z${clearanceZ}`);
          recordMove(lRetract, {
            kind: "retract", operationKind: path.kind, operationId: path.id,
            toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
            to: [sheetPassPts[0][0], sheetPassPts[0][1], clearanceTopRel], feedRate: rapidRate,
          });
          prevPassDepth = passDepth;
          continue;
        }

        if (useArc) {
          const centerSheet = path.center!;
          const center = xyAtOrigin(centerSheet, setup, stockLeft, stockBottom);
          const start = xy[0];
          const oppositeSheet: [number, number] = [centerSheet[0] - path.radius!, centerSheet[1]];
          const opposite = xyAtOrigin(oppositeSheet, setup, stockLeft, stockBottom);
          const originMirrors = setup.origin.includes("right") !== setup.origin.includes("top");
          const clockwise = path.kind === "profile";
          const sheetClockwise = originMirrors ? !clockwise : clockwise;
          const motion = clockwise ? "G2" : "G3";
          const i1 = center[0] - start[0];
          const j1 = center[1] - start[1];
          const i2 = center[0] - opposite[0];
          const j2 = center[1] - opposite[1];

          if (rampEnabled) {
            const entryZTopRel = -prevPassDepth;
            const midZTopRel = -(prevPassDepth + (passDepth - prevPassDepth) / 2);
            const lStartPlunge = emitLine(`G1 Z${zCoord(entryZTopRel)} F${plungeFeedStr}`);
            recordMove(lStartPlunge, {
              kind: "plunge", operationKind: path.kind, operationId: path.id,
              toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
              to: [sheetPassPts[0][0], sheetPassPts[0][1], entryZTopRel], feedRate: tool.plungeRate,
            });
            const lHelix1 = emitLine(
              `${motion} X${format(opposite[0])} Y${format(opposite[1])} Z${zCoord(midZTopRel)} I${format(i1)} J${format(j1)} F${cutFeedStr}`,
            );
            emitArcSubMoves(
              lHelix1, centerSheet, sheetPassPts[0], oppositeSheet, entryZTopRel, midZTopRel,
              sheetClockwise, path.kind, path.id, toolNumber, path.toolDiameter, passNumber, totalPasses, tool.feedRate,
            );
            const lHelix2 = emitLine(
              `${motion} X${format(start[0])} Y${format(start[1])} Z${cutZ} I${format(i2)} J${format(j2)}`,
            );
            emitArcSubMoves(
              lHelix2, centerSheet, oppositeSheet, sheetPassPts[0], midZTopRel, -passDepth,
              sheetClockwise, path.kind, path.id, toolNumber, path.toolDiameter, passNumber, totalPasses, tool.feedRate,
            );
            const lFlat1 = emitLine(
              `${motion} X${format(opposite[0])} Y${format(opposite[1])} I${format(i1)} J${format(j1)} F${cutFeedStr}`,
            );
            emitArcSubMoves(
              lFlat1, centerSheet, sheetPassPts[0], oppositeSheet, -passDepth, -passDepth,
              sheetClockwise, path.kind, path.id, toolNumber, path.toolDiameter, passNumber, totalPasses, tool.feedRate,
            );
            const lFlat2 = emitLine(
              `${motion} X${format(start[0])} Y${format(start[1])} I${format(i2)} J${format(j2)}${isSyntec ? "" : ` F${cutFeedStr}`}`,
            );
            emitArcSubMoves(
              lFlat2, centerSheet, oppositeSheet, sheetPassPts[0], -passDepth, -passDepth,
              sheetClockwise, path.kind, path.id, toolNumber, path.toolDiameter, passNumber, totalPasses, tool.feedRate,
            );
          } else {
            const lPlunge = emitLine(`G1 Z${cutZ} F${plungeFeedStr}`);
            recordMove(lPlunge, {
              kind: "plunge", operationKind: path.kind, operationId: path.id,
              toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
              to: [sheetPassPts[0][0], sheetPassPts[0][1], -passDepth], feedRate: tool.plungeRate,
            });
            const lArc1 = emitLine(
              `${motion} X${format(opposite[0])} Y${format(opposite[1])} I${format(i1)} J${format(j1)} F${cutFeedStr}`,
            );
            emitArcSubMoves(
              lArc1, centerSheet, sheetPassPts[0], oppositeSheet, -passDepth, -passDepth,
              sheetClockwise, path.kind, path.id, toolNumber, path.toolDiameter, passNumber, totalPasses, tool.feedRate,
            );
            const lArc2 = emitLine(
              `${motion} X${format(start[0])} Y${format(start[1])} I${format(i2)} J${format(j2)}${isSyntec ? "" : ` F${cutFeedStr}`}`,
            );
            emitArcSubMoves(
              lArc2, centerSheet, oppositeSheet, sheetPassPts[0], -passDepth, -passDepth,
              sheetClockwise, path.kind, path.id, toolNumber, path.toolDiameter, passNumber, totalPasses, tool.feedRate,
            );
          }
          prevPassDepth = passDepth;
          continue;
        }

        if (rampEnabled && sheetPassPts.length >= 2) {
          const entryDepth = prevPassDepth;
          const lStartPlunge = emitLine(`G1 Z${zCoord(-entryDepth)} F${plungeFeedStr}`);
          recordMove(lStartPlunge, {
            kind: "plunge", operationKind: path.kind, operationId: path.id,
            toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
            to: [sheetPassPts[0][0], sheetPassPts[0][1], -entryDepth], feedRate: tool.plungeRate,
          });
          const { rampPts, rampDistances, rampEndIndex, remainingStartDist } = buildRampPrefix(sheetPassPts, rampLengthMm);
          const rampSpan = Math.max(1e-6, remainingStartDist);

          if (!path.closed) {
            // Zig-zag ramp on open grooves: ramp forward half-way down, ramp back to full depth, then cut full groove flat
            const midDepth = entryDepth + (passDepth - entryDepth) * 0.5;
            for (let i = 1; i < rampPts.length; i++) {
              const frac = rampDistances[i] / rampSpan;
              const rz = -(entryDepth + (midDepth - entryDepth) * frac);
              const mp = xyAtOrigin(rampPts[i], setup, stockLeft, stockBottom);
              const lr = emitLine(`G1 X${format(mp[0])} Y${format(mp[1])} Z${zCoord(rz)} F${cutFeedStr}`);
              recordMove(lr, {
                kind: "ramp", operationKind: path.kind, operationId: path.id,
                toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
                to: [rampPts[i][0], rampPts[i][1], rz], feedRate: tool.feedRate,
              });
            }
            for (let i = rampPts.length - 2; i >= 0; i--) {
              const frac = 1 - rampDistances[i] / rampSpan;
              const rz = -(midDepth + (passDepth - midDepth) * frac);
              const mp = xyAtOrigin(rampPts[i], setup, stockLeft, stockBottom);
              const lr = emitLine(`G1 X${format(mp[0])} Y${format(mp[1])} Z${zCoord(rz)} F${cutFeedStr}`);
              recordMove(lr, {
                kind: "ramp", operationKind: path.kind, operationId: path.id,
                toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
                to: [rampPts[i][0], rampPts[i][1], rz], feedRate: tool.feedRate,
              });
            }
            for (let index = 1; index < xy.length; index++) {
              const point = xy[index];
              const sPt = sheetPassPts[index];
              const z = -passDepth;
              if (isBottomReferenced) {
                const move = `X${artcamNumber(point[0])} Y${artcamNumber(point[1])} Z${artcamNumber(setup.stockThickness + z)}`;
                const lc = emitLine(isSyntec && index > 1 ? move : `G1 ${move} F${cutFeedStr}`);
                recordMove(lc, {
                  kind: "cut", operationKind: path.kind, operationId: path.id,
                  toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
                  to: [sPt[0], sPt[1], z], feedRate: tool.feedRate,
                });
              } else {
                const lc = emitLine(`G1 X${number(point[0])} Y${number(point[1])} Z${number(z)} F${number(tool.feedRate)}`);
                recordMove(lc, {
                  kind: "cut", operationKind: path.kind, operationId: path.id,
                  toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
                  to: [sPt[0], sPt[1], z], feedRate: tool.feedRate,
                });
              }
            }
          } else {
            // Closed contour ramp: ramp down along prefix (observing tabs if final pass), continue rest of loop, then clean initial wedge
            for (let i = 1; i < rampPts.length; i++) {
              const midpoint = ((rampDistances[i - 1] ?? 0) + (rampDistances[i] ?? 0)) / 2;
              const inTab = useTabs && tabCenters.some((center) => Math.abs(midpoint - center) <= options.tabWidth / 2 + 1e-8);
              const targetDepth = inTab ? Math.max(0, passDepth - options.tabThickness) : passDepth;
              const frac = rampDistances[i] / rampSpan;
              const rz = -(entryDepth + (targetDepth - entryDepth) * frac);
              const mp = xyAtOrigin(rampPts[i], setup, stockLeft, stockBottom);
              const lr = emitLine(`G1 X${format(mp[0])} Y${format(mp[1])} Z${zCoord(rz)} F${cutFeedStr}`);
              recordMove(lr, {
                kind: "ramp", operationKind: path.kind, operationId: path.id,
                toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
                to: [rampPts[i][0], rampPts[i][1], rz], feedRate: tool.feedRate,
              });
            }
            for (let index = rampEndIndex + 1; index < xy.length; index++) {
              const point = xy[index];
              const sPt = sheetPassPts[index];
              const prevDist = index === rampEndIndex + 1 ? Math.max(distances[index - 1] ?? 0, remainingStartDist) : (distances[index - 1] ?? 0);
              const midpoint = (prevDist + (distances[index] ?? 0)) / 2;
              const inTab = useTabs && tabCenters.some((center) => Math.abs(midpoint - center) <= options.tabWidth / 2 + 1e-8);
              const z = inTab ? -Math.max(0, passDepth - options.tabThickness) : -passDepth;
              if (isBottomReferenced) {
                const move = `X${artcamNumber(point[0])} Y${artcamNumber(point[1])} Z${artcamNumber(setup.stockThickness + z)}`;
                const lc = emitLine(isSyntec && index > rampEndIndex + 1 ? move : `G1 ${move} F${cutFeedStr}`);
                recordMove(lc, {
                  kind: "cut", operationKind: path.kind, operationId: path.id,
                  toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
                  to: [sPt[0], sPt[1], z], feedRate: tool.feedRate,
                });
              } else {
                const lc = emitLine(`G1 X${number(point[0])} Y${number(point[1])} Z${number(z)} F${number(tool.feedRate)}`);
                recordMove(lc, {
                  kind: "cut", operationKind: path.kind, operationId: path.id,
                  toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
                  to: [sPt[0], sPt[1], z], feedRate: tool.feedRate,
                });
              }
            }
            // Cleanup overlap over initial ramp segment at full depth
            for (let i = 1; i < rampPts.length; i++) {
              const midpoint = ((rampDistances[i - 1] ?? 0) + (rampDistances[i] ?? 0)) / 2;
              const inTab = useTabs && tabCenters.some((center) => Math.abs(midpoint - center) <= options.tabWidth / 2 + 1e-8);
              const z = inTab ? -Math.max(0, passDepth - options.tabThickness) : -passDepth;
              const mp = xyAtOrigin(rampPts[i], setup, stockLeft, stockBottom);
              const lc = emitLine(`G1 X${format(mp[0])} Y${format(mp[1])} Z${zCoord(z)} F${cutFeedStr}`);
              recordMove(lc, {
                kind: "cut", operationKind: path.kind, operationId: path.id,
                toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
                to: [rampPts[i][0], rampPts[i][1], z], feedRate: tool.feedRate,
              });
            }
          }
          prevPassDepth = passDepth;
          continue;
        }

        const lPlunge = emitLine(`G1 Z${cutZ} F${plungeFeedStr}`);
        recordMove(lPlunge, {
          kind: "plunge", operationKind: path.kind, operationId: path.id,
          toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
          to: [sheetPassPts[0][0], sheetPassPts[0][1], -passDepth], feedRate: tool.plungeRate,
        });

        for (let index = 1; index < xy.length; index++) {
          const point = xy[index];
          const sPt = sheetPassPts[index];
          const midpoint = ((distances[index - 1] ?? 0) + (distances[index] ?? 0)) / 2;
          const inTab = useTabs && tabCenters.some((center) => Math.abs(midpoint - center) <= options.tabWidth / 2 + 1e-8);
          const z = inTab
            ? -Math.max(0, passDepth - options.tabThickness)
            : -passDepth;
          if (isBottomReferenced) {
            const move = `X${artcamNumber(point[0])} Y${artcamNumber(point[1])} Z${artcamNumber(setup.stockThickness + z)}`;
            const lc = emitLine(isSyntec && index > 1 ? move : `G1 ${move} F${cutFeedStr}`);
            recordMove(lc, {
              kind: "cut", operationKind: path.kind, operationId: path.id,
              toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
              to: [sPt[0], sPt[1], z], feedRate: tool.feedRate,
            });
          } else {
            const lc = emitLine(`G1 X${number(point[0])} Y${number(point[1])} Z${number(z)} F${number(tool.feedRate)}`);
            recordMove(lc, {
              kind: "cut", operationKind: path.kind, operationId: path.id,
              toolNumber, toolDiameter: path.toolDiameter, passNumber, totalPasses,
              to: [sPt[0], sPt[1], z], feedRate: tool.feedRate,
            });
          }
        }
        prevPassDepth = passDepth;
      }

      const lOpRetract = emitLine(`G0 Z${clearanceZ}`);
      recordMove(lOpRetract, {
        kind: "retract", operationKind: path.kind, operationId: path.id,
        toolNumber, toolDiameter: path.toolDiameter, passNumber: totalPasses, totalPasses,
        to: [curPos[0], curPos[1], clearanceTopRel], feedRate: rapidRate,
      });
    }
  }

  emitLine("");
  if (isSyntec) {
    const lEndZ = emitLine(`G0 Z${artcamNumber(machineParkZ)}`);
    recordMove(lEndZ, {
      kind: "retract", operationKind: "system", operationId: "program-end",
      toolNumber: activeCutTool.toolNumber, toolDiameter: activeCutTool.diameter,
      passNumber: 1, totalPasses: 1,       to: [curPos[0], curPos[1], machineParkZ],
      feedRate: profile.rapidRate > 0 ? profile.rapidRate : 6000,
    });
    const lEndHome = emitLine(`G0 X${artcamNumber(machineHomeX)} Y${artcamNumber(machineHomeY)}`);
    recordMove(lEndHome, {
      kind: "rapid",
      operationKind: "system",
      operationId: "program-end-home",
      toolNumber: activeCutTool.toolNumber,
      toolDiameter: activeCutTool.diameter,
      passNumber: 1,
      totalPasses: 1,
      to: [machineHomeX, machineHomeY, machineParkZ],
      feedRate: profile.rapidRate > 0 ? profile.rapidRate : 6000,
    });
    emitLine("M5");
    emitLine("M30");
  } else {
    if (vacuumControl) emitLine("M9");
    emitLine("M5");
    const lEndZ = emitLine(`G0 Z${isArtcamReference ? artcamNumber(setup.safeZ) : number(setup.safeZ)}`);
    recordMove(lEndZ, {
      kind: "retract", operationKind: "system", operationId: "program-end",
      toolNumber: activeCutTool.toolNumber, toolDiameter: activeCutTool.diameter,
      passNumber: 1, totalPasses: 1, to: [curPos[0], curPos[1], clearanceTopRel],
      feedRate: profile.rapidRate > 0 ? profile.rapidRate : 6000,
    });
    if (parkMode === "g28") {
      emitLine("G91 G28 Z0");
      emitLine("G90");
    } else if (parkMode === "g53-z0") {
      emitLine("G53 G0 Z0");
    }
    emitLine("M30");
  }
  if (!isArtcamReference && !isSyntec) emitLine("%");
  return {
    program: lines.join("\n"),
    issues: [],
    moves,
    extension: cncProgramExtension(profile.controller),
  };
}
