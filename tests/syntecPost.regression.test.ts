import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildK4GoldenIntermediateProgram,
  compileSyntecPostProgram,
  K4_GOLDEN_REFERENCE,
  SYNTEC_CAPABILITY_MATRIX,
  toSyntecCrlf,
} from "../src/lib/syntecPostProcessor";
import {
  createSyntecE60VerifiedPreset,
  optimizeAtcOperationSequence,
  recommendAtcToolForOperation,
  SYNTEC_E60_VERIFIED_MACHINE_ID,
} from "../src/lib/atcTools";
import {
  generatePointToPointProgram,
  partCanonicalKey,
  recognizePartOperations,
} from "../src/lib/camEngine";
import { runCncValidation } from "../src/lib/cncValidation";
import { DEFAULT_SETTINGS } from "../src/lib/defaults";
import { buildSheetMachiningIR, postProcessorRegistry } from "../src/lib/postProcessors";
import type { Sheet } from "../src/lib/nesting";
import type { CncOperationSpec, Part } from "../src/types";

// 1. Exact character-for-character & line-by-line Golden Test against real Syntec E60 file K4_0c078492.TXT
const k4Path = path.resolve(process.cwd(), "public/assets/aistudio/K4_0c078492.TXT");
const realK4Text = readFileSync(k4Path, "utf8");
const compiledK4 = compileSyntecPostProgram(buildK4GoldenIntermediateProgram(), {
  lineEnding: "\r\n",
  trailingNewline: true,
  preserveModalSlotSpacing: true,
});

assert.equal(realK4Text.includes("\r\n"), true, "reference K4.TXT uses CRLF line endings");
assert.equal(compiledK4, realK4Text, "compiled Syntec K4 output matches public/assets/aistudio/K4_0c078492.TXT byte-for-byte");
assert.equal(K4_GOLDEN_REFERENCE, realK4Text, "exported K4_GOLDEN_REFERENCE matches real K4.TXT verbatim");
assert.equal(compiledK4.split("\r\n").length, 35, "golden K4 program contains exact 35 CRLF split lines");

// Also verify capability matrix preserves honest reference status separation
assert.equal(
  SYNTEC_CAPABILITY_MATRIX.find((c) => c.id === "multitool-atc-sequence")?.status,
  "configured",
  "multi-tool ATC TOOLCHANGE sequence is honestly classified as configured (untested in K4.TXT)",
);
assert.equal(
  SYNTEC_CAPABILITY_MATRIX.find((c) => c.id === "machine-travel-and-magazine")?.status,
  "unverified",
  "physical machine travel & ATC magazine size are marked unverified until measured",
);

// 2. Multi-tool ATC TOOLCHANGE, G3 CCW arc, G55 WCS, and toSyntecCrlf
const multiToolProgram = compileSyntecPostProgram(
  {
    programName: "SYNTEC_MULTI_TEST",
    stock: { x: 2440, y: 1220, z: 18 },
    workOffset: "G55",
    homeX: 0,
    homeY: 3060,
    parkZ: 100,
    segments: [
      {
        toolNumber: 4,
        toolDescription: "4.000 mm dia. slot drill",
        spindleRpm: 15000,
        motions: [
          { kind: "rapid", x: 100, y: 100, z: 100, forceFirst: true },
          { kind: "line", z: 9, f: 2400, forceFirst: true },
          { kind: "ccw_arc", x: 120, y: 120, i: 0, j: 20, f: 3600 },
        ],
      },
      {
        toolNumber: 5,
        toolDescription: "T5 - 35 mm Hinge Boring Tool",
        spindleRpm: 4500,
        motions: [
          { kind: "rapid", x: 250, y: 250, z: 100, forceFirst: true },
          { kind: "line", z: 5, f: 1500, forceFirst: true },
        ],
      },
    ],
  },
  { lineEnding: "\n", trailingNewline: false, preserveModalSlotSpacing: false },
);

assert.ok(multiToolProgram.startsWith("(SYNTEC_MULTI_TEST)\n(STOCK) (X=2440.000, Y=1220.000, Z=18.000)\nG90 G80 G55\n"), "supports G55 WCS and Syntec stock header");
assert.ok(multiToolProgram.includes("G3 X120.0000 Y120.0000 I0.0000 J20.0000 F3600"), "formats G3 CCW arc with 4-decimal incremental I/J");
assert.ok(
  multiToolProgram.includes("G0 Z100.0000\nM5\nG49\nT5\nG43 H5\nG0 X0.0000 Y3060.0000\n(TOOL NUMBER:5) (T5 - 35 mm Hinge Boring Tool)\nM3 S4500"),
  "emits configured multi-tool ATC sequence without M6",
);
assert.equal(multiToolProgram.includes("M6"), false, "Syntec ATC output never emits M6");
assert.equal(multiToolProgram.includes("G21"), false, "Syntec output omits G21");
assert.equal(multiToolProgram.includes("%"), false, "Syntec output omits % wrapper");
assert.ok(
  toSyntecCrlf("G90 G80 G54\nM30").endsWith("\r\n") && toSyntecCrlf("G90 G80 G54\nM30") === "G90 G80 G54\r\nM30\r\n",
  "toSyntecCrlf normalizes exports to CRLF with trailing newline",
);

// 3. Verified Syntec E60 Preset, Auto Tool Recommendation & ATC Optimization Plan
const verifiedPreset = createSyntecE60VerifiedPreset();
assert.equal(verifiedPreset.id, SYNTEC_E60_VERIFIED_MACHINE_ID);
assert.equal(verifiedPreset.homeX, 0);
assert.equal(verifiedPreset.homeY, 3060);
assert.equal(verifiedPreset.parkZ, 100);
assert.equal(verifiedPreset.defaultSafeZ, 100);
assert.equal(verifiedPreset.verificationMap?.controllerFormat, "confirmed");
assert.equal(verifiedPreset.verificationMap?.multiToolSequence, "configured");
assert.equal(verifiedPreset.verificationMap?.workAreaTravel, "unverified");

assert.equal(recommendAtcToolForOperation("drill-hinge", 35, verifiedPreset)?.toolNumber, 5, "hinge cup recommends 35mm hinge boring tool T5");
assert.equal(recommendAtcToolForOperation("drill-shelf", 5, verifiedPreset)?.toolNumber, 3, "5mm shelf pin recommends 5mm drill T3");
assert.equal(recommendAtcToolForOperation("groove", 6, verifiedPreset)?.toolNumber, 6, "6mm groove recommends 6mm groove cutter T6");
assert.equal(recommendAtcToolForOperation("profile", 4, verifiedPreset)?.toolNumber, 4, "profile defaults to active cut tool T4");

const sampleOps: CncOperationSpec[] = [
  {
    id: "op-profile",
    featureId: "profile",
    partKey: "p1",
    partName: "Side",
    cabId: "c1",
    cabName: "Cab",
    label: "Profile",
    type: "profile",
    face: "top",
    toolNumber: 4,
    diameter: 4,
    depth: 18,
    stepDown: 6,
    stepOverPercent: 40,
    feedRate: 3600,
    plungeRate: 2400,
    spindleRpm: 15000,
    entryStrategy: "plunge",
    exitStrategy: "retract",
    cutDirection: "conventional",
    compensation: "outside",
    enabled: true,
    locked: false,
    sourceOrigin: "auto",
  },
  {
    id: "op-drill-1",
    featureId: "h1",
    partKey: "p1",
    partName: "Side",
    cabId: "c1",
    cabName: "Cab",
    label: "Shelf 1",
    type: "drill-shelf",
    face: "top",
    toolNumber: 3,
    diameter: 5,
    depth: 12,
    stepDown: 12,
    stepOverPercent: 100,
    feedRate: 2400,
    plungeRate: 2400,
    spindleRpm: 6000,
    entryStrategy: "plunge",
    exitStrategy: "retract",
    cutDirection: "conventional",
    compensation: "center",
    enabled: true,
    locked: false,
    sourceOrigin: "auto",
  },
  {
    id: "op-groove",
    featureId: "g1",
    partKey: "p1",
    partName: "Side",
    cabId: "c1",
    cabName: "Cab",
    label: "Back Groove",
    type: "groove",
    face: "top",
    toolNumber: 6,
    diameter: 6,
    grooveWidth: 6,
    depth: 8,
    stepDown: 6,
    stepOverPercent: 45,
    feedRate: 3600,
    plungeRate: 2400,
    spindleRpm: 15000,
    entryStrategy: "ramp",
    exitStrategy: "retract",
    cutDirection: "conventional",
    compensation: "center",
    enabled: true,
    locked: false,
    sourceOrigin: "auto",
  },
  {
    id: "op-drill-2",
    featureId: "h2",
    partKey: "p1",
    partName: "Side",
    cabId: "c1",
    cabName: "Cab",
    label: "Shelf 2",
    type: "drill-shelf",
    face: "top",
    toolNumber: 3,
    diameter: 5,
    depth: 12,
    stepDown: 12,
    stepOverPercent: 100,
    feedRate: 2400,
    plungeRate: 2400,
    spindleRpm: 6000,
    entryStrategy: "plunge",
    exitStrategy: "retract",
    cutDirection: "conventional",
    compensation: "center",
    enabled: true,
    locked: false,
    sourceOrigin: "auto",
  },
];

const plan = optimizeAtcOperationSequence(sampleOps, verifiedPreset);
assert.equal(plan.orderedOperations.at(-1)?.type, "profile", "outer perimeter profile always runs last after bores and grooves");
assert.deepEqual(
  plan.orderedOperations.map((o) => o.id),
  ["op-drill-1", "op-drill-2", "op-groove", "op-profile"],
  "same-tool shelf bores are grouped together to save ATC cycles",
);
assert.equal(plan.unoptimizedToolChangeCount, 3);
assert.equal(plan.toolChangeCount, 2);
assert.equal(plan.savedToolChanges, 1);

// 4. Point-to-Point Syntec Program Format
const testPart: Part = {
  cabId: "cab-syn",
  cabName: "Base Unit",
  name: "Left Side",
  w: 560,
  h: 720,
  qty: 1,
  material: "plywood",
  thickness: 18,
  band: {},
  holes: [
    { x: 37, y: 128, dia: 5, depth: 12, kind: "shelf" },
    { x: 37, y: 160, dia: 35, depth: 12.5, kind: "hinge" },
  ],
  grooves: [{ x1: 18, y1: 10, x2: 18, y2: 710, width: 6, kind: "back-groove" }],
  cutouts: [],
  shape: "rect",
  outline: [],
  grain: false,
  note: "",
};

const recognizedOps = recognizePartOperations(testPart, verifiedPreset, DEFAULT_SETTINGS);
const ptp = generatePointToPointProgram(
  testPart,
  recognizedOps,
  verifiedPreset,
  { safeZ: 100, origin: "bottom-left" },
  { workOffset: "G54", machineHomeX: 0, machineHomeY: 3060, machineParkZ: 100 },
);

assert.equal(ptp.extension, ".TXT", "Point-to-Point Syntec output uses .TXT extension");
assert.equal(ptp.issues.length, 0);
assert.ok(ptp.program.includes("(STOCK) (X=560.000, Y=720.000, Z=18.000)"), "PTP Syntec includes stock header");
assert.ok(ptp.program.includes("G90 G80 G54"), "PTP Syntec emits G90 G80 G54");
assert.equal(ptp.program.includes("G21"), false, "PTP Syntec omits G21");
assert.equal(ptp.program.includes("M6"), false, "PTP Syntec omits M6");
assert.ok(ptp.program.includes("Z100.0000"), "PTP Syntec formats safe/park Z to 4 decimals");
assert.ok(ptp.program.includes("Z0.0000"), "PTP Syntec cuts profile bottom-referenced to Z0.0000");
assert.ok(ptp.program.endsWith("G0 Z100.0000\nG0 X0.0000 Y3060.0000\nM5\nM30"), "PTP Syntec parks at X0 Y3060 Z100 and ends with M5/M30");

// 5. PostProcessorRegistry Syntec dialect emission
const sheet: Sheet = {
  index: 0,
  key: "plywood@18@def",
  material: "plywood",
  matId: null,
  thickness: 18,
  sheetW: 2440,
  sheetH: 1220,
  placed: [{ part: { ...testPart, holes: [], grooves: [] }, x: 25, y: 20, w: testPart.w, h: testPart.h, rotated: false }],
  offcuts: [],
  util: 0.14,
  usedArea: 403200,
  strategy: "test",
};
const ir = buildSheetMachiningIR(sheet, {
  ...DEFAULT_SETTINGS,
  machineProfiles: [verifiedPreset],
  activeMachineProfileId: verifiedPreset.id,
});
const emitted = postProcessorRegistry.emit(ir, "syntec-industrial-atc-syntec-6ma-atc");
assert.equal(emitted.profile.fileExtension, ".TXT");
assert.equal(emitted.profile.axisMap.zDatum, "spoilerboard");
assert.ok(emitted.content.includes("G90 G80 G54"), "registry Syntec emitter outputs G90 G80 G54");
assert.ok(emitted.content.includes("Z0.0000"), "registry Syntec emitter outputs bottom-referenced 4-decimal Z0.0000");
assert.equal(emitted.content.includes("%"), false, "registry Syntec emitter omits %");
assert.equal(emitted.content.includes("G21"), false, "registry Syntec emitter omits G21");
assert.equal(emitted.content.includes("M6"), false, "registry Syntec emitter omits M6");

// 6. Safety Validation & Truth Labeling
const opsMap = new Map([[partCanonicalKey(testPart), recognizedOps]]);
const validationReport = runCncValidation({
  mode: "point-to-point",
  profile: verifiedPreset,
  controller: "syntec-atc",
  parts: [testPart],
  selectedPartKeys: new Set([partCanonicalKey(testPart)]),
  operationsByPart: opsMap,
  activeSheet: null,
  unplacedCount: 0,
  safeZ: 100,
  machineHomeX: 0,
  machineHomeY: 3060,
  machineParkZ: 100,
  hasGeneratedToolpaths: true,
  hasSimulated: true,
});

assert.equal(validationReport.canExport, true, "valid multi-tool Syntec setup allows export with honest warnings");
assert.ok(
  validationReport.warnings.some((w) => w.code === "SYNTEC_MULTITOOL_UNVERIFIED"),
  "validation emits SYNTEC_MULTITOOL_UNVERIFIED warning when >1 ATC tool is active",
);
assert.ok(
  validationReport.infos.some((i) => i.code === "SYNTEC_SPECS_UNVERIFIED"),
  "validation emits SYNTEC_SPECS_UNVERIFIED info when hardware specs remain unverified",
);

console.log("syntecPost.regression.test.ts: ALL PASSED");
