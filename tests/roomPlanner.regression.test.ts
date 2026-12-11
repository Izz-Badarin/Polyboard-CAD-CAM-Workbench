import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, makeCabinet } from "../src/lib/defaults";
import {
  autoArrangeRoomCabinets,
  canPlaceRoomCabinet,
  createRectangularRoom,
  findRoomPlacement,
  getRoomDimensions,
  getRoomPlacementIssues,
} from "../src/lib/roomPlanner";
import { defaultRoomConfig } from "../src/lib/polyboard";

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

console.log("PASS room planner: dimensions, placement, overlap, boundary, and auto-arrange checks");
