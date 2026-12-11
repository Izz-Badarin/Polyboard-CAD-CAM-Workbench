import assert from "node:assert/strict";
import { createArtcamTdbProfile, parseArtcamTdb } from "../src/lib/artcamTdb";
import { ATC_OPERATION_TOOLING_RULES_ID } from "../src/lib/atcTools";
import { DEFAULT_SETTINGS, migrateSettings } from "../src/lib/defaults";

interface ToolFixture {
  name: string;
  description: string;
  diameter: number;
  stepOverMm: number;
  spindleSpeedRpm: number;
  feedRateMmPerSec: number;
  plungeRateMmPerSec: number;
}

function stringRecord(value: string): number[] {
  const characters = [...value];
  return [
    0xff, 0xfe, 0xff, characters.length,
    ...characters.flatMap((character) => {
      const code = character.charCodeAt(0);
      return [code & 0xff, code >> 8];
    }),
  ];
}

function tag(name: string, ...strings: string[]): number[] {
  return [...new TextEncoder().encode(name), ...strings.flatMap(stringRecord)];
}

function toolRecord(recordType: string, tools: ToolFixture[]): number[] {
  return [
    ...new TextEncoder().encode(recordType),
    ...tools.flatMap((tool) => {
      const parameters = new Uint8Array(120);
      const view = new DataView(parameters.buffer);
      view.setFloat64(0, tool.stepOverMm, true);
      view.setFloat64(8, tool.spindleSpeedRpm, true);
      view.setFloat64(16, tool.feedRateMmPerSec, true);
      view.setFloat64(24, tool.plungeRateMmPerSec, true);
      view.setUint32(32, 3, true);
      view.setFloat64(93, tool.diameter / 2, true);
      return [...stringRecord(tool.name), ...stringRecord(tool.description), ...parameters];
    }),
  ];
}

const bytes = new Uint8Array([
  ...tag("tpmDB_GroupStart", "ATC TOOLS", "Local database"),
  ...toolRecord("tpmDB_SlotDrillTool", [
    { name: "T3 End Mill 12.7 mm", description: "Primary end mill", diameter: 12.7, stepOverMm: 3.175, spindleSpeedRpm: 15000, feedRateMmPerSec: 100, plungeRateMmPerSec: 75 },
    { name: "T4 End Mill 4mm", description: "Fine end mill", diameter: 4, stepOverMm: 1.6, spindleSpeedRpm: 15000, feedRateMmPerSec: 100, plungeRateMmPerSec: 75 },
    { name: "T5 End Mill 5 mm", description: "Small end mill", diameter: 5, stepOverMm: 2, spindleSpeedRpm: 15000, feedRateMmPerSec: 100, plungeRateMmPerSec: 75 },
  ]),
  ...toolRecord("tpmDB_BallnoseTool", [
    { name: "T6 Ball Nose 6 mm", description: "Finish tool", diameter: 6, stepOverMm: 0.72, spindleSpeedRpm: 15000, feedRateMmPerSec: 100, plungeRateMmPerSec: 75 },
  ]),
  ...toolRecord("tpmDB_RoundoverTool", [
    { name: "T9 Roundover 9.525mm", description: "Edge tool", diameter: 9.525, stepOverMm: 0.667, spindleSpeedRpm: 15000, feedRateMmPerSec: 200, plungeRateMmPerSec: 70 },
    { name: "T10 End Mill 19.05 mm", description: "Large end mill", diameter: 19.05, stepOverMm: 6.668, spindleSpeedRpm: 15000, feedRateMmPerSec: 200, plungeRateMmPerSec: 100 },
  ]),
  ...toolRecord("tpmDB_VBitTool", [
    { name: "T11 V-Bit 32 mm 90 degree", description: "Engraving tool", diameter: 32, stepOverMm: 7.5, spindleSpeedRpm: 15000, feedRateMmPerSec: 100, plungeRateMmPerSec: 50 },
    { name: "T12 HAND38", description: "Handle cutter", diameter: 38, stepOverMm: 13.3, spindleSpeedRpm: 15000, feedRateMmPerSec: 100, plungeRateMmPerSec: 50 },
    { name: "Ball 19.05", description: "Unassigned library cutter", diameter: 19.05, stepOverMm: 2.286, spindleSpeedRpm: 15000, feedRateMmPerSec: 100, plungeRateMmPerSec: 50 },
  ]),
  ...tag("tpmDB_GroupEnd"),
]);

const groups = parseArtcamTdb(bytes);
assert.equal(groups[0].name, "ATC TOOLS");
assert.equal(groups[0].notes, "Local database");
assert.equal(groups[0].tools.length, 9, "multiple tool entries in one ArtCAM record type must all be retained");
assert.deepEqual(groups[0].tools.map(({ slotNumber }) => slotNumber), [3, 4, 5, 6, 9, 10, 11, 12, null]);
assert.deepEqual(groups[0].tools.map(({ toolShape }) => toolShape), [
  "end-mill", "end-mill", "end-mill", "ball-nose", "roundover",
  "end-mill", "v-bit", "hand", "ball-nose",
]);
assert.deepEqual(
  groups[0].tools[0] && {
    stepOverMm: groups[0].tools[0].stepOverMm,
    spindleSpeedRpm: groups[0].tools[0].spindleSpeedRpm,
    feedRateMmPerSec: groups[0].tools[0].feedRateMmPerSec,
    plungeRateMmPerSec: groups[0].tools[0].plungeRateMmPerSec,
    fluteCount: groups[0].tools[0].fluteCount,
  },
  { stepOverMm: 3.175, spindleSpeedRpm: 15000, feedRateMmPerSec: 100, plungeRateMmPerSec: 75, fluteCount: 3 },
);

const profile = createArtcamTdbProfile(groups[0], "local-atc", "Local.tdb");
assert.equal(profile.activeCutToolNumber, 4);
assert.equal(profile.activeDrillToolNumber, 0);
assert.equal(profile.tools[2].enabled, true);
assert.equal(profile.tools[2].toolShape, "end-mill");
assert.equal(profile.tools[2].sourceRecordType, "tpmDB_SlotDrillTool");
assert.equal(profile.tools[2].diameter, 12.7);
assert.equal(profile.tools[2].sourceStepOverMm, 3.175);
assert.equal(profile.tools[2].stepOverPercent, 25);
assert.equal(profile.tools[2].spindleSpeed, 15000);
assert.equal(profile.tools[2].feedRate, 6000, "source mm/sec converts to the app's mm/min rate");
assert.equal(profile.tools[2].plungeRate, 4500);
assert.equal(profile.tools[3].enabled, true, "T4 is preserved when it shares a SlotDrillTool block");
assert.deepEqual(
  profile.tools.filter((tool) => tool.enabled).map((tool) => tool.toolNumber),
  [3, 4, 5, 10],
);
assert.equal(profile.operationToolingId, ATC_OPERATION_TOOLING_RULES_ID, "a known T4/T5 end-mill pair receives the cabinet operation map");
assert.equal(profile.tools[5].enabled, false, "ball-nose geometry is listed but disabled for the 2D production toolpath");
assert.equal(profile.tools[8].enabled, false, "roundover geometry is listed but disabled for the 2D production toolpath");
const migratedProfile = migrateSettings({
  ...DEFAULT_SETTINGS,
  machineProfiles: [profile],
  activeMachineProfileId: profile.id,
}).machineProfiles[0];
assert.equal(migratedProfile.operationToolingId, ATC_OPERATION_TOOLING_RULES_ID, "settings migration preserves the verified T4/T5 operation map");
assert.equal(profile.tools[2].maxStepDown, 0, "do not invent a maximum step-down absent from the source record");
assert.equal(profile.rapidRate, 0, "rapid rate is a machine setting, not a tool parameter");
assert.ok(profile.sourceTdbWarnings?.some((warning) => warning.includes("Ball 19.05: no T1–T12 slot number")));

assert.throws(
  () => parseArtcamTdb(new Uint8Array([1, 2, 3])),
  /not a supported ArtCAM tool database/,
);

console.log("PASS ArtCAM TDB: grouped tools, slots, shapes, machining values, units, and safe defaults");
