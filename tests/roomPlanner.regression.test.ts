import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, makeCabinet } from "../src/lib/defaults";
import {
  autoArrangeRoomCabinets,
  canPlaceRoomCabinet,
  computeCabinetDistances,
  createLShapeRoom,
  createPolygonRoom,
  createRectangularRoom,
  createRoomOpening,
  createUShapeRoom,
  detectClosedRoomLoop,
  detectRoomIssuesExtended,
  findRoomPlacement,
  getRoomDimensions,
  getRoomPlacementIssues,
  resizeWallSegment,
  snapCabinetInRoom,
} from "../src/lib/roomPlanner";
import { defaultRoomConfig, migrateRoomConfig } from "../src/lib/polyboard";

const room = createRectangularRoom(defaultRoomConfig("straight"), {
  width: 3600,
  depth: 3000,
  height: 2700,
});

assert.deepEqual(getRoomDimensions(room), { width: 3600, depth: 3000, height: 2700 });
assert.equal(room.walls.length, 4, "a rectangular room has four walls");
assert.throws(
  () => createRectangularRoom(room, { width: 400, depth: 3000, height: 2700 }),
  /between 500 mm and 50,000 mm/,
  "room dimensions reject physically invalid values",
);

const first = makeCabinet("base", 600, 720, 560, "Base 1", DEFAULT_SETTINGS);
first.plan = { x: 0, z: 0 };
const second = makeCabinet("base", 600, 720, 560, "Base 2", DEFAULT_SETTINGS);

assert.deepEqual(findRoomPlacement(second, [first], room), { x: 600, z: 0, fits: true });

second.plan = { x: 600, z: 0 };
assert.deepEqual(getRoomPlacementIssues([first, second], room), [], "touching cabinet edges do not count as overlap");
second.plan = { x: 300, z: 0 };
assert.equal(getRoomPlacementIssues([first, second], room)[0]?.kind, "overlap");
assert.equal(canPlaceRoomCabinet({ ...second, plan: { x: 100, z: 0 } }, [first], room), false);
assert.equal(canPlaceRoomCabinet({ ...second, plan: { x: 600, z: 0 } }, [first], room), true);
second.plan = { x: 3500, z: 0 };
assert.equal(getRoomPlacementIssues([second], room)[0]?.kind, "outside-room");

const overlapping = makeCabinet("base", 600, 720, 560, "Base 3", DEFAULT_SETTINGS);
overlapping.plan = { x: 0, z: 0 };
const autoArrangeResult = autoArrangeRoomCabinets([first, overlapping], room);
assert.deepEqual(autoArrangeResult.unplacedIds, [], "auto arrange fits cabinets when room space is available");
assert.deepEqual(
  getRoomPlacementIssues(autoArrangeResult.cabinets, room),
  [],
  "auto arrange removes existing overlaps",
);
assert.deepEqual(
  [autoArrangeResult.cabinets[0].plan?.x, autoArrangeResult.cabinets[1].plan?.x],
  [0, 600],
  "auto arrange preserves cabinet order while placing sequentially",
);

const tightRoom = createRectangularRoom(room, { width: 700, depth: 700, height: 2700 });
const tightRoomResult = autoArrangeRoomCabinets([first, overlapping], tightRoom);
assert.deepEqual(
  tightRoomResult.unplacedIds,
  [overlapping.id],
  "auto arrange reports cabinets that cannot fit",
);
assert.equal(
  tightRoomResult.cabinets[1].plan?.x,
  overlapping.plan?.x,
  "atomic auto arrange leaves the entire layout unchanged when any cabinet cannot fit",
);
assert.equal(tightRoomResult.cabinets[0].plan?.x, first.plan?.x, "atomic auto arrange does not partially move cabinets");

/* ---- Extended CAD Room Planner Workflow Checks ---- */

// Test A & B: L-shape, U-shape, custom polygon & closed loop detection
const lRoom = createLShapeRoom(room, { width: 4200, depth: 3600, height: 2600 });
assert.equal(lRoom.walls.length, 6, "L-shape room has 6 perimeter walls");
assert.equal(detectClosedRoomLoop(lRoom.walls)?.length, 6, "L-shape room forms a closed polygon loop");

const uRoom = createUShapeRoom(room, { width: 4400, depth: 3600, height: 2600 });
assert.equal(uRoom.walls.length, 8, "U-shape room has 8 perimeter walls");
assert.equal(detectClosedRoomLoop(uRoom.walls)?.length, 8, "U-shape room forms a closed polygon loop");

const polyRoom = createPolygonRoom(room, [
  { x: 0, y: 0 },
  { x: 3000, y: 0 },
  { x: 3000, y: 2000 },
  { x: 2000, y: 3000 },
  { x: 0, y: 3000 },
], 2500);
assert.equal(detectClosedRoomLoop(polyRoom.walls)?.length, 5, "custom polygon loop is closed");

// Test C: Door & window openings + sill clearance vs tall cabinet conflict detection
const frontWall = room.walls[0]!;
const rightWall = room.walls[1]!;
const door = createRoomOpening(rightWall, "door", 1000);
const win = createRoomOpening(frontWall, "window", 800);
const roomWithOpenings = { ...room, openings: [door, win] };

const lowUnderWindow = makeCabinet("base", 600, 720, 560, "Base Under Win", DEFAULT_SETTINGS);
lowUnderWindow.plan = { x: 900, z: 0, rotDeg: 0 };
assert.equal(
  detectRoomIssuesExtended([lowUnderWindow], roomWithOpenings).filter((i) => i.kind === "opening-conflict").length,
  0,
  "720mm base cabinet fits safely beneath a 900mm window sill",
);

const tallBlockingWindow = makeCabinet("tall", 600, 2100, 560, "Tall Blocking Win", DEFAULT_SETTINGS);
tallBlockingWindow.plan = { x: 900, z: 0, rotDeg: 0 };
assert.equal(
  detectRoomIssuesExtended([tallBlockingWindow], roomWithOpenings).some((i) => i.kind === "opening-conflict"),
  true,
  "2100mm tall cabinet placed across a 900mm window reports an opening conflict",
);

// Test D: Place 5 base cabinets sequentially along the north wall using smart snapping without overlap
const runCabinets = [];
for (let i = 0; i < 5; i++) {
  const cab = makeCabinet("base", 600, 720, 560, `Run ${i + 1}`, DEFAULT_SETTINGS);
  const snap = snapCabinetInRoom(cab, i * 600 + 35, 18, runCabinets, room, { autoRotateToWall: true });
  cab.plan = { x: snap.x, z: snap.z, rotDeg: snap.rotDeg, wallId: snap.wallId };
  cab.layout = { x: snap.x, y: 0 };
  runCabinets.push(cab);
}
assert.deepEqual(
  runCabinets.map((c) => c.plan?.x),
  [0, 600, 1200, 1800, 2400],
  "5 base cabinets snap flush at 0, 600, 1200, 1800, 2400 mm",
);
assert.deepEqual(getRoomPlacementIssues(runCabinets, room), [], "5 snapped base cabinets have zero overlaps");

// Test E: Wall resize updates connected vertices cleanly & distance readouts compute accurately
const resized = resizeWallSegment(room, "room-front", 4200, "start", true);
assert.equal(getRoomDimensions(resized).width, 4200, "resizing front wall updates room width and connected right wall");

const midCab = runCabinets[2]!;
const distances = computeCabinetDistances(midCab, runCabinets, room);
assert.equal(distances.leftMm, 0, "snapped middle cabinet has 0mm left clearance to neighbor");
assert.equal(distances.rightMm, 0, "snapped middle cabinet has 0mm right clearance to neighbor");
assert.equal(distances.backMm, 0, "snapped middle cabinet has 0mm back clearance to north wall");

// Test G: Project JSON migration roundtrip preserves openings and snap configuration
const serialized = JSON.stringify(roomWithOpenings);
const migrated = migrateRoomConfig(JSON.parse(serialized));
assert.equal(migrated.openings?.length, 2, "migrateRoomConfig preserves valid wall openings after JSON roundtrip");
assert.equal(migrated.snapGridMm, roomWithOpenings.snapGridMm, "migrateRoomConfig preserves grid snap step");

console.log("PASS room planner: dimensions, L/U/polygon shapes, openings, smart snapping, resize, distances, and roundtrip checks");
