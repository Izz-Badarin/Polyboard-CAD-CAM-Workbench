import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, makeCabinet, migrateSettings } from "../src/lib/defaults";
import { allPartsMerged } from "../src/lib/model";
import { runNesting } from "../src/lib/nesting";
import {
  ATC_DRILL_UNIT_MACHINE_ID,
  SYNTEC_E60_ATC_MACHINE_ID,
  createAtcWithDrillUnitPreset,
  createSyntecE60AtcPreset,
  exportToolLibraryJson,
  importToolLibraryJson,
} from "../src/lib/atcTools";
import {
  generateOperationToolpaths,
  generatePointToPointProgram,
  partCanonicalKey,
  recognizePartOperations,
  reNestUnlockedPartsOnSheet,
} from "../src/lib/camEngine";
import { runCncValidation } from "../src/lib/cncValidation";
import { toolpathGeometrySignature } from "../src/lib/toolpath";
import type { CncOperationSpec, CncProjectState, ProjectInfo } from "../src/types";

const syntecE60 = createSyntecE60AtcPreset(SYNTEC_E60_ATC_MACHINE_ID);
const drillUnitMachine = createAtcWithDrillUnitPreset(ATC_DRILL_UNIT_MACHINE_ID);
const baseSettings = {
  ...DEFAULT_SETTINGS,
  activeMethodId: "method-grooved-kitchen",
  activeMachineProfileId: syntecE60.id,
  machineProfiles: [syntecE60, drillUnitMachine],
};

// Build real doorBase cabinet with shelf pins, hinges, back groove & outer contour
const cab = makeCabinet("doorBase", 800, 720, 580, "Door Base 800", baseSettings);
const parts = allPartsMerged([cab], baseSettings);
const machinable = parts.filter((p) => !p.reference);
assert.ok(machinable.length >= 4, "Cabinet should produce machinable panels");

// Scenario 1: Side panel shelf-pin drilling recognition & toolpaths
const sidePanel = machinable.find((p) => /side/i.test(p.name) && p.holes.some((h) => h.kind === "shelf"));
assert.ok(sidePanel, "Side panel with shelf-pin holes must exist");
const sideOps = recognizePartOperations(sidePanel, syntecE60, baseSettings);
const shelfOps = sideOps.filter((o) => o.type === "drill-shelf");
assert.ok(shelfOps.length > 0, "Shelf-pin drilling operations must be extracted");
assert.equal(shelfOps[0].toolNumber, 8, "Syntec E60 assigns T8 Ø5mm brad-point drill for shelf pins");
const shelfTp = generateOperationToolpaths(shelfOps[0], sidePanel, syntecE60);
assert.equal(shelfTp.length, 1, "Exact 5mm drill emits single center-plunge hole toolpath");

// Scenario 2: Door Ø35mm hinge cup drilling
const doorPanel = machinable.find((p) => /door/i.test(p.name) && p.holes.some((h) => Math.abs(h.dia - 35) <= 1));
assert.ok(doorPanel, "Door panel with Ø35 hinge cup bores must exist");
const doorOps = recognizePartOperations(doorPanel, syntecE60, baseSettings);
const hingeOps = doorOps.filter((o) => o.type === "drill-hinge");
assert.ok(hingeOps.length >= 2, "Door hinge cup operations must be recognized");
assert.equal(hingeOps[0].toolNumber, 7, "Hinge cup Ø35mm assigns T7 Hinge Boring bit");

// Scenario 3: Back panel groove / dado operation
const groovedSide = machinable.find((p) => p.grooves.length > 0);
assert.ok(groovedSide, "Panel with back/drawer groove must exist");
const grooveOps = recognizePartOperations(groovedSide, syntecE60, baseSettings).filter((o) => o.type === "groove");
assert.ok(grooveOps.length > 0, "Back groove operation must be recognized");
const grooveTps = generateOperationToolpaths(grooveOps[0], groovedSide, syntecE60);
assert.ok(grooveTps.length >= 1 && grooveTps[0].kind === "groove", "Groove emits pass toolpath(s)");

// Scenario 4: Outer contour profile cutting with compensation
const profileOp = sideOps.find((o) => o.type === "profile");
assert.ok(profileOp, "Outer contour profile operation must exist");
const profileTps = generateOperationToolpaths(profileOp, sidePanel, syntecE60);
assert.equal(profileTps.length, 1);
assert.equal(profileTps[0].kind, "profile");
assert.ok((profileTps[0].points?.length ?? 0) >= 4, "Profile contour must have perimeter points");

// Scenario 5: Multi-panel sheet nesting + lock-part-in-place & re-nest unlocked
const nestGroups = await runNesting(machinable, baseSettings, () => {}, () => false);
assert.ok(nestGroups.length > 0 && nestGroups[0].sheets.length > 0, "Nesting produces sheets");
const sheet0 = nestGroups[0].sheets[0];
assert.ok(sheet0.placed.length >= 2, "Sheet should have at least 2 parts to test lock & re-nest");
const lockedSet = new Set<number>([0]);
const lockedBefore = { x: sheet0.placed[0].x, y: sheet0.placed[0].y };
const renested = reNestUnlockedPartsOnSheet(sheet0, lockedSet, baseSettings.partClearance, baseSettings.sheetMargin, "bottom-left", "X");
assert.deepEqual(
  { x: renested.sheet.placed[0].x, y: renested.sheet.placed[0].y },
  lockedBefore,
  "Locked part placement must stay strictly unchanged after re-nesting",
);
assert.ok(renested.sheet.strategy.includes("+locked"), "Sheet strategy marks locked re-nest");

// Scenario 6 & 8: Point-to-Point Program + Sequential Simulation Moves + Machine 1 & Machine 2 (Extension Drill Unit + Horizontal Edge Boring)
const edgeOp: CncOperationSpec = {
  id: "custom-edge-1",
  featureId: "custom-edge-1",
  partKey: partCanonicalKey(sidePanel),
  partName: sidePanel.name,
  cabId: sidePanel.cabId,
  cabName: sidePanel.cabName,
  partGeometrySignature: toolpathGeometrySignature(sidePanel),
  label: "Horizontal Edge Dowel Ø8",
  type: "drill-edge",
  face: "edge-left",
  toolNumber: 10,
  drillSpindleId: "h1",
  diameter: 8,
  depth: 24,
  stepDown: 24,
  stepOverPercent: 100,
  feedRate: 2000,
  plungeRate: 2000,
  spindleRpm: 4500,
  entryStrategy: "plunge",
  exitStrategy: "retract",
  cutDirection: "conventional",
  compensation: "center",
  enabled: true,
  locked: false,
  sourceOrigin: "manual",
  center: [0, 120],
  edgePositionMm: 120,
};
const sideWithEdgeOps = [...sideOps, edgeOp];
const ptpOnDrillMachine = generatePointToPointProgram(sidePanel, sideWithEdgeOps, drillUnitMachine, { safeZ: 50, origin: "bottom-left" });
assert.ok(ptpOnDrillMachine.program.includes("EXTENSION DRILL UNIT ACTIVE"), "Machine 2 program documents Extension Drill Set Unit");
assert.ok(ptpOnDrillMachine.program.includes("EDGE BORE EDGE-LEFT"), "Machine 2 emits horizontal edge-boring NC block");
assert.ok(ptpOnDrillMachine.program.includes("T101") || ptpOnDrillMachine.program.includes("T110"), "Extension drill spindles emit T101..T115 spindle codes");
assert.ok(ptpOnDrillMachine.moves.length > 5, "Sequential simulation moves generated cleanly");

// Verify Machine 1 (Syntec E60 without horizontal boring block) flags unsupported horizontal edge boring as ERROR!
const opsMapWithEdge = new Map<string, CncOperationSpec[]>([[partCanonicalKey(sidePanel), sideWithEdgeOps]]);
const invalidEdgeReport = runCncValidation({
  mode: "point-to-point",
  profile: syntecE60,
  controller: "syntec-atc",
  parts: [sidePanel],
  selectedPartKeys: new Set([partCanonicalKey(sidePanel)]),
  operationsByPart: opsMapWithEdge,
  activeSheet: null,
  unplacedCount: 0,
  safeZ: 50,
  hasGeneratedToolpaths: true,
  hasSimulated: true,
});
assert.equal(invalidEdgeReport.canExport, false, "Unsupported horizontal edge bore on Machine 1 must block export");
assert.ok(invalidEdgeReport.errors.some((e) => e.code === "EDGE_DRILL_UNSUPPORTED"));

// Confirm same part on Machine 2 passes validation cleanly
const validEdgeReport = runCncValidation({
  mode: "point-to-point",
  profile: drillUnitMachine,
  controller: "syntec-atc",
  parts: [sidePanel],
  selectedPartKeys: new Set([partCanonicalKey(sidePanel)]),
  operationsByPart: opsMapWithEdge,
  activeSheet: null,
  unplacedCount: 0,
  safeZ: 50,
  hasGeneratedToolpaths: true,
  hasSimulated: true,
});
assert.equal(validEdgeReport.canExport, true, "Supported edge boring on Machine 2 passes validation");

// Scenario 7: Resizing a cabinet invalidates saved geometry signature & flags outdated operations
const prevSig = toolpathGeometrySignature(sidePanel);
const cncStateWithOverride: CncProjectState = {
  workflowMode: "point-to-point",
  basicMode: false,
  selectedPartKeys: [partCanonicalKey(sidePanel)],
  operationOverrides: {
    [`${partCanonicalKey(sidePanel)}::profile`]: { stepDown: 4.5 },
  },
  customOperations: {},
  partGeometrySignatures: { [partCanonicalKey(sidePanel)]: prevSig },
  lockedPlacements: {},
};
cab.height += 100; // Resize cabinet height
cab.rows[0]!.h += 100;
const resizedParts = allPartsMerged([cab], baseSettings).filter((p) => !p.reference);
const resizedSide = resizedParts.find((p) => p.name === sidePanel.name)!;
const resizedOps = recognizePartOperations(resizedSide, syntecE60, baseSettings, cncStateWithOverride);
assert.ok(resizedOps.some((o) => o.outdated), "Resized cabinet must mark previously saved CNC operations as outdated");

// Scenario 9: Validation blocks disabled tool & excessive depth
const disabledToolProfile = {
  ...syntecE60,
  tools: syntecE60.tools.map((t) => (t.toolNumber === 4 ? { ...t, enabled: false } : t)),
};
const deepOp: CncOperationSpec = {
  ...profileOp,
  depth: 99,
};
const blockedReport = runCncValidation({
  mode: "point-to-point",
  profile: disabledToolProfile,
  controller: "syntec-atc",
  parts: [sidePanel],
  selectedPartKeys: new Set([partCanonicalKey(sidePanel)]),
  operationsByPart: new Map([[partCanonicalKey(sidePanel), [deepOp]]]),
  activeSheet: null,
  unplacedCount: 0,
  safeZ: 50,
  hasGeneratedToolpaths: true,
  hasSimulated: true,
});
assert.equal(blockedReport.canExport, false);
assert.ok(blockedReport.errors.some((e) => e.code === "TOOL_NOT_ENABLED"), "Disabled tool must block export");
assert.ok(blockedReport.errors.some((e) => e.code === "DEPTH_EXCEEDS_STOCK"), "Excessive depth must block export");

// Scenario 10: Tool Library JSON round-trip & Project Settings migration persistence
const libJson = exportToolLibraryJson(drillUnitMachine.tools, drillUnitMachine.name);
const importedLib = importToolLibraryJson(libJson);
assert.equal(importedLib.error, undefined);
assert.equal(importedLib.tools.length, 12);
assert.equal(importedLib.tools[0].name, drillUnitMachine.tools[0].name);

const migratedCustom = migrateSettings({
  activeMachineProfileId: drillUnitMachine.id,
  machineProfiles: [syntecE60, drillUnitMachine],
});
assert.equal(migratedCustom.machineProfiles.length, 2, "Custom configured machine presets survive settings migration");
assert.equal(migratedCustom.machineProfiles[1].extensionDrillUnit?.enabled, true, "Extension Drill Unit survives settings migration");

const fakeProject: Partial<ProjectInfo> = {
  name: "Test Kitchen",
  cncState: cncStateWithOverride,
};
const serialized = JSON.parse(JSON.stringify(fakeProject)) as Partial<ProjectInfo>;
assert.equal(serialized.cncState?.workflowMode, "point-to-point");
assert.equal(serialized.cncState?.operationOverrides?.[`${partCanonicalKey(sidePanel)}::profile`]?.stepDown, 4.5);

console.log("All 10 CNC workflow regression scenarios passed.");
