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
