import type { Cabinet, RoomConfig, WallSegment } from "../types";

export interface RoomDimensions {
  width: number;
  depth: number;
  height: number;
}

export interface RoomPlacementIssue {
  cabinetId: string;
  kind: "outside-room" | "overlap";
  message: string;
}

export interface RoomAutoArrangeResult {
  cabinets: Cabinet[];
  unplacedIds: string[];
}

interface Footprint {
  x: number;
  z: number;
  width: number;
  depth: number;
}

function footprint(cabinet: Cabinet): Footprint {
  const rotation = ((cabinet.plan?.rotDeg ?? 0) % 360 + 360) % 360;
  const swapped = Math.round(rotation / 90) % 2 !== 0;
  return {
    x: cabinet.plan?.x ?? cabinet.layout?.x ?? 0,
    z: cabinet.plan?.z ?? 0,
    width: swapped ? cabinet.depth : cabinet.width,
    depth: swapped ? cabinet.width : cabinet.depth,
  };
}

export function getRoomDimensions(room: RoomConfig): RoomDimensions {
  const walls = room.walls.filter((wall) =>
    [wall.x1, wall.y1, wall.x2, wall.y2, wall.height].every(Number.isFinite),
  );
  if (!walls.length) return { width: 3600, depth: 3000, height: 2400 };

  const xs = walls.flatMap((wall) => [wall.x1, wall.x2]);
  const zs = walls.flatMap((wall) => [wall.y1, wall.y2]);
  const width = Math.max(...xs) - Math.min(...xs);
  const depth = Math.max(...zs) - Math.min(...zs);
  return {
    width: width >= 500 ? width : 3600,
    depth: depth >= 500 ? depth : 3000,
    height: Math.max(500, ...walls.map((wall) => wall.height)),
  };
}

export function createRectangularRoom(
  room: RoomConfig,
  { width, depth, height }: RoomDimensions,
): RoomConfig {
  const values = [width, depth, height];
  if (values.some((value) => !Number.isFinite(value) || value < 500 || value > 50000)) {
    throw new RangeError("Room width, depth, and height must be between 500 mm and 50,000 mm.");
  }

  const thickness = room.walls.find((wall) => Number.isFinite(wall.thickness) && wall.thickness >= 20)?.thickness ?? 120;
  const wall = (id: string, label: string, x1: number, y1: number, x2: number, y2: number): WallSegment => ({
    id,
    label,
    x1,
    y1,
    x2,
    y2,
    height: Math.round(height),
    thickness,
  });

  return {
    ...room,
    preset: "custom",
    walls: [
      wall("room-front", "Front wall", 0, 0, Math.round(width), 0),
      wall("room-right", "Right wall", Math.round(width), 0, Math.round(width), Math.round(depth)),
      wall("room-back", "Back wall", Math.round(width), Math.round(depth), 0, Math.round(depth)),
      wall("room-left", "Left wall", 0, Math.round(depth), 0, 0),
    ],
  };
}

export function findRoomPlacement(
  cabinet: Cabinet,
  cabinets: Cabinet[],
  room: RoomConfig,
  grid = 100,
): { x: number; z: number; fits: boolean } {
  if (!Number.isFinite(grid) || grid < 1) throw new RangeError("Placement grid must be at least 1 mm.");

  const { width, depth } = getRoomDimensions(room);
  const target = footprint({ ...cabinet, plan: { ...cabinet.plan, x: 0, z: 0 } });
  const occupied = cabinets.map(footprint);

  for (let z = 0; z + target.depth <= depth; z += grid) {
    for (let x = 0; x + target.width <= width; x += grid) {
      const overlaps = occupied.some(
        (part) =>
          x < part.x + part.width &&
          x + target.width > part.x &&
          z < part.z + part.depth &&
          z + target.depth > part.z,
      );
      if (!overlaps) return { x, z, fits: true };
    }
  }

  return { x: 0, z: 0, fits: false };
}

export function autoArrangeRoomCabinets(
  cabinets: Cabinet[],
  room: RoomConfig,
  grid = 100,
): RoomAutoArrangeResult {
  const arranged: Cabinet[] = [];
  const unplacedIds: string[] = [];
  const byId = new Map<string, Cabinet>();
  const largestFirst = [...cabinets].sort(
    (a, b) => b.width * b.depth - a.width * a.depth,
  );

  for (const cabinet of largestFirst) {
    const placement = findRoomPlacement(cabinet, arranged, room, grid);
    if (!placement.fits) {
      unplacedIds.push(cabinet.id);
      continue;
    }

    const updated = {
      ...cabinet,
      plan: { ...cabinet.plan, x: placement.x, z: placement.z },
      layout: { x: placement.x, y: 0 },
    };
    arranged.push(updated);
    byId.set(updated.id, updated);
  }

  if (unplacedIds.length) return { cabinets, unplacedIds };
  return { cabinets: cabinets.map((cabinet) => byId.get(cabinet.id) ?? cabinet), unplacedIds };
}

export function getRoomPlacementIssues(cabinets: Cabinet[], room: RoomConfig): RoomPlacementIssue[] {
  const { width, depth } = getRoomDimensions(room);
  const placed = cabinets.map((cabinet) => ({ cabinet, ...footprint(cabinet) }));
  const issues: RoomPlacementIssue[] = [];

  for (let i = 0; i < placed.length; i++) {
    const current = placed[i];
    if (
      ![current.x, current.z, current.width, current.depth].every(Number.isFinite) ||
      current.width <= 0 ||
      current.depth <= 0 ||
      current.x < 0 ||
      current.z < 0 ||
      current.x + current.width > width ||
      current.z + current.depth > depth
    ) {
      issues.push({
        cabinetId: current.cabinet.id,
        kind: "outside-room",
        message: `${current.cabinet.name} has an invalid footprint or extends beyond the room boundary.`,
      });
    }

    for (let j = i + 1; j < placed.length; j++) {
      const other = placed[j];
      if (
        current.x < other.x + other.width &&
        current.x + current.width > other.x &&
        current.z < other.z + other.depth &&
        current.z + current.depth > other.z
      ) {
        issues.push({
          cabinetId: current.cabinet.id,
          kind: "overlap",
          message: `${current.cabinet.name} overlaps ${other.cabinet.name}.`,
        });
      }
    }
  }

  return issues;
}

export function canPlaceRoomCabinet(
  candidate: Cabinet,
  cabinets: Cabinet[],
  room: RoomConfig,
): boolean {
  const { width, depth } = getRoomDimensions(room);
  const candidateFootprint = footprint(candidate);
  if (
    ![candidateFootprint.x, candidateFootprint.z, candidateFootprint.width, candidateFootprint.depth].every(Number.isFinite) ||
    candidateFootprint.width <= 0 ||
    candidateFootprint.depth <= 0 ||
    candidateFootprint.x < 0 ||
    candidateFootprint.z < 0 ||
    candidateFootprint.x + candidateFootprint.width > width ||
    candidateFootprint.z + candidateFootprint.depth > depth
  ) return false;

  return cabinets.filter((cabinet) => cabinet.id !== candidate.id).every((cabinet) => {
    const other = footprint(cabinet);
    if (
      ![other.x, other.z, other.width, other.depth].every(Number.isFinite) ||
      other.width <= 0 ||
      other.depth <= 0
    ) return false;
    return candidateFootprint.x >= other.x + other.width ||
      candidateFootprint.x + candidateFootprint.width <= other.x ||
      candidateFootprint.z >= other.z + other.depth ||
      candidateFootprint.z + candidateFootprint.depth <= other.z;
  });
}

/* ================= Extended Room Planner CAD Helpers ================= */

import type { RoomOpening, RoomOpeningKind } from "../types";

export interface Point2D {
  x: number;
  y: number;
}

export interface SnapGuideLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: "wall" | "neighbor" | "align" | "ortho";
}

export interface SmartCabinetSnapResult {
  x: number;
  z: number;
  rotDeg: number;
  wallId?: string;
  snappedTo?: string;
  guides: SnapGuideLine[];
}

export interface CabinetClearanceDistances {
  leftMm: number | null;
  leftTargetLabel: string;
  leftLine: { x1: number; y1: number; x2: number; y2: number } | null;
  rightMm: number | null;
  rightTargetLabel: string;
  rightLine: { x1: number; y1: number; x2: number; y2: number } | null;
  backMm: number | null;
  backTargetLabel: string;
  backLine: { x1: number; y1: number; x2: number; y2: number } | null;
  frontMm: number | null;
  frontTargetLabel: string;
  frontLine: { x1: number; y1: number; x2: number; y2: number } | null;
}

export interface ExtendedRoomIssue {
  id: string;
  cabinetId: string;
  kind: "outside-room" | "overlap" | "opening-conflict";
  severity: "warn" | "err";
  message: string;
}

export function cabinetFootprint(cabinet: Cabinet): Footprint & { rotDeg: number } {
  const rotDeg = ((cabinet.plan?.rotDeg ?? 0) % 360 + 360) % 360;
  const swapped = Math.round(rotDeg / 90) % 2 !== 0;
  return {
    x: cabinet.plan?.x ?? cabinet.layout?.x ?? 0,
    z: cabinet.plan?.z ?? 0,
    width: swapped ? cabinet.depth : cabinet.width,
    depth: swapped ? cabinet.width : cabinet.depth,
    rotDeg,
  };
}

export function wallLength(wall: WallSegment): number {
  return Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
}

export function wallAngleDeg(wall: WallSegment): number {
  return (Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1) * 180) / Math.PI;
}

export function roomPolygonCentroid(walls: WallSegment[]): Point2D {
  if (!walls.length) return { x: 1800, y: 1500 };
  const pts = walls.flatMap((w) => [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]);
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

/** Unit tangent vector (tx, ty) and room-inward unit normal (nx, ny) for a wall segment. */
export function wallUnitAndNormal(wall: WallSegment, walls: WallSegment[]): {
  tx: number;
  ty: number;
  nx: number;
  ny: number;
  len: number;
} {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const tx = dx / len;
  const ty = dy / len;
  let nx = -ty;
  let ny = tx;
  const midX = (wall.x1 + wall.x2) / 2;
  const midY = (wall.y1 + wall.y2) / 2;
  const centroid = roomPolygonCentroid(walls);
  const toCenterX = centroid.x - midX;
  const toCenterY = centroid.y - midY;
  if (toCenterX * nx + toCenterY * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return { tx, ty, nx, ny, len };
}

export function createLShapeRoom(
  room: RoomConfig,
  opts: { width: number; depth: number; wingWidth?: number; wingDepth?: number; height: number },
): RoomConfig {
  const W = Math.max(1200, Math.min(50000, Math.round(opts.width)));
  const D = Math.max(1200, Math.min(50000, Math.round(opts.depth)));
  const wCut = Math.max(600, Math.min(W - 600, Math.round(opts.wingWidth ?? W * 0.45)));
  const dCut = Math.max(600, Math.min(D - 600, Math.round(opts.wingDepth ?? D * 0.45)));
  const H = Math.max(500, Math.min(10000, Math.round(opts.height)));
  const T = room.walls.find((w) => Number.isFinite(w.thickness) && w.thickness >= 20)?.thickness ?? 120;
  const pts: Point2D[] = [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: D },
    { x: wCut, y: D },
    { x: wCut, y: dCut },
    { x: 0, y: dCut },
  ];
  const walls: WallSegment[] = pts.map((p, i) => {
    const next = pts[(i + 1) % pts.length]!;
    return {
      id: `wall-l-${i + 1}`,
      label: `Wall ${i + 1}`,
      x1: p.x,
      y1: p.y,
      x2: next.x,
      y2: next.y,
      height: H,
      thickness: T,
    };
  });
  return { ...room, preset: "l-shape", walls, openings: [] };
}

export function createUShapeRoom(
  room: RoomConfig,
  opts: { width: number; depth: number; alcoveWidth?: number; alcoveDepth?: number; height: number },
): RoomConfig {
  const W = Math.max(1800, Math.min(50000, Math.round(opts.width)));
  const D = Math.max(1500, Math.min(50000, Math.round(opts.depth)));
  const H = Math.max(500, Math.min(10000, Math.round(opts.height)));
  const T = room.walls.find((w) => Number.isFinite(w.thickness) && w.thickness >= 20)?.thickness ?? 120;
  const sideWing = Math.max(600, Math.round((W - (opts.alcoveWidth ?? W * 0.42)) / 2));
  const bayDepth = Math.max(600, Math.min(D - 600, Math.round(opts.alcoveDepth ?? D * 0.48)));
  const pts: Point2D[] = [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: D },
    { x: W - sideWing, y: D },
    { x: W - sideWing, y: bayDepth },
    { x: sideWing, y: bayDepth },
    { x: sideWing, y: D },
    { x: 0, y: D },
  ];
  const walls: WallSegment[] = pts.map((p, i) => {
    const next = pts[(i + 1) % pts.length]!;
    return {
      id: `wall-u-${i + 1}`,
      label: `Wall ${i + 1}`,
      x1: p.x,
      y1: p.y,
      x2: next.x,
      y2: next.y,
      height: H,
      thickness: T,
    };
  });
  return { ...room, preset: "u-shape", walls, openings: [] };
}

export function createPolygonRoom(
  room: RoomConfig,
  points: Point2D[],
  height = 2400,
): RoomConfig {
  if (points.length < 3) return room;
  const H = Math.max(500, Math.min(10000, Math.round(height)));
  const T = room.walls.find((w) => Number.isFinite(w.thickness) && w.thickness >= 20)?.thickness ?? 120;
  const walls: WallSegment[] = points.map((p, i) => {
    const next = points[(i + 1) % points.length]!;
    return {
      id: `wall-poly-${i + 1}`,
      label: `Wall ${i + 1}`,
      x1: Math.round(p.x),
      y1: Math.round(p.y),
      x2: Math.round(next.x),
      y2: Math.round(next.y),
      height: H,
      thickness: T,
    };
  });
  return { ...room, preset: "custom", walls, openings: [] };
}

/** Detect whether walls form a closed polygon loop (>= 3 walls) and return ordered floor polygon points. */
export function detectClosedRoomLoop(walls: WallSegment[], tolMm = 20): Point2D[] | null {
  if (walls.length < 3) return null;
  const remaining = [...walls];
  const first = remaining.shift()!;
  const poly: Point2D[] = [{ x: first.x1, y: first.y1 }, { x: first.x2, y: first.y2 }];
  let guard = 0;
  while (remaining.length > 0 && guard++ < 64) {
    const tip = poly[poly.length - 1]!;
    let matchIdx = -1;
    let flip = false;
    for (let i = 0; i < remaining.length; i++) {
      const w = remaining[i]!;
      if (Math.hypot(w.x1 - tip.x, w.y1 - tip.y) <= tolMm) {
        matchIdx = i;
        flip = false;
        break;
      }
      if (Math.hypot(w.x2 - tip.x, w.y2 - tip.y) <= tolMm) {
        matchIdx = i;
        flip = true;
        break;
      }
    }
    if (matchIdx < 0) return null;
    const nextWall = remaining.splice(matchIdx, 1)[0]!;
    const endPt = flip ? { x: nextWall.x1, y: nextWall.y1 } : { x: nextWall.x2, y: nextWall.y2 };
    if (remaining.length === 0) {
      if (Math.hypot(endPt.x - poly[0]!.x, endPt.y - poly[0]!.y) <= tolMm) {
        return poly;
      }
      return null;
    }
    poly.push(endPt);
  }
  return null;
}

export function clampOpeningToWall(opening: RoomOpening, wall: WallSegment): RoomOpening {
  const len = Math.max(100, wallLength(wall));
  const widthMm = Math.max(300, Math.min(Math.round(opening.widthMm), Math.round(len - 20)));
  const maxOffset = Math.max(0, Math.round(len - widthMm));
  const offsetMm = Math.max(0, Math.min(maxOffset, Math.round(opening.offsetMm)));
  const heightMm = Math.max(300, Math.min(Math.round(opening.heightMm), Math.round(wall.height)));
  const sillMm = Math.max(0, Math.min(Math.round(opening.sillMm), Math.max(0, Math.round(wall.height - heightMm))));
  return {
    ...opening,
    widthMm,
    offsetMm,
    heightMm,
    sillMm,
  };
}

export function createRoomOpening(
  wall: WallSegment,
  kind: RoomOpeningKind,
  offsetMm?: number,
): RoomOpening {
  const len = Math.max(100, wallLength(wall));
  const defWidth = kind === "window" ? Math.min(1200, Math.round(len * 0.6)) : kind === "archway" ? Math.min(1100, Math.round(len * 0.6)) : Math.min(900, Math.round(len * 0.6));
  const rawOffset = offsetMm ?? Math.max(0, (len - defWidth) / 2);
  const opening: RoomOpening = {
    id: `open-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    wallId: wall.id,
    kind,
    offsetMm: rawOffset,
    widthMm: defWidth,
    heightMm: kind === "window" ? 1100 : 2100,
    sillMm: kind === "window" ? 900 : 0,
    swing: kind === "door" ? "left" : undefined,
    openInward: true,
    label: kind === "door" ? "Door" : kind === "window" ? "Window" : "Archway",
  };
  return clampOpeningToWall(opening, wall);
}

/** Resize a wall segment cleanly while optionally updating any wall vertices sharing the moved endpoint. */
export function resizeWallSegment(
  room: RoomConfig,
  wallId: string,
  newLengthMm: number,
  anchor: "start" | "end" = "start",
  moveConnected = true,
): RoomConfig {
  const target = room.walls.find((w) => w.id === wallId);
  if (!target || !Number.isFinite(newLengthMm) || newLengthMm < 200) return room;
  const curLen = wallLength(target);
  if (curLen < 1) return room;
  const ux = (target.x2 - target.x1) / curLen;
  const uy = (target.y2 - target.y1) / curLen;

  const oldPt = anchor === "start" ? { x: target.x2, y: target.y2 } : { x: target.x1, y: target.y1 };
  const newPt = anchor === "start"
    ? { x: Math.round(target.x1 + ux * newLengthMm), y: Math.round(target.y1 + uy * newLengthMm) }
    : { x: Math.round(target.x2 - ux * newLengthMm), y: Math.round(target.y2 - uy * newLengthMm) };

  const dx = newPt.x - oldPt.x;
  const dy = newPt.y - oldPt.y;

  const nextWalls = room.walls.map((w) => {
    if (w.id === wallId) {
      return anchor === "start" ? { ...w, x2: newPt.x, y2: newPt.y } : { ...w, x1: newPt.x, y1: newPt.y };
    }
    if (!moveConnected) return w;
    let nextW = w;
    if (Math.hypot(w.x1 - oldPt.x, w.y1 - oldPt.y) <= 15) {
      nextW = { ...nextW, x1: w.x1 + dx, y1: w.y1 + dy };
    }
    if (Math.hypot(w.x2 - oldPt.x, w.y2 - oldPt.y) <= 15) {
      nextW = { ...nextW, x2: w.x2 + dx, y2: w.y2 + dy };
    }
    return nextW;
  });

  const wallMap = new Map(nextWalls.map((w) => [w.id, w]));
  const nextOpenings = (room.openings ?? []).map((op) => {
    const w = wallMap.get(op.wallId);
    return w ? clampOpeningToWall(op, w) : op;
  });
  return { ...room, preset: "custom", walls: nextWalls, openings: nextOpenings };
}

export function moveWallEndpoint(
  room: RoomConfig,
  wallId: string,
  end: "start" | "end",
  x: number,
  y: number,
  moveConnected = true,
): RoomConfig {
  const target = room.walls.find((w) => w.id === wallId);
  if (!target) return room;
  const oldX = end === "start" ? target.x1 : target.x2;
  const oldY = end === "start" ? target.y1 : target.y2;
  const nx = Math.round(x);
  const ny = Math.round(y);
  const nextWalls = room.walls.map((w) => {
    if (w.id === wallId) {
      return end === "start" ? { ...w, x1: nx, y1: ny } : { ...w, x2: nx, y2: ny };
    }
    if (!moveConnected) return w;
    let nw = w;
    if (Math.hypot(w.x1 - oldX, w.y1 - oldY) <= 15) nw = { ...nw, x1: nx, y1: ny };
    if (Math.hypot(w.x2 - oldX, w.y2 - oldY) <= 15) nw = { ...nw, x2: nx, y2: ny };
    return nw;
  });
  const wallMap = new Map(nextWalls.map((w) => [w.id, w]));
  return {
    ...room,
    preset: "custom",
    walls: nextWalls,
    openings: (room.openings ?? []).map((op) => {
      const w = wallMap.get(op.wallId);
      return w ? clampOpeningToWall(op, w) : op;
    }),
  };
}

export function splitWallSegment(room: RoomConfig, wallId: string): RoomConfig {
  const target = room.walls.find((w) => w.id === wallId);
  if (!target) return room;
  const len = wallLength(target);
  if (len < 400) return room;
  const mx = Math.round((target.x1 + target.x2) / 2);
  const my = Math.round((target.y1 + target.y2) / 2);
  const w1: WallSegment = {
    ...target,
    id: `${target.id}-a-${Date.now().toString(36).slice(-3)}`,
    label: `${target.label || "Wall"} A`,
    x2: mx,
    y2: my,
  };
  const w2: WallSegment = {
    ...target,
    id: `${target.id}-b-${Date.now().toString(36).slice(-3)}`,
    label: `${target.label || "Wall"} B`,
    x1: mx,
    y1: my,
  };
  const idx = room.walls.findIndex((w) => w.id === wallId);
  const nextWalls = [...room.walls];
  nextWalls.splice(idx, 1, w1, w2);
  const halfLen = len / 2;
  const nextOpenings = (room.openings ?? [])
    .map((op) => {
      if (op.wallId !== wallId) return op;
      if (op.offsetMm + op.widthMm / 2 <= halfLen) {
        return clampOpeningToWall({ ...op, wallId: w1.id }, w1);
      }
      return clampOpeningToWall({ ...op, wallId: w2.id, offsetMm: Math.max(0, op.offsetMm - halfLen) }, w2);
    });
  return { ...room, preset: "custom", walls: nextWalls, openings: nextOpenings };
}

export function deleteWallSegment(room: RoomConfig, wallId: string): RoomConfig {
  return {
    ...room,
    preset: "custom",
    walls: room.walls.filter((w) => w.id !== wallId),
    openings: (room.openings ?? []).filter((op) => op.wallId !== wallId),
  };
}

export function snapWallDrawPoint(
  raw: Point2D,
  anchor: Point2D | null,
  walls: WallSegment[],
  gridMm = 25,
  enableOrtho = true,
): { point: Point2D; snappedKind: "endpoint" | "ortho" | "grid"; snapLabel: string | null } {
  // 1. Endpoint snap to any existing wall endpoint
  const ENDPOINT_TOL = 90;
  let bestPt: Point2D | null = null;
  let bestDist = ENDPOINT_TOL;
  for (const w of walls) {
    for (const ep of [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]) {
      const d = Math.hypot(raw.x - ep.x, raw.y - ep.y);
      if (d < bestDist) {
        bestDist = d;
        bestPt = ep;
      }
    }
  }
  if (bestPt) {
    return { point: { x: Math.round(bestPt.x), y: Math.round(bestPt.y) }, snappedKind: "endpoint", snapLabel: "Corner Snap" };
  }

  // 2. Ortho H/V lock when drawing from anchor
  let px = raw.x;
  let py = raw.y;
  let orthoHit = false;
  if (enableOrtho && anchor) {
    const dx = Math.abs(raw.x - anchor.x);
    const dy = Math.abs(raw.y - anchor.y);
    if (dx < 95 && dy >= 95) {
      px = anchor.x;
      orthoHit = true;
    } else if (dy < 95 && dx >= 95) {
      py = anchor.y;
      orthoHit = true;
    }
  }

  // 3. Grid quantization
  const step = Math.max(1, gridMm);
  const gx = orthoHit && anchor && px === anchor.x ? px : Math.round(px / step) * step;
  const gy = orthoHit && anchor && py === anchor.y ? py : Math.round(py / step) * step;
  return {
    point: { x: Math.round(gx), y: Math.round(gy) },
    snappedKind: orthoHit ? "ortho" : "grid",
    snapLabel: orthoHit ? "Ortho 90°" : null,
  };
}

/** Smart wall, neighbor cabinet, alignment & grid snapping for moving/dropping cabinets. */
export function snapCabinetInRoom(
  cabinet: Cabinet,
  rawX: number,
  rawZ: number,
  cabinets: Cabinet[],
  room: RoomConfig,
  opts?: { currentRotDeg?: number; autoRotateToWall?: boolean },
): SmartCabinetSnapResult {
  let rotDeg = ((opts?.currentRotDeg ?? cabinet.plan?.rotDeg ?? 0) % 360 + 360) % 360;
  let swapped = Math.round(rotDeg / 90) % 2 !== 0;
  let w = swapped ? cabinet.depth : cabinet.width;
  let d = swapped ? cabinet.width : cabinet.depth;

  const gridStep = room.snapToGrid !== false ? Math.max(1, room.snapGridMm ?? 25) : 1;
  const clearance = Math.max(0, room.cabinetClearanceMm ?? 0);
  const WALL_SNAP_TOL = 120;
  const NEIGHBOR_SNAP_TOL = 95;
  const guides: SnapGuideLine[] = [];

  let x = Math.round(rawX / gridStep) * gridStep;
  let z = Math.round(rawZ / gridStep) * gridStep;
  let wallId: string | undefined = cabinet.plan?.wallId;
  let snappedTo: string | undefined;

  const others = cabinets
    .filter((c) => c.id !== cabinet.id)
    .map((c) => ({ cab: c, ...cabinetFootprint(c) }));

  // Wall snapping + smart rotation to face interior of room (+ dual-wall corner snapping)
  if (room.snapToWall && room.walls.length > 0) {
    const CORNER_SNAP_TOL = 65;
    const cx = rawX + w / 2;
    const cz = rawZ + d / 2;
    const centroid = roomPolygonCentroid(room.walls);

    type HMatch = {
      dist: number;
      wy: number;
      minWX: number;
      maxWX: number;
      wallInteriorSouth: boolean;
      targetRot: number;
      wall: (typeof room.walls)[number];
    };
    type VMatch = {
      dist: number;
      wx: number;
      minWY: number;
      maxWY: number;
      wallInteriorEast: boolean;
      targetRot: number;
      wall: (typeof room.walls)[number];
    };

    let bestH: HMatch | null = null;
    let bestV: VMatch | null = null;

    for (const wall of room.walls) {
      const isH = Math.abs(wall.y1 - wall.y2) <= 10;
      const isV = Math.abs(wall.x1 - wall.x2) <= 10;
      if (isH) {
        const wy = (wall.y1 + wall.y2) / 2;
        const minWX = Math.min(wall.x1, wall.x2);
        const maxWX = Math.max(wall.x1, wall.x2);
        if (cx < minWX - 120 || cx > maxWX + 120) continue;
        const wallInteriorSouth = centroid.y >= wy;
        const distTopEdge = Math.abs(rawZ - wy);
        const distBotEdge = Math.abs(rawZ + d - wy);
        const dist = wallInteriorSouth ? distTopEdge : distBotEdge;
        if (dist < WALL_SNAP_TOL && (!bestH || dist < bestH.dist)) {
          bestH = {
            dist,
            wy,
            minWX,
            maxWX,
            wallInteriorSouth,
            targetRot: wallInteriorSouth ? 0 : 180,
            wall,
          };
        }
      } else if (isV) {
        const wx = (wall.x1 + wall.x2) / 2;
        const minWY = Math.min(wall.y1, wall.y2);
        const maxWY = Math.max(wall.y1, wall.y2);
        if (cz < minWY - 120 || cz > maxWY + 120) continue;
        const wallInteriorEast = centroid.x >= wx;
        const distLeftEdge = Math.abs(rawX - wx);
        const distRightEdge = Math.abs(rawX + w - wx);
        const dist = wallInteriorEast ? distLeftEdge : distRightEdge;
        if (dist < WALL_SNAP_TOL && (!bestV || dist < bestV.dist)) {
          bestV = {
            dist,
            wx,
            minWY,
            maxWY,
            wallInteriorEast,
            targetRot: wallInteriorEast ? 90 : 270,
            wall,
          };
        }
      }
    }

    const hPrimary = bestH && (!bestV || bestH.dist <= bestV.dist);
    const vPrimary = bestV && (!bestH || bestV.dist < bestH.dist);

    if (hPrimary && bestH) {
      if (opts?.autoRotateToWall) {
        rotDeg = bestH.targetRot;
        swapped = Math.round(rotDeg / 90) % 2 !== 0;
        w = swapped ? cabinet.depth : cabinet.width;
        d = swapped ? cabinet.width : cabinet.depth;
      }
      z = Math.round(bestH.wallInteriorSouth ? bestH.wy : bestH.wy - d);
      wallId = bestH.wall.id;
      snappedTo = bestH.wall.label || "Wall";
      guides.push({ x1: bestH.minWX, y1: bestH.wy, x2: bestH.maxWX, y2: bestH.wy, kind: "wall" });

      if (bestV && bestV.dist <= CORNER_SNAP_TOL) {
        x = Math.round(bestV.wallInteriorEast ? bestV.wx : bestV.wx - w);
        guides.push({ x1: bestV.wx, y1: bestV.minWY, x2: bestV.wx, y2: bestV.maxWY, kind: "wall" });
      }
    } else if (vPrimary && bestV) {
      if (opts?.autoRotateToWall) {
        rotDeg = bestV.targetRot;
        swapped = Math.round(rotDeg / 90) % 2 !== 0;
        w = swapped ? cabinet.depth : cabinet.width;
        d = swapped ? cabinet.width : cabinet.depth;
      }
      x = Math.round(bestV.wallInteriorEast ? bestV.wx : bestV.wx - w);
      wallId = bestV.wall.id;
      snappedTo = bestV.wall.label || "Wall";
      guides.push({ x1: bestV.wx, y1: bestV.minWY, x2: bestV.wx, y2: bestV.maxWY, kind: "wall" });

      if (bestH && bestH.dist <= CORNER_SNAP_TOL) {
        z = Math.round(bestH.wallInteriorSouth ? bestH.wy : bestH.wy - d);
        guides.push({ x1: bestH.minWX, y1: bestH.wy, x2: bestH.maxWX, y2: bestH.wy, kind: "wall" });
      }
    }
  }

  // Neighbor cabinet snapping (adjacent flush + clearance & edge alignment)
  if (room.snapToNeighbor && others.length > 0) {
    let bestXDist = NEIGHBOR_SNAP_TOL;
    let snappedXVal: number | null = null;
    let snappedXGuide: SnapGuideLine | null = null;
    let bestZDist = NEIGHBOR_SNAP_TOL;
    let snappedZVal: number | null = null;
    let snappedZGuide: SnapGuideLine | null = null;

    for (const o of others) {
      const zOverlap = z < o.z + o.depth + 80 && z + d > o.z - 80;
      const xOverlap = x < o.x + o.width + 80 && x + w > o.x - 80;

      if (zOverlap) {
        // Snap left of candidate to right of other (+ clearance)
        const snapRight = o.x + o.width + clearance;
        if (Math.abs(x - snapRight) < bestXDist) {
          bestXDist = Math.abs(x - snapRight);
          snappedXVal = snapRight;
          snappedXGuide = { x1: o.x + o.width, y1: Math.min(z, o.z), x2: o.x + o.width, y2: Math.max(z + d, o.z + o.depth), kind: "neighbor" };
          snappedTo = snappedTo ? `${snappedTo} + ${o.cab.name}` : o.cab.name;
        }
        // Snap right of candidate to left of other (- clearance)
        const snapLeft = o.x - w - clearance;
        if (Math.abs(x - snapLeft) < bestXDist) {
          bestXDist = Math.abs(x - snapLeft);
          snappedXVal = snapLeft;
          snappedXGuide = { x1: o.x, y1: Math.min(z, o.z), x2: o.x, y2: Math.max(z + d, o.z + o.depth), kind: "neighbor" };
          snappedTo = snappedTo ? `${snappedTo} + ${o.cab.name}` : o.cab.name;
        }
        // Align Z edges cleanly with neighbor
        if (Math.abs(z - o.z) < 40 && Math.abs(z - o.z) < bestZDist) {
          bestZDist = Math.abs(z - o.z);
          snappedZVal = o.z;
          snappedZGuide = { x1: Math.min(x, o.x), y1: o.z, x2: Math.max(x + w, o.x + o.width), y2: o.z, kind: "align" };
        }
      }

      if (xOverlap) {
        const snapBelow = o.z + o.depth + clearance;
        if (Math.abs(z - snapBelow) < bestZDist) {
          bestZDist = Math.abs(z - snapBelow);
          snappedZVal = snapBelow;
          snappedZGuide = { x1: Math.min(x, o.x), y1: o.z + o.depth, x2: Math.max(x + w, o.x + o.width), y2: o.z + o.depth, kind: "neighbor" };
          snappedTo = snappedTo ? `${snappedTo} + ${o.cab.name}` : o.cab.name;
        }
        const snapAbove = o.z - d - clearance;
        if (Math.abs(z - snapAbove) < bestZDist) {
          bestZDist = Math.abs(z - snapAbove);
          snappedZVal = snapAbove;
          snappedZGuide = { x1: Math.min(x, o.x), y1: o.z, x2: Math.max(x + w, o.x + o.width), y2: o.z, kind: "neighbor" };
          snappedTo = snappedTo ? `${snappedTo} + ${o.cab.name}` : o.cab.name;
        }
        if (Math.abs(x - o.x) < 40 && Math.abs(x - o.x) < bestXDist) {
          bestXDist = Math.abs(x - o.x);
          snappedXVal = o.x;
          snappedXGuide = { x1: o.x, y1: Math.min(z, o.z), x2: o.x, y2: Math.max(z + d, o.z + o.depth), kind: "align" };
        }
      }
    }
    if (snappedXVal !== null) x = Math.round(snappedXVal);
    if (snappedZVal !== null) z = Math.round(snappedZVal);
    if (snappedXGuide) guides.push(snappedXGuide);
    if (snappedZGuide) guides.push(snappedZGuide);
  }

  return { x: Math.round(x), z: Math.round(z), rotDeg, wallId, snappedTo, guides };
}

/** Compute live clearance distances from a selected cabinet to nearest neighbors and walls. */
export function computeCabinetDistances(
  target: Cabinet,
  cabinets: Cabinet[],
  room: RoomConfig,
): CabinetClearanceDistances {
  const fp = cabinetFootprint(target);
  const midY = fp.z + fp.depth / 2;
  const midX = fp.x + fp.width / 2;

  let leftMm: number | null = null;
  let leftLabel = "Wall";
  let leftLine: CabinetClearanceDistances["leftLine"] = null;
  let rightMm: number | null = null;
  let rightLabel = "Wall";
  let rightLine: CabinetClearanceDistances["rightLine"] = null;
  let backMm: number | null = null;
  let backLabel = "Wall";
  let backLine: CabinetClearanceDistances["backLine"] = null;
  let frontMm: number | null = null;
  let frontLabel = "Wall";
  let frontLine: CabinetClearanceDistances["frontLine"] = null;

  for (const wall of room.walls) {
    if (Math.abs(wall.x1 - wall.x2) <= 12) {
      const wx = (wall.x1 + wall.x2) / 2;
      const minY = Math.min(wall.y1, wall.y2);
      const maxY = Math.max(wall.y1, wall.y2);
      if (fp.z + fp.depth > minY && fp.z < maxY) {
        if (wx <= fp.x + 1) {
          const dist = Math.round(fp.x - wx);
          if (leftMm === null || dist < leftMm) {
            leftMm = dist;
            leftLabel = wall.label || "Left wall";
            leftLine = { x1: wx, y1: midY, x2: fp.x, y2: midY };
          }
        }
        if (wx >= fp.x + fp.width - 1) {
          const dist = Math.round(wx - (fp.x + fp.width));
          if (rightMm === null || dist < rightMm) {
            rightMm = dist;
            rightLabel = wall.label || "Right wall";
            rightLine = { x1: fp.x + fp.width, y1: midY, x2: wx, y2: midY };
          }
        }
      }
    } else if (Math.abs(wall.y1 - wall.y2) <= 12) {
      const wy = (wall.y1 + wall.y2) / 2;
      const minX = Math.min(wall.x1, wall.x2);
      const maxX = Math.max(wall.x1, wall.x2);
      if (fp.x + fp.width > minX && fp.x < maxX) {
        if (wy <= fp.z + 1) {
          const dist = Math.round(fp.z - wy);
          if (backMm === null || dist < backMm) {
            backMm = dist;
            backLabel = wall.label || "Back wall";
            backLine = { x1: midX, y1: wy, x2: midX, y2: fp.z };
          }
        }
        if (wy >= fp.z + fp.depth - 1) {
          const dist = Math.round(wy - (fp.z + fp.depth));
          if (frontMm === null || dist < frontMm) {
            frontMm = dist;
            frontLabel = wall.label || "Front wall";
            frontLine = { x1: midX, y1: fp.z + fp.depth, x2: midX, y2: wy };
          }
        }
      }
    }
  }

  for (const otherCab of cabinets) {
    if (otherCab.id === target.id) continue;
    const o = cabinetFootprint(otherCab);
    if (fp.z + fp.depth > o.z && fp.z < o.z + o.depth) {
      if (o.x + o.width <= fp.x + 1) {
        const dist = Math.round(fp.x - (o.x + o.width));
        if (leftMm === null || dist < leftMm) {
          leftMm = dist;
          leftLabel = otherCab.name;
          leftLine = { x1: o.x + o.width, y1: midY, x2: fp.x, y2: midY };
        }
      }
      if (o.x >= fp.x + fp.width - 1) {
        const dist = Math.round(o.x - (fp.x + fp.width));
        if (rightMm === null || dist < rightMm) {
          rightMm = dist;
          rightLabel = otherCab.name;
          rightLine = { x1: fp.x + fp.width, y1: midY, x2: o.x, y2: midY };
        }
      }
    }
    if (fp.x + fp.width > o.x && fp.x < o.x + o.width) {
      if (o.z + o.depth <= fp.z + 1) {
        const dist = Math.round(fp.z - (o.z + o.depth));
        if (backMm === null || dist < backMm) {
          backMm = dist;
          backLabel = otherCab.name;
          backLine = { x1: midX, y1: o.z + o.depth, x2: midX, y2: fp.z };
        }
      }
      if (o.z >= fp.z + fp.depth - 1) {
        const dist = Math.round(o.z - (fp.z + fp.depth));
        if (frontMm === null || dist < frontMm) {
          frontMm = dist;
          frontLabel = otherCab.name;
          frontLine = { x1: midX, y1: fp.z + fp.depth, x2: midX, y2: o.z };
        }
      }
    }
  }

  return {
    leftMm,
    leftTargetLabel: leftLabel,
    leftLine,
    rightMm,
    rightTargetLabel: rightLabel,
    rightLine,
    backMm,
    backTargetLabel: backLabel,
    backLine,
    frontMm,
    frontTargetLabel: frontLabel,
    frontLine,
  };
}

/** Detect overlaps, out-of-bounds placements, and door/window collisions. */
export function detectRoomIssuesExtended(cabinets: Cabinet[], room: RoomConfig): ExtendedRoomIssue[] {
  const baseIssues = getRoomPlacementIssues(cabinets, room).map<ExtendedRoomIssue>((issue, i) => ({
    id: `base-${issue.cabinetId}-${i}`,
    cabinetId: issue.cabinetId,
    kind: issue.kind,
    severity: "err",
    message: issue.message,
  }));

  const openings = room.openings ?? [];
  if (!openings.length) return baseIssues;

  const wallMap = new Map(room.walls.map((w) => [w.id, w]));
  for (const cab of cabinets) {
    const fp = cabinetFootprint(cab);
    const cabElevationTop = (cab.layout?.y ?? 0) + cab.height;
    for (const op of openings) {
      const wall = wallMap.get(op.wallId);
      if (!wall) continue;
      // Windows allow low base cabinets under the sill!
      if (op.kind === "window" && cabElevationTop <= op.sillMm) continue;
      const len = Math.max(1, wallLength(wall));
      const ux = (wall.x2 - wall.x1) / len;
      const uy = (wall.y2 - wall.y1) / len;
      const ox1 = wall.x1 + ux * op.offsetMm;
      const oy1 = wall.y1 + uy * op.offsetMm;
      const ox2 = wall.x1 + ux * (op.offsetMm + op.widthMm);
      const oy2 = wall.y1 + uy * (op.offsetMm + op.widthMm);
      const minOX = Math.min(ox1, ox2);
      const maxOX = Math.max(ox1, ox2);
      const minOY = Math.min(oy1, oy2);
      const maxOY = Math.max(oy1, oy2);
      const pad = op.kind === "door" ? 420 : 140;
      if (
        fp.x < maxOX + 20 &&
        fp.x + fp.width > minOX - 20 &&
        fp.z < maxOY + pad &&
        fp.z + fp.depth > minOY - pad
      ) {
        // Check axis-aligned proximity closely
        const nearH = Math.abs(wall.y1 - wall.y2) <= 12 && Math.min(Math.abs(fp.z - minOY), Math.abs(fp.z + fp.depth - minOY)) < pad && fp.x < maxOX - 5 && fp.x + fp.width > minOX + 5;
        const nearV = Math.abs(wall.x1 - wall.x2) <= 12 && Math.min(Math.abs(fp.x - minOX), Math.abs(fp.x + fp.width - minOX)) < pad && fp.z < maxOY - 5 && fp.z + fp.depth > minOY + 5;
        if (nearH || nearV) {
          baseIssues.push({
            id: `open-${cab.id}-${op.id}`,
            cabinetId: cab.id,
            kind: "opening-conflict",
            severity: "warn",
            message: `${cab.name} conflicts with ${op.label || op.kind} on ${wall.label || "wall"}.`,
          });
        }
      }
    }
  }
  return baseIssues;
}

