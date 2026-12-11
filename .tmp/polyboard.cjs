"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// tests/polyboard.regression.test.ts
var import_strict = __toESM(require("node:assert/strict"), 1);
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");

// src/lib/atcTools.ts
var ATC_TDB_TOOL_LIBRARY_ID = "atc-tools-tdb-v2";
var ATC_OPERATION_TOOLING_RULES_ID = "atc-t5-clear-t4-cut-configurable-clamp-v5";
var ATC_T5_LINEAR_CLEAR_TOOL_NUMBER = 5;
var ATC_T5_LINEAR_CLEAR_DEPTH = 8;
var ATC_T4_CUT_TOOL_NUMBER = 4;
var ATC_T5_TOOL_NUMBER = 5;
var ATC_SHELF_DRAWER_HOLE_DEPTH = 12;
var ATC_DRAWER_SLOT_DEPTH = 10;
var ATC_DEFAULT_STEPOVER_PERCENT = 40;
var ATC_MM_PER_SECOND_TO_MM_PER_MINUTE = 60;
var ATC_TOOL_LIBRARY = [
  { toolNumber: 3, name: "T3 End Mill 12.7 mm", diameter: 12.7, toolShape: "end-mill", sourceStepOverMm: 3.175, sourceSpindleSpeedRpm: 15e3, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 75, sourceDescription: "End mill can be used for Roughing, Area Clearance, Cutouts, Inlays and Profiling" },
  { toolNumber: 4, name: "T4 End Mill 4mm", diameter: 4, toolShape: "end-mill", sourceStepOverMm: 1.6, sourceSpindleSpeedRpm: 15e3, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 75, sourceDescription: "End mill can be used for Roughing, Area Clearance, Cutouts, Inlays and Profiling" },
  { toolNumber: 5, name: "T5 End Mill 5 mm", diameter: 5, toolShape: "end-mill", sourceStepOverMm: 2, sourceSpindleSpeedRpm: 15e3, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 75, sourceDescription: "End mill can be used for Roughing, Area Clearance, Cutouts, Inlays and Profiling" },
  { toolNumber: 6, name: "T6 Ball Nose 6 mm", diameter: 6, toolShape: "ball-nose", sourceStepOverMm: 0.72, sourceSpindleSpeedRpm: 15e3, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 75, sourceDescription: "Ball nosed tools are generally used for 3D finish machining." },
  { toolNumber: 9, name: "T9 Roundover 9.525mm", diameter: 9.525, toolShape: "roundover", sourceStepOverMm: 0.667, sourceSpindleSpeedRpm: 15e3, sourceFeedRateMmPerSec: 150, sourcePlungeRateMmPerSec: 70, sourceDescription: "An example Roundover tool. Edit the parameters to suit the tool you are using." },
  { toolNumber: 10, name: "T10 End Mill 19.05 mm", diameter: 19.05, toolShape: "end-mill", sourceStepOverMm: 6.668, sourceSpindleSpeedRpm: 15e3, sourceFeedRateMmPerSec: 200, sourcePlungeRateMmPerSec: 100, sourceDescription: "End mill can be used for Roughing, Area Clearance, Cutouts, Inlays and Profiling" },
  { toolNumber: 11, name: "T11 V-Bit 32 mm 90 degree", diameter: 32, toolShape: "v-bit", sourceStepOverMm: 7.5, sourceSpindleSpeedRpm: 15e3, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 50, sourceDescription: "V-Bit tools are generally used for engraving V-style letters." },
  { toolNumber: 12, name: "T12 HAND 38", diameter: 38, toolShape: "hand", sourceStepOverMm: 13.3, sourceSpindleSpeedRpm: 15e3, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 50 }
];
function createSyntecAtcProfile(id) {
  const tools = Array.from({ length: 12 }, (_, index) => {
    const toolNumber = index + 1;
    const source = ATC_TOOL_LIBRARY.find((tool) => tool.toolNumber === toolNumber);
    if (!source) return {
      toolNumber,
      name: "",
      kind: "router",
      toolShape: "unknown",
      enabled: false,
      diameter: 0,
      maxStepDown: 0,
      stepOverPercent: ATC_DEFAULT_STEPOVER_PERCENT,
      spindleSpeed: 0,
      feedRate: 0,
      plungeRate: 0
    };
    return {
      ...source,
      kind: "router",
      enabled: toolNumber === ATC_T4_CUT_TOOL_NUMBER || toolNumber === ATC_T5_TOOL_NUMBER,
      maxStepDown: 0,
      stepOverPercent: source.sourceStepOverMm != null ? source.sourceStepOverMm / source.diameter * 100 : ATC_DEFAULT_STEPOVER_PERCENT,
      spindleSpeed: source.sourceSpindleSpeedRpm ?? 0,
      feedRate: (source.sourceFeedRateMmPerSec ?? 0) * ATC_MM_PER_SECOND_TO_MM_PER_MINUTE,
      plungeRate: (source.sourcePlungeRateMmPerSec ?? 0) * ATC_MM_PER_SECOND_TO_MM_PER_MINUTE
    };
  });
  const firstTool = tools.find((tool) => tool.toolNumber === ATC_T4_CUT_TOOL_NUMBER);
  return {
    id,
    name: "Syntec ATC \xB7 ATC CNC.tdb",
    manufacturer: "Syntec",
    controllerModel: "Syntec E60",
    machineCategory: "nesting",
    axisConfig: "3-Axis XYZ \xB7 12-Tool Linear ATC",
    workAreaX: 2440,
    workAreaY: 1220,
    workAreaZ: 160,
    maxSpindleRpm: 24e3,
    toolChangerSlots: 12,
    postDialectId: "syntec-e60-atc",
    controller: "syntec-atc",
    toolLibraryId: ATC_TDB_TOOL_LIBRARY_ID,
    operationToolingId: ATC_OPERATION_TOOLING_RULES_ID,
    spindleSpeed: firstTool.spindleSpeed,
    spindleSpeedConfigured: firstTool.spindleSpeed > 0,
    toolDiameter: firstTool.diameter,
    maxStepDown: firstTool.maxStepDown,
    feedRate: firstTool.feedRate,
    plungeRate: firstTool.plungeRate,
    rapidRate: 0,
    tools,
    activeCutToolNumber: ATC_T4_CUT_TOOL_NUMBER,
    activeDrillToolNumber: 0
  };
}

// src/lib/polyboard.ts
var DEFAULT_METHOD_ID = "method-standard-flush";
var WORKSHOP_METHOD_ID = "method-workshop-white";
var NO_FITTING = { type: "none", edgeInsetMm: 37, countRule: "auto" };
var WORKSHOP_165_SNAPSHOT = {
  bodyThk: 16.5,
  mdfThk: 19,
  backThk: 5,
  dividerDeduct: 33,
  shelfHoleCenter: 39,
  shelfHoleSpacing: 32,
  shelfHolesPerSide: 3,
  shelfFrontSetback: 5,
  shelfIncrease: 0.5,
  slotWidth: 18.5,
  slotFromFront: 80,
  kickInNesting: false,
  clampHoles: false,
  bandMarkers: false,
  mdfSheet: "3050x1220",
  plyName: "Polyboard WHITE",
  plyColor: "#ffffff",
  plySolid: true
};
function defaultManufacturingMethods() {
  return [
    {
      id: DEFAULT_METHOD_ID,
      name: "Standard Flush-Top Overlay",
      description: "Classic shop standard: sides full height, nail-on/applied back, separate kick box, no fitting bores.",
      builtin: true,
      structure: {
        topPriority: "underpass",
        bottomPriority: "underpass",
        backMode: "applied",
        backGrooveDepthMm: 8,
        backRearClearanceMm: 12,
        plinthMode: "separate-box",
        dividerOppositeSideL: true,
        dividerCenterY: true,
        shortDividerThresholdMm: 330
      },
      edgeRules: "carcassFrontOnly",
      edgeThicknessMm: 1,
      fittings: {
        topSide: { ...NO_FITTING },
        bottomSide: { ...NO_FITTING },
        divisionJoin: { ...NO_FITTING },
        fixedShelfJoin: { ...NO_FITTING },
        backJoin: { ...NO_FITTING }
      }
    },
    {
      id: WORKSHOP_METHOD_ID,
      name: "Workshop 16.5mm White (JSON Spec)",
      description: "Imported shop profile: 16.5mm Polyboard WHITE carcass, 19mm MDF, 5mm back, 33mm divider deduct, 39/32\xD73 shelf boring, mirrored Side L dividers.",
      builtin: true,
      structure: {
        topPriority: "underpass",
        bottomPriority: "underpass",
        backMode: "applied",
        backGrooveDepthMm: 8,
        backRearClearanceMm: 12,
        plinthMode: "separate-box",
        dividerOppositeSideL: true,
        dividerCenterY: true,
        shortDividerThresholdMm: 330
      },
      edgeRules: "carcassFrontOnly",
      edgeThicknessMm: 1,
      fittings: {
        topSide: { ...NO_FITTING },
        bottomSide: { ...NO_FITTING },
        divisionJoin: { ...NO_FITTING },
        fixedShelfJoin: { ...NO_FITTING },
        backJoin: { ...NO_FITTING }
      },
      workshopSettings: { ...WORKSHOP_165_SNAPSHOT }
    },
    {
      id: "method-euro-minifix",
      name: "Euro Cam-Lock (Minifix + Dowel)",
      description: "Sides overpass top & bottom, 8mm grooved recessed back, \xD815 Minifix cam pockets + \xD88 dowels, levelling legs.",
      builtin: true,
      structure: {
        topPriority: "underpass",
        bottomPriority: "underpass",
        backMode: "grooved",
        backGrooveDepthMm: 8,
        backRearClearanceMm: 12,
        plinthMode: "legs"
      },
      edgeRules: "visibleSidesAndFront",
      edgeThicknessMm: 1,
      fittings: {
        topSide: { type: "minifix", edgeInsetMm: 37, countRule: "auto" },
        bottomSide: { type: "minifix", edgeInsetMm: 37, countRule: "auto" },
        divisionJoin: { type: "dowel", edgeInsetMm: 37, countRule: "2" },
        fixedShelfJoin: { type: "minifix", edgeInsetMm: 37, countRule: "2" },
        backJoin: { ...NO_FITTING }
      }
    },
    {
      id: "method-grooved-kitchen",
      name: "Heavy Overpass Kitchen",
      description: "Top & bottom overpass sides for load bearing, grooved 9mm back, Confirmat 7\xD750 joints, 2mm PVC edges.",
      builtin: true,
      structure: {
        topPriority: "overpass",
        bottomPriority: "overpass",
        backMode: "grooved",
        backGrooveDepthMm: 9,
        backRearClearanceMm: 14,
        plinthMode: "separate-box"
      },
      edgeRules: "allSides",
      edgeThicknessMm: 2,
      fittings: {
        topSide: { type: "confirmat", edgeInsetMm: 37, countRule: "auto" },
        bottomSide: { type: "confirmat", edgeInsetMm: 37, countRule: "auto" },
        divisionJoin: { type: "dowel", edgeInsetMm: 37, countRule: "2" },
        fixedShelfJoin: { type: "cabineo", edgeInsetMm: 37, countRule: "2" },
        backJoin: { ...NO_FITTING }
      }
    },
    {
      id: "method-confirmat-nail",
      name: "Confirmat + Integrated Plinth Sides",
      description: "Top overpasses sides, applied rear back, notched integrated kick sides, Confirmat screw pilots.",
      builtin: true,
      structure: {
        topPriority: "overpass",
        bottomPriority: "underpass",
        backMode: "applied",
        backGrooveDepthMm: 8,
        backRearClearanceMm: 10,
        plinthMode: "integrated-sides"
      },
      edgeRules: "carcassFrontOnly",
      edgeThicknessMm: 0.4,
      fittings: {
        topSide: { type: "confirmat", edgeInsetMm: 37, countRule: "auto" },
        bottomSide: { type: "confirmat", edgeInsetMm: 37, countRule: "auto" },
        divisionJoin: { type: "confirmat", edgeInsetMm: 37, countRule: "2" },
        fixedShelfJoin: { type: "dowel", edgeInsetMm: 37, countRule: "2" },
        backJoin: { ...NO_FITTING }
      }
    }
  ];
}
function cleanRule(raw, fb = NO_FITTING) {
  const validTypes = ["none", "minifix", "dowel", "confirmat", "cabineo"];
  const validRules = ["auto", "2", "3", "pitch32"];
  return {
    type: validTypes.includes(raw?.type) ? raw.type : fb.type,
    edgeInsetMm: Number.isFinite(raw?.edgeInsetMm) && (raw.edgeInsetMm ?? 0) >= 12 ? Math.min(120, raw.edgeInsetMm) : fb.edgeInsetMm,
    countRule: validRules.includes(raw?.countRule) ? raw.countRule : fb.countRule,
    ...Number.isFinite(raw?.pitchMm) && (raw.pitchMm ?? 0) >= 32 ? { pitchMm: Math.round(raw.pitchMm) } : {}
  };
}
function migrateManufacturingMethods(raw) {
  const builtins = defaultManufacturingMethods();
  const list = Array.isArray(raw) && raw.length ? raw : builtins;
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const std = builtins[0];
  for (const item of list) {
    if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id.trim() || seen.has(item.id)) continue;
    seen.add(item.id);
    const matchingBuiltin = builtins.find((b) => b.id === item.id) ?? std;
    const thk = item.edgeThicknessMm === 0.4 || item.edgeThicknessMm === 1 || item.edgeThicknessMm === 2 ? item.edgeThicknessMm : matchingBuiltin.edgeThicknessMm;
    out.push({
      id: item.id,
      name: String(item.name ?? matchingBuiltin.name).trim() || matchingBuiltin.name,
      description: item.description ? String(item.description) : matchingBuiltin.description,
      builtin: item.builtin ?? matchingBuiltin.builtin,
      structure: {
        topPriority: item.structure?.topPriority === "overpass" ? "overpass" : "underpass",
        bottomPriority: item.structure?.bottomPriority === "overpass" ? "overpass" : "underpass",
        backMode: item.structure?.backMode === "grooved" || item.structure?.backMode === "rabbeted" || item.structure?.backMode === "inset" ? item.structure.backMode : "applied",
        backGrooveDepthMm: Number.isFinite(item.structure?.backGrooveDepthMm) ? Math.max(4, Math.min(14, Number(item.structure.backGrooveDepthMm))) : matchingBuiltin.structure.backGrooveDepthMm,
        backRearClearanceMm: Number.isFinite(item.structure?.backRearClearanceMm) ? Math.max(0, Math.min(40, Number(item.structure.backRearClearanceMm))) : matchingBuiltin.structure.backRearClearanceMm,
        plinthMode: item.structure?.plinthMode === "integrated-sides" || item.structure?.plinthMode === "legs" ? item.structure.plinthMode : "separate-box",
        dividerOppositeSideL: item.structure?.dividerOppositeSideL ?? true,
        dividerCenterY: item.structure?.dividerCenterY ?? true,
        shortDividerThresholdMm: Number.isFinite(item.structure?.shortDividerThresholdMm) ? Math.max(80, Math.min(1e3, Number(item.structure.shortDividerThresholdMm))) : 330
      },
      edgeRules: item.edgeRules === "visibleSidesAndFront" || item.edgeRules === "allSides" ? item.edgeRules : "carcassFrontOnly",
      edgeThicknessMm: thk,
      fittings: {
        topSide: cleanRule(item.fittings?.topSide, matchingBuiltin.fittings.topSide),
        bottomSide: cleanRule(item.fittings?.bottomSide, matchingBuiltin.fittings.bottomSide),
        divisionJoin: cleanRule(item.fittings?.divisionJoin, matchingBuiltin.fittings.divisionJoin),
        fixedShelfJoin: cleanRule(item.fittings?.fixedShelfJoin, matchingBuiltin.fittings.fixedShelfJoin),
        backJoin: cleanRule(item.fittings?.backJoin, matchingBuiltin.fittings.backJoin)
      },
      ...item.workshopSettings ? { workshopSettings: { ...item.workshopSettings } } : matchingBuiltin.workshopSettings ? { workshopSettings: { ...matchingBuiltin.workshopSettings } } : {}
    });
  }
  if (!out.some((m) => m.id === DEFAULT_METHOD_ID)) out.unshift(std);
  const wsPreset = builtins.find((b) => b.id === WORKSHOP_METHOD_ID);
  if (wsPreset && !out.some((m) => m.id === WORKSHOP_METHOD_ID)) out.splice(1, 0, wsPreset);
  return out;
}
function extractMethodFromCabinet(cab, S, customName, customId) {
  const base = cab ? resolveCabinetMethod(cab, S) : S.manufacturingMethods?.[0] ?? defaultManufacturingMethods()[0];
  const plyLib = S.plyMaterials ?? [];
  const ply = (cab?.matId ? plyLib.find((p) => p.id === cab.matId) : null) ?? plyLib.find((p) => p.id === S.defaultPlyId) ?? plyLib[0];
  const label = customName?.trim() || (cab ? `${cab.name} Method` : `Workshop ${S.bodyThk}mm Method`);
  const id = customId?.trim() || `method-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    name: label,
    description: `Captured from ${cab ? cab.name : "settings"} \xB7 ${S.bodyThk}mm body \xB7 ${S.dividerDeduct}mm div deduct \xB7 ${S.shelfHoleCenter}/${S.shelfHoleSpacing}\xD7${S.shelfHolesPerSide} boring`,
    builtin: false,
    structure: {
      topPriority: base.structure.topPriority,
      bottomPriority: base.structure.bottomPriority,
      backMode: base.structure.backMode,
      backGrooveDepthMm: base.structure.backGrooveDepthMm,
      backRearClearanceMm: base.structure.backRearClearanceMm,
      plinthMode: base.structure.plinthMode,
      dividerOppositeSideL: base.structure.dividerOppositeSideL ?? true,
      dividerCenterY: base.structure.dividerCenterY ?? true,
      shortDividerThresholdMm: base.structure.shortDividerThresholdMm ?? 330
    },
    edgeRules: base.edgeRules,
    edgeThicknessMm: base.edgeThicknessMm,
    fittings: JSON.parse(JSON.stringify(base.fittings)),
    workshopSettings: {
      bodyThk: S.bodyThk,
      mdfThk: S.mdfThk,
      backThk: S.backThk,
      dividerDeduct: S.dividerDeduct,
      shelfHoleCenter: S.shelfHoleCenter,
      shelfHoleSpacing: S.shelfHoleSpacing,
      shelfHolesPerSide: S.shelfHolesPerSide,
      shelfFrontSetback: S.shelfFrontSetback,
      shelfIncrease: S.shelfIncrease,
      slotWidth: S.slotWidth,
      slotFromFront: S.slotFromFront,
      kickInNesting: S.kickInNesting,
      clampHoles: S.clampHoles,
      bandMarkers: S.bandMarkers,
      mdfSheet: S.mdfSheet,
      plyName: ply?.name,
      plyColor: ply?.color,
      plySolid: ply?.solid
    }
  };
}
function extractMethodFromProjectJson(rawText, customName, cabinetIndex = 0) {
  try {
    const clean = rawText.replace(/^\uFEFF/, "").trim();
    const parsed = JSON.parse(clean);
    const isSingleCab = !parsed.cabinets && typeof parsed.width === "number" && Array.isArray(parsed.rows);
    const cabs = isSingleCab ? [parsed] : Array.isArray(parsed.cabinets) ? parsed.cabinets : [];
    const chosenCab = cabs[Math.max(0, Math.min(cabinetIndex, Math.max(0, cabs.length - 1)))] ?? cabs[0] ?? null;
    const rs = parsed.settings ?? {};
    const plyArr = Array.isArray(rs.plyMaterials) ? rs.plyMaterials : [];
    const ply = (chosenCab?.matId ? plyArr.find((p) => p.id === chosenCab.matId) : null) ?? plyArr.find((p) => p.id === rs.defaultPlyId) ?? plyArr[0];
    const bodyThk = Number.isFinite(rs.bodyThk) ? rs.bodyThk : 16.5;
    const mdfThk = Number.isFinite(rs.mdfThk) ? rs.mdfThk : 19;
    const backThk = Number.isFinite(rs.backThk) ? rs.backThk : 5;
    const dividerDeduct = Number.isFinite(rs.dividerDeduct) ? rs.dividerDeduct : bodyThk * 2;
    const shelfHoleCenter = Number.isFinite(rs.shelfHoleCenter) ? rs.shelfHoleCenter : 39;
    const shelfHoleSpacing = Number.isFinite(rs.shelfHoleSpacing) ? rs.shelfHoleSpacing : 32;
    const shelfHolesPerSide = Number.isFinite(rs.shelfHolesPerSide) ? rs.shelfHolesPerSide : 3;
    const existingMethods = migrateManufacturingMethods(rs.manufacturingMethods);
    const baseMethod = (chosenCab?.methodId ? existingMethods.find((m) => m.id === chosenCab.methodId) : null) ?? existingMethods.find((m) => m.id === rs.activeMethodId) ?? existingMethods[0];
    const autoName = customName?.trim() || (ply?.name ? `${ply.name} ${bodyThk}mm (JSON)` : chosenCab ? `${chosenCab.name} Method` : `Imported ${bodyThk}mm Method`);
    const method = {
      ...JSON.parse(JSON.stringify(baseMethod)),
      id: `method-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: autoName,
      description: `Extracted from JSON${chosenCab ? ` (${chosenCab.name})` : ""} \xB7 ${bodyThk}mm body \xB7 ${dividerDeduct}mm div deduct \xB7 ${shelfHoleCenter}/${shelfHoleSpacing}\xD7${shelfHolesPerSide}`,
      builtin: false,
      structure: {
        ...baseMethod.structure,
        ...chosenCab?.structureOverride ?? {},
        dividerOppositeSideL: true,
        dividerCenterY: true,
        shortDividerThresholdMm: 330
      },
      workshopSettings: {
        bodyThk,
        mdfThk,
        backThk,
        dividerDeduct,
        shelfHoleCenter,
        shelfHoleSpacing,
        shelfHolesPerSide,
        shelfFrontSetback: Number.isFinite(rs.shelfFrontSetback) ? rs.shelfFrontSetback : 5,
        shelfIncrease: Number.isFinite(rs.shelfIncrease) ? rs.shelfIncrease : 0.5,
        slotWidth: Number.isFinite(rs.slotWidth) ? rs.slotWidth : 18.5,
        slotFromFront: Number.isFinite(rs.slotFromFront) ? rs.slotFromFront : 80,
        kickInNesting: rs.kickInNesting ?? false,
        clampHoles: rs.clampHoles ?? false,
        bandMarkers: rs.bandMarkers ?? false,
        mdfSheet: rs.mdfSheet ?? "3050x1220",
        plyName: ply?.name ?? "Polyboard WHITE",
        plyColor: ply?.color ?? "#ffffff",
        plySolid: ply?.solid ?? true
      }
    };
    return {
      method,
      cabinetNames: cabs.map((c, idx) => `#${idx + 1} ${c.name} (${c.width}\xD7${c.height})`),
      summary: `${bodyThk}mm body \xB7 ${mdfThk}mm MDF \xB7 ${backThk}mm back \xB7 divDeduct ${dividerDeduct}mm \xB7 boring ${shelfHoleCenter}/${shelfHoleSpacing}\xD7${shelfHolesPerSide}${ply?.name ? ` \xB7 ${ply.name}` : ""}`
    };
  } catch (err) {
    return {
      method: null,
      cabinetNames: [],
      summary: "",
      error: err instanceof Error ? err.message : "Could not parse JSON file"
    };
  }
}
function applyMethodWorkshopSettings(S, method) {
  const ws = method.workshopSettings;
  if (!ws) return S;
  let nextPlyMaterials = [...S.plyMaterials ?? []];
  let nextDefaultPlyId = S.defaultPlyId;
  if (ws.plyName) {
    const existing = nextPlyMaterials.find((p) => p.name.toLowerCase() === ws.plyName.toLowerCase());
    if (existing) {
      nextDefaultPlyId = existing.id;
    } else {
      const created = {
        id: `ply-ws-${Date.now().toString(36)}`,
        name: ws.plyName,
        color: ws.plyColor || "#ffffff",
        opacity: 1,
        solid: ws.plySolid ?? true,
        grainRot: 0
      };
      nextPlyMaterials = [created, ...nextPlyMaterials];
      nextDefaultPlyId = created.id;
    }
  }
  return {
    ...S,
    bodyThk: ws.bodyThk ?? S.bodyThk,
    mdfThk: ws.mdfThk ?? S.mdfThk,
    backThk: ws.backThk ?? S.backThk,
    dividerDeduct: ws.dividerDeduct ?? S.dividerDeduct,
    shelfHoleCenter: ws.shelfHoleCenter ?? S.shelfHoleCenter,
    shelfHoleSpacing: ws.shelfHoleSpacing ?? S.shelfHoleSpacing,
    shelfHolesPerSide: ws.shelfHolesPerSide ?? S.shelfHolesPerSide,
    shelfFrontSetback: ws.shelfFrontSetback ?? S.shelfFrontSetback,
    shelfIncrease: ws.shelfIncrease ?? S.shelfIncrease,
    slotWidth: ws.slotWidth ?? S.slotWidth,
    slotFromFront: ws.slotFromFront ?? S.slotFromFront,
    kickInNesting: ws.kickInNesting ?? S.kickInNesting,
    clampHoles: ws.clampHoles ?? S.clampHoles,
    bandMarkers: ws.bandMarkers ?? S.bandMarkers,
    mdfSheet: ws.mdfSheet ?? S.mdfSheet,
    plyMaterials: nextPlyMaterials,
    defaultPlyId: nextDefaultPlyId
  };
}
function resolveCabinetMethod(cab, S) {
  const list = S.manufacturingMethods?.length ? S.manufacturingMethods : defaultManufacturingMethods();
  const base = list.find((m) => m.id === cab.methodId) ?? list.find((m) => m.id === S.activeMethodId) ?? list[0];
  const ov = cab.panelOverrides;
  const topPriority = ov?.["top"]?.priority ?? cab.structureOverride?.topPriority ?? base.structure.topPriority;
  const bottomPriority = ov?.["bottom"]?.priority ?? cab.structureOverride?.bottomPriority ?? base.structure.bottomPriority;
  return {
    ...base,
    structure: {
      ...base.structure,
      ...cab.structureOverride ?? {},
      topPriority,
      bottomPriority
    }
  };
}
function methodUsesCustomGeometry(method) {
  const s = method.structure;
  return s.topPriority !== "underpass" || s.bottomPriority !== "underpass" || s.backMode !== "applied" || s.plinthMode !== "separate-box";
}
function solveCarcassJoints(cab, S, method, boxH, frontThkVal, backThkVal) {
  const T = S.bodyThk;
  const W = cab.width;
  const insideW = Math.max(40, W - 2 * T);
  const topOver = method.structure.topPriority === "overpass";
  const bottomOver = method.structure.bottomPriority === "overpass";
  const backMode = method.structure.backMode;
  const plinthMode = method.structure.plinthMode;
  const frontDeduction = cab.hasFronts !== false ? frontThkVal : 0;
  const appliedBackDeduction = backMode === "applied" && cab.hasBack !== false ? backThkVal : 0;
  const depthMm = Math.max(40, cab.depth - frontDeduction - appliedBackDeduction);
  const sideH = Math.max(40, boxH - (topOver ? T : 0) - (bottomOver ? T : 0));
  const sideYOffset = bottomOver ? T : 0;
  const topW = topOver ? W : insideW;
  const bottomW = bottomOver ? W : insideW;
  const grooveDepthMm = Math.max(4, Math.min(T - 4, method.structure.backGrooveDepthMm));
  const grooveWidthMm = Math.max(4, backThkVal + 0.5);
  const innerClearH = Math.max(40, boxH - 2 * T);
  let backW = Math.max(W - 2, boxH - 2);
  let backH = Math.min(W - 2, boxH - 2);
  let backInsetFromRear = 0;
  if (backMode === "grooved") {
    const rawW = insideW + 2 * grooveDepthMm - 1;
    const rawH = innerClearH + 2 * grooveDepthMm - 1;
    backW = Math.max(rawW, rawH);
    backH = Math.min(rawW, rawH);
    backInsetFromRear = Math.min(method.structure.backRearClearanceMm, Math.max(0, depthMm - grooveWidthMm - 8));
  } else if (backMode === "rabbeted") {
    const rawW = insideW + 2 * grooveDepthMm - 1;
    const rawH = innerClearH + 2 * grooveDepthMm - 1;
    backW = Math.max(rawW, rawH);
    backH = Math.min(rawW, rawH);
    backInsetFromRear = 0;
  } else if (backMode === "inset") {
    const rawW = Math.max(20, insideW - 1);
    const rawH = Math.max(20, innerClearH - 1);
    backW = Math.max(rawW, rawH);
    backH = Math.min(rawW, rawH);
    backInsetFromRear = Math.min(method.structure.backRearClearanceMm, Math.max(0, depthMm - backThkVal - 8));
  }
  return {
    topOver,
    bottomOver,
    sideH,
    sideYOffset,
    topW,
    bottomW,
    insideW,
    depthMm,
    backMode,
    plinthMode,
    backW,
    backH,
    backInsetFromRear,
    grooveDepthMm,
    grooveWidthMm
  };
}
function methodDefaultBand(role, method, legacyBand) {
  if (method.edgeRules === "allSides") {
    return { top: true, bottom: true, left: true, right: true };
  }
  if (method.edgeRules === "visibleSidesAndFront") {
    if (role === "side-L" || role === "side-R") return { top: true, bottom: true, left: true, right: true };
    if (role === "top" || role === "bottom") return { top: true, bottom: false, left: true, right: true };
  }
  return { ...legacyBand };
}
function applyPanelOverrideToPart(part, cab, method, axis = "none") {
  const key = part.panelKey;
  const ov = key ? cab.panelOverrides?.[key] : void 0;
  let next = {
    ...part,
    edgeThicknessMm: ov?.edgeThicknessMm ?? part.edgeThicknessMm ?? method.edgeThicknessMm
  };
  if (!ov) return next;
  if (ov.band) next = { ...next, band: { ...ov.band } };
  if (ov.matId !== void 0 && next.material === "plywood") {
    next = { ...next, matId: ov.matId ?? void 0 };
  }
  if (ov.grainLock !== void 0 && ov.grainLock !== null) {
    next = { ...next, grain: ov.grainLock };
  }
  const frontIn = Number.isFinite(ov.frontInsetMm) ? Math.max(0, Math.min(200, ov.frontInsetMm)) : 0;
  const rearIn = Number.isFinite(ov.rearInsetMm) ? Math.max(0, Math.min(200, ov.rearInsetMm)) : 0;
  if ((frontIn > 0 || rearIn > 0) && axis !== "none") {
    if (axis === "depth-w") next = { ...next, w: Math.max(40, Math.round((next.w - frontIn - rearIn) * 10) / 10) };
    else if (axis === "depth-h") next = { ...next, h: Math.max(40, Math.round((next.h - frontIn - rearIn) * 10) / 10) };
  }
  const tags = [];
  if (ov.band) tags.push("custom banding");
  if (frontIn > 0) tags.push(`front -${frontIn}mm`);
  if (rearIn > 0) tags.push(`rear -${rearIn}mm`);
  if (tags.length) next = { ...next, note: next.note ? `${next.note} \xB7 ${tags.join(" \xB7 ")}` : tags.join(" \xB7 ") };
  return next;
}
function fittingPositions(spanMm, rule) {
  if (rule.type === "none" || spanMm < 90) return [];
  const inset = Math.max(24, Math.min(rule.edgeInsetMm || 37, spanMm / 3));
  if (rule.countRule === "2") return [inset, spanMm - inset];
  if (rule.countRule === "3") return [inset, spanMm / 2, spanMm - inset];
  if (rule.countRule === "pitch32") {
    const pitch = Math.max(32, rule.pitchMm ?? 128);
    const out = [];
    for (let x = inset; x <= spanMm - inset + 0.5; x += pitch) out.push(Math.round(x * 10) / 10);
    if (out.length < 2) return [inset, spanMm - inset];
    return out;
  }
  return spanMm >= 450 ? [inset, spanMm / 2, spanMm - inset] : [inset, spanMm - inset];
}
function pushSafeFittingHole(part, x, y, dia, depth) {
  const rad = dia / 2;
  if (x - rad < 2 || x + rad > part.w - 2 || y - rad < 2 || y + rad > part.h - 2) return false;
  const maxDepth = Math.max(4, Math.min(depth, part.thickness));
  for (const existing of part.holes) {
    if (Math.hypot(existing.x - x, existing.y - y) < (existing.dia + dia) / 2 + 1.5) return false;
  }
  for (const gr of part.grooves) {
    const nx = Math.max(Math.min(gr.x1, gr.x2), Math.min(x, Math.max(gr.x1, gr.x2)));
    const ny = Math.max(Math.min(gr.y1, gr.y2), Math.min(y, Math.max(gr.y1, gr.y2)));
    if (Math.hypot(x - nx, y - ny) < rad + 1) return false;
  }
  const hole = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, dia, depth: maxDepth, kind: "fitting" };
  part.holes.push(hole);
  return true;
}
function applyJointFittings(receivingSpan, sidePart, edgeSide, joinPos, overpassingSpan, rule, bodyThk, sideInvertedX) {
  if (rule.type === "none") return;
  const positions = fittingPositions(Math.min(receivingSpan.h, sidePart.w), rule);
  if (!positions.length) return;
  const ySide = joinPos === "top" ? sidePart.h - bodyThk / 2 : bodyThk / 2;
  const xSpanJointCenter = edgeSide === "left" ? bodyThk / 2 : receivingSpan.w - bodyThk / 2;
  const xCamCenter = edgeSide === "left" ? 34 : receivingSpan.w - 34;
  for (const depthPos of positions) {
    const sx = sideInvertedX ? sidePart.w - depthPos : depthPos;
    if (rule.type === "minifix") {
      if (overpassingSpan) {
        const yCam = joinPos === "top" ? sidePart.h - 34 : 34;
        pushSafeFittingHole(sidePart, sx, yCam, 15, Math.min(13, bodyThk - 2));
        pushSafeFittingHole(receivingSpan, xSpanJointCenter, depthPos, 5, Math.min(11, bodyThk - 2));
      } else {
        pushSafeFittingHole(receivingSpan, xCamCenter, depthPos, 15, Math.min(13, bodyThk - 2));
        pushSafeFittingHole(sidePart, sx, ySide, 8, Math.min(12, bodyThk - 2));
        if (depthPos + 32 < receivingSpan.h - 28) {
          pushSafeFittingHole(receivingSpan, xSpanJointCenter, depthPos + 32, 8, Math.min(12, bodyThk - 2));
          pushSafeFittingHole(sidePart, sideInvertedX ? sidePart.w - (depthPos + 32) : depthPos + 32, ySide, 8, Math.min(12, bodyThk - 2));
        }
      }
    } else if (rule.type === "dowel") {
      pushSafeFittingHole(sidePart, sx, ySide, 8, Math.min(12, bodyThk - 2));
      pushSafeFittingHole(receivingSpan, xSpanJointCenter, depthPos, 8, Math.min(12, bodyThk - 2));
    } else if (rule.type === "confirmat") {
      if (overpassingSpan) {
        pushSafeFittingHole(receivingSpan, xSpanJointCenter, depthPos, 5, bodyThk);
      } else {
        pushSafeFittingHole(sidePart, sx, ySide, 5, bodyThk);
      }
    } else if (rule.type === "cabineo") {
      const yCab = joinPos === "top" ? sidePart.h - 14 : 14;
      if (overpassingSpan) {
        pushSafeFittingHole(sidePart, sx, yCab, 15, Math.min(12, bodyThk - 2));
      } else {
        const xCab = edgeSide === "left" ? 14 : receivingSpan.w - 14;
        pushSafeFittingHole(receivingSpan, xCab, depthPos, 15, Math.min(12, bodyThk - 2));
      }
    }
  }
}
function fittingHardwareBom(cabs, S) {
  let minifixCount = 0;
  let dowelCount = 0;
  let confirmatCount = 0;
  let cabineoCount = 0;
  let plinthLegs = 0;
  for (const cab of cabs) {
    const qty = Math.max(1, cab.qty || 1);
    const method = resolveCabinetMethod(cab, S);
    const D = Math.max(100, cab.depth - (cab.hasFronts !== false ? S.mdfThk : 0));
    const addRule = (rule, joints) => {
      if (rule.type === "none" || joints <= 0) return;
      const n = fittingPositions(D, rule).length * joints * qty;
      if (rule.type === "minifix") {
        minifixCount += n;
        dowelCount += n;
      } else if (rule.type === "dowel") dowelCount += n;
      else if (rule.type === "confirmat") confirmatCount += n;
      else if (rule.type === "cabineo") cabineoCount += n;
    };
    addRule(method.fittings.topSide, 2);
    addRule(method.fittings.bottomSide, 2);
    const rowDividers = Math.max(0, cab.rows.length - 1);
    addRule(method.fittings.fixedShelfJoin, rowDividers * 2);
    let colDividers = 0;
    for (const r3 of cab.rows) colDividers += Math.max(0, (r3.columns?.length ?? 1) - 1);
    addRule(method.fittings.divisionJoin, colDividers * 2);
    if (method.structure.plinthMode === "legs" && cab.hasToeKick) {
      plinthLegs += (cab.width >= 850 ? 6 : 4) * qty;
    }
  }
  const rows = [];
  if (minifixCount > 0) rows.push({ item: "Minifix Cam-Lock + Bolt", spec: "\xD815mm cam housing + M6 bolt", unit: "pcs", qty: minifixCount });
  if (dowelCount > 0) rows.push({ item: "Wood Dowel", spec: "\xD88 \xD7 35mm fluted beech", unit: "pcs", qty: dowelCount });
  if (confirmatCount > 0) rows.push({ item: "Confirmat Screw", spec: "7 \xD7 50mm carcass screw", unit: "pcs", qty: confirmatCount });
  if (cabineoCount > 0) rows.push({ item: "Lamello Cabineo 12", spec: "One-piece CNC housing + M6 screw", unit: "pcs", qty: cabineoCount });
  if (plinthLegs > 0) rows.push({ item: "Adjustable Plinth Leg", spec: "100mm heavy-duty levelling foot", unit: "pcs", qty: plinthLegs });
  return rows;
}
function defaultRoomConfig(preset = "straight") {
  return applyRoomPreset(preset, {
    preset,
    walls: [],
    openings: [],
    fillers: [],
    countertop: {
      enabled: true,
      autoFromBase: true,
      thickness: 38,
      frontOverhang: 30,
      sideOverhang: 0,
      backsplashH: 100,
      materialName: "Compact Quartz 38mm",
      color: "#cbd5e1",
      cutouts: []
    },
    continuousPlinth: true,
    snapToWall: true,
    snapToNeighbor: true,
    snapToGrid: true,
    snapGridMm: 25,
    cabinetClearanceMm: 0,
    showWallsIn3D: true,
    showCountertopIn3D: true,
    showDimensions: true
  });
}
function applyRoomPreset(preset, prev) {
  const base = prev ?? defaultRoomConfig("straight");
  let walls;
  if (preset === "l-shape") {
    walls = [
      { id: "wall-back", label: "North Wall", x1: 0, y1: 0, x2: 3600, y2: 0, height: 2400, thickness: 120 },
      { id: "wall-right", label: "East Wall", x1: 3600, y1: 0, x2: 3600, y2: 2600, height: 2400, thickness: 120 }
    ];
  } else if (preset === "u-shape") {
    walls = [
      { id: "wall-left", label: "West Wall", x1: 0, y1: 2400, x2: 0, y2: 0, height: 2400, thickness: 120 },
      { id: "wall-back", label: "North Wall", x1: 0, y1: 0, x2: 3600, y2: 0, height: 2400, thickness: 120 },
      { id: "wall-right", label: "East Wall", x1: 3600, y1: 0, x2: 3600, y2: 2400, height: 2400, thickness: 120 }
    ];
  } else if (preset === "galley") {
    walls = [
      { id: "wall-north", label: "North Wall", x1: 0, y1: 0, x2: 3600, y2: 0, height: 2400, thickness: 120 },
      { id: "wall-south", label: "South Wall", x1: 0, y1: 2200, x2: 3600, y2: 2200, height: 2400, thickness: 120 }
    ];
  } else {
    walls = [
      { id: "wall-back", label: "Back Wall", x1: 0, y1: 0, x2: 3600, y2: 0, height: 2400, thickness: 120 }
    ];
  }
  const wallIds = new Set(walls.map((w) => w.id));
  return {
    ...base,
    preset,
    walls,
    openings: (base.openings ?? []).filter((op) => wallIds.has(op.wallId))
  };
}
var BASE_TYPES = /* @__PURE__ */ new Set(["base", "doorBase", "sinkBase", "cooktopBase", "cornerBase", "baseDoorFixed", "L", "C", "custom"]);
function computeAutoCountertopRuns(cabs, room) {
  if (!room.countertop.enabled || !room.countertop.autoFromBase) return [];
  const placedBase = [];
  let cursorX = 0;
  for (const cab of cabs) {
    const rotDeg = cab.plan?.rotDeg ?? 0;
    const swapped = Math.round(rotDeg / 90) % 2 !== 0;
    const spanW = swapped ? cab.depth : cab.width;
    const spanD = swapped ? cab.width : cab.depth;
    const px = cab.plan?.x ?? cab.layout?.x ?? cursorX;
    const pz = cab.plan?.z ?? 0;
    cursorX = Math.max(cursorX + spanW, px + spanW);
    if (!BASE_TYPES.has(cab.type) || cab.height > 1050) continue;
    placedBase.push({ x: px, z: pz, w: spanW, h: cab.height, d: spanD, cab });
  }
  if (!placedBase.length) return [];
  const sorted = [...placedBase].sort((a, b) => a.x - b.x);
  const runs = [];
  for (const item of sorted) {
    const match = runs.find((run) => {
      const last = run[run.length - 1];
      return Math.abs(last.z - item.z) <= 80 && item.x <= last.x + last.w + 160;
    });
    if (match) match.push(item);
    else runs.push([item]);
  }
  return runs.map((run, idx) => {
    const minX = Math.min(...run.map((r3) => r3.x)) - room.countertop.sideOverhang;
    const maxX = Math.max(...run.map((r3) => r3.x + r3.w)) + room.countertop.sideOverhang;
    const minZ = Math.min(...run.map((r3) => r3.z));
    const maxD = Math.max(...run.map((r3) => r3.d)) + room.countertop.frontOverhang;
    const topY = Math.max(...run.map((r3) => r3.h));
    const cutouts = [...room.countertop.cutouts ?? []];
    for (const item of run) {
      if (item.cab.type === "sinkBase") {
        const cw = Math.min(item.w - 80, 760);
        const cd = Math.min(item.d - 110, 440);
        if (cw > 200 && cd > 200) {
          cutouts.push({
            id: `auto-sink-${item.cab.id}`,
            label: `Sink cutout (${item.cab.name})`,
            shape: "rect",
            x: item.x - minX + (item.w - cw) / 2,
            z: Math.max(50, (item.d - cd) / 2),
            width: cw,
            depth: cd,
            cabinetId: item.cab.id
          });
        }
      } else if (item.cab.type === "cooktopBase") {
        const cw = Math.min(item.w - 80, 560);
        const cd = Math.min(item.d - 90, 480);
        if (cw > 200 && cd > 200) {
          cutouts.push({
            id: `auto-hob-${item.cab.id}`,
            label: `Cooktop cutout (${item.cab.name})`,
            shape: "rect",
            x: item.x - minX + (item.w - cw) / 2,
            z: Math.max(45, (item.d - cd) / 2),
            width: cw,
            depth: cd,
            cabinetId: item.cab.id
          });
        }
      }
    }
    return {
      id: `slab-${idx + 1}`,
      x: Math.round(minX * 10) / 10,
      y: topY,
      z: minZ,
      width: Math.round((maxX - minX) * 10) / 10,
      depth: Math.round(maxD * 10) / 10,
      thickness: room.countertop.thickness,
      backsplashH: room.countertop.backsplashH,
      cutouts
    };
  });
}
function generateRoomParts(project, cabs, S) {
  const room = project?.room;
  if (!room) return [];
  const parts = [];
  for (const f of room.fillers ?? []) {
    const mat = f.mat ?? "mdf";
    const thk = mat === "mdf" ? S.mdfThk : S.bodyThk;
    const isOak = mat === "mdf" ? (f.finish ?? S.mdfFinish) === "oak" : false;
    parts.push({
      cabId: `room:filler:${f.id}`,
      cabName: "Room Elements",
      name: f.label || "Wall Filler Strip",
      w: Math.max(10, Math.round(f.height * 10) / 10),
      h: Math.max(10, Math.round(f.width * 10) / 10),
      qty: 1,
      material: mat,
      thickness: thk,
      matId: mat === "plywood" ? f.matId ?? S.defaultPlyId : void 0,
      band: mat === "plywood" || isOak ? { top: true, bottom: true, left: true, right: true } : {},
      holes: [],
      grooves: [],
      shape: "rect",
      outline: [],
      grain: mat === "plywood" || isOak,
      note: `Room filler strip \xB7 ${Math.round(f.width)}\xD7${Math.round(f.height)}\xD7${thk}mm`
    });
  }
  const slabs = computeAutoCountertopRuns(cabs, room);
  slabs.forEach((slab, idx) => {
    const cutList = slab.cutouts.map((c) => c.label).join(", ");
    parts.push({
      cabId: `room:countertop:${slab.id}`,
      cabName: "Room Elements",
      name: `Countertop Slab #${idx + 1}`,
      w: slab.width,
      h: slab.depth,
      qty: 1,
      material: "mdf",
      thickness: slab.thickness,
      band: { top: true, left: true, right: true },
      holes: [],
      grooves: [],
      cutouts: slab.cutouts.map((c) => ({
        id: c.id,
        shape: c.shape,
        x: c.x,
        y: c.z,
        width: c.width,
        height: c.depth,
        label: c.label
      })),
      shape: "rect",
      outline: [],
      grain: false,
      skipNest: true,
      note: `${room.countertop.materialName} \xB7 ${slab.thickness}mm${cutList ? ` \xB7 Cutouts: ${cutList}` : ""}`
    });
    if (slab.backsplashH > 0) {
      parts.push({
        cabId: `room:backsplash:${slab.id}`,
        cabName: "Room Elements",
        name: `Backsplash Upstand #${idx + 1}`,
        w: slab.width,
        h: slab.backsplashH,
        qty: 1,
        material: "mdf",
        thickness: 18,
        band: { top: true, left: true, right: true },
        holes: [],
        grooves: [],
        shape: "rect",
        outline: [],
        grain: false,
        skipNest: true,
        note: `${room.countertop.materialName} backsplash \xB7 ${slab.backsplashH}mm`
      });
    }
  });
  if (room.continuousPlinth) {
    for (const slab of slabs) {
      const hasKicked = cabs.some((c) => c.hasToeKick && BASE_TYPES.has(c.type));
      if (hasKicked) {
        parts.push({
          cabId: `room:plinth:${slab.id}`,
          cabName: "Room Elements",
          name: `Continuous Plinth Fascia (${slab.id})`,
          w: Math.max(40, Math.round((slab.width - room.countertop.sideOverhang * 2) * 10) / 10),
          h: S.kickHeight,
          qty: 1,
          material: "plywood",
          thickness: S.bodyThk,
          matId: S.defaultPlyId,
          band: { top: true },
          holes: [],
          grooves: [],
          shape: "rect",
          outline: [],
          grain: true,
          note: `Continuous room toe-kick strip \xB7 ${S.kickHeight}mm`
        });
      }
    }
  }
  return parts;
}

// src/lib/defaults.ts
var uid = () => Math.random().toString(36).slice(2, 10);
var DEFAULT_PLY_ID = "ply-default";
var DEFAULT_PLY_COLOR = "#b78a58";
var DOMICILE_PROFILE_ID = "domicile-standard";
var DEFAULT_DRAWER_PROFILE_ID = DOMICILE_PROFILE_ID;
var DEFAULT_MACHINE_PROFILE_ID = "generic-router-estimate";
var defaultMachineProfiles = () => [
  createSyntecAtcProfile(DEFAULT_MACHINE_PROFILE_ID)
];
var PLY_WHITE = "#f2f1ed";
var defaultPlyMaterials = () => [
  { id: DEFAULT_PLY_ID, name: "Plywood White", color: PLY_WHITE, opacity: 1, solid: true },
  { id: "ply-grain", name: "Plywood (grain)", color: DEFAULT_PLY_COLOR, opacity: 1 }
];
function plyMaterialsOf(S) {
  return Array.isArray(S.plyMaterials) && S.plyMaterials.length ? S.plyMaterials : defaultPlyMaterials();
}
function defaultPlyId(S) {
  return plyMaterialById(S, S.defaultPlyId).id;
}
function plyMaterialById(S, id) {
  const lib = plyMaterialsOf(S);
  if (id) {
    const hit = lib.find((m) => m.id === id);
    if (hit) return hit;
  }
  const def = lib.find((m) => m.id === S.defaultPlyId);
  return def ?? lib[0];
}
var plyMaterialOf = (S, cab) => plyMaterialById(S, cab.matId);
var partMatName = (S, p) => {
  if (p.material === "plywood") return plyMaterialById(S, p.matId ?? null).name;
  if (p.material === "back") return `Veneer back \xB7 ${plyMaterialById(S, p.matId ?? null).name}`;
  if (p.material === "mdf") return "MDF";
  if (p.material === "glass") return "Glass (ref)";
  return p.material;
};
var AVAILABLE_DRAWER_DEPTHS = [25, 30, 35, 40, 45, 50];
var DEFAULT_SLIDE_HOLE_PATTERNS = {
  "25": [39, 71, 167, 231],
  "30": [39, 71, 167, 231],
  "35": [39, 71, 167, 231],
  "40": [39, 71, 167, 263],
  "45": [39, 71, 167, 263],
  "50": [39, 71, 263, 341],
  // kitchen-mode drawers use a dedicated industry pattern (always 50cm slide)
  kitchen: [38, 61, 261.5, 294.5]
};
function normalizeSlidePatterns(p) {
  const out = {};
  for (const k of [...AVAILABLE_DRAWER_DEPTHS.map(String), "kitchen"]) {
    const arr = p?.[k];
    out[k] = Array.isArray(arr) && arr.length ? arr.map(Number) : [...DEFAULT_SLIDE_HOLE_PATTERNS[k]];
  }
  return out;
}
var DEFAULT_SETTINGS = {
  bodyThk: 16.5,
  mdfThk: 19,
  backThk: 5,
  glassThk: 19,
  // glass / aluminum door front thickness (deducted from carcass depth)
  drawerThk: 16.5,
  drawerBottomThk: 5,
  bitDiameter: 4,
  holeDiameter: 4.9,
  slideHoleDiameter: 4.9,
  shelfGapMin: 300,
  shelfGapMax: 350,
  shelfGapTarget: 325,
  shelfIncrease: 0.5,
  shelfFrontSetback: 5,
  shelfHoleCenter: 39,
  shelfHoleSpacing: 32,
  shelfHolesPerSide: 3,
  kickHeight: 100,
  kickDepth: 50,
  doorGap: 3,
  dividerDeduct: 33,
  grooveWidth: 5.7,
  grooveFromBottom: 12,
  grooveShorter: 20,
  slotWidth: 18,
  slotFromFront: 80,
  sheetW: 2440,
  // locked: plywood / veneer-back sheets are always 2440 × 1220
  sheetH: 1220,
  mdfSheet: "auto",
  bandMarkers: true,
  railSuitsH: 1100,
  railDressesH: 1750,
  railDouble1: 1e3,
  railDouble2: 2e3,
  railShelfGap: 60,
  railShelfMinGap: 250,
  /* ---- hinge boring (universal 35mm hinge — cups bored in the DOOR) ---- */
  hingeCupDiameter: 35,
  // universal hinge — 35mm cup bored in the DOOR (never the side panels)
  hingeCupDepth: 12.5,
  // standard cup depth
  hingeCupEdge: 21.5,
  // cup CENTER distance from the hinge-side door edge
  mdfFinish: "white",
  // MDF doors/covers default to white (no edge banding)
  glassColor: "#bcd8e8",
  glassOpacity: 0.32,
  frameColor: "#c9ccd4",
  sheetMargin: 4.1,
  partClearance: 4.1,
  maxSheets: 50,
  timeBudget: 8,
  sheetFullThreshold: 0.9,
  grainLock: false,
  nestFrom: "bottom left",
  nestDirection: "X",
  minOffcut: 300,
  colorPlywood: DEFAULT_PLY_COLOR,
  colorMdf: "#d8d4ca",
  colorBack: "#a08a6a",
  colorKick: "#b78a58",
  // matches plywood by default
  colorEdge: "#0284c7",
  opacityPlywood: 1,
  opacityMdf: 1,
  opacityBack: 1,
  opacityKick: 1,
  hiddenFrontDeduct: 57,
  hiddenFrontInset: 30,
  kickInNesting: true,
  clampHoles: true,
  plyMaterials: defaultPlyMaterials(),
  defaultPlyId: DEFAULT_PLY_ID,
  // drawer drilling & box (formerly hardcoded)
  slideHolePatterns: DEFAULT_SLIDE_HOLE_PATTERNS,
  drawerHoleYStart: 60,
  drawerHoleYStep: 55,
  // kitchen drawers use their own hole-height rule (industry pattern)
  kitchenHoleYStart: 75,
  kitchenHoleLastOffset: 55,
  drawerBoxFrontDeduct: 33,
  drawerBoxBackDeduct: 49,
  drawerBoxHiddenExtra: 50,
  drawerBoxDepthFix: 7,
  drawerSideHeightDeduct: 50,
  drawerFrontBackHeightDeduct: 25,
  drawerSideMinHeight: 60,
  drawerFrontBackMinHeight: 40,
  drawerBoxMinWidth: 100,
  drawerBoxMinDepth: 50,
  drawerGrooveMinLength: 20,
  drawerBottomWidthExtra: 18,
  drawerCornerHoleOffset: 7,
  drawerCornerHoleDiameter: 6,
  kitchenDrawerBottomWidthDeduct: 108,
  kitchenDrawerBackWidthDeduct: 120,
  kitchenDrawerHiddenExtra: 50,
  kitchenDrawerBottomDepthDeduct: 5,
  kitchenDrawerMinWidth: 120,
  kitchenDrawerMinDepth: 60,
  kitchenDrawerBottomThicknessRatio: 0.8,
  kitchenDrawerBoxThk: 16.5,
  kitchenDrawerBottomYOffset: 34,
  kitchenDrawerBackMaxHeight: 120,
  kitchenDrawerBackYOffset: 80,
  kitchenDrawerBackInset: 10,
  kitchenDrawerBackHeightThreshold: 200,
  kitchenDrawerBackHeightShort: 68,
  kitchenDrawerBackHeightTall: 183,
  // drawer slide HARDWARE profiles — DOMICILE ships built in (unverified/local)
  drawerProfiles: defaultDrawerProfiles(),
  defaultDrawerProfileId: DEFAULT_DRAWER_PROFILE_ID,
  // BOM waste / loss allowance — every net BOM qty gets an "order" qty on top
  bomWastePct: 10,
  machineProfiles: defaultMachineProfiles(),
  activeMachineProfileId: DEFAULT_MACHINE_PROFILE_ID,
  cncSimulation: {
    safeZ: 50,
    origin: "bottom-left",
    grooveDepth: 6,
    tabCount: 4,
    tabWidth: 12,
    tabThickness: 2,
    playbackSpeed: 1,
    showToolEnvelope: true,
    showTabMarkers: true,
    controller: "syntec-atc",
    emitMetricG21: true,
    workOffset: "G54",
    rampEnabled: true,
    rampLengthMm: 24,
    holdDownMode: "tabs",
    onionSkinMm: 0.3,
    useCannedDrill: false,
    vacuumControl: false,
    parkMode: "safe-z",
    optimizeRapids: true,
    viewMode: "2d",
    machineHomeX: 0,
    machineHomeY: 3e3,
    machineParkZ: 100
  },
  toolpathValidationRecords: [],
  manufacturingMethods: defaultManufacturingMethods(),
  activeMethodId: DEFAULT_METHOD_ID,
  materialSheets: {
    plywood: { w: 2440, h: 1220 },
    back: { w: 2440, h: 1220 },
    mdf: { w: 2440, h: 1220 }
  },
  offcutLibrary: [],
  useSavedOffcuts: false
};
function wastePctOf(S) {
  const v = Number(S?.bomWastePct);
  return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 10;
}
function applyWaste(net, unit, pct) {
  const gross = Math.max(0, net) * (1 + Math.max(0, pct) / 100);
  const u = (unit || "").toLowerCase();
  if (u.startsWith("sheet") || u === "pcs" || u === "pairs" || u === "pair") {
    const n = Math.ceil(gross - 1e-9);
    return net > 0 ? Math.max(1, n) : 0;
  }
  if (u === "m" || u === "meter" || u === "meters") return Math.ceil(gross * 10 - 1e-9) / 10;
  return Math.ceil(gross * 100 - 1e-9) / 100;
}
function bomWasteItem(item) {
  const s = (item || "").toLowerCase();
  return s.includes("edge banding") || s.includes("shelf pin") || s.includes("hinge");
}
function bomOrderQty(net, unit, item, pct) {
  return bomWasteItem(item) ? applyWaste(net, unit, pct) : net;
}
var DEFAULT_SLIDE_CM = 50;
var DRAWER_HOLE_PATTERNS = {
  25: [39, 71, 167, 231],
  30: [39, 71, 167, 231],
  35: [39, 71, 167, 231],
  40: [39, 71, 167, 263],
  45: [39, 71, 167, 263],
  50: [39, 71, 263, 341]
};
var FIRST_DRAWER_HOLE_HEIGHT = 60;
var DRAWER_HEIGHT_INCREMENT = 55;
function getDrawerHolePattern(slideDepthCm) {
  const d = Math.round(slideDepthCm);
  if (DRAWER_HOLE_PATTERNS[d]) return DRAWER_HOLE_PATTERNS[d];
  const lower = [...AVAILABLE_DRAWER_DEPTHS].reverse().find((x) => x <= d);
  return DRAWER_HOLE_PATTERNS[lower ?? AVAILABLE_DRAWER_DEPTHS[0]];
}
function findNearestDrawerDepth(depthMm) {
  const cm = depthMm / 10;
  for (let i = AVAILABLE_DRAWER_DEPTHS.length - 1; i >= 0; i--) if (AVAILABLE_DRAWER_DEPTHS[i] <= cm) return AVAILABLE_DRAWER_DEPTHS[i];
  return AVAILABLE_DRAWER_DEPTHS[0];
}
var KITCHEN_SLIDE_CM = 50;
var KITCHEN_SLIDE_PATTERN = [38, 61, 261.5, 294.5];
var KITCHEN_FIRST_HOLE_Y = 75;
var KITCHEN_LAST_DRAWER_OFFSET = 55;
function domicileProfile() {
  return {
    id: DOMICILE_PROFILE_ID,
    brand: "DOMICILE",
    model: "DOMICILE Local Ball-Bearing",
    lengthsCm: [...AVAILABLE_DRAWER_DEPTHS],
    holePatterns: Object.fromEntries(
      AVAILABLE_DRAWER_DEPTHS.map((d) => [String(d), [...DEFAULT_SLIDE_HOLE_PATTERNS[String(d)] ?? getDrawerHolePattern(d)]])
    ),
    verified: false,
    notes: "Local brand baseline \u2014 numbers come from the project per-depth table, NOT a manufacturer drawing. Measure the slide you actually buy, correct the patterns, then tick Verified and record the source."
  };
}
function defaultDrawerProfiles() {
  return [domicileProfile()];
}
var posInt = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
function migrateDrawerProfile(p, fallbackId) {
  const lengths = Array.from(new Set((Array.isArray(p?.lengthsCm) ? p.lengthsCm : []).map(posInt).filter((n) => n > 0))).sort((a, b) => a - b);
  const raw = p?.holePatterns && typeof p.holePatterns === "object" ? p.holePatterns : {};
  const holePatterns = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = posInt(k);
    const arr = Array.isArray(v) ? v.map(Number).filter((n) => Number.isFinite(n) && n > 0) : [];
    if (key > 0 && arr.length) holePatterns[String(key)] = arr;
  }
  const back = Number(p?.boxBackDeduct);
  const depthFix = Number(p?.boxDepthFix);
  const normalizeLengthValues = (values) => {
    if (!values || typeof values !== "object" || Array.isArray(values)) return {};
    return Object.fromEntries(
      Object.entries(values).map(([key, value]) => [String(posInt(key)), Number(value)]).filter(([key, value]) => key !== "0" && Number.isFinite(value) && value >= 0)
    );
  };
  const rawParameters = p?.parametersByLength && typeof p.parametersByLength === "object" ? p.parametersByLength : {};
  const parameterKeys = [
    "drawerThk",
    "drawerBottomThk",
    "drawerSideHeightDeduct",
    "drawerFrontBackHeightDeduct",
    "drawerSideMinHeight",
    "drawerFrontBackMinHeight",
    "drawerBoxMinWidth",
    "drawerBoxMinDepth",
    "drawerGrooveMinLength",
    "drawerBottomWidthExtra",
    "drawerCornerHoleOffset",
    "drawerCornerHoleDiameter",
    "hiddenFrontDeduct",
    "hiddenFrontInset",
    "slideHoleDiameter",
    "grooveWidth",
    "grooveFromBottom",
    "grooveShorter",
    "drawerHoleYStart",
    "drawerHoleYStep",
    "kitchenHoleYStart",
    "kitchenHoleLastOffset",
    "drawerBoxFrontDeduct",
    "drawerBoxBackDeduct",
    "drawerBoxHiddenExtra",
    "drawerBoxDepthFix",
    "kitchenDrawerBottomWidthDeduct",
    "kitchenDrawerBackWidthDeduct",
    "kitchenDrawerHiddenExtra",
    "kitchenDrawerBottomDepthDeduct",
    "kitchenDrawerMinWidth",
    "kitchenDrawerMinDepth",
    "kitchenDrawerBottomThicknessRatio",
    "kitchenDrawerBoxThk",
    "kitchenDrawerBottomYOffset",
    "kitchenDrawerBackMaxHeight",
    "kitchenDrawerBackYOffset",
    "kitchenDrawerBackInset",
    "kitchenDrawerBackHeightThreshold",
    "kitchenDrawerBackHeightShort",
    "kitchenDrawerBackHeightTall"
  ];
  const parametersByLength = Object.fromEntries(Object.entries(rawParameters).flatMap(([rawKey, rawValue]) => {
    const key = String(posInt(rawKey));
    if (key === "0" || !rawValue || typeof rawValue !== "object") return [];
    const values = rawValue;
    const params = {};
    for (const field of parameterKeys) {
      const value = Number(values[field]);
      if (values[field] != null && Number.isFinite(value) && value >= 0) params[field] = value;
    }
    const pattern = values.holePatternX;
    if (Array.isArray(pattern)) {
      const cleanPattern = pattern.map(Number).filter((value) => Number.isFinite(value) && value > 0);
      if (cleanPattern.length) params.holePatternX = cleanPattern;
    }
    return Object.keys(params).length ? [[key, params]] : [];
  }));
  return {
    id: typeof p?.id === "string" && p.id.trim() ? p.id : fallbackId ?? uid(),
    brand: String(p?.brand ?? "").trim() || "DOMICILE",
    model: String(p?.model ?? "").trim() || "Unnamed slide",
    lengthsCm: lengths.length ? lengths : [...AVAILABLE_DRAWER_DEPTHS],
    holePatterns,
    verified: p?.verified === true,
    source: String(p?.source ?? "").trim() || void 0,
    boxBackDeduct: p?.boxBackDeduct != null && Number.isFinite(back) && back >= 0 ? back : void 0,
    boxDepthFix: p?.boxDepthFix != null && Number.isFinite(depthFix) && depthFix >= 0 ? depthFix : void 0,
    boxBackDeductByLength: normalizeLengthValues(p?.boxBackDeductByLength),
    boxDepthFixByLength: normalizeLengthValues(p?.boxDepthFixByLength),
    parametersByLength,
    notes: String(p?.notes ?? "").trim() || void 0,
    archived: p?.archived === true
  };
}
function normalizeDrawerProfiles(list) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const p = migrateDrawerProfile(raw);
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  if (!out.some((p) => p.id === DOMICILE_PROFILE_ID)) out.unshift(domicileProfile());
  return out;
}
function resolveDrawerProfile(id, S) {
  const list = normalizeDrawerProfiles(S?.drawerProfiles);
  return list.find((p) => p.id === id) ?? list.find((p) => p.id === S?.defaultDrawerProfileId) ?? list.find((p) => p.id === DOMICILE_PROFILE_ID) ?? list[0];
}
function slideDepthForCabinet(carcassDepthMm, isKitchen = false) {
  if (isKitchen) {
    if (carcassDepthMm > 500) return 50;
    if (carcassDepthMm >= 460) return 45;
  }
  return findNearestDrawerDepth(Math.max(0, carcassDepthMm - 15));
}
var DOOR_GAP_BETWEEN_DOUBLE = 3;
var HINGE_BRANDS = ["Blum Clip Top", "Blum Clip Top Blumotion", "Universal 35mm"];
var doorHingeCount = (doorH) => doorH < 900 ? 2 : doorH < 1800 ? 3 : doorH < 2400 ? 4 : doorH < 3e3 ? 5 : 6;
var mkDoor = (type = "single", p) => ({
  type,
  style: "overlay",
  swing: "left",
  material: "mdf",
  mdfThk: DEFAULT_SETTINGS.mdfThk,
  hingeBrand: HINGE_BRANDS[0],
  hasHandle: true,
  handlePos: "top",
  ...p
});
var mkDrawer = (frontHeight = 200, p) => ({
  id: uid(),
  frontHeight,
  hidden: false,
  slideDepthCm: DEFAULT_SLIDE_CM,
  frontMdf: false,
  // MDF fronts are opt-in for every drawer
  ...p
});
var mkColumn = (p) => ({
  id: uid(),
  width: 0,
  shelves: 0,
  door: null,
  drawers: [],
  drawerAlign: "bottom",
  // drawer bank sits at the section bottom unless changed
  ...p
});
var TYPE_META = {
  custom: { label: "Custom Cabinet", desc: "Blank cabinet \u2014 configure everything", dims: [600, 720, 560], kick: true, kitchen: false },
  base: { label: "Base Unit", desc: "Floor unit with toe kick", dims: [600, 720, 560], kick: true, kitchen: true },
  doorBase: { label: "Door Base", desc: "Floor unit with double doors and shelf", dims: [600, 720, 560], kick: true, kitchen: true },
  sinkBase: { label: "Sink Base", desc: "Double-door floor unit with clear interior", dims: [900, 720, 560], kick: true, kitchen: true },
  cooktopBase: { label: "Cooktop Drawer Base", desc: "Shallow top drawer and two deep drawers", dims: [800, 720, 560], kick: true, kitchen: true },
  wall: { label: "Wall Unit", desc: "No kick, wall hung", dims: [600, 720, 350], kick: false, kitchen: true },
  openWall: { label: "Open Wall Shelves", desc: "Wall-mounted open shelving", dims: [600, 720, 350], kick: false, kitchen: true },
  tall: { label: "Tall Unit", desc: "Pantry / oven housing", dims: [600, 2100, 560], kick: true, kitchen: true },
  fridgeHousing: { label: "Refrigerator Housing", desc: "Full-height appliance opening with top storage", dims: [900, 2100, 650], kick: true, kitchen: true },
  cornerBase: { label: "Corner Base", desc: "5-sided pentagon footprint", dims: [900, 720, 900], kick: true, kitchen: true },
  cornerWall: { label: "Corner Wall", desc: "5-sided, wall hung", dims: [700, 720, 700], kick: false, kitchen: true },
  baseDoorFixed: { label: "Base + Door & Fixed", desc: "Door over fixed panel", dims: [600, 720, 560], kick: true, kitchen: false },
  L: { label: "L Cabinet", desc: "Side panels notched at top-front corner", dims: [600, 720, 560], kick: true, kitchen: true },
  C: { label: "C Cabinet", desc: "Side panels with top + mid notches", dims: [600, 720, 560], kick: true, kitchen: true }
};
var DEFAULT_CUTS = {
  lCutW: 27,
  lCutH: 58,
  cCutW: 27,
  cCutTopH: 58,
  cCutMidH: 75,
  cCutOffsetFromBottom: 290
};
function shelfGap(H, n, S) {
  return (H - n * S.bodyThk) / (n + 1);
}
function recommendedShelves(H, S) {
  let bestN = -1;
  let bestScore = Infinity;
  for (let n = 0; n < 30; n++) {
    const gap = shelfGap(H, n, S);
    if (gap >= S.shelfGapMin && gap <= S.shelfGapMax) {
      const sc = Math.abs(gap - S.shelfGapTarget);
      if (sc < bestScore) {
        bestScore = sc;
        bestN = n;
      }
    }
  }
  if (bestN >= 0) return bestN;
  for (let n = 0; n < 30; n++) {
    const gap = shelfGap(H, n, S);
    if (gap >= S.shelfGapMin - 25 && gap <= S.shelfGapMax + 25) {
      const sc = Math.abs(gap - S.shelfGapTarget) * 2;
      if (sc < bestScore) {
        bestScore = sc;
        bestN = n;
      }
    }
  }
  if (bestN >= 0) return bestN;
  if (H >= 400) {
    let fb = 1, fbScore = Infinity;
    for (let n = 1; n < 30; n++) {
      const sc = Math.abs(shelfGap(H, n, S) - S.shelfGapTarget);
      if (sc < fbScore) {
        fbScore = sc;
        fb = n;
      }
    }
    return fb;
  }
  return 0;
}
var row = (h, cols) => ({ id: uid(), h, columns: cols });
function defaultRows(type, height, width, S = DEFAULT_SETTINGS) {
  void width;
  const kick = TYPE_META[type].kick ? S.kickHeight : 0;
  const BH = height - kick;
  const shel = (H) => recommendedShelves(H, S);
  if (BH < 300) return [row(Math.max(80, BH), [mkColumn()])];
  switch (type) {
    case "custom":
      return [row(BH, [mkColumn({ shelves: Math.max(1, shel(BH)) })])];
    case "doorBase":
      return [row(BH, [mkColumn({ shelves: Math.max(1, shel(BH)), door: mkDoor("double") })])];
    case "sinkBase":
      return [row(BH, [mkColumn({ door: mkDoor("double") })])];
    case "cooktopBase": {
      const top = Math.round(BH * 0.2);
      const middle = Math.round(BH * 0.34);
      const drawers = [top, middle, BH - top - middle].map((frontHeight) => mkDrawer(frontHeight, { frontMdf: true }));
      return [row(BH, [mkColumn({ drawers })])];
    }
    case "wall":
      return [row(BH, [mkColumn({ shelves: Math.max(2, shel(BH)) })])];
    case "openWall":
      return [row(BH, [mkColumn({ shelves: Math.max(2, shel(BH)) })])];
    case "base": {
      const top = Math.round(BH * 0.22);
      const middle = Math.round(BH * 0.34);
      const bottom = BH - top - middle;
      const drawers = [top, middle, bottom].map((frontHeight) => mkDrawer(frontHeight, { frontMdf: true }));
      return [row(BH, [mkColumn({ drawers })])];
    }
    case "L":
    case "C":
      return [row(BH, [mkColumn({ shelves: Math.max(1, shel(BH)) })])];
    case "tall": {
      const scale = Math.min(1, BH / 1600);
      const drawerHeights = [300, 300, 600].map((v) => Math.round(v * scale));
      const microwaveH = Math.round(1600 * scale) - drawerHeights.reduce((sum, v) => sum + v, 0);
      const zones = [
        row(drawerHeights[0], [mkColumn({ drawers: [mkDrawer(drawerHeights[0], { frontMdf: true })] })]),
        row(drawerHeights[1], [mkColumn({ drawers: [mkDrawer(drawerHeights[1], { frontMdf: true })] })]),
        row(drawerHeights[2], [mkColumn()]),
        row(microwaveH, [mkColumn()])
      ];
      const storageH = BH - drawerHeights.reduce((sum, v) => sum + v, 0) - microwaveH;
      if (storageH > 0) zones.push(row(storageH, [mkColumn({ shelves: shel(storageH) })]));
      return zones;
    }
    case "fridgeHousing": {
      const applianceH = Math.min(1800, BH);
      const storageH = BH - applianceH;
      const zones = [row(applianceH, [mkColumn()])];
      if (storageH > 0) zones.push(row(storageH, [mkColumn({ shelves: shel(storageH) })]));
      return zones;
    }
    case "cornerBase":
    case "cornerWall":
      return [row(BH, [mkColumn({ shelves: Math.max(1, shel(BH)) })])];
    case "baseDoorFixed": {
      const fixed = Math.min(200, Math.round(BH * 0.24));
      return [row(fixed, [mkColumn()]), row(BH - fixed, [mkColumn({ shelves: Math.max(1, shel(BH - fixed)) })])];
    }
  }
}
function makeCabinet(type, w, h, d, name, settings = DEFAULT_SETTINGS) {
  const meta = TYPE_META[type];
  void meta;
  const W = Math.max(120, Math.round(w));
  const H = Math.max(120, Math.round(h));
  const D = Math.max(100, Math.round(d));
  return {
    id: uid(),
    name: name.trim() || meta.label,
    type,
    width: W,
    height: H,
    depth: D,
    qty: 1,
    isKitchen: false,
    // kitchen mode is OFF until the user turns it on
    hasToeKick: false,
    // toe kick is OFF until the user enables it
    hasFronts: ["base", "tall", "doorBase", "sinkBase", "cooktopBase"].includes(type),
    hasBack: true,
    // New cabinets start with toe kicks OFF, so the first row set must fill the
    // full cabinet height. The Edit tab resizes rows when a kick is enabled.
    rows: defaultRows(type, H, W, { ...settings, kickHeight: 0 }),
    ...DEFAULT_CUTS
  };
}
function nextCopyName(name, taken = []) {
  const m = name.match(/^(.*?)(\d+)(\D*)$/);
  const build = (n2) => {
    if (!m) return `${name}-${n2}`;
    const pad = m[2].length;
    return `${m[1]}${String(n2).padStart(pad, "0")}${m[3]}`;
  };
  let n = m ? parseInt(m[2], 10) + 1 : 2;
  const used = new Set(taken);
  let out = build(n);
  while (used.has(out)) out = build(++n);
  return out;
}

// src/lib/model.ts
var hasKick = (c, S) => {
  if (typeof c === "string") return TYPE_META[c].kick;
  void S;
  return c.hasToeKick === true && TYPE_META[c.type].kick;
};
var kickH = (c, S) => hasKick(c) ? S.kickHeight : 0;
var backThkOf = (c, S) => c.hasBack !== false && c.backMaterial === "plywood" ? S.bodyThk : S.backThk;
var carcassDepth = (c, S) => Math.max(40, c.depth - (c.hasFronts !== false ? frontThk(c, S) : 0) - (c.hasBack !== false ? backThkOf(c, S) : 0));
function effectiveCarcassDepth(c, S) {
  const method = resolveCabinetMethod(c, S);
  if (method.structure.backMode === "applied") return carcassDepth(c, S);
  return Math.max(40, c.depth - (c.hasFronts !== false ? frontThk(c, S) : 0));
}
function frontThk(c, S) {
  for (const r3 of c.rows) for (const col of r3.columns) if (col.door) {
    const d = col.door;
    if (d.material === "glass") return S.glassThk;
    return d.material === "mdf" ? d.mdfThk || S.mdfThk : S.bodyThk;
  }
  return S.mdfThk;
}
var isCorner = (t) => t === "cornerBase" || t === "cornerWall";
var isNotched = (t) => t === "L" || t === "C";
var stackOn = (c) => Array.isArray(c.stack) && c.stack.length >= 2 && c.stack.every((h) => h > 0);
var stackedHeights = (c) => stackOn(c) ? c.stack : [];
var bandStr = (b) => [b.top && "T", b.bottom && "B", b.left && "L", b.right && "R"].filter(Boolean).join(",") || "\u2014";
function partId(p) {
  return `${p.cabId}|${p.name}|${Math.round(p.w * 10)}x${Math.round(p.h * 10)}|${p.material}|${p.thickness}|${cutoutSignature(p)}`;
}
function canonicalPartId(p) {
  const a = Math.round(Math.min(p.w, p.h) * 10);
  const b = Math.round(Math.max(p.w, p.h) * 10);
  return `${p.cabId}|${p.name}|${a}x${b}|${p.material}|${p.thickness}|h${p.holes.length}g${p.grooves.length}|${cutoutSignature(p)}`;
}
function partToggleId(p) {
  return p.canonicalId ?? canonicalPartId(p);
}
function sidePanelOutline(cab, BH, depth) {
  const D = depth ?? cab.depth;
  if (cab.type === "L") {
    const cw = Math.min(Math.max(0, cab.lCutW), D - 10);
    const ch = Math.min(Math.max(0, cab.lCutH), BH - 10);
    if (cw <= 0 || ch <= 0) return rectOutline(D, BH);
    return [
      [0, 0],
      [D, 0],
      [D, BH - ch],
      [D - cw, BH - ch],
      [D - cw, BH],
      [0, BH]
    ];
  }
  if (cab.type === "C") {
    const cw = Math.min(Math.max(0, cab.cCutW), D - 10);
    const th = Math.min(Math.max(0, cab.cCutTopH), BH - 10);
    const mh = Math.max(0, cab.cCutMidH);
    const m0 = Math.max(0, cab.cCutOffsetFromBottom);
    const m1 = Math.min(m0 + mh, BH - th - 10);
    if (cw <= 0) return rectOutline(D, BH);
    const pts = [[0, 0], [D, 0]];
    if (mh > 0 && m1 > m0) pts.push([D, m0], [D - cw, m0], [D - cw, m1], [D, m1]);
    if (th > 0) pts.push([D, BH - th], [D - cw, BH - th], [D - cw, BH]);
    else pts.push([D, BH]);
    pts.push([0, BH]);
    return pts;
  }
  return rectOutline(D, BH);
}
var rectOutline = (w, h) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h]
];
var pentagonOutline = (w, h, K) => [
  [0, 0],
  [w, 0],
  [w, K],
  [K, h],
  [0, h]
];
var mirrorOutline = (pts, w) => pts.map(([x, y]) => [w - x, y]).reverse();
function columnLayoutIn(innerW, cols, S) {
  const T = S.bodyThk;
  const n = cols.length;
  if (n === 0) return [];
  const dividers = (n - 1) * T;
  const avail = Math.max(40, innerW - dividers);
  const fixed = cols.reduce((a, c) => a + (c.width > 0 ? c.width : 0), 0);
  const flexCount = cols.filter((c) => c.width <= 0).length;
  const flexW = flexCount > 0 ? Math.max(40, (avail - fixed) / flexCount) : 0;
  let x = 0;
  return cols.map((c, i) => {
    const w = c.width > 0 ? c.width : flexW;
    const item = { col: c, x, w, first: i === 0, last: i === n - 1 };
    x += w + T;
    return item;
  });
}
function columnLayout(cab, row2, S) {
  return columnLayoutIn(cab.width - 2 * S.bodyThk, row2.columns ?? [], S);
}
function coverThk(cv, S) {
  const mat = cv.mat ?? "mdf";
  return Number.isFinite(cv.thk) && cv.thk > 0 ? cv.thk : mat === "mdf" ? S.mdfThk : S.bodyThk;
}
var coverW0 = (cab, cv) => Number.isFinite(cv.w) && cv.w > 0 ? cv.w : cv.side === "T" || cv.side === "B" ? cab.width : cab.depth;
var coverH0 = (cab, cv) => Number.isFinite(cv.h) && cv.h > 0 ? cv.h : cv.side === "T" || cv.side === "B" ? cab.depth : cab.height;
var coverLeftThk = (cab, S, covers = cab.covers ?? []) => {
  const l = covers.find((c) => c.side === "L");
  return l ? coverThk(l, S) : 0;
};
var coverRightThk = (cab, S, covers = cab.covers ?? []) => {
  const r3 = covers.find((c) => c.side === "R");
  return r3 ? coverThk(r3, S) : 0;
};
var coverSpanWidth = (cab, S, covers = cab.covers ?? []) => Math.round((cab.width + coverLeftThk(cab, S, covers) + coverRightThk(cab, S, covers)) * 10) / 10;
function coverPanelDims(cab, S, cv, covers = cab.covers ?? []) {
  const thk = coverThk(cv, S);
  const w0 = coverW0(cab, cv);
  const w = cv.side === "T" || cv.side === "B" ? Math.max(Math.max(5, w0), coverSpanWidth(cab, S, covers)) : Math.max(5, w0);
  return { w: Math.round(w * 10) / 10, h: Math.max(5, Math.round(coverH0(cab, cv) * 10) / 10), thk };
}
function columnFaceWidth(_cab, lay, S) {
  const T = S.bodyThk;
  return lay.w + (lay.first ? T : T / 2) + (lay.last ? T : T / 2);
}
function drawerProfileOf(dr, S) {
  if (dr.profileId) {
    const liveProfile = S.drawerProfiles?.find((profile) => profile.id === dr.profileId);
    if (liveProfile) return liveProfile;
    if (dr.profileSnapshot?.id === dr.profileId) return dr.profileSnapshot;
  }
  return resolveDrawerProfile(dr.profileId, S);
}
function drawerSettingsFor(drawer, S, isKitchen = false) {
  const profile = drawerProfileOf(drawer, S);
  const length = Math.round(drawer.slideDepthCm);
  const sharedKitchenLength = isKitchen && (length === 45 || length === 50);
  const key = String(sharedKitchenLength ? 50 : length);
  const params = sharedKitchenLength ? { ...profile.parametersByLength?.["45"], ...profile.parametersByLength?.["50"] } : profile.parametersByLength?.[key] ?? {};
  const pattern = drawer.profileId ? params.holePatternX : void 0;
  return {
    ...S,
    ...params,
    drawerBoxBackDeduct: params.drawerBoxBackDeduct ?? profile.boxBackDeductByLength?.[key] ?? profile.boxBackDeduct ?? S.drawerBoxBackDeduct,
    drawerBoxDepthFix: params.drawerBoxDepthFix ?? profile.boxDepthFixByLength?.[key] ?? profile.boxDepthFix ?? S.drawerBoxDepthFix,
    slideHolePatterns: pattern ? { ...S.slideHolePatterns, [key]: pattern } : S.slideHolePatterns
  };
}
function drawerBoxDims(faceW, drawer, S) {
  const drawerSettings = drawerSettingsFor(drawer, S);
  const slideMm = drawer.slideDepthCm * 10;
  const prof = drawerProfileOf(drawer, S);
  const backDeduct = drawer.boxBackDeductOverride ?? drawerSettings.drawerBoxBackDeduct;
  const depthFix = drawer.boxDepthFixOverride ?? drawerSettings.drawerBoxDepthFix;
  const boxW = Math.max(drawerSettings.drawerBoxMinWidth, faceW - S.bodyThk - backDeduct - (drawer.hidden ? drawerSettings.drawerBoxHiddenExtra : 0));
  const boxD = Math.max(drawerSettings.drawerBoxMinDepth, slideMm - depthFix);
  const sideH = Math.max(drawerSettings.drawerSideMinHeight, drawer.frontHeight - drawerSettings.drawerSideHeightDeduct);
  const fbH = Math.max(drawerSettings.drawerFrontBackMinHeight, sideH - drawerSettings.drawerFrontBackHeightDeduct);
  return { slideMm, boxW, boxD, sideH, fbH, backDeduct, profile: prof };
}
function drawerHoleHeights(drawers, S) {
  let cum = 0;
  return drawers.map((d, i) => {
    const drawerSettings = d.slideDepthCm ? drawerSettingsFor(d, S) : S;
    const yStart = drawerSettings.drawerHoleYStart ?? FIRST_DRAWER_HOLE_HEIGHT;
    const yStep = drawerSettings.drawerHoleYStep ?? DRAWER_HEIGHT_INCREMENT;
    const y = i === 0 ? yStart : yStep + cum;
    cum += d.frontHeight;
    return y;
  });
}
function kitchenHoleHeights(drawers, S) {
  const n = drawers.length;
  const hasManualLast = drawers.some((d) => d.isLastDrawer !== void 0);
  const lastIndex = hasManualLast ? drawers.findIndex((d) => d.isLastDrawer === true) : n - 1;
  let cum = 0;
  return drawers.map((d, i) => {
    const drawerSettings = d.slideDepthCm ? drawerSettingsFor(d, S, true) : S;
    const start = drawerSettings.kitchenHoleYStart ?? KITCHEN_FIRST_HOLE_Y;
    const last = drawerSettings.kitchenHoleLastOffset ?? KITCHEN_LAST_DRAWER_OFFSET;
    const y = i === lastIndex ? cum + last : i === 0 ? start : start + cum;
    cum += d.frontHeight;
    return y;
  });
}
function autoDrawerHoleY(drawers, isKitchen, i, S) {
  const ys = isKitchen ? kitchenHoleHeights(drawers, S) : drawerHoleHeights(drawers, S);
  return ys[Math.min(i, Math.max(0, ys.length - 1))];
}
function effectiveDrawerHoleY(dr, drawers, isKitchen, i, S) {
  return typeof dr.yOffset === "number" && Number.isFinite(dr.yOffset) ? dr.yOffset : autoDrawerHoleY(drawers, isKitchen, i, S);
}
function drawerBank(col, rowH, S) {
  const h = col.drawers.reduce((a, d) => a + d.frontHeight, 0);
  if (h <= 0) return { y: 0, h: 0 };
  void S;
  const align = col.drawerAlign ?? "bottom";
  const maxY = Math.max(0, rowH - h);
  const y = align === "top" ? maxY : align === "custom" ? Math.min(Math.max(0, col.drawerOffsetY ?? 0), maxY) : 0;
  return { y, h };
}
function resolveSlidePatternX(dr, isKitchen, S) {
  if (dr.holePatternX && dr.holePatternX.length) return dr.holePatternX;
  const dCm = Math.round(dr.slideDepthCm);
  const key = String(dCm);
  if (dr.profileId) {
    const profile = drawerProfileOf(dr, S);
    let profileKey = key;
    if (isKitchen && (dCm === 45 || dCm === 50)) {
      profileKey = profile.parametersByLength?.["50"]?.holePatternX || profile.holePatterns["50"] ? "50" : "45";
    }
    const pat = profile.parametersByLength?.[profileKey]?.holePatternX ?? profile.holePatterns[profileKey];
    if (pat && pat.length) return pat;
  }
  const pats = normalizeSlidePatterns(S.slideHolePatterns);
  if (isKitchen && (dCm === 45 || dCm === KITCHEN_SLIDE_CM)) return pats["kitchen"] ?? KITCHEN_SLIDE_PATTERN;
  return pats[String(dCm)] ?? getDrawerHolePattern(dCm);
}
function doorDims(faceW, rowH, door, S) {
  const hAuto = door.style === "inset" ? rowH - 2 * (S.bodyThk + S.doorGap) : rowH - 2 * S.doorGap;
  const h = door.hOverride && door.hOverride > 0 ? Math.max(50, door.hOverride) : hAuto;
  const insetTotal = faceW - 2 * (S.bodyThk + S.doorGap);
  const overlayTotal = faceW - 2 * S.doorGap;
  const totalAuto = door.style === "inset" ? insetTotal : overlayTotal;
  const leafWAutoSingle = totalAuto;
  const leafWAutoDouble = (totalAuto - DOOR_GAP_BETWEEN_DOUBLE) / 2;
  const leafWAutoSliding = leafWAutoDouble + 20;
  const applyWOverride = (autoW) => door.wOverride && door.wOverride > 0 ? Math.max(50, door.wOverride) : autoW;
  if (door.style === "inset") {
    if (door.type === "double" || door.type === "sliding") {
      const autoW = door.type === "sliding" ? leafWAutoSliding : leafWAutoDouble;
      return { w: applyWOverride(autoW), h, count: 2, wAuto: autoW, hAuto };
    }
    return { w: applyWOverride(leafWAutoSingle), h, count: 1, wAuto: leafWAutoSingle, hAuto };
  }
  if (door.type === "double") return { w: applyWOverride(leafWAutoDouble), h, count: 2, wAuto: leafWAutoDouble, hAuto };
  if (door.type === "sliding") return { w: applyWOverride(leafWAutoSliding), h, count: 2, wAuto: leafWAutoSliding, hAuto };
  return { w: applyWOverride(leafWAutoSingle), h, count: 1, wAuto: leafWAutoSingle, hAuto };
}
function doorMaterial(door, S) {
  if (door.material === "glass") return { mat: "mdf", thk: S.glassThk };
  return door.material === "mdf" ? { mat: "mdf", thk: S.mdfThk } : { mat: "plywood", thk: S.bodyThk };
}
function effectiveHingeCount(door, leafH) {
  return door.type === "sliding" ? 0 : Math.max(1, Math.min(6, door.hingeCount ?? doorHingeCount(leafH)));
}
var mdfBanded = (S, finish) => (finish ?? S.mdfFinish) === "oak";
var mdfBand = (S, finish) => mdfBanded(S, finish) ? { top: true, bottom: true, left: true, right: true } : {};
var columnHasDrawers = (c) => c.drawers.length > 0;
function generateCabinetParts(cab, S) {
  const T = S.bodyThk;
  const parts = [];
  const cabinetPly = plyMaterialOf(S, cab);
  const method = resolveCabinetMethod(cab, S);
  const mk = (p) => {
    const partPly = p.material === "plywood" ? plyMaterialById(S, p.matId ?? cabinetPly.id) : null;
    const part = {
      cabId: cab.id,
      // cut list shows the cabinet size appended to the name (e.g. Base-01_600x720)
      cabName: `${cab.name}_${Math.round(cab.width)}x${Math.round(cab.height)}`,
      qty: 1,
      band: {},
      holes: [],
      grooves: [],
      shape: "rect",
      outline: [],
      note: "",
      edgeThicknessMm: method.edgeThicknessMm,
      ...p,
      // every plywood part carries the cabinet's plywood material id (same
      // thickness — the material only differs in name/color) so the cut list,
      // nesting and DXF can group them per material. An explicit p.matId wins
      // (the toe kick uses it to always come from the DEFAULT plywood).
      matId: p.matId !== void 0 ? p.matId : p.material === "plywood" ? cabinetPly.id : void 0,
      grain: p.material === "plywood" ? partPly?.solid !== true && (p.grain ?? true) : p.grain ?? false,
      w: Math.max(5, Math.round(p.w * 10) / 10),
      h: Math.max(5, Math.round(p.h * 10) / 10)
    };
    const axis = part.panelKey?.startsWith("side-") || part.panelKey?.startsWith("upright:") ? "depth-w" : part.panelKey === "top" || part.panelKey === "bottom" || part.panelKey?.startsWith("shelf:") || part.panelKey?.startsWith("row:") ? "depth-h" : "none";
    const resolved = applyPanelOverrideToPart(part, cab, method, axis);
    parts.push(resolved);
    return resolved;
  };
  if (isCorner(cab.type)) buildCorner(cab, S, mk, T);
  else if (stackOn(cab)) buildStackedBody(cab, S, mk, T);
  else buildBody(cab, S, mk, T);
  (cab.covers ?? []).forEach((cv) => {
    const mat = cv.mat ?? "mdf";
    const dims = coverPanelDims(cab, S, cv);
    const thk = dims.thk;
    const w = dims.w;
    const h = dims.h;
    const label = cv.side === "L" ? "Left" : cv.side === "R" ? "Right" : cv.side === "T" ? "Top" : "Bottom";
    const tB = cv.side === "T" || cv.side === "B";
    const finish = mat === "mdf" ? cv.finish ?? S.mdfFinish : "white";
    const matId = mat === "plywood" ? cv.matId ?? plyMaterialOf(S, cab).id : void 0;
    const matName = mat === "mdf" ? finish === "oak" ? `MDF oak ${thk}mm` : `MDF white ${thk}mm` : `plywood ${thk}mm`;
    const spanNote = tB ? ` \xB7 spans cabinet ${Math.round(cab.width)} + L/R covers \u2192 ${Math.round(w)} (centered)` : "";
    mk({
      name: `Cover panel ${label}`,
      w,
      h,
      material: mat,
      thickness: thk,
      matId,
      band: mat === "plywood" ? { top: true, bottom: true, left: true, right: true } : mdfBand(S, finish),
      grain: mat === "plywood" || finish === "oak",
      noRotate: tB,
      note: `cover ${label.toLowerCase()} \xB7 ${matName}${spanNote} \xB7 ${mat === "plywood" || finish === "oak" ? "banding: LWLW" : "white MDF \xB7 no banding"}`
    });
  });
  for (const part of parts) {
    const cutouts = (cab.cutouts ?? []).filter(
      (cutout) => cutout.partName === part.name && Math.abs(cutout.partW - part.w) < 0.05 && Math.abs(cutout.partH - part.h) < 0.05
    );
    if (cutouts.length) {
      part.cutouts = cutouts.map(({ id, shape, x, y, width, height, diameter, label }) => ({
        id,
        shape,
        x,
        y,
        width,
        height,
        diameter,
        label
      }));
    }
  }
  if (cab.qty > 1) parts.forEach((p) => p.qty *= cab.qty);
  return parts;
}
function fullDoorColumns(cab) {
  const cols = /* @__PURE__ */ new Set();
  cab.rows.forEach((r3) => {
    r3.columns.forEach((c, ci) => {
      if (c.door && c.door.full) cols.add(ci);
    });
  });
  return cols;
}
function buildBody(cab, S, mk, T) {
  const kick = kickH(cab, S);
  const BH = cab.height - kick;
  const cabinetPly = plyMaterialOf(S, cab);
  const W = cab.width;
  const method = resolveCabinetMethod(cab, S);
  const customMethod = methodUsesCustomGeometry(method);
  const joint = solveCarcassJoints(cab, S, method, BH, frontThk(cab, S), backThkOf(cab, S));
  const D = joint.depthMm;
  const insideW = joint.insideW;
  const notch = isNotched(cab.type);
  const outline = sidePanelOutline(cab, joint.sideH, D);
  const sideL = mk({
    panelKey: "side-L",
    name: "Side panel L",
    w: D,
    h: joint.sideH,
    material: "plywood",
    thickness: T,
    band: methodDefaultBand("side-L", method, { right: true }),
    note: `${notch ? `${cab.type} notched \xB7 ` : ""}${customMethod ? `${joint.topOver || joint.bottomOver ? "underpass \xB7 " : ""}` : ""}banding: front`
  });
  const sideR = mk({
    panelKey: "side-R",
    name: "Side panel R",
    w: D,
    h: joint.sideH,
    material: "plywood",
    thickness: T,
    band: methodDefaultBand("side-R", method, { left: true }),
    note: `${notch ? `${cab.type} notched \xB7 ` : ""}mirrored \xB7 banding: front`
  });
  if (notch) {
    sideL.shape = "poly";
    sideL.outline = outline;
    sideR.shape = "poly";
    sideR.outline = mirrorOutline(outline, D);
  }
  const slot = cab.slot ?? "none";
  const slotFromFront = cab.slotFromFront != null && cab.slotFromFront > 0 ? cab.slotFromFront : S.slotFromFront;
  if (slot !== "none" && !notch) {
    const sw = Math.max(6, S.slotWidth);
    const cx = D - Math.max(sw, slotFromFront);
    const x1 = cx - sw / 2;
    const x2 = cx + sw / 2;
    if (x1 > 8 && x2 < D - 8) {
      const targets = slot === "left" ? [sideL] : slot === "right" ? [sideR] : [sideL, sideR];
      targets.forEach((sp) => {
        const isR = sp === sideR;
        sp.grooves.push({ x1: isR ? D - x2 : x1, y1: 0, x2: isR ? D - x1 : x2, y2: sp.h, width: sw, kind: "slot" });
        sp.note = `${sp.note} \xB7 slot ${sw}mm @ ${Math.round(slotFromFront)}mm from front${isR ? " (mirrored)" : ""}`;
      });
    }
  }
  const topPart = mk({
    panelKey: "top",
    name: "Top",
    w: joint.topW,
    h: D,
    material: "plywood",
    thickness: T,
    band: methodDefaultBand("top", method, { top: true }),
    note: joint.topOver ? "overpassing \xB7 banding: front" : "banding: front",
    noRotate: true
  });
  const bottomPart = mk({
    panelKey: "bottom",
    name: "Bottom",
    w: joint.bottomW,
    h: D,
    material: "plywood",
    thickness: T,
    band: methodDefaultBand("bottom", method, { top: true }),
    note: joint.bottomOver ? "overpassing \xB7 banding: front" : "banding: front",
    noRotate: true
  });
  if (cab.hasBack !== false && !notch && (joint.backMode === "grooved" || joint.backMode === "rabbeted")) {
    const gx1 = joint.backInsetFromRear;
    const gx2 = gx1 + joint.grooveWidthMm;
    if (gx2 < D - 12) {
      sideL.grooves.push({ x1: gx1, y1: 0, x2: gx2, y2: sideL.h, width: joint.grooveWidthMm, kind: "back-groove" });
      sideR.grooves.push({ x1: D - gx2, y1: 0, x2: D - gx1, y2: sideR.h, width: joint.grooveWidthMm, kind: "back-groove" });
      topPart.grooves.push({ x1: 0, y1: gx1, x2: topPart.w, y2: gx2, width: joint.grooveWidthMm, kind: "back-groove" });
      bottomPart.grooves.push({ x1: 0, y1: gx1, x2: bottomPart.w, y2: gx2, width: joint.grooveWidthMm, kind: "back-groove" });
      const bgLabel = ` \xB7 back ${joint.backMode} ${Math.round(joint.grooveWidthMm * 10) / 10}mm @ ${Math.round(gx1)}mm from rear`;
      sideL.note += bgLabel;
      sideR.note += bgLabel;
    }
  }
  if (kick > 0 && S.kickInNesting !== false && joint.plinthMode === "separate-box") {
    mk({ panelKey: "kick-front", name: "Toe kick front", w: insideW, h: S.kickHeight, material: "plywood", thickness: T, matId: defaultPlyId(S) });
    mk({
      panelKey: "kick-side",
      name: "Toe kick side",
      w: Math.max(20, D - S.kickDepth),
      h: S.kickHeight,
      qty: 2,
      material: "plywood",
      thickness: T,
      matId: defaultPlyId(S),
      note: "full-depth side"
    });
  }
  if (cab.hasBack !== false) {
    const plyBack = cab.backMaterial === "plywood";
    const backT = plyBack ? T : S.backThk;
    const modeNote = joint.backMode === "grooved" ? ` \xB7 grooved (+${joint.grooveDepthMm}mm dado)` : joint.backMode === "rabbeted" ? ` \xB7 rabbeted (+${joint.grooveDepthMm}mm)` : joint.backMode === "inset" ? " \xB7 inset" : "";
    mk({
      panelKey: "back",
      name: "Back",
      w: joint.backW,
      h: joint.backH,
      material: plyBack ? "plywood" : "back",
      thickness: backT,
      matId: cabinetPly.id,
      grain: cabinetPly.solid !== true,
      noRotate: true,
      note: plyBack ? `full cabinet back \xB7 PLYWOOD ${backT}mm \xB7 follows ${cabinetPly.name}${cabinetPly.solid !== true ? " \xB7 grain locked" : ""}${modeNote}` : `full cabinet back \xB7 follows ${cabinetPly.name} \xB7 ${S.backThk}mm${cabinetPly.solid !== true ? " \xB7 grain locked" : ""}${modeNote}`
    });
  }
  const fullDoorCols = fullDoorColumns(cab);
  let y0 = 0;
  cab.rows.forEach((row2, ri) => {
    const lays = columnLayout(cab, row2, S);
    if (ri > 0)
      mk({
        panelKey: `row:${row2.id}`,
        name: `Row section R${ri}/R${ri + 1}`,
        w: insideW,
        h: D,
        material: "plywood",
        thickness: T,
        band: methodDefaultBand("splitter", method, { top: true }),
        note: "row divider \xB7 banding: front",
        noRotate: true
      });
    const oppositeL = method.structure.dividerOppositeSideL !== false;
    lays.forEach((lay, ci) => {
      if (lay.last) return;
      const dvBand = oppositeL ? { left: true } : { right: true };
      const dv = mk({
        panelKey: `upright:${row2.id}:${lay.col.id}`,
        name: `Vertical divider R${ri + 1}C${ci + 1}`,
        w: D,
        h: Math.max(20, row2.h - S.dividerDeduct),
        material: "plywood",
        thickness: T,
        band: methodDefaultBand("divider", method, dvBand),
        note: `side depth \xD7 row \u2212 ${S.dividerDeduct}mm \xB7 banding: front${oppositeL ? " (opposite Side L)" : ""}`
      });
      lay.divider = dv;
    });
    lays.forEach((lay, ci) => {
      const faceW = lays.length === 1 ? W : columnFaceWidth(cab, lay, S);
      const tag = lays.length > 1 ? ` R${ri + 1}C${ci + 1}` : ` R${ri + 1}`;
      buildColumn(cab, S, mk, lay, faceW, row2.h, y0, tag, {
        L: sideL,
        R: sideR,
        first: lay.first,
        last: lay.last,
        dividerL: ci > 0 ? lays[ci - 1].divider ?? null : null,
        dividerR: lay.divider ?? null,
        rowY: y0,
        fullH: BH,
        suppressDoor: fullDoorCols.has(ci),
        depthMm: D,
        sideYOffset: joint.sideYOffset,
        centerDividerY: method.structure.dividerCenterY !== false,
        shortDividerThresholdMm: method.structure.shortDividerThresholdMm ?? 330,
        dividerRowH: row2.h,
        dividerRowY: y0
      });
    });
    y0 += row2.h;
  });
  if (!notch) {
    applyJointFittings(topPart, sideL, "left", "top", joint.topOver, method.fittings.topSide, T, false);
    applyJointFittings(topPart, sideR, "right", "top", joint.topOver, method.fittings.topSide, T, true);
    applyJointFittings(bottomPart, sideL, "left", "bottom", joint.bottomOver, method.fittings.bottomSide, T, false);
    applyJointFittings(bottomPart, sideR, "right", "bottom", joint.bottomOver, method.fittings.bottomSide, T, true);
  }
}
function buildStackedBody(cab, S, mk, T) {
  const kick = kickH(cab, S);
  const cabinetPly = plyMaterialOf(S, cab);
  const W = cab.width;
  const D = carcassDepth(cab, S);
  const insideW = W - 2 * T;
  const heights = stackedHeights(cab);
  const fullH = heights.reduce((a, h) => a + h, 0) - kick;
  const slot = cab.slot ?? "none";
  const fullDoorCols = fullDoorColumns(cab);
  const cabDoor = cab.fullDoor && cab.fullDoor !== "off";
  heights.forEach((bh, bi) => {
    const bKick = bi === 0 ? kick : 0;
    const bH = Math.max(40, bh - bKick);
    const bTag = ` B${bi + 1}`;
    const sideL = mk({
      name: `Side panel L${bTag}`,
      w: D,
      h: bH,
      material: "plywood",
      thickness: T,
      band: { right: true },
      note: `box ${bi + 1} \xB7 banding: front`
    });
    const sideR = mk({
      name: `Side panel R${bTag}`,
      w: D,
      h: bH,
      material: "plywood",
      thickness: T,
      band: { left: true },
      note: `box ${bi + 1} \xB7 mirrored \xB7 banding: front`
    });
    const slotFromFront2 = cab.slotFromFront != null && cab.slotFromFront > 0 ? cab.slotFromFront : S.slotFromFront;
    if (slot !== "none") {
      const sw = Math.max(6, S.slotWidth);
      const cx = D - Math.max(sw, slotFromFront2);
      const x1 = cx - sw / 2;
      const x2 = cx + sw / 2;
      if (x1 > 8 && x2 < D - 8) {
        const targets = slot === "left" ? [sideL] : slot === "right" ? [sideR] : [sideL, sideR];
        targets.forEach((sp) => {
          const isR = sp === sideR;
          sp.grooves.push({ x1: isR ? D - x2 : x1, y1: 0, x2: isR ? D - x1 : x2, y2: sp.h, width: sw, kind: "slot" });
          sp.note = `${sp.note} \xB7 slot ${sw}mm @ ${Math.round(slotFromFront2)}mm from front${isR ? " (mirrored)" : ""}`;
        });
      }
    }
    mk({ name: `Top${bTag}`, w: insideW, h: D, material: "plywood", thickness: T, band: { top: true }, note: `box ${bi + 1} \xB7 banding: front`, noRotate: true });
    mk({ name: `Bottom${bTag}`, w: insideW, h: D, material: "plywood", thickness: T, band: { top: true }, note: `box ${bi + 1} \xB7 banding: front`, noRotate: true });
    if (bi === 0 && bKick > 0 && S.kickInNesting !== false) {
      mk({ name: "Toe kick front", w: insideW, h: S.kickHeight, material: "plywood", thickness: T, matId: defaultPlyId(S) });
      mk({
        name: "Toe kick side",
        w: Math.max(20, D - S.kickDepth),
        h: S.kickHeight,
        qty: 2,
        material: "plywood",
        thickness: T,
        matId: defaultPlyId(S),
        note: "full-depth side"
      });
    }
    if (cab.hasBack !== false) {
      const plyBack = cab.backMaterial === "plywood";
      const backT = plyBack ? T : S.backThk;
      mk({
        name: `Back${bTag}`,
        w: Math.max(W - 2, bH - 2),
        h: Math.min(W - 2, bH - 2),
        material: plyBack ? "plywood" : "back",
        thickness: backT,
        matId: cabinetPly.id,
        grain: cabinetPly.solid !== true,
        noRotate: true,
        note: plyBack ? `box ${bi + 1} back \xB7 PLYWOOD ${backT}mm \xB7 follows ${cabinetPly.name}${cabinetPly.solid !== true ? " \xB7 grain locked" : ""}` : `box ${bi + 1} back \xB7 follows ${cabinetPly.name}${cabinetPly.solid !== true ? " \xB7 grain locked" : ""}`
      });
    }
    const rows = cab.rows.map((r3, i) => ({ r: r3, i })).filter(({ r: r3 }) => (r3.box ?? 0) === bi);
    let y0 = 0;
    rows.forEach(({ r: r3, i }, idx) => {
      const lays = columnLayout(cab, r3, S);
      if (idx > 0)
        mk({
          name: `Row section R${i + 1}/R${i + 2}`,
          w: insideW,
          h: D,
          material: "plywood",
          thickness: T,
          band: { top: true },
          note: `box ${bi + 1} row divider \xB7 banding: front`,
          noRotate: true
        });
      const stackMethod = resolveCabinetMethod(cab, S);
      const stackOppositeL = stackMethod.structure.dividerOppositeSideL !== false;
      lays.forEach((lay, ci) => {
        if (lay.last) return;
        const dvBand = stackOppositeL ? { left: true } : { right: true };
        const dv = mk({
          name: `Vertical divider R${i + 1}C${ci + 1}${bTag}`,
          w: D,
          h: Math.max(20, r3.h - S.dividerDeduct),
          material: "plywood",
          thickness: T,
          band: methodDefaultBand("divider", stackMethod, dvBand),
          note: `side depth \xD7 row \u2212 ${S.dividerDeduct}mm \xB7 banding: front${stackOppositeL ? " (opposite Side L)" : ""}`
        });
        lay.divider = dv;
      });
      lays.forEach((lay, ci) => {
        const faceW = lays.length === 1 ? W : columnFaceWidth(cab, lay, S);
        const tag = `${bTag} R${i + 1}${lays.length > 1 ? `C${ci + 1}` : ""}`;
        buildColumn(cab, S, mk, lay, faceW, r3.h, y0, tag, {
          L: sideL,
          R: sideR,
          first: lay.first,
          last: lay.last,
          dividerL: ci > 0 ? lays[ci - 1].divider ?? null : null,
          dividerR: lay.divider ?? null,
          rowY: y0,
          fullH,
          suppressDoor: fullDoorCols.has(ci),
          suppressAllDoors: cabDoor ? true : void 0,
          centerDividerY: stackMethod.structure.dividerCenterY !== false,
          shortDividerThresholdMm: stackMethod.structure.shortDividerThresholdMm ?? 330,
          dividerRowH: r3.h,
          dividerRowY: y0
        });
      });
      y0 += r3.h;
    });
  });
  if (cabDoor) genCabinetFullDoor(S, mk, cab);
}
function buildColumn(cab, S, mk, lay, faceW, rowH, y0, tag, sides) {
  const T = S.bodyThk;
  const col = lay.col;
  const D = sides.depthMm ?? effectiveCarcassDepth(cab, S);
  const ySideOff = sides.sideYOffset ?? 0;
  const centerDivY = sides.centerDividerY !== false;
  const shortDivThreshold = sides.shortDividerThresholdMm ?? 330;
  const hasDr = columnHasDrawers(col);
  const rowY = sides.rowY ?? 0;
  const divBaseH = sides.dividerRowH ?? rowH;
  const divBaseY = sides.dividerRowY ?? rowY;
  const nested = col.rows ?? [];
  if (nested.length > 0) {
    const total = nested.reduce((a, r3) => a + r3.h, 0) || 1;
    let sy = y0;
    nested.forEach((sub, si) => {
      const subH = sub.h / total * rowH;
      if (si > 0)
        mk({
          panelKey: `subrow:${col.id}:${si}`,
          name: `Sub row divider${tag}.${si}`,
          w: lay.w,
          h: D,
          material: "plywood",
          thickness: T,
          band: { top: true },
          note: "column \u2192 row divider \xB7 banding: front",
          grain: true,
          noRotate: true
        });
      const subLays = columnLayoutIn(lay.w, sub.columns, S);
      subLays.forEach((sl, sci) => {
        if (!sl.last)
          mk({
            panelKey: `subcol:${col.id}:${si}:${sci}`,
            name: `Sub col divider${tag}.${si + 1}C${sci + 1}`,
            w: D,
            h: Math.max(20, subH - S.dividerDeduct),
            material: "plywood",
            thickness: T,
            band: { left: true },
            note: "row \u2192 column divider \xB7 banding: front (opposite Side L)",
            grain: true
          });
        const subFaceW = subLays.length === 1 ? lay.w : sl.w + T;
        buildColumn(cab, S, mk, sl, subFaceW, subH, sy, `${tag}.${si + 1}${subLays.length > 1 ? `C${sci + 1}` : ""}`, {
          L: sides.L,
          R: sides.R,
          first: sides.first && sl.first,
          last: sides.last && sl.last,
          dividerL: sides.dividerL,
          dividerR: sides.dividerR,
          rowY: sy,
          depthMm: D,
          sideYOffset: ySideOff,
          centerDividerY: centerDivY,
          shortDividerThresholdMm: shortDivThreshold,
          dividerRowH: divBaseH,
          dividerRowY: divBaseY
        });
      });
      sy += subH;
    });
    return;
  }
  const drillLeft = (x, y, dia, kind, forcedY) => {
    const part = sides.first ? sides.L : sides.dividerL;
    if (!part) return;
    const divYOff = !sides.first && centerDivY ? Math.max(0, (divBaseH - part.h) / 2) : 0;
    const rawY = !sides.first && forcedY !== void 0 ? forcedY : sides.first ? y - ySideOff : y - divBaseY - divYOff;
    const flipX = !sides.first && !!part.band.left && !part.band.right;
    const holeX = flipX ? D - x : x;
    part.holes.push({ x: holeX, y: clamp(rawY, 8, part.h - 8), dia, depth: 12, kind });
    if (kind === "slide") part.drawerSlideFrontEdge = flipX ? "left" : "right";
  };
  const drillRight = (x, y, dia, kind, forcedY) => {
    const part = sides.last ? sides.R : sides.dividerR;
    if (!part) return;
    const divYOff = !sides.last && centerDivY ? Math.max(0, (divBaseH - part.h) / 2) : 0;
    const rawY = !sides.last && forcedY !== void 0 ? forcedY : sides.last ? y - ySideOff : y - divBaseY - divYOff;
    const flipX = sides.last || !!part.band.left && !part.band.right;
    const holeX = flipX ? D - x : x;
    part.holes.push({ x: holeX, y: clamp(rawY, 8, part.h - 8), dia, depth: 12, kind });
    if (kind === "slide") part.drawerSlideFrontEdge = flipX ? "left" : "right";
  };
  const bank = hasDr ? drawerBank(col, rowH, S) : { y: 0, h: 0 };
  const aboveBank = col.drawerAlign !== "top";
  const shelfZoneY = y0 + (aboveBank ? bank.y + bank.h : 0);
  const shelfZoneH = Math.max(0, aboveBank ? rowH - bank.y - bank.h : bank.y);
  if (col.shelves > 0 && shelfZoneH > 20) {
    const manual = col.shelfMode === "manual" && (col.shelfPositions?.length ?? 0) > 0;
    const positions = manual ? (col.shelfPositions ?? []).slice(0, col.shelves).map((y) => clamp(y, 4, shelfZoneH - 4)) : Array.from({ length: col.shelves }, (_, k) => shelfZoneH * (k + 1) / (col.shelves + 1));
    const gap = manual ? 0 : shelfGap(shelfZoneH, col.shelves, S);
    mk({
      panelKey: `shelf:${col.id}`,
      name: `Shelf${tag}`,
      w: lay.w - S.shelfIncrease,
      h: D - S.shelfFrontSetback,
      qty: col.shelves,
      material: "plywood",
      thickness: T,
      band: { top: true },
      note: manual ? `manual Y: ${positions.map((y) => Math.round(y)).join(", ")}mm${hasDr ? aboveBank ? " \xB7 above drawers" : " \xB7 below drawers" : ""} \xB7 banding: front` : `gap ~${Math.round(gap)}mm${hasDr ? aboveBank ? " \xB7 above drawers" : " \xB7 below drawers" : ""} \xB7 banding: front`,
      grain: true,
      noRotate: true
    });
    const n = Math.max(1, Math.round(S.shelfHolesPerSide));
    const leftDivShortCenter = !sides.first && !!sides.dividerL && sides.dividerL.h < shortDivThreshold && col.shelves === 1 && !hasDr && col.shelfMode !== "manual";
    const rightDivShortCenter = !sides.last && !!sides.dividerR && sides.dividerR.h < shortDivThreshold && col.shelves === 1 && !hasDr && col.shelfMode !== "manual";
    for (let k = 0; k < col.shelves; k++) {
      const sy = shelfZoneY + positions[k];
      for (let j = 0; j < n; j++) {
        const offsetJ = (j - (n - 1) / 2) * S.shelfHoleSpacing;
        const yy = clamp(sy + offsetJ, S.bodyThk + 4, ySideOff + sides.L.h - S.bodyThk - 4);
        const yyLeftDiv = leftDivShortCenter && sides.dividerL ? sides.dividerL.h / 2 + offsetJ : void 0;
        const yyRightDiv = rightDivShortCenter && sides.dividerR ? sides.dividerR.h / 2 + offsetJ : void 0;
        [S.shelfHoleCenter, D - S.shelfHoleCenter].forEach((x) => {
          drillLeft(x, yy, S.holeDiameter, "shelf", yyLeftDiv);
          drillRight(x, yy, S.holeDiameter, "shelf", yyRightDiv);
        });
      }
    }
  }
  if (hasDr && shelfZoneH > 20 && (col.shelves > 0 || col.splitter))
    mk({
      name: `Drawer splitter${tag}`,
      w: lay.w,
      h: D,
      material: "plywood",
      thickness: T,
      band: { top: true },
      note: `${aboveBank ? "separates the drawers from the space above" : "separates the drawers from the space below"} \xB7 banding: front`,
      grain: true,
      noRotate: true
    });
  if (hasDr && col.splitter && (col.splitterShelves ?? 0) > 0 && shelfZoneH > 20) {
    const n = Math.max(1, Math.round(col.splitterShelves ?? 0));
    const manual = col.shelfMode === "manual" && (col.shelfPositions?.length ?? 0) > 0;
    const positions = manual ? (col.shelfPositions ?? []).slice(0, n).map((y) => clamp(y, 4, shelfZoneH - 4)) : Array.from({ length: n }, (_, k) => shelfZoneH * (k + 1) / (n + 1));
    mk({
      name: `Shelf above splitter${tag}`,
      w: lay.w - S.shelfIncrease,
      h: D - S.shelfFrontSetback,
      qty: n,
      material: "plywood",
      thickness: T,
      band: { top: true },
      note: manual ? `above drawer splitter \xB7 manual Y: ${positions.map((y) => Math.round(y)).join(", ")}mm \xB7 banding: front` : `above the drawer splitter \xB7 gap ~${Math.round(shelfGap(shelfZoneH, n, S))}mm \xB7 banding: front`,
      grain: true,
      noRotate: true
    });
    const per = Math.max(1, Math.round(S.shelfHolesPerSide));
    for (let k = 0; k < n; k++) {
      const sy = shelfZoneY + positions[k];
      for (let j = 0; j < per; j++) {
        const yy = clamp(sy + (j - (per - 1) / 2) * S.shelfHoleSpacing, S.bodyThk + 4, sides.L.h - S.bodyThk - 4);
        [S.shelfHoleCenter, D - S.shelfHoleCenter].forEach((x) => {
          drillLeft(x, yy, S.holeDiameter, "shelf");
          drillRight(x, yy, S.holeDiameter, "shelf");
        });
      }
    }
  }
  if (hasDr) {
    col.drawers.forEach((dr0, i) => {
      const dr = cab.isKitchen ? { ...dr0, hidden: false } : dr0;
      const drawerSettings = drawerSettingsFor(dr, S, cab.isKitchen);
      const pattern = resolveSlidePatternX(dr, cab.isKitchen, drawerSettings);
      const y = clamp(y0 + bank.y + effectiveDrawerHoleY(dr, col.drawers, cab.isKitchen, i, S), 12, sides.L.h - 12);
      pattern.forEach((p) => {
        const xL = D - p;
        drillLeft(xL, y, drawerSettings.slideHoleDiameter, "slide");
        drillRight(xL, y, drawerSettings.slideHoleDiameter, "slide");
      });
      if (cab.isKitchen) genKitchenDrawer(drawerSettings, mk, dr, faceW, tag, i);
      else genStandardDrawer(drawerSettings, mk, dr, faceW, tag, i, cab.width, lay.w, cab);
    });
  }
  const subs = col.sub ?? [];
  if (subs.length > 0) {
    const subH = rowH / subs.length;
    subs.forEach((sub, si) => {
      const stag = `${tag}.${si + 1}`;
      if (sub.drawers.length > 0) {
        const subBank = drawerBank(sub, subH, S);
        sub.drawers.forEach((dr, di) => {
          const d2 = cab.isKitchen ? { ...dr, hidden: false } : dr;
          const drawerSettings = drawerSettingsFor(d2, S, cab.isKitchen);
          const pattern = resolveSlidePatternX(d2, cab.isKitchen, drawerSettings);
          const ySub = clamp(y0 + si * subH + subBank.y + effectiveDrawerHoleY(d2, sub.drawers, cab.isKitchen, di, S), 12, sides.L.h - 12);
          pattern.forEach((p) => {
            const xL = D - p;
            drillLeft(xL, ySub, drawerSettings.slideHoleDiameter, "slide");
            drillRight(xL, ySub, drawerSettings.slideHoleDiameter, "slide");
          });
          if (cab.isKitchen) genKitchenDrawer(drawerSettings, mk, d2, lay.w, stag, di);
          else genStandardDrawer(drawerSettings, mk, d2, lay.w, stag, di, void 0, void 0, cab);
        });
      } else if (sub.fixed) {
        mk({
          name: `Fixed panel${stag}`,
          w: lay.w - 2 * S.doorGap,
          h: subH - S.doorGap,
          material: "mdf",
          thickness: S.mdfThk,
          band: mdfBand(S),
          grain: false,
          note: mdfBanded(S) ? "sub-section MDF oak \xB7 banding: LWLW" : "sub-section MDF white \xB7 no banding"
        });
      } else if (sub.shelves > 0) {
        mk({
          name: `Shelf${stag}`,
          w: lay.w - S.shelfIncrease,
          h: D - S.shelfFrontSetback,
          qty: sub.shelves,
          material: "plywood",
          thickness: T,
          band: { top: true },
          grain: true,
          noRotate: true,
          note: "sub-section shelf \xB7 banding: front"
        });
      }
      if (si < subs.length - 1)
        mk({
          name: `Sub divider${stag}`,
          w: lay.w,
          h: D,
          material: "plywood",
          thickness: T,
          band: { top: true },
          note: "sub-section divider \xB7 banding: front",
          noRotate: true
        });
    });
  }
  const allHidden = hasDr && col.drawers.every((d) => d.hidden);
  const suppressed = sides.suppressAllDoors === true || !!sides.suppressDoor && col.door && !col.door.full;
  if (col.door && !col.fixed && (!hasDr || allHidden) && !suppressed)
    genDoor(S, mk, col.door, faceW, col.door.full && sides.fullH ? sides.fullH : rowH, tag, col.id);
  if (col.fixed)
    mk({
      name: `Fixed panel${tag}`,
      w: faceW - 2 * S.doorGap,
      h: rowH - S.doorGap,
      material: "mdf",
      thickness: S.mdfThk,
      band: mdfBand(S),
      grain: false,
      note: mdfBanded(S) ? "MDF oak \xB7 banding: LWLW" : "MDF white \xB7 no banding"
    });
  if (col.mdfBack) {
    const thk = Math.max(6, col.mdfBackThk || S.mdfThk);
    mk({
      name: `MDF back panel${tag}`,
      w: faceW,
      h: rowH,
      material: "mdf",
      thickness: thk,
      band: {},
      grain: false,
      note: `niche back \xB7 ${thk}mm \xB7 mounted in front of the back panel (no banding)`
    });
  }
  const rail = col.rail ?? "off";
  if (rail !== "off") {
    const rh0 = col.railHeight ?? (rail === "suits" ? S.railSuitsH : rail === "dresses" ? S.railDressesH : S.railDouble1);
    const railHeights = rail === "double" ? [rh0, S.railDouble2] : [rh0];
    const railCenterX = D / 2;
    railHeights.forEach((ry) => {
      const yy = clamp(y0 + ry, 8, sides.L.h - 8);
      drillLeft(railCenterX, yy, S.bitDiameter, "shelf");
      drillRight(railCenterX, yy, S.bitDiameter, "shelf");
    });
  }
  if (rail !== "off" && col.railShelf) {
    const ys = railShelfYs(col, S, rowH);
    if (ys.length > 0) {
      const mode = col.railShelfMode ?? "auto";
      mk({
        name: `Shelf above rail${tag}`,
        w: lay.w - S.shelfIncrease,
        h: D - S.shelfFrontSetback,
        qty: ys.length,
        material: "plywood",
        thickness: T,
        band: { top: true },
        note: mode === "manual" ? `above ${rail} rail \xB7 manual Y: ${ys.map((y) => Math.round(y)).join(", ")}mm \xB7 banding: front` : `above ${rail} rail \xB7 auto ${ys.length} shelf${ys.length > 1 ? "s" : ""} (first @ rail +${Math.round(Math.max(10, Math.min(150, S.railShelfGap || 60)))}mm, rest \u2265 ${Math.max(50, S.railShelfMinGap || 250)}mm) \xB7 banding: front`,
        grain: true,
        noRotate: true
      });
      const n = Math.max(1, Math.round(S.shelfHolesPerSide));
      for (const y of ys) {
        for (let j = 0; j < n; j++) {
          const yy = clamp(y0 + y + (j - (n - 1) / 2) * S.shelfHoleSpacing, S.bodyThk + 4, y0 + rowH - S.bodyThk - 4);
          [S.shelfHoleCenter, D - S.shelfHoleCenter].forEach((x) => {
            drillLeft(x, yy, S.holeDiameter, "shelf");
            drillRight(x, yy, S.holeDiameter, "shelf");
          });
        }
      }
    }
  }
}
function railShelfYs(col, S, rowH) {
  const rail = col.rail ?? "off";
  if (rail === "off" || !col.railShelf) return [];
  const rh = col.railHeight ?? (rail === "suits" ? S.railSuitsH : rail === "dresses" ? S.railDressesH : S.railDouble1);
  const space = Math.max(0, rowH - rh);
  const lo = rh + 10;
  const hi = Math.max(lo, rowH - 10);
  if ((col.railShelfMode ?? "auto") === "manual" && (col.shelfPositions?.length ?? 0) > 0) {
    const count = Math.max(1, Math.round(col.railShelfCount ?? (col.shelfPositions?.length ?? 1)));
    return (col.shelfPositions ?? []).slice(0, count).map((y) => clamp(y, lo, hi));
  }
  const firstGap = Math.max(10, Math.min(150, S.railShelfGap || 60));
  if (space < firstGap + 40) return [];
  const firstY = Math.min(rh + firstGap, hi);
  const rest = Math.max(0, rowH - firstY);
  const minGap = Math.max(50, S.railShelfMinGap || 250);
  let extras = Math.max(0, Math.floor(rest / minGap) - 1);
  if (extras === 0 && rest >= minGap * 1.5) extras = 1;
  const n = 1 + extras;
  if (n === 1) return [firstY];
  return Array.from({ length: n }, (_, k) => k === 0 ? firstY : firstY + rest * k / n);
}
var clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
function genStandardDrawer(S, mk, dr, faceW, tag, i, cabOuterW, sectionW, cab) {
  const drawerSettings = drawerSettingsFor(dr, S);
  const { boxD, sideH, fbH, slideMm, backDeduct } = drawerBoxDims(faceW, dr, drawerSettings);
  const dt = drawerSettings.drawerThk;
  const label = dr.hidden ? "Hidden drawer" : "Drawer";
  const secW = sectionW ?? faceW;
  const outerW = cabOuterW ?? faceW;
  if (dr.frontMdf) {
    if (dr.hidden) {
      mk({
        name: `${label} front${tag} #${i + 1}`,
        w: Math.max(60, secW - drawerSettings.hiddenFrontDeduct),
        h: dr.frontHeight - S.doorGap,
        material: "mdf",
        thickness: S.mdfThk,
        band: mdfBand(S),
        grain: false,
        note: `inlaid ${drawerSettings.hiddenFrontInset}mm inside \xB7 section width \u2212 ${drawerSettings.hiddenFrontDeduct} \xB7 ${mdfBanded(S) ? "MDF oak \xB7 banding: LWLW" : "MDF white \xB7 no banding"}`
      });
    } else {
      mk({
        name: `${label} front${tag} #${i + 1}`,
        w: faceW - 2 * S.doorGap,
        h: dr.frontHeight - S.doorGap,
        material: "mdf",
        thickness: S.mdfThk,
        band: mdfBand(S),
        grain: false,
        note: `overlay front \xB7 ${slideMm}mm slide \xB7 ${mdfBanded(S) ? "MDF oak \xB7 banding: LWLW" : "MDF white \xB7 no banding"}`
      });
    }
  }
  const grooveLen = Math.max(drawerSettings.drawerGrooveMinLength, boxD - drawerSettings.grooveShorter);
  const gInset = (boxD - grooveLen) / 2;
  const side = mk({
    name: `${label} side${tag} #${i + 1}`,
    w: boxD,
    h: sideH,
    drawerSlideLengthMm: slideMm,
    drawerSlideAxis: "x",
    qty: 2,
    material: "plywood",
    thickness: dt,
    band: { top: true },
    note: `groove ${drawerSettings.grooveWidth}mm \xD7 ${Math.round(grooveLen)}mm (slider ${Math.round(boxD)}mm \u2212 ${drawerSettings.grooveShorter}) @ ${drawerSettings.grooveFromBottom}mm from bottom`
  });
  const gy = drawerSettings.grooveFromBottom;
  side.grooves.push({ x1: gInset, y1: gy, x2: gInset + grooveLen, y2: gy + drawerSettings.grooveWidth, width: drawerSettings.grooveWidth });
  const fbW = Math.max(drawerSettings.drawerBoxMinWidth, outerW - drawerSettings.drawerBoxFrontDeduct - backDeduct - (dr.hidden ? drawerSettings.drawerBoxHiddenExtra : 0));
  const back = mk({
    name: `${label} box back${tag} #${i + 1}`,
    w: fbW,
    h: fbH,
    material: "plywood",
    thickness: dt,
    note: `outer width \u2212 ${drawerSettings.drawerBoxFrontDeduct} \u2212 ${backDeduct}${dr.hidden ? ` \u2212 ${drawerSettings.drawerBoxHiddenExtra} (hidden)` : ""}`
  });
  back.holes.push({ x: drawerSettings.drawerCornerHoleOffset, y: drawerSettings.drawerCornerHoleOffset, dia: drawerSettings.drawerCornerHoleDiameter, depth: dt, kind: "shelf" });
  back.holes.push({ x: fbW - drawerSettings.drawerCornerHoleOffset, y: drawerSettings.drawerCornerHoleOffset, dia: drawerSettings.drawerCornerHoleDiameter, depth: dt, kind: "shelf" });
  mk({
    name: `${label} box front${tag} #${i + 1}`,
    w: fbW,
    h: fbH,
    material: "plywood",
    thickness: dt,
    note: `outer width \u2212 ${drawerSettings.drawerBoxFrontDeduct} \u2212 ${backDeduct}${dr.hidden ? ` \u2212 ${drawerSettings.drawerBoxHiddenExtra} (hidden)` : ""}`
  });
  const cabinetPly = cab ? plyMaterialOf(S, cab) : plyMaterialById(S, null);
  const botW = fbW + drawerSettings.drawerBottomWidthExtra;
  mk({
    name: `${label} bottom${tag} #${i + 1}`,
    w: botW,
    h: boxD,
    material: "back",
    thickness: drawerSettings.drawerBottomThk,
    matId: cabinetPly.id,
    grain: cabinetPly.solid !== true,
    note: `veneer drawer bottom \xB7 follows ${cabinetPly.name}${cabinetPly.solid !== true ? " \xB7 grain locked" : ""}`
  });
}
function genKitchenDrawer(S, mk, dr, faceW, tag, i) {
  const drawerSettings = drawerSettingsFor(dr, S, true);
  const label = dr.hidden ? "Hidden kitchen drawer" : "Kitchen drawer";
  const slideCm = Math.round(dr.slideDepthCm ?? KITCHEN_SLIDE_CM);
  if (dr.frontMdf)
    mk({
      name: `${label} front${tag} #${i + 1}`,
      w: faceW - 2 * S.doorGap,
      h: dr.frontHeight - S.doorGap,
      material: "mdf",
      thickness: S.mdfThk,
      band: mdfBand(S),
      grain: false,
      note: `${dr.hidden ? `inlaid ${drawerSettings.hiddenFrontInset}mm inside` : "overlay front"} \xB7 kitchen \xB7 ${mdfBanded(S) ? "MDF oak \xB7 banding: LWLW" : "MDF white \xB7 no banding"}`
    });
  mk({
    name: `${label} bottom${tag} #${i + 1}`,
    w: Math.max(drawerSettings.kitchenDrawerMinWidth, faceW - drawerSettings.kitchenDrawerBottomWidthDeduct - (dr.hidden ? drawerSettings.kitchenDrawerHiddenExtra : 0)),
    h: Math.max(drawerSettings.kitchenDrawerMinDepth, slideCm * 10 - drawerSettings.kitchenDrawerBottomDepthDeduct),
    material: "plywood",
    thickness: drawerSettings.kitchenDrawerBoxThk,
    grain: false,
    note: `${slideCm * 10}mm slide (by chosen depth)`
  });
  mk({
    name: `${label} back${tag} #${i + 1}`,
    w: Math.max(drawerSettings.kitchenDrawerMinWidth, faceW - drawerSettings.kitchenDrawerBackWidthDeduct - (dr.hidden ? drawerSettings.kitchenDrawerHiddenExtra : 0)),
    h: dr.frontHeight <= drawerSettings.kitchenDrawerBackHeightThreshold ? drawerSettings.kitchenDrawerBackHeightShort : drawerSettings.kitchenDrawerBackHeightTall,
    material: "plywood",
    thickness: drawerSettings.kitchenDrawerBoxThk
  });
}
function genCabinetFullDoor(S, mk, cab) {
  const fd = cab.fullDoor;
  if (!fd || fd === "off") return;
  const kick = kickH(cab, S);
  const BH = cab.height - kick;
  const raw = fd;
  const isGlass = raw.startsWith("glass");
  const suffix = raw.includes("-") ? raw.split("-")[1] : "";
  const type = suffix === "double" ? "double" : suffix === "left" || suffix === "right" ? "single" : cab.width > 620 ? "double" : "single";
  const swing = suffix === "right" ? "right" : "left";
  const door = {
    type,
    style: "overlay",
    swing,
    material: isGlass ? "glass" : "mdf",
    finish: S.mdfFinish,
    mdfThk: S.mdfThk,
    hingeBrand: "Universal 35mm",
    hasHandle: true,
    handlePos: "center",
    full: true,
    hingeCount: cab.fullDoorHinges,
    hOverride: cab.fullDoorHOverride != null && cab.fullDoorHOverride > 0 ? cab.fullDoorHOverride : void 0,
    wOverride: cab.fullDoorWOverride != null && cab.fullDoorWOverride > 0 ? cab.fullDoorWOverride : void 0
  };
  genDoor(S, mk, door, cab.width, BH, " CABINET");
}
function hingeCupYs(dh, nHinges) {
  const ys = [];
  const cupIn = dh >= 300 ? 140 : Math.max(20, Math.round(dh * 0.25));
  for (let k = 0; k < nHinges; k++) ys.push(nHinges === 1 ? dh / 2 : cupIn + k * (dh - 2 * cupIn) / (nHinges - 1));
  return ys;
}
function glassDoorRefs(cabs, S) {
  const out = [];
  cabs.forEach((cab) => {
    const kick = kickH(cab, S);
    const stacked = stackOn(cab);
    const heights = stacked ? stackedHeights(cab) : [cab.height];
    const fullH = heights.reduce((a, h) => a + h, 0) - kick;
    const fd = cab.fullDoor;
    if (stacked && fd && fd.startsWith("glass") && fd !== "off") {
      const suffix = fd.includes("-") ? fd.split("-")[1] : "";
      const type = suffix === "double" ? "double" : suffix === "left" || suffix === "right" ? "single" : cab.width > 620 ? "double" : "single";
      const swing = suffix === "right" ? "right" : "left";
      const dims = doorDims(
        cab.width,
        fullH,
        { type, style: "overlay", swing, material: "glass", mdfThk: S.mdfThk, hingeBrand: "Universal 35mm", hasHandle: false, handlePos: "center", full: true, hingeCount: cab.fullDoorHinges },
        S
      );
      const nHinges = Math.min(6, Math.max(1, cab.fullDoorHinges ?? doorHingeCount(dims.h)));
      const cupYs = hingeCupYs(dims.h, nHinges);
      const wR = Math.max(5, Math.round(dims.w * 10) / 10);
      for (let j = 0; j < dims.count; j++) {
        const hingedLeft = dims.count === 1 ? swing === "left" : j === 0;
        out.push({
          cabId: cab.id,
          cabName: `${cab.name}_${Math.round(cab.width)}x${Math.round(cab.height)}`,
          name: `Glass full door${dims.count === 2 ? j === 0 ? " L" : " R" : ""} (reference)`,
          w: wR,
          h: Math.max(5, Math.round(dims.h * 10) / 10),
          qty: 1,
          material: "glass",
          thickness: 0,
          band: {},
          holes: cupYs.map((y) => ({ x: hingedLeft ? S.hingeCupEdge : wR - S.hingeCupEdge, y, dia: S.hingeCupDiameter, depth: S.hingeCupDepth, kind: "hinge" })),
          grooves: [],
          shape: "rect",
          outline: [],
          grain: false,
          note: `REFERENCE \u2014 full-cabinet glass door, NOT drilled here \xB7 ${nHinges} \xD7 \xD8${S.hingeCupDiameter} cups \xB7 drill the glass at these positions`,
          reference: true
        });
      }
      return;
    }
    heights.forEach((_bh, bi) => {
      const rowsForBox = stacked ? cab.rows.filter((r3) => (r3.box ?? 0) === bi) : cab.rows;
      rowsForBox.forEach((r3) => {
        const lays = columnLayout(cab, r3, S);
        lays.forEach((lay, ci) => {
          const col = lay.col;
          const door = col.door;
          const hasDr = columnHasDrawers(col);
          const allHidden = hasDr && col.drawers.every((d) => d.hidden);
          if (door && door.material === "glass" && (col.rows ?? []).length === 0 && door.type !== "sliding" && !col.fixed && (!hasDr || allHidden)) {
            const faceW = lays.length === 1 ? cab.width : columnFaceWidth(cab, lay, S);
            const leafH = door.full ? fullH : r3.h;
            const tag = lays.length > 1 ? ` \xB7 ${cab.name} C${ci + 1}` : "";
            const { w: dw, h: dh, count } = doorDims(faceW, leafH, door, S);
            const nHinges = effectiveHingeCount(door, dh);
            const cupYs = hingeCupYs(dh, nHinges);
            const wR = Math.max(5, Math.round(dw * 10) / 10);
            for (let j = 0; j < count; j++) {
              const hingedLeft = count === 1 ? door.swing === "left" : j === 0;
              out.push({
                cabId: cab.id,
                cabName: `${cab.name}_${Math.round(cab.width)}x${Math.round(cab.height)}`,
                name: `Glass door${tag}${count === 2 ? j === 0 ? " L" : " R" : ""} (reference)`,
                w: wR,
                h: Math.max(5, Math.round(dh * 10) / 10),
                qty: 1,
                material: "glass",
                thickness: 0,
                band: {},
                holes: cupYs.map((y) => ({ x: hingedLeft ? S.hingeCupEdge : wR - S.hingeCupEdge, y, dia: S.hingeCupDiameter, depth: S.hingeCupDepth, kind: "hinge" })),
                grooves: [],
                shape: "rect",
                outline: [],
                grain: false,
                note: `REFERENCE \u2014 glass door, NOT drilled here \xB7 ${nHinges} \xD7 \xD8${S.hingeCupDiameter} cups \xB7 drill the glass at these positions`,
                reference: true
              });
            }
          }
        });
      });
    });
  });
  return out;
}
function genDoor(S, mk, door, faceW, rowH, tag, colId = "cab") {
  if (door.material === "glass") return;
  const { w: dw, h: dh, count } = doorDims(faceW, rowH, door, S);
  const { mat, thk } = doorMaterial(door, S);
  const matNote = door.material === "mdf" ? `MDF ${thk}mm` : `Plywood ${thk}mm`;
  const fullNote = door.full ? " \xB7 FULL HEIGHT (spans all boxes)" : "";
  const finish = door.material === "mdf" ? door.finish ?? S.mdfFinish : "white";
  const band = door.material === "mdf" ? mdfBand(S, finish) : { top: true, bottom: true, left: true, right: true };
  const finishNote = door.material === "mdf" ? finish === "oak" ? " \xB7 MDF oak \xB7 banding: LWLW" : " \xB7 MDF white \xB7 no banding" : " \xB7 banding: LWLW";
  const nHinges = effectiveHingeCount(door, dh);
  const cupYs = hingeCupYs(dh, nHinges);
  const cupX = (j) => {
    const hingedLeft = count === 1 ? door.swing === "left" : j === 0;
    return hingedLeft ? S.hingeCupEdge : dw - S.hingeCupEdge;
  };
  const grain = mat === "plywood" || mat === "mdf" && finish === "oak";
  for (let j = 0; j < count; j++) {
    const nm = door.type === "sliding" ? `Sliding door${tag} #${j + 1}` : `Door${tag}${count === 2 ? j === 0 ? " L" : " R" : ""}`;
    const holes = cupYs.map((y) => ({ x: cupX(j), y, dia: S.hingeCupDiameter, depth: S.hingeCupDepth, kind: "hinge" }));
    mk({
      panelKey: `door:${colId}:${j}`,
      name: nm,
      w: dw,
      h: dh,
      material: mat,
      thickness: thk,
      band,
      grain,
      holes,
      note: `${door.style} \xB7 ${matNote}${nHinges ? ` \xB7 ${nHinges}\xD7 Universal 35mm hinge \xD8${S.hingeCupDiameter} cup` : " \xB7 sliding track"}${finishNote}${fullNote}`
    });
  }
}
function buildCorner(cab, S, mk, T) {
  const kick = kickH(cab, S);
  const BH = cab.height - kick;
  const W = cab.width;
  const D = cab.depth;
  const K = Math.min(220, Math.round(Math.min(W, D) * 0.32));
  const Ld = Math.round(Math.hypot(W - K, D - K));
  mk({ name: "Back panel R (wall)", w: W, h: BH, material: "plywood", thickness: T, band: { top: true } });
  mk({ name: "Back panel L (wall)", w: D, h: BH, material: "plywood", thickness: T, band: { top: true } });
  const bot = mk({ name: "Bottom (pentagon)", w: W, h: D, material: "plywood", thickness: T, grain: false, note: "5-sided" });
  bot.shape = "poly";
  bot.outline = pentagonOutline(W, D, K);
  if (cab.type === "cornerWall") {
    const top = mk({ name: "Top (pentagon)", w: W, h: D, material: "plywood", thickness: T, grain: false, note: "5-sided" });
    top.shape = "poly";
    top.outline = pentagonOutline(W, D, K);
  }
  if (kick) {
    mk({
      name: "Toe kick front",
      w: Ld - 20,
      h: S.kickHeight,
      material: "plywood",
      thickness: T,
      matId: defaultPlyId(S),
      note: "no banding \u2014 matches standard kick"
    });
    mk({
      name: "Toe kick side",
      w: Math.max(20, D - S.kickDepth),
      h: S.kickHeight,
      qty: 2,
      material: "plywood",
      thickness: T,
      matId: defaultPlyId(S),
      note: "full-depth side"
    });
  }
  cab.rows.forEach((row2, ri) => {
    const col = row2.columns[0];
    if (!col) return;
    if (col.shelves > 0 && !columnHasDrawers(col)) {
      const sh = mk({
        name: `Corner shelf R${ri + 1}`,
        w: W - 2 * T - 4,
        h: D - 2 * T - 4,
        qty: col.shelves,
        material: "plywood",
        thickness: T,
        grain: false,
        note: "5-sided"
      });
      sh.shape = "poly";
      sh.outline = pentagonOutline(sh.w, sh.h, K);
    }
    if (col.door) genDoor(S, mk, col.door, Ld, row2.h, ` R${ri + 1}`);
    if (columnHasDrawers(col)) col.drawers.forEach((dr, i) => genStandardDrawer(S, mk, dr, Ld, ` R${ri + 1}`, i, void 0, void 0, cab));
  });
}
function partKey(p) {
  const hs = p.holes.map((h) => `${r2(h.x)},${r2(h.y)},${r2(h.dia)},${h.kind}`).join(";");
  const gs = p.grooves.map((g) => `${r2(g.x1)},${r2(g.y1)},${r2(g.x2)},${r2(g.y2)}`).join(";");
  const ol = p.outline.map(([x, y]) => `${r2(x)},${r2(y)}`).join(";");
  const cs = cutoutSignature(p);
  return [p.name, p.cabName, r2(p.w), r2(p.h), p.material, p.matId ?? "", p.thickness, p.shape, ol, bandStr(p.band), p.note, hs, gs, cs, p.drawerSlideLengthMm ?? "", p.drawerSlideAxis ?? "", p.drawerSlideFrontEdge ?? ""].join("|");
}
var r2 = (n) => Math.round(n * 100) / 100;
var cutoutSignature = (p) => (p.cutouts ?? []).map((c) => `${c.shape},${r2(c.x)},${r2(c.y)},${r2(c.width ?? 0)},${r2(c.height ?? 0)},${r2(c.diameter ?? 0)},${c.label ?? ""}`).join(";");
function mergePieces(parts) {
  const map = /* @__PURE__ */ new Map();
  parts.forEach((p) => {
    const k = partKey(p);
    const ex = map.get(k);
    if (ex) ex.qty += p.qty;
    else map.set(k, { ...p });
  });
  return [...map.values()];
}
function rotate90(p, noteSuffix) {
  const w = p.w;
  const rot = ([x, y]) => [y, w - x];
  const rotateCutout = (cutout) => {
    if (cutout.shape === "circle") {
      const [x, y] = rot([cutout.x, cutout.y]);
      return { ...cutout, x, y };
    }
    const width = cutout.width ?? 0;
    const height = cutout.height ?? 0;
    const corners = [
      rot([cutout.x, cutout.y]),
      rot([cutout.x + width, cutout.y]),
      rot([cutout.x + width, cutout.y + height]),
      rot([cutout.x, cutout.y + height])
    ];
    const xs = corners.map(([x]) => x);
    const ys = corners.map(([, y]) => y);
    return {
      ...cutout,
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys)
    };
  };
  return {
    ...p,
    w: p.h,
    h: p.w,
    drawerSlideAxis: p.drawerSlideAxis ? p.drawerSlideAxis === "x" ? "y" : "x" : void 0,
    drawerSlideFrontEdge: p.drawerSlideFrontEdge ? { top: "right", right: "bottom", bottom: "left", left: "top" }[p.drawerSlideFrontEdge] : void 0,
    band: { top: p.band.left, right: p.band.top, bottom: p.band.right, left: p.band.bottom },
    holes: p.holes.map((h) => {
      const [x, y] = rot([h.x, h.y]);
      return { ...h, x, y };
    }),
    grooves: p.grooves.map((g) => {
      const [x1, y1] = rot([g.x1, g.y1]);
      const [x2, y2] = rot([g.x2, g.y2]);
      return { ...g, x1: Math.min(x1, x2), y1: Math.min(y1, y2), x2: Math.max(x1, x2), y2: Math.max(y1, y2) };
    }),
    cutouts: p.cutouts?.map(rotateCutout),
    outline: p.outline.length > 2 ? p.outline.map(rot) : p.outline,
    note: p.note ? `${p.note} \xB7 ${noteSuffix}` : noteSuffix
  };
}
function rotatePartOnce(p) {
  if (p.noRotate) return p;
  return rotate90(p, "rotated 90\xB0");
}
function rotatePartManual(p) {
  return rotate90(p, "manual 90\xB0");
}
function applyGrain(parts, S, ov = {}) {
  return parts.map((p) => {
    const id = partId(p);
    const cid = canonicalPartId(p);
    const locked = id in ov ? ov[id] : cid in ov ? ov[cid] : S.grainLock ? true : p.grain;
    return { ...p, grain: locked };
  });
}
function applyManualRotation(parts, rot = {}) {
  if (!rot || Object.keys(rot).length === 0) return parts;
  return parts.map((p) => rot[canonicalPartId(p)] ? rotatePartManual(p) : p);
}
function generatePanelParts(panels, S) {
  const out = [];
  const usedNumbers = /* @__PURE__ */ new Set();
  for (const pn of panels ?? []) {
    if (!pn || !(pn.w > 0) || !(pn.h > 0)) continue;
    const mat = pn.material ?? "plywood";
    const autoThk = mat === "mdf" ? S.mdfThk : mat === "back" ? S.backThk : S.bodyThk;
    const thk = pn.thk > 0 ? Math.round(pn.thk * 10) / 10 : autoThk;
    const finish = mat === "mdf" ? pn.finish ?? S.mdfFinish : "white";
    const grain = pn.grain ?? (mat === "plywood" ? plyMaterialById(S, pn.matId ?? null).solid !== true : finish === "oak");
    const baseName = (pn.name || "Panel").trim() || "Panel";
    let numLabel = "";
    const n = Math.round(pn.number ?? 0);
    if (Number.isFinite(n) && n > 0) {
      let label = `P${n}`;
      for (let i = 0; usedNumbers.has(label); i++) label = `P${n}-${String.fromCharCode(65 + i)}`;
      usedNumbers.add(label);
      numLabel = label;
    }
    const pack = Math.max(1, Math.round(pn.pack ?? 1));
    const note = mat === "mdf" ? `raw panel \xB7 MDF ${thk}mm \xB7 ${finish === "oak" ? "oak \xB7 banding: LWLW" : "white \xB7 no banding"}` : mat === "back" ? `raw panel \xB7 veneer ${thk}mm` : `raw panel \xB7 plywood ${thk}mm \xB7 banding: LWLW`;
    out.push({
      cabId: `panel:${pn.id}`,
      cabName: "Panel",
      name: numLabel ? `${numLabel} \xB7 ${baseName}` : baseName,
      w: Math.max(5, Math.round(pn.w * 10) / 10),
      h: Math.max(5, Math.round(pn.h * 10) / 10),
      qty: pack,
      material: mat,
      thickness: thk,
      // Resolve an unspecified panel material to the same concrete project
      // default id used by cabinet parts, so they share a nesting group.
      matId: mat === "plywood" ? pn.matId ?? defaultPlyId(S) : void 0,
      band: mat === "plywood" ? { top: true, bottom: true, left: true, right: true } : mat === "mdf" ? mdfBand(S, finish) : {},
      holes: [],
      grooves: [],
      shape: "rect",
      outline: [],
      grain,
      note: pack > 1 ? `${note} \xB7 pack \xD7${pack}` : note
    });
  }
  return out;
}
function allParts(cabs, S, ov = {}, panels = [], rot = {}, skip = {}, size = {}) {
  const panelParts = generatePanelParts(panels, S).map(rotatePartOnce);
  const rotated = cabs.flatMap((c) => generateCabinetParts(c, S)).map(rotatePartOnce);
  const out = applyGrain(applyManualRotation([...panelParts, ...rotated], rot), S, ov);
  if (Object.keys(skip).length === 0 && Object.keys(size).length === 0) return out;
  return out.map((p) => {
    let q = { ...p, canonicalId: canonicalPartId(p) };
    const cid = partToggleId(q);
    if (skip[cid]) q = { ...q, skipNest: true };
    const so = size[cid];
    if (so && Number.isFinite(so.w) && so.w > 0 && Number.isFinite(so.h) && so.h > 0) {
      q = { ...q, w: so.w, h: so.h, sizeOverride: { w: so.w, h: so.h } };
    }
    return q;
  });
}
function allPartsMerged(cabs, S, ov = {}, panels = [], rot = {}, skip = {}, size = {}, cutList = {}) {
  const merged = mergePieces(allParts(cabs, S, ov, panels, rot, skip, size));
  if (Object.keys(skip).length === 0 && Object.keys(size).length === 0 && Object.keys(cutList).length === 0) return merged;
  return merged.map((p) => {
    let q = p;
    const cid = partToggleId(p);
    if (skip[cid]) q = { ...q, skipNest: true };
    const so = size[cid];
    if (so && Number.isFinite(so.w) && so.w > 0 && Number.isFinite(so.h) && so.h > 0) {
      q = { ...q, w: so.w, h: so.h, sizeOverride: { w: so.w, h: so.h } };
    }
    const cut = cutList[cid];
    if (cut) {
      q = {
        ...q,
        ...cut.number !== void 0 ? { partNumber: cut.number } : {},
        ...Number.isFinite(cut.qty) ? { qty: Math.max(1, Math.round(cut.qty)) } : {}
      };
    }
    return q;
  });
}
function allProjectPartsMerged(cabs, S, project, ov = {}, panels = [], rot = {}, skip = {}, size = {}, cutList = {}) {
  const base = allPartsMerged(cabs, S, ov, panels, rot, skip, size, cutList);
  if (!project?.room) return base;
  const roomParts = generateRoomParts(project, cabs, S).map(rotatePartOnce);
  const extra = mergePieces(applyGrain(applyManualRotation(roomParts, rot), S, ov));
  return [...base, ...extra];
}
function bandingByMaterial(cabs, S, ov = {}, panels = [], rot = {}) {
  const agg = /* @__PURE__ */ new Map();
  allParts(cabs, S, ov, panels, rot).forEach((p) => {
    const mm = ((p.band.top ? p.w : 0) + (p.band.bottom ? p.w : 0) + (p.band.left ? p.h : 0) + (p.band.right ? p.h : 0)) * p.qty;
    if (mm <= 0) return;
    let key;
    let isPlywood = false;
    let matId = null;
    if (p.material === "plywood") {
      const pm = plyMaterialById(S, p.matId ?? null);
      key = pm.name;
      isPlywood = true;
      matId = pm.id;
    } else if (p.material === "mdf") {
      const banded = p.band.top || p.band.bottom || p.band.left || p.band.right;
      if (!banded) return;
      key = "MDF Oak";
    } else {
      return;
    }
    const cur = agg.get(key) ?? { mm: 0, matId, isPlywood };
    cur.mm += mm;
    agg.set(key, cur);
  });
  return [...agg.entries()].map(([material, v]) => ({ material, mm: v.mm, meters: v.mm / 1e3, isPlywood: v.isPlywood, matId: v.matId })).sort((a, b) => b.mm - a.mm);
}

// src/lib/catalog.ts
function evenDrawerHeights(totalH, count) {
  const n = Math.max(1, Math.round(count));
  const h = Math.max(80, Math.round(totalH));
  const base = Math.floor(h / n);
  return Array.from({ length: n }, (_, i) => i === n - 1 ? h - base * (n - 1) : base);
}
function proportionedKitchenDrawerHeights(totalH, count) {
  const n = Math.max(1, Math.round(count));
  const h = Math.max(120, Math.round(totalH));
  if (n === 1) return [h];
  if (n === 2) {
    const a = Math.floor(h / 2);
    return [h - a, a];
  }
  if (n === 3) {
    const top = Math.max(110, Math.round(h * 0.22));
    const rem = Math.max(160, h - top);
    const bot = Math.floor(rem / 2);
    const mid = rem - bot;
    return [bot, mid, top];
  }
  if (n === 4) {
    const top1 = Math.max(100, Math.round(h * 0.18));
    const top2 = Math.max(100, Math.round(h * 0.18));
    const rem = Math.max(160, h - top1 - top2);
    const bot = Math.round(rem * 0.56);
    const mid = rem - bot;
    return [bot, mid, top2, top1];
  }
  return evenDrawerHeights(h, n);
}
function makePresetCabinet(type, opts, defaults, settings, buildRows) {
  const width = Math.max(120, Math.round(opts.width ?? defaults.w));
  const height = Math.max(120, Math.round(opts.height ?? defaults.h));
  const depth = Math.max(100, Math.round(opts.depth ?? defaults.d));
  const isKitchen = opts.isKitchen ?? defaults.isKitchen;
  const allowKick = TYPE_META[type].kick;
  const hasToeKick = allowKick ? opts.hasToeKick ?? defaults.hasToeKick : false;
  const kick = hasToeKick ? settings.kickHeight : 0;
  const boxH = Math.max(100, height - kick);
  const netDepth = Math.max(40, depth - (defaults.hasFronts ? settings.mdfThk : 0) - settings.backThk);
  const slideCm = slideDepthForCabinet(netDepth, isKitchen);
  const finish = opts.doorFinish ?? settings.mdfFinish ?? "white";
  return {
    id: uid(),
    name: (opts.name || defaults.name).trim() || defaults.name,
    type,
    width,
    height,
    depth,
    qty: Math.max(1, Math.round(opts.qty ?? 1)),
    isKitchen,
    hasToeKick,
    hasFronts: defaults.hasFronts,
    hasBack: true,
    rows: buildRows(boxH, width, slideCm, finish),
    ...DEFAULT_CUTS
  };
}
function drawerList(heights, slideCm, extra) {
  return heights.map((fh) => mkDrawer(fh, { slideDepthCm: slideCm, frontMdf: true, ...extra }));
}
function rowOf(h, ...columns) {
  return { id: uid(), h: Math.max(1, Math.round(h)), columns };
}
function doorSpec(type, material, finish, settings, swing = "left") {
  return mkDoor(type, {
    material,
    finish,
    mdfThk: settings.mdfThk,
    swing
  });
}
var CATALOG_PRESETS = [
  /* ================= BASE & DRAWERS ================= */
  {
    id: "base-2-drawers",
    category: "base",
    name: "2-Drawer Pot Bank",
    subtitle: "2 deep pot & pan drawers",
    type: "base",
    defaultDims: [800, 720, 560],
    quickWidths: [600, 800, 900, 1e3],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "drawers-2",
    build: (opts, settings) => makePresetCabinet(
      "base",
      opts,
      { w: 800, h: 720, d: 560, name: "2-Drawer Base", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, _w, slideCm) => [rowOf(bh, mkColumn({ drawers: drawerList(proportionedKitchenDrawerHeights(bh, 2), slideCm) }))]
    )
  },
  {
    id: "base-3-drawers",
    category: "base",
    name: "3-Drawer Kitchen Bank",
    subtitle: "Top cutlery + 2 deep drawers",
    type: "base",
    defaultDims: [600, 720, 560],
    quickWidths: [450, 600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "drawers-3",
    build: (opts, settings) => makePresetCabinet(
      "base",
      opts,
      { w: 600, h: 720, d: 560, name: "3-Drawer Base", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, _w, slideCm) => [rowOf(bh, mkColumn({ drawers: drawerList(proportionedKitchenDrawerHeights(bh, 3), slideCm) }))]
    )
  },
  {
    id: "base-4-drawers",
    category: "base",
    name: "4-Drawer Bank",
    subtitle: "2 cutlery + 2 utility drawers",
    type: "base",
    defaultDims: [600, 720, 560],
    quickWidths: [450, 600, 800],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "drawers-4",
    build: (opts, settings) => makePresetCabinet(
      "base",
      opts,
      { w: 600, h: 720, d: 560, name: "4-Drawer Base", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, _w, slideCm) => [rowOf(bh, mkColumn({ drawers: drawerList(proportionedKitchenDrawerHeights(bh, 4), slideCm) }))]
    )
  },
  {
    id: "base-drawer-door",
    category: "base",
    name: "1 Drawer + Door Base",
    subtitle: "Top drawer over shelved cupboard",
    type: "doorBase",
    defaultDims: [600, 720, 560],
    quickWidths: [450, 600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "drawer-door",
    build: (opts, settings) => makePresetCabinet(
      "doorBase",
      opts,
      { w: 600, h: 720, d: 560, name: "Drawer + Door Base", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, width, slideCm, finish) => {
        const topH = Math.min(200, Math.max(120, Math.round(bh * 0.25)));
        const botH = Math.max(120, bh - topH);
        const doorType = width >= 550 ? "double" : "single";
        return [
          rowOf(botH, mkColumn({ shelves: Math.max(1, recommendedShelves(botH, settings)), door: doorSpec(doorType, "mdf", finish, settings) })),
          rowOf(topH, mkColumn({ drawers: drawerList([topH], slideCm) }))
        ];
      }
    )
  },
  {
    id: "base-double-door",
    category: "base",
    name: "Kitchen Door Base",
    subtitle: "Doors with adjustable shelf",
    type: "doorBase",
    defaultDims: [800, 720, 560],
    quickWidths: [400, 450, 600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "double-door",
    build: (opts, settings) => makePresetCabinet(
      "doorBase",
      opts,
      { w: 800, h: 720, d: 560, name: "Door Base", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, width, _slideCm, finish) => {
        const doorType = width >= 550 ? "double" : "single";
        return [
          rowOf(bh, mkColumn({ shelves: Math.max(1, recommendedShelves(bh, settings)), door: doorSpec(doorType, "mdf", finish, settings) }))
        ];
      }
    )
  },
  {
    id: "base-sink",
    category: "base",
    name: "Sink Base Unit",
    subtitle: "Clear plumbing space + double doors",
    type: "sinkBase",
    defaultDims: [900, 720, 560],
    quickWidths: [800, 900, 1e3],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "sink",
    build: (opts, settings) => makePresetCabinet(
      "sinkBase",
      opts,
      { w: 900, h: 720, d: 560, name: "Sink Base", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, _w, _slideCm, finish) => [rowOf(bh, mkColumn({ shelves: 0, door: doorSpec("double", "mdf", finish, settings) }))]
    )
  },
  {
    id: "base-cooktop",
    category: "base",
    name: "Cooktop Drawer Base",
    subtitle: "Shallow utensil + 2 deep pan drawers",
    type: "cooktopBase",
    defaultDims: [800, 720, 560],
    quickWidths: [600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "drawers-3",
    build: (opts, settings) => makePresetCabinet(
      "cooktopBase",
      opts,
      { w: 800, h: 720, d: 560, name: "Cooktop Base", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, _w, slideCm) => [rowOf(bh, mkColumn({ drawers: drawerList(proportionedKitchenDrawerHeights(bh, 3), slideCm) }))]
    )
  },
  {
    id: "base-corner",
    category: "base",
    name: "Corner Base 900",
    subtitle: "5-sided corner unit with shelves",
    type: "cornerBase",
    defaultDims: [900, 720, 900],
    quickWidths: [850, 900, 950],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "corner",
    build: (opts, settings) => makePresetCabinet(
      "cornerBase",
      opts,
      { w: 900, h: 720, d: 900, name: "Corner Base", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, _w, _slideCm, finish) => [
        rowOf(bh, mkColumn({ shelves: Math.max(1, recommendedShelves(bh, settings)), door: doorSpec("single", "mdf", finish, settings) }))
      ]
    )
  },
  /* ================= WALL & GLASS ================= */
  {
    id: "wall-single",
    category: "wall",
    name: "Wall Single Door",
    subtitle: "Upper cupboard \xB7 2 shelves",
    type: "wall",
    defaultDims: [450, 720, 350],
    quickWidths: [400, 450, 500, 600],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "wall-single",
    build: (opts, settings) => makePresetCabinet(
      "wall",
      opts,
      { w: 450, h: 720, d: 350, name: "Wall Single", isKitchen: true, hasToeKick: false, hasFronts: true },
      settings,
      (bh, _w, _slideCm, finish) => [
        rowOf(bh, mkColumn({ shelves: Math.max(2, recommendedShelves(bh, settings)), door: doorSpec("single", "mdf", finish, settings) }))
      ]
    )
  },
  {
    id: "wall-double",
    category: "wall",
    name: "Wall Double Door",
    subtitle: "Upper double cupboard \xB7 2 shelves",
    type: "wall",
    defaultDims: [800, 720, 350],
    quickWidths: [600, 800, 900, 1e3],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "wall-double",
    build: (opts, settings) => makePresetCabinet(
      "wall",
      opts,
      { w: 800, h: 720, d: 350, name: "Wall Double", isKitchen: true, hasToeKick: false, hasFronts: true },
      settings,
      (bh, _w, _slideCm, finish) => [
        rowOf(bh, mkColumn({ shelves: Math.max(2, recommendedShelves(bh, settings)), door: doorSpec("double", "mdf", finish, settings) }))
      ]
    )
  },
  {
    id: "wall-glass",
    category: "wall",
    name: "Glass Display Wall",
    subtitle: "Aluminum-framed glass double doors",
    type: "wall",
    defaultDims: [800, 720, 350],
    quickWidths: [600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "wall-glass",
    build: (opts, settings) => makePresetCabinet(
      "wall",
      opts,
      { w: 800, h: 720, d: 350, name: "Glass Wall", isKitchen: true, hasToeKick: false, hasFronts: true },
      settings,
      (bh, width, _slideCm, finish) => {
        const dt = width >= 550 ? "double" : "single";
        return [rowOf(bh, mkColumn({ shelves: Math.max(2, recommendedShelves(bh, settings)), door: doorSpec(dt, "glass", finish, settings) }))];
      }
    )
  },
  {
    id: "wall-open",
    category: "wall",
    name: "Open Wall Shelves",
    subtitle: "Open display shelves \xB7 no doors",
    type: "openWall",
    defaultDims: [600, 720, 350],
    quickWidths: [400, 600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "wall-open",
    build: (opts, settings) => makePresetCabinet(
      "openWall",
      opts,
      { w: 600, h: 720, d: 350, name: "Open Wall", isKitchen: true, hasToeKick: false, hasFronts: false },
      settings,
      (bh) => [rowOf(bh, mkColumn({ shelves: Math.max(2, recommendedShelves(bh, settings)) }))]
    )
  },
  {
    id: "wall-top-lift",
    category: "wall",
    name: "Top / Over-Fridge Box",
    subtitle: "Compact upper bridging unit",
    type: "wall",
    defaultDims: [800, 400, 350],
    quickWidths: [600, 800, 900, 1e3],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "wall-top",
    build: (opts, settings) => makePresetCabinet(
      "wall",
      opts,
      { w: 800, h: 400, d: 350, name: "Top Wall Box", isKitchen: true, hasToeKick: false, hasFronts: true },
      settings,
      (bh, width, _slideCm, finish) => [
        rowOf(bh, mkColumn({ shelves: 0, door: doorSpec(width >= 550 ? "double" : "single", "mdf", finish, settings) }))
      ]
    )
  },
  {
    id: "wall-corner",
    category: "wall",
    name: "Corner Wall 700",
    subtitle: "5-sided upper corner cupboard",
    type: "cornerWall",
    defaultDims: [700, 720, 700],
    quickWidths: [650, 700, 750],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "corner",
    build: (opts, settings) => makePresetCabinet(
      "cornerWall",
      opts,
      { w: 700, h: 720, d: 700, name: "Corner Wall", isKitchen: true, hasToeKick: false, hasFronts: true },
      settings,
      (bh, _w, _slideCm, finish) => [
        rowOf(bh, mkColumn({ shelves: Math.max(2, recommendedShelves(bh, settings)), door: doorSpec("single", "mdf", finish, settings) }))
      ]
    )
  },
  /* ================= TALL & APPLIANCES ================= */
  {
    id: "tall-pantry-drawers",
    category: "tall",
    name: "Tall Pantry + Inner Drawers",
    subtitle: "Lower inner drawers + shelved pantry",
    type: "tall",
    defaultDims: [600, 2100, 560],
    quickWidths: [450, 600, 800],
    defaultKitchen: false,
    defaultToeKick: true,
    preview: "tall-pantry",
    build: (opts, settings) => makePresetCabinet(
      "tall",
      opts,
      { w: 600, h: 2100, d: 560, name: "Tall Pantry", isKitchen: false, hasToeKick: true, hasFronts: true },
      settings,
      (bh, width, slideCm, finish) => {
        const lowerH = Math.min(720, Math.round(bh * 0.36));
        const upperH = Math.max(200, bh - lowerH);
        const doorType = width >= 550 ? "double" : "single";
        return [
          rowOf(
            lowerH,
            mkColumn({
              door: doorSpec(doorType, "mdf", finish, settings),
              drawers: drawerList(evenDrawerHeights(lowerH - 80, 3), slideCm, { hidden: true, frontMdf: true })
            })
          ),
          rowOf(
            upperH,
            mkColumn({
              shelves: Math.max(3, recommendedShelves(upperH, settings)),
              door: doorSpec(doorType, "mdf", finish, settings)
            })
          )
        ];
      }
    )
  },
  {
    id: "tall-oven-microwave",
    category: "tall",
    name: "Oven & Microwave Tower",
    subtitle: "2 drawers + oven + microwave + top",
    type: "tall",
    defaultDims: [600, 2100, 560],
    quickWidths: [600, 650],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "tall-oven",
    build: (opts, settings) => makePresetCabinet(
      "tall",
      opts,
      { w: 600, h: 2100, d: 560, name: "Oven Tower", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, width, slideCm, finish) => {
        const scale = Math.min(1, bh / 2e3);
        const drawersH = Math.round(600 * scale);
        const ovenH = Math.round(600 * scale);
        const microH = Math.round(380 * scale);
        const topH = Math.max(180, bh - drawersH - ovenH - microH);
        const doorType = width >= 550 ? "double" : "single";
        return [
          rowOf(drawersH, mkColumn({ drawers: drawerList(evenDrawerHeights(drawersH, 2), slideCm) })),
          rowOf(ovenH, mkColumn()),
          rowOf(microH, mkColumn()),
          rowOf(topH, mkColumn({ shelves: Math.max(1, recommendedShelves(topH, settings)), door: doorSpec(doorType, "mdf", finish, settings) }))
        ];
      }
    )
  },
  {
    id: "tall-utility",
    category: "tall",
    name: "Tall Broom / Utility",
    subtitle: "Double-bay broom & shelf closet",
    type: "tall",
    defaultDims: [800, 2100, 560],
    quickWidths: [600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "tall-utility",
    build: (opts, settings) => makePresetCabinet(
      "tall",
      opts,
      { w: 800, h: 2100, d: 560, name: "Tall Utility", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, _w, _slideCm, finish) => {
        const topH = Math.round(bh * 0.24);
        const mainH = Math.max(300, bh - topH);
        return [
          rowOf(
            mainH,
            mkColumn({ width: 0, shelves: 0, door: doorSpec("single", "mdf", finish, settings, "left") }),
            mkColumn({ width: 0, shelves: Math.max(3, recommendedShelves(mainH, settings)), door: doorSpec("single", "mdf", finish, settings, "right") })
          ),
          rowOf(topH, mkColumn({ shelves: 0, door: doorSpec("double", "mdf", finish, settings) }))
        ];
      }
    )
  },
  {
    id: "tall-fridge",
    category: "tall",
    name: "Fridge Housing + Top",
    subtitle: "Appliance opening + top storage door",
    type: "fridgeHousing",
    defaultDims: [900, 2100, 650],
    quickWidths: [800, 900, 1e3],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "tall-fridge",
    build: (opts, settings) => makePresetCabinet(
      "fridgeHousing",
      opts,
      { w: 900, h: 2100, d: 650, name: "Fridge Housing", isKitchen: true, hasToeKick: true, hasFronts: true },
      settings,
      (bh, _w, _slideCm, finish) => {
        const appH = Math.min(1760, Math.round(bh * 0.82));
        const topH = Math.max(160, bh - appH);
        return [
          rowOf(appH, mkColumn()),
          rowOf(topH, mkColumn({ shelves: 0, door: doorSpec("double", "mdf", finish, settings) }))
        ];
      }
    )
  },
  /* ================= WARDROBE ================= */
  {
    id: "wardrobe-rail",
    category: "wardrobe",
    name: "Wardrobe Rail + Shelf",
    subtitle: "Suits hanging rail + auto top shelf",
    type: "tall",
    defaultDims: [800, 2100, 600],
    quickWidths: [600, 800, 900, 1e3],
    defaultKitchen: false,
    defaultToeKick: true,
    preview: "wardrobe-rail",
    build: (opts, settings) => makePresetCabinet(
      "tall",
      opts,
      { w: 800, h: 2100, d: 600, name: "Wardrobe Rail", isKitchen: false, hasToeKick: true, hasFronts: true },
      settings,
      (bh, width, _slideCm, finish) => [
        rowOf(
          bh,
          mkColumn({
            rail: "suits",
            railShelf: true,
            railShelfMode: "auto",
            door: doorSpec(width >= 550 ? "double" : "single", "mdf", finish, settings)
          })
        )
      ]
    )
  },
  {
    id: "wardrobe-double-rail",
    category: "wardrobe",
    name: "Double-Hang Wardrobe",
    subtitle: "2 stacked short-hang rails",
    type: "tall",
    defaultDims: [900, 2100, 600],
    quickWidths: [800, 900, 1e3],
    defaultKitchen: false,
    defaultToeKick: true,
    preview: "wardrobe-double-rail",
    build: (opts, settings) => makePresetCabinet(
      "tall",
      opts,
      { w: 900, h: 2100, d: 600, name: "Double Rail Wardrobe", isKitchen: false, hasToeKick: true, hasFronts: true },
      settings,
      (bh, width, _slideCm, finish) => [
        rowOf(
          bh,
          mkColumn({
            rail: "double",
            railShelf: true,
            railShelfMode: "auto",
            door: doorSpec(width >= 550 ? "double" : "single", "mdf", finish, settings)
          })
        )
      ]
    )
  },
  {
    id: "wardrobe-inner-drawers",
    category: "wardrobe",
    name: "Wardrobe + Inner Drawers",
    subtitle: "3 inner drawers + splitter + shelves",
    type: "tall",
    defaultDims: [800, 2100, 600],
    quickWidths: [600, 800, 900],
    defaultKitchen: false,
    defaultToeKick: true,
    preview: "wardrobe-inner-drawers",
    build: (opts, settings) => makePresetCabinet(
      "tall",
      opts,
      { w: 800, h: 2100, d: 600, name: "Wardrobe + Drawers", isKitchen: false, hasToeKick: true, hasFronts: true },
      settings,
      (bh, width, slideCm, finish) => {
        const bankH = Math.min(540, Math.round(bh * 0.28));
        return [
          rowOf(
            bh,
            mkColumn({
              shelves: 3,
              splitter: true,
              splitterShelves: 3,
              door: doorSpec(width >= 550 ? "double" : "single", "mdf", finish, settings),
              drawers: drawerList(evenDrawerHeights(bankH, 3), slideCm, { hidden: true, frontMdf: true })
            })
          )
        ];
      }
    )
  },
  {
    id: "wardrobe-split-bay",
    category: "wardrobe",
    name: "2-Bay Wardrobe System",
    subtitle: "Left hanging bay + right shelves & drawers",
    type: "tall",
    defaultDims: [1e3, 2100, 600],
    quickWidths: [900, 1e3, 1200],
    defaultKitchen: false,
    defaultToeKick: true,
    preview: "wardrobe-split",
    build: (opts, settings) => makePresetCabinet(
      "tall",
      opts,
      { w: 1e3, h: 2100, d: 600, name: "2-Bay Wardrobe", isKitchen: false, hasToeKick: true, hasFronts: true },
      settings,
      (bh, _w, slideCm, finish) => {
        const botH = Math.round(bh * 0.34);
        const topH = Math.max(300, bh - botH);
        return [
          rowOf(
            botH,
            mkColumn({ rail: "suits", door: doorSpec("single", "mdf", finish, settings, "left") }),
            mkColumn({
              drawers: drawerList(evenDrawerHeights(botH, 3), slideCm, { hidden: false, frontMdf: true })
            })
          ),
          rowOf(
            topH,
            mkColumn({
              rail: "suits",
              railShelf: true,
              railShelfMode: "auto",
              door: doorSpec("single", "mdf", finish, settings, "left")
            }),
            mkColumn({
              shelves: Math.max(2, recommendedShelves(topH, settings)),
              door: doorSpec("single", "mdf", finish, settings, "right")
            })
          )
        ];
      }
    )
  },
  {
    id: "wardrobe-split-shelf-alcove",
    category: "wardrobe",
    name: "Split Shelf + 200mm Alcove",
    subtitle: "4-shelf bay + full-height 200mm side compartment",
    type: "custom",
    defaultDims: [750, 1800, 580],
    quickWidths: [750, 800, 900],
    defaultKitchen: false,
    defaultToeKick: false,
    preview: "wardrobe-split",
    build: (opts, settings) => makePresetCabinet(
      "custom",
      opts,
      { w: 750, h: 1800, d: 580, name: "Split Shelf Tower", isKitchen: false, hasToeKick: false, hasFronts: false },
      settings,
      (bh) => [
        rowOf(
          bh,
          mkColumn({ width: 0, shelves: 4 }),
          mkColumn({ width: 200, shelves: 0 })
        )
      ]
    )
  },
  {
    id: "wardrobe-hidden-drawers-tower",
    category: "wardrobe",
    name: "Dressing Inner-Drawer Tower",
    subtitle: "Upper MDF doors + 3 inner drawers + open shoe bay",
    type: "custom",
    defaultDims: [690, 1810, 440],
    quickWidths: [600, 690, 800],
    defaultKitchen: false,
    defaultToeKick: false,
    preview: "wardrobe-inner-drawers",
    build: (opts, settings) => makePresetCabinet(
      "custom",
      opts,
      { w: 690, h: 1810, d: 440, name: "Dressing Tower", isKitchen: false, hasToeKick: false, hasFronts: true },
      settings,
      (bh, width, slideCm, finish) => {
        const botH = Math.round(bh * 0.43);
        const topH = Math.max(300, bh - botH);
        const drawerBankH = Math.min(480, Math.round(topH * 0.48));
        const doorType = width >= 550 ? "double" : "single";
        return [
          rowOf(botH, mkColumn({ shelves: 1 })),
          rowOf(
            topH,
            mkColumn({
              shelves: 1,
              splitter: true,
              door: doorSpec(doorType, "mdf", finish, settings),
              drawers: drawerList(evenDrawerHeights(drawerBankH, 3), slideCm, { hidden: true, frontMdf: true })
            })
          )
        ];
      }
    )
  },
  {
    id: "tall-bookcase-display",
    category: "tall",
    name: "Tall Display Bookcase",
    subtitle: "Full-height 5-shelf open display tower",
    type: "custom",
    defaultDims: [680, 2180, 300],
    quickWidths: [600, 680, 800],
    defaultKitchen: false,
    defaultToeKick: false,
    preview: "bookcase-tower",
    build: (opts, settings) => makePresetCabinet(
      "custom",
      opts,
      { w: 680, h: 2180, d: 300, name: "Bookcase Tower", isKitchen: false, hasToeKick: false, hasFronts: false },
      settings,
      (bh) => [rowOf(bh, mkColumn({ shelves: 5 }))]
    )
  },
  /* ================= TV & LIVING ================= */
  {
    id: "media-floating-console",
    category: "media",
    name: "Floating TV / Media Console",
    subtitle: "Wall-hung 3-bay drawer media unit",
    type: "custom",
    defaultDims: [1600, 360, 440],
    quickWidths: [1400, 1600, 1800, 2e3],
    defaultKitchen: false,
    defaultToeKick: false,
    preview: "media-console",
    build: (opts, settings) => makePresetCabinet(
      "custom",
      opts,
      { w: 1600, h: 360, d: 440, name: "TV Console", isKitchen: false, hasToeKick: false, hasFronts: true },
      settings,
      (bh, _w, slideCm) => [
        rowOf(
          bh,
          mkColumn({ drawers: drawerList([bh], slideCm, { hidden: false, frontMdf: true }) }),
          mkColumn({ drawers: drawerList([bh], slideCm, { hidden: false, frontMdf: true }) }),
          mkColumn({ drawers: drawerList([bh], slideCm, { hidden: false, frontMdf: true }) })
        )
      ]
    )
  }
];
function findCatalogPreset(id) {
  return CATALOG_PRESETS.find((p) => p.id === id);
}
function snapCabinetNextInRun(cab, existingCabinets, snapFlush = true) {
  const isWallType = cab.type === "wall" || cab.type === "openWall" || cab.type === "cornerWall";
  const gap = snapFlush ? 0 : 4;
  let floorRight = 0;
  let wallRight = 0;
  let cursor = 0;
  for (const c of existingCabinets) {
    const cx = c.plan?.x ?? c.layout?.x ?? cursor;
    const isWall = c.type === "wall" || c.type === "openWall" || c.type === "cornerWall";
    const right = cx + c.width;
    if (isWall) wallRight = Math.max(wallRight, right);
    else floorRight = Math.max(floorRight, right);
    cursor = Math.max(cursor + c.width + 4, right + 4);
  }
  const hasAnyWall = existingCabinets.some((c) => c.type === "wall" || c.type === "openWall" || c.type === "cornerWall");
  const hasAnyFloor = existingCabinets.some((c) => !(c.type === "wall" || c.type === "openWall" || c.type === "cornerWall"));
  const layoutX = Math.round(
    isWallType ? hasAnyWall ? wallRight + gap : 0 : hasAnyFloor ? floorRight + gap : 0
  );
  const layoutY = isWallType ? 1400 : 0;
  const planX = Math.round(
    isWallType ? hasAnyWall ? wallRight + gap : 0 : hasAnyFloor ? floorRight + gap : 0
  );
  return { layoutX, layoutY, planX, planZ: 0 };
}
function buildFromCatalogPreset(presetId, opts, existingCabinets, settings = DEFAULT_SETTINGS) {
  const preset = findCatalogPreset(presetId);
  if (!preset) return null;
  const cab = preset.build(opts, settings);
  const usedNames = existingCabinets.map((c) => c.name);
  if (usedNames.includes(cab.name)) {
    cab.name = nextCopyName(cab.name, usedNames);
  }
  return cab;
}

// src/lib/nesting.ts
function nestingMaterialGroupKey(part, S) {
  const matId = part.material === "plywood" ? part.matId ?? (S ? defaultPlyId(S) : "def") : part.matId ?? "def";
  return `${part.material}@${matId}`;
}
function rotPoint(x, y, w) {
  return [y, w - x];
}
function placedOutline(pp) {
  const p = pp.part;
  const base = p.shape === "poly" && p.outline.length > 2 ? p.outline : [
    [0, 0],
    [p.w, 0],
    [p.w, p.h],
    [0, p.h]
  ];
  return pp.rotated ? base.map(([x, y]) => rotPoint(x, y, p.w)) : base;
}
function sheetDimsFor(material, S, matId) {
  if (material === "mdf" && S.mdfSheet === "3050x1220") return { w: 3050, h: 1220 };
  if (S.sheetW !== 2440 || S.sheetH !== 1220) {
    return { w: S.sheetW, h: S.sheetH };
  }
  if (material === "plywood" && matId) {
    const pm = plyMaterialById(S, matId);
    if (pm.sheetW && pm.sheetH && Number.isFinite(pm.sheetW) && Number.isFinite(pm.sheetH) && pm.sheetW >= 200 && pm.sheetH >= 200) {
      return { w: pm.sheetW, h: pm.sheetH };
    }
  }
  const configured = material === "plywood" || material === "back" || material === "mdf" ? S.materialSheets?.[material] : void 0;
  if (configured && Number.isFinite(configured.w) && Number.isFinite(configured.h) && configured.w >= 200 && configured.h >= 200) {
    return { w: configured.w, h: configured.h };
  }
  return { w: S.sheetW, h: S.sheetH };
}
var SHEET_3050_TAG = "@3050";
function dimsForGroup(key, S) {
  const segs = key.split("@");
  if (segs[0] === "mdf" && segs[3] === "3050") return { w: 3050, h: 1220 };
  const matId = segs[2] && segs[2] !== "def" ? segs[2] : null;
  return sheetDimsFor(segs[0], S, matId);
}
var NEST_ORIGIN_EDGE_CLEARANCE = 25;
var NEST_OTHER_EDGE_CLEARANCE = 4;
function nestSheetEdgeMargins(margin, partClearance, origin, clampAxis = "X") {
  const otherMargin = Math.max(0, margin, NEST_OTHER_EDGE_CLEARANCE);
  const clampMargin = Math.max(NEST_ORIGIN_EDGE_CLEARANCE, 15 + Math.max(0, partClearance));
  if (clampAxis === "Y") {
    return {
      left: otherMargin,
      right: otherMargin,
      bottom: origin.includes("bottom") ? Math.max(otherMargin, clampMargin) : otherMargin,
      top: origin.includes("top") ? Math.max(otherMargin, clampMargin) : otherMargin
    };
  }
  return {
    left: origin.includes("left") ? Math.max(otherMargin, clampMargin) : otherMargin,
    right: origin.includes("right") ? Math.max(otherMargin, clampMargin) : otherMargin,
    bottom: otherMargin,
    top: otherMargin
  };
}
function transposeOrigin(origin) {
  if (origin === "bottom-left") return "bottom-left";
  if (origin === "bottom-right") return "top-left";
  if (origin === "top-left") return "bottom-right";
  return "top-right";
}
function sheetEdgeMargins(S) {
  const origin = S?.cncSimulation?.origin ?? "bottom-left";
  const margin = Math.max(0, S?.sheetMargin ?? 10);
  return nestSheetEdgeMargins(margin, S?.partClearance ?? 0, origin);
}
function usableSheetSize(width, height, S) {
  const edges = sheetEdgeMargins(S);
  return { width: width - edges.left - edges.right, height: height - edges.bottom - edges.top };
}
function applySheetEdgeOffsets(sheets, S) {
  const edges = sheetEdgeMargins(S);
  sheets.forEach((sheet) => {
    const dx = edges.left - S.sheetMargin;
    const dy = edges.bottom - S.sheetMargin;
    sheet.placed = sheet.placed.map((placed) => ({ ...placed, x: placed.x + dx, y: placed.y + dy }));
    sheet.offcuts = sheet.offcuts.map((offcut) => ({ ...offcut, x: offcut.x + dx, y: offcut.y + dy }));
  });
}
function scoreOf(unplaced, sheets, sheetArea) {
  const utils = sheets.map((s) => s.usedArea / sheetArea).sort((a, b) => b - a);
  const offcuts = sheets.flatMap((sheet) => sheet.offcuts);
  return [
    unplaced,
    sheets.length,
    offcuts.reduce((area, offcut) => Math.max(area, offcut.w * offcut.h), 0),
    -offcuts.length,
    offcuts.reduce((area, offcut) => area + offcut.w * offcut.h, 0),
    utils
  ];
}
function layoutIsValid(sheets, SW, SH) {
  const EPS = 0.01;
  for (const s of sheets) {
    const p = s.placed;
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      if (a.x < -EPS || a.y < -EPS || a.x + a.w > SW + EPS || a.y + a.h > SH + EPS) return false;
      for (let j = i + 1; j < p.length; j++) {
        const b = p[j];
        if (a.x + a.w > b.x + EPS && b.x + b.w > a.x + EPS && a.y + a.h > b.y + EPS && b.y + b.h > a.y + EPS) return false;
      }
    }
  }
  return true;
}
function trimOffcutsToUsableSheet(sheets, width, height, minSide) {
  sheets.forEach((sheet) => {
    sheet.offcuts = sheet.offcuts.flatMap((offcut) => {
      const left = Math.max(0, offcut.x);
      const bottom = Math.max(0, offcut.y);
      const right = Math.min(width, offcut.x + offcut.w);
      const top = Math.min(height, offcut.y + offcut.h);
      const clipped = { x: left, y: bottom, w: right - left, h: top - bottom };
      return clipped.w >= minSide && clipped.h >= minSide ? [clipped] : [];
    });
  });
}
function attachLargestOffcut(sheets, freeFinal, width, height, minSide) {
  if (!freeFinal) return;
  sheets.forEach((sheet, index) => {
    const largest = (freeFinal[index] ?? []).filter((rect) => rect.w >= minSide && rect.h >= minSide).reduce((best, rect) => !best || rect.w * rect.h > best.w * best.h ? rect : best, void 0);
    sheet.offcuts = largest ? [{ ...largest }] : [];
  });
  trimOffcutsToUsableSheet(sheets, width, height, minSide);
}
var better = (a, b) => {
  if (a[0] !== b[0]) return a[0] < b[0];
  if (a[1] !== b[1]) return a[1] < b[1];
  for (const index of [2, 3, 4]) if (a[index] !== b[index]) return a[index] > b[index];
  const ua = a[5], ub = b[5];
  const n = Math.min(ua.length, ub.length);
  for (let i = 0; i < n; i++) if (ua[i] !== ub[i]) return ua[i] > ub[i];
  return ua.length > ub.length;
};
function refineSheetRemnants(sheets, itemsIn, SW, SH, packW, packH, clr, allowRot, minOffcut) {
  const itemsByPart = /* @__PURE__ */ new Map();
  itemsIn.forEach((item) => {
    const items = itemsByPart.get(item.part) ?? [];
    items.push(item);
    itemsByPart.set(item.part, items);
  });
  let improved = false;
  for (const sheet of sheets) {
    if (sheet.placed.length === 0 || sheet.placed.length > 24) continue;
    const sheetItems = sheet.placed.map((placed) => {
      const item = itemsByPart.get(placed.part)?.shift();
      if (!item) throw new Error(`Missing nesting item for ${placed.part.name} while refining sheet remnants`);
      return item;
    });
    let bestArea = sheet.offcuts.reduce((area, offcut) => Math.max(area, offcut.w * offcut.h), 0);
    let bestPlacement = null;
    let bestOffcuts = null;
    for (const heur of REMNANT_HEURISTICS) {
      for (let seed = 1; seed <= randomMaxRectsTrials(sheetItems.length); seed++) {
        const result = maxRectsPack(sheetItems, packW, packH, "area_desc", heur, allowRot, clr, 1, minOffcut, seed, 10);
        if (result.unplaced.length || result.sheets.length !== 1) continue;
        attachLargestOffcut(result.sheets, result.freeFinal, SW, SH, minOffcut);
        const candidate = result.sheets[0];
        if (!candidate || !layoutIsValid(result.sheets, SW, SH)) continue;
        const offcut = candidate.offcuts[0];
        if (!offcut) continue;
        const overlapsPart = candidate.placed.some(
          (placed) => offcut.x < placed.x + placed.w && placed.x < offcut.x + offcut.w && offcut.y < placed.y + placed.h && placed.y < offcut.y + offcut.h
        );
        if (overlapsPart) continue;
        const area = offcut.w * offcut.h;
        if (area > bestArea) {
          bestArea = area;
          bestPlacement = candidate.placed;
          bestOffcuts = candidate.offcuts;
          improved = true;
        }
      }
    }
    if (bestPlacement && bestOffcuts) {
      sheet.placed = bestPlacement;
      sheet.offcuts = bestOffcuts;
    }
  }
  return improved;
}
var SORTS = {
  height_desc: (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h,
  height_width: (a, b) => b.h - a.h || b.w - a.w,
  area_desc: (a, b) => b.w * b.h - a.w * a.h || Math.max(b.w, b.h) - Math.max(a.w, a.h),
  width_desc: (a, b) => b.w - a.w || b.h - a.h,
  max_side: (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h,
  min_side: (a, b) => Math.min(b.w, b.h) - Math.min(a.w, a.h) || Math.max(b.w, b.h) - Math.max(a.w, a.h),
  diff_desc: (a, b) => Math.abs(b.w - b.h) - Math.abs(a.w - a.h) || b.w * b.h - a.w * a.h,
  perimeter: (a, b) => 2 * (b.w + b.h) - 2 * (a.w + a.h) || b.w * b.h - a.w * a.h
};
var SHELF_SORTS = ["height_desc", "height_width", "area_desc", "width_desc", "max_side", "perimeter"];
var MR_SORTS = ["area_desc", "height_desc", "width_desc", "perimeter"];
var CORE_MR_SORTS = ["area_desc", "height_desc", "width_desc", "perimeter", "max_side", "min_side", "diff_desc"];
var FFD_SORTS = ["area_desc", "height_desc", "max_side"];
var MR_HEUR = ["CP", "BL", "BAF", "BSSF", "BLSF", "WSSF"];
var SMART_HEUR = ["CP", "BL", "BSSF", "BAF", "WSSF"];
var REMNANT_HEURISTICS = ["BAF", "BSSF", "BLSF"];
var GUILLOTINE_SPLITS = ["SAS", "SLAS"];
function randomMaxRectsTrials(itemCount) {
  if (itemCount <= 100) return 512;
  if (itemCount <= 250) return 256;
  return 128;
}
function seededShuffle(itemsIn, seed) {
  const items = [...itemsIn];
  let state = seed * 9127 + 27 | 0;
  const random = () => {
    state = Math.imul(state, 1664525) + 1013904223 | 0;
    return (state >>> 0) / 4294967296;
  };
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
function noisyDescendingOrder(itemsIn, sortKey, seed) {
  let state = seed * 9127 + 131 | 0;
  const random = () => {
    state = Math.imul(state, 1664525) + 1013904223 | 0;
    return (state >>> 0) / 4294967296;
  };
  const amp = seed % 2 === 0 ? 0.22 : 0.42;
  const keyOf = (it) => {
    if (sortKey === "max_side" || sortKey === "height_desc") return Math.max(it.w, it.h);
    if (sortKey === "min_side") return Math.min(it.w, it.h);
    if (sortKey === "perimeter") return it.w + it.h;
    if (sortKey === "width_desc") return it.w;
    if (sortKey === "diff_desc") return Math.abs(it.w - it.h);
    return it.w * it.h;
  };
  return itemsIn.map((it) => ({ it, key: keyOf(it) * (1 + (random() - 0.5) * amp) })).sort((a, b) => b.key - a.key).map((entry) => entry.it);
}
function shelfPack(itemsIn, SW, SH, sortKey, allowRot, clr, maxSheets) {
  const items = [...itemsIn].sort(SORTS[sortKey]);
  const sheets = [];
  let sheet = newShell(sheets.length);
  let cursorX = 0;
  let cursorY = 0;
  let shelfH = 0;
  let usedY = 0;
  const unplaced = [];
  const newSheet = () => {
    finalizeShelfSheet(sheet, SW, SH);
    sheets.push(sheet);
    sheet = newShell(sheets.length);
    cursorX = 0;
    cursorY = 0;
    shelfH = 0;
    usedY = 0;
  };
  const flushShelf = () => {
    if (cursorX > 0) {
      cursorY += shelfH + clr;
      usedY = Math.max(usedY, cursorY);
      cursorX = 0;
      shelfH = 0;
    }
  };
  for (const it of items) {
    const canRot = allowRot && it.canRotate;
    const opts = [];
    if (it.w <= SW && it.h <= SH) opts.push({ w: it.w, h: it.h, rot: false });
    if (canRot && it.h <= SW && it.w <= SH && it.w !== it.h) opts.push({ w: it.h, h: it.w, rot: true });
    opts.sort((a, b) => a.h - b.h);
    let placed = false;
    for (let guard = 0; guard < 400 && !placed; guard++) {
      for (const o of opts) {
        if (cursorX + o.w <= SW && (shelfH === 0 || o.h <= shelfH)) {
          sheet.placed.push({ part: it.part, x: cursorX, y: cursorY, w: o.w, h: o.h, rotated: o.rot });
          sheet.usedArea += it.w * it.h;
          cursorX += o.w + clr;
          shelfH = Math.max(shelfH, o.h);
          placed = true;
          break;
        }
      }
      if (placed) break;
      flushShelf();
      if (usedY > SH || cursorX === 0 && shelfH === 0 && sheet.placed.length > 0) {
        if (sheets.length + 1 >= maxSheets) {
          unplaced.push(it);
          placed = true;
          break;
        }
        newSheet();
      }
    }
    if (!placed) unplaced.push(it);
  }
  for (let i = unplaced.length - 1; i >= 0; i--) {
    const it = unplaced[i];
    const canRot2 = allowRot && it.canRotate;
    const opts = [{ w: it.w, h: it.h, rot: false }];
    if (canRot2 && it.w !== it.h) opts.push({ w: it.h, h: it.w, rot: true });
    outer: for (const s of sheets) {
      const bands = /* @__PURE__ */ new Map();
      s.placed.forEach((p) => {
        const b = bands.get(p.y) ?? { h: 0, right: 0 };
        b.h = Math.max(b.h, p.h);
        b.right = Math.max(b.right, p.x + p.w);
        bands.set(p.y, b);
      });
      for (const [by, b] of bands) {
        for (const o of opts) {
          if (o.h <= b.h && b.right + clr + o.w <= SW) {
            s.placed.push({ part: it.part, x: b.right + clr, y: by, w: o.w, h: o.h, rotated: o.rot });
            s.usedArea += it.w * it.h;
            b.right += clr + o.w;
            unplaced.splice(i, 1);
            break outer;
          }
        }
      }
    }
  }
  finalizeShelfSheet(sheet, SW, SH);
  sheets.push(sheet);
  return { sheets, unplaced };
}
function splitFreeRects(freeRects, w, h, at, minSide = 30) {
  const rx = at.x;
  const ry = at.y;
  const next = [];
  for (const fr of freeRects) {
    if (fr.x >= rx + w || fr.x + fr.w <= rx || fr.y >= ry + h || fr.y + fr.h <= ry) {
      next.push(fr);
      continue;
    }
    if (fr.x + fr.w > rx + w) next.push({ x: rx + w, y: fr.y, w: fr.x + fr.w - (rx + w), h: fr.h });
    if (fr.y + fr.h > ry + h) next.push({ x: fr.x, y: ry + h, w: fr.w, h: fr.y + fr.h - (ry + h) });
    if (fr.x < rx) next.push({ x: fr.x, y: fr.y, w: rx - fr.x, h: fr.h });
    if (fr.y < ry) next.push({ x: fr.x, y: fr.y, w: fr.w, h: ry - fr.y });
  }
  const pruned = [];
  for (let i = 0; i < next.length; i++) {
    const a = next[i];
    if (a.w < minSide || a.h < minSide) continue;
    let contained = false;
    for (let j = 0; j < next.length; j++) {
      if (i === j) continue;
      const b = next[j];
      if (a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h) {
        contained = true;
        break;
      }
    }
    if (!contained) pruned.push(a);
  }
  freeRects.length = 0;
  freeRects.push(...pruned);
}
function maxRectsPack(itemsIn, SW, SH, sortKey, heur, allowRot, clr, maxSheets, minOff, shuffleSeed = 0, minFreeSide = 30, optsArg) {
  const items = shuffleSeed ? seededShuffle(itemsIn, shuffleSeed) : optsArg?.noisySeed ? noisyDescendingOrder(itemsIn, sortKey, optsArg.noisySeed) : [...itemsIn].sort(SORTS[sortKey]);
  const unplaced = [];
  const open = [{ sheet: newShell(0), free: [{ x: 0, y: 0, w: SW, h: SH }] }];
  const sheetFirst = optsArg?.sheetFirst === true;
  const rotFirst = optsArg?.rotFirst === true;
  for (const it of items) {
    const pw = it.w + clr;
    const ph = it.h + clr;
    const canRot = allowRot && it.canRotate;
    const opts = canRot && it.w !== it.h ? rotFirst ? [true, false] : [false, true] : [false];
    let best = null;
    for (let si = 0; si < open.length; si++) {
      const sheetPlaced = heur === "CP" ? open[si].sheet.placed : null;
      for (const fr of open[si].free) {
        for (const rot of opts) {
          const w = rot ? ph : pw;
          const h = rot ? pw : ph;
          if (w > fr.w + 1e-6 || h > fr.h + 1e-6) continue;
          let score;
          if (heur === "CP") {
            let contact = 0;
            if (fr.x <= 0.5) contact += h;
            if (fr.x + w >= SW - 0.5) contact += h;
            if (fr.y <= 0.5) contact += w;
            if (fr.y + h >= SH - 0.5) contact += w;
            if (sheetPlaced) {
              for (let pi = 0; pi < sheetPlaced.length; pi++) {
                const p = sheetPlaced[pi];
                const px2 = p.x + p.w + clr;
                const py2 = p.y + p.h + clr;
                if (Math.abs(fr.x - px2) < 0.5 || Math.abs(fr.x + w - p.x) < 0.5) {
                  const ov = Math.min(fr.y + h, py2) - Math.max(fr.y, p.y);
                  if (ov > 0) contact += ov;
                }
                if (Math.abs(fr.y - py2) < 0.5 || Math.abs(fr.y + h - p.y) < 0.5) {
                  const ov = Math.min(fr.x + w, px2) - Math.max(fr.x, p.x);
                  if (ov > 0) contact += ov;
                }
              }
            }
            score = -contact * 1e3 + Math.min(fr.w - w, fr.h - h) * 0.01 + fr.y * 1e-3 + fr.x * 1e-4;
          } else if (heur === "BL") {
            score = (fr.y + h) * 1e4 + fr.x;
          } else if (heur === "BAF") {
            score = fr.w * fr.h - w * h;
          } else if (heur === "BSSF") {
            score = Math.min(fr.w - w, fr.h - h);
          } else if (heur === "WSSF") {
            score = Math.min(fr.w - w, fr.h - h) * 1e3 + Math.max(fr.w - w, fr.h - h);
          } else {
            score = Math.max(fr.w - w, fr.h - h);
          }
          if (!sheetFirst) score += si * 1e-4;
          if (!best || score < best.score) best = { si, rect: fr, w, h, rot, score };
        }
      }
      if (sheetFirst && best) break;
    }
    if (!best) {
      if (open.length >= maxSheets) {
        unplaced.push(it);
        continue;
      }
      const fits = pw <= SW && ph <= SH;
      const fitsRot = canRot && ph <= SW && pw <= SH;
      if (!fits && !fitsRot) {
        unplaced.push(it);
        continue;
      }
      const rot = opts.find((r3) => r3 ? fitsRot : fits) ?? (!fits && fitsRot);
      const shell = { sheet: newShell(open.length), free: [{ x: 0, y: 0, w: SW, h: SH }] };
      open.push(shell);
      const w = rot ? ph : pw;
      const h = rot ? pw : ph;
      place(it, w, h, rot, shell.free[0], shell.sheet);
      splitFree(shell.free, w, h, shell.free[0]);
      continue;
    }
    const tgt = open[best.si];
    place(it, best.w, best.h, best.rot, best.rect, tgt.sheet);
    splitFree(tgt.free, best.w, best.h, best.rect);
  }
  const sheets = open.map((o) => o.sheet);
  const freeFinal = open.map((o) => o.free.filter((f) => f.w >= minOff && f.h >= minOff));
  return { sheets, unplaced, freeFinal };
  function place(it, w, h, rot, fr, s) {
    s.placed.push({ part: it.part, x: fr.x, y: fr.y, w: w - clr, h: h - clr, rotated: rot });
    s.usedArea += it.w * it.h;
  }
  function splitFree(freeRects, w, h, at) {
    splitFreeRects(freeRects, w, h, at, minFreeSide);
  }
}
function consolidateSparseSheets(best, itemsIn, SW, SH, packW, packH, clr, allowRot, minOff) {
  if (best.unplaced > 0 || best.sheets.length < 3) return false;
  const sheetArea = SW * SH;
  const itemPool = /* @__PURE__ */ new Map();
  itemsIn.forEach((item) => {
    const arr = itemPool.get(item.part) ?? [];
    arr.push(item);
    itemPool.set(item.part, arr);
  });
  const takeItemsFor = (sheets) => {
    const taken = /* @__PURE__ */ new Map();
    const out = [];
    for (const sheet of sheets) {
      for (const pp of sheet.placed) {
        const idx = taken.get(pp.part) ?? 0;
        const arr = itemPool.get(pp.part);
        const it = arr?.[idx];
        if (it) out.push(it);
        taken.set(pp.part, idx + 1);
      }
    }
    return out;
  };
  let reduced = false;
  let improvedRound = true;
  while (improvedRound && best.sheets.length >= 3) {
    improvedRound = false;
    const order = best.sheets.map((s, idx) => ({ idx, area: s.usedArea })).sort((a, b) => a.area - b.area).map((e) => e.idx);
    for (let k = 2; k <= Math.min(4, best.sheets.length); k++) {
      const targetIndices = order.slice(0, k);
      const subsetSheets = targetIndices.map((idx) => best.sheets[idx]);
      const subsetArea = subsetSheets.reduce((a, s) => a + s.usedArea, 0);
      if (subsetArea > (k - 1) * sheetArea * 0.995) continue;
      const subsetItems = takeItemsFor(subsetSheets);
      if (subsetItems.length === 0) continue;
      let replacement = null;
      const tryCandidate = (res) => {
        if (res.unplaced.length > 0 || res.sheets.length >= k) return false;
        attachLargestOffcut(res.sheets, res.freeFinal, SW, SH, minOff);
        trimOffcutsToUsableSheet(res.sheets, SW, SH, minOff);
        if (!layoutIsValid(res.sheets, SW, SH)) return false;
        replacement = res.sheets;
        return true;
      };
      const rotFlag = allowRot;
      outerLns: for (const minFree of [20, 10]) {
        for (const sort of CORE_MR_SORTS) {
          for (const heur of SMART_HEUR) {
            for (const rf of rotFlag ? [false, true] : [false]) {
              if (tryCandidate(maxRectsPack(subsetItems, packW, packH, sort, heur, rotFlag, clr, k - 1, minOff, 0, minFree, { sheetFirst: true, rotFirst: rf }))) {
                break outerLns;
              }
            }
          }
        }
        for (let seed = 1; seed <= 24; seed++) {
          if (tryCandidate(maxRectsPack(subsetItems, packW, packH, seed % 2 ? "area_desc" : "max_side", seed % 3 === 0 ? "BSSF" : "CP", rotFlag, clr, k - 1, minOff, 0, minFree, { sheetFirst: true, rotFirst: seed % 2 === 1, noisySeed: seed }))) {
            break outerLns;
          }
        }
      }
      if (replacement) {
        const dropSet = new Set(targetIndices);
        best.sheets = [...best.sheets.filter((_, idx) => !dropSet.has(idx)), ...replacement];
        best.score = scoreOf(best.unplaced, best.sheets, sheetArea);
        if (!best.strategy.includes("+lns")) best.strategy = `${best.strategy}+lns`;
        improvedRound = true;
        reduced = true;
        break;
      }
    }
  }
  return reduced;
}
function maxRectsFFD(itemsIn, SW, SH, sortKey, allowRot, clr, maxSheets) {
  const items = [...itemsIn].sort(SORTS[sortKey]);
  const unplaced = [];
  const open = [{ sheet: newShell(0), free: [{ x: 0, y: 0, w: SW, h: SH }] }];
  for (const it of items) {
    const pw = it.w + clr;
    const ph = it.h + clr;
    const canRot = allowRot && it.canRotate && it.w !== it.h;
    let best = null;
    let bestSS = Infinity;
    let bestLS = Infinity;
    for (let si = 0; si < open.length && !best; si++) {
      const free = open[si].free;
      for (const fr of free) {
        const opts = [{ w: pw, h: ph, rot: false }];
        if (canRot) opts.push({ w: ph, h: pw, rot: true });
        for (const o of opts) {
          if (o.w > fr.w + 1e-6 || o.h > fr.h + 1e-6) continue;
          const ss = Math.min(fr.w - o.w, fr.h - o.h);
          const ls = Math.max(fr.w - o.w, fr.h - o.h);
          if (ss < bestSS || ss === bestSS && (ls < bestLS || ls === bestLS && (fr.x < (best?.rect.x ?? 0) || fr.x === (best?.rect.x ?? 0) && fr.y < (best?.rect.y ?? 0)))) {
            best = { si, rect: fr, w: o.w, h: o.h, rot: o.rot };
            bestSS = ss;
            bestLS = ls;
          }
        }
      }
    }
    if (!best) {
      const fits = pw <= SW && ph <= SH;
      const fitsRot = canRot && ph <= SW && pw <= SH;
      if (!fits && !fitsRot || open.length >= maxSheets) {
        unplaced.push(it);
        continue;
      }
      open.push({ sheet: newShell(open.length), free: [{ x: 0, y: 0, w: SW, h: SH }] });
      const rot = !fits;
      const w = rot ? ph : pw;
      const h = rot ? pw : ph;
      open[open.length - 1].sheet.placed.push({ part: it.part, x: 0, y: 0, w: w - clr, h: h - clr, rotated: rot });
      open[open.length - 1].sheet.usedArea += it.w * it.h;
      splitFreeRects(open[open.length - 1].free, w, h, { x: 0, y: 0, w: SW, h: SH }, 30);
      continue;
    }
    const tgt = open[best.si];
    tgt.sheet.placed.push({ part: it.part, x: best.rect.x, y: best.rect.y, w: best.w - clr, h: best.h - clr, rotated: best.rot });
    tgt.sheet.usedArea += it.w * it.h;
    splitFreeRects(tgt.free, best.w, best.h, best.rect, 30);
  }
  return {
    sheets: open.map((o) => o.sheet),
    unplaced,
    freeFinal: open.map((o) => o.free)
  };
}
function guillotinePack(itemsIn, SW, SH, sortKey, split, allowRot, clr, maxSheets, minOff) {
  const items = [...itemsIn].sort(SORTS[sortKey]);
  const unplaced = [];
  const open = [{ sheet: newShell(0), free: [{ x: 0, y: 0, w: SW, h: SH }] }];
  const mergeFree = (free) => {
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        const a = free[i];
        const b = free[j];
        if (Math.abs(a.y - b.y) < 0.01 && Math.abs(a.h - b.h) < 0.01) {
          if (Math.abs(a.x + a.w - b.x) < 0.01) {
            a.w += b.w;
            free.splice(j, 1);
            i = -1;
            break;
          }
          if (Math.abs(b.x + b.w - a.x) < 0.01) {
            a.x = b.x;
            a.w += b.w;
            free.splice(j, 1);
            i = -1;
            break;
          }
        }
        if (Math.abs(a.x - b.x) < 0.01 && Math.abs(a.w - b.w) < 0.01) {
          if (Math.abs(a.y + a.h - b.y) < 0.01) {
            a.h += b.h;
            free.splice(j, 1);
            i = -1;
            break;
          }
          if (Math.abs(b.y + b.h - a.y) < 0.01) {
            a.y = b.y;
            a.h += b.h;
            free.splice(j, 1);
            i = -1;
            break;
          }
        }
      }
    }
  };
  for (const it of items) {
    const pw = it.w + clr;
    const ph = it.h + clr;
    const canRot = allowRot && it.canRotate && it.w !== it.h;
    let best = null;
    for (let si = 0; si < open.length; si++) {
      const free = open[si].free;
      for (let fi = 0; fi < free.length; fi++) {
        const fr2 = free[fi];
        const opts = [[pw, ph, false]];
        if (canRot) opts.push([ph, pw, true]);
        for (const [w, h, rot] of opts) {
          if (w > fr2.w + 1e-6 || h > fr2.h + 1e-6) continue;
          const score = Math.min(fr2.w - w, fr2.h - h) * 1e3 + (fr2.w * fr2.h - w * h) * 1e-3 + si;
          if (!best || score < best.score) best = { si, fi, w, h, rot, score };
        }
      }
    }
    if (!best) {
      const fits = pw <= SW && ph <= SH;
      const fitsRot = canRot && ph <= SW && pw <= SH;
      if (!fits && !fitsRot || open.length >= maxSheets) {
        unplaced.push(it);
        continue;
      }
      open.push({ sheet: newShell(open.length), free: [{ x: 0, y: 0, w: SW, h: SH }] });
      best = { si: open.length - 1, fi: 0, w: fits ? pw : ph, h: fits ? ph : pw, rot: !fits, score: 0 };
    }
    const tgt = open[best.si];
    const fr = tgt.free[best.fi];
    tgt.sheet.placed.push({ part: it.part, x: fr.x, y: fr.y, w: best.w - clr, h: best.h - clr, rotated: best.rot });
    tgt.sheet.usedArea += it.w * it.h;
    const restW = fr.w - best.w;
    const restH = fr.h - best.h;
    const horizontal = split === "SAS" ? restW <= restH : restW > restH;
    const next = [];
    if (horizontal) {
      if (restW > 0) next.push({ x: fr.x + best.w, y: fr.y, w: restW, h: best.h });
      if (restH > 0) next.push({ x: fr.x, y: fr.y + best.h, w: fr.w, h: restH });
    } else {
      if (restW > 0) next.push({ x: fr.x + best.w, y: fr.y, w: restW, h: fr.h });
      if (restH > 0) next.push({ x: fr.x, y: fr.y + best.h, w: best.w, h: restH });
    }
    tgt.free.splice(best.fi, 1, ...next);
    for (let i = tgt.free.length - 1; i >= 0; i--) {
      if (tgt.free[i].w < 20 || tgt.free[i].h < 20) tgt.free.splice(i, 1);
    }
    mergeFree(tgt.free);
  }
  return {
    sheets: open.map((o) => o.sheet),
    unplaced,
    freeFinal: open.map((o) => o.free.filter((f) => f.w >= minOff && f.h >= minOff))
  };
}
function newShell(index) {
  return { index, key: "", material: "plywood", matId: null, thickness: 0, sheetW: 0, sheetH: 0, placed: [], offcuts: [], util: 0, usedArea: 0, strategy: "" };
}
function finalizeShelfSheet(sheet, SW, SH) {
  sheet.util = sheet.usedArea / (SW * SH);
}
var toUnplaced = (items = [], S) => items.map((it) => {
  const maxSide = Math.max(it.w, it.h);
  const usable = usableSheetSize(S.sheetW, S.sheetH, S);
  const sheetMax = Math.max(usable.width, usable.height);
  const reason = maxSide > sheetMax ? `too large for the sheet (${Math.round(maxSide)}mm > ${Math.round(sheetMax)}mm)` : it.part.grain ? "no space left with grain locked (rotation not allowed)" : "sheet limit reached \u2014 increase max sheets";
  return {
    name: it.part.name,
    cabName: it.part.cabName,
    w: it.part.w,
    h: it.part.h,
    material: it.part.material,
    thickness: it.part.thickness,
    reason
  };
});
function noValidNestGroup(items, key, S) {
  const [mat, thk, mid] = key.split("@");
  return {
    key,
    material: mat,
    matId: mid && mid !== "def" ? mid : null,
    thickness: parseFloat(thk),
    sheets: [],
    partCount: items.length,
    totalArea: items.reduce((area, item) => area + item.w * item.h, 0),
    avgUtil: 0,
    unplaced: items.length,
    unplacedParts: toUnplaced(items, S),
    strategy: "no-valid-layout"
  };
}
function nestGroupSync(items, key, S) {
  const { width: SW, height: SH } = usableSheetSize(S.sheetW, S.sheetH, S);
  const clr = S.partClearance || S.bitDiameter * 1.05;
  const packW = SW + clr;
  const packH = SH + clr;
  const allowRot = !S.grainLock;
  const sheetArea = SW * SH;
  const candidates = [];
  const push = (res, strategy) => {
    attachLargestOffcut(res.sheets, res.freeFinal, SW, SH, S.minOffcut);
    trimOffcutsToUsableSheet(res.sheets, SW, SH, S.minOffcut);
    if (!layoutIsValid(res.sheets, SW, SH)) return;
    const sc = scoreOf(res.unplaced.length, res.sheets, sheetArea);
    candidates.push({ sheets: res.sheets, unplaced: res.unplaced.length, unplacedItems: res.unplaced, score: sc, strategy });
  };
  const rotOpts = allowRot ? [true, false] : [false];
  const smartRotOpts = allowRot ? [false, true] : [false];
  for (const rf of smartRotOpts) {
    for (const sort of CORE_MR_SORTS) {
      for (const heur of SMART_HEUR) {
        const res = maxRectsPack(items, packW, packH, sort, heur, allowRot, clr, S.maxSheets, S.minOffcut, 0, 20, {
          sheetFirst: true,
          rotFirst: rf
        });
        push(
          { sheets: res.sheets, unplaced: res.unplaced, freeFinal: res.freeFinal },
          `maxrects/${sort}/${heur}+sf${rf ? "+rf" : ""}`
        );
      }
    }
  }
  for (const rot of rotOpts) {
    for (const sort of SHELF_SORTS) {
      const res = shelfPack(items, packW, packH, sort, rot, clr, S.maxSheets);
      push(res, `shelf/${sort}${rot ? "+rot" : ""}`);
    }
  }
  for (const rot of rotOpts) {
    for (const sort of MR_SORTS) {
      for (const heur of MR_HEUR) {
        const res = maxRectsPack(items, packW, packH, sort, heur, rot, clr, S.maxSheets, S.minOffcut);
        push({ sheets: res.sheets, unplaced: res.unplaced, freeFinal: res.freeFinal }, `maxrects/${sort}/${heur}${rot ? "+rot" : ""}`);
      }
    }
  }
  for (const rot of rotOpts) {
    for (const sort of MR_SORTS) {
      for (const sp of GUILLOTINE_SPLITS) {
        const res = guillotinePack(items, packW, packH, sort, sp, rot, clr, S.maxSheets, S.minOffcut);
        push({ sheets: res.sheets, unplaced: res.unplaced, freeFinal: res.freeFinal }, `guillotine/${sort}/${sp}${rot ? "+rot" : ""}`);
      }
    }
  }
  for (const rot of rotOpts) {
    for (const sort of FFD_SORTS) {
      const res = maxRectsFFD(items, packW, packH, sort, rot, clr, S.maxSheets);
      push({ sheets: res.sheets, unplaced: res.unplaced, freeFinal: res.freeFinal }, `ffd/${sort}${rot ? "+rot" : ""}`);
    }
  }
  const minimumSheetsByArea = Math.ceil(items.reduce((area, item) => area + item.w * item.h, 0) / sheetArea);
  if (!candidates.some((candidate) => candidate.unplaced === 0 && candidate.sheets.length === minimumSheetsByArea)) {
    const noisyTrials = items.length <= 80 ? 48 : 24;
    for (let seed = 1; seed <= noisyTrials; seed++) {
      const before = candidates.length;
      const sort = CORE_MR_SORTS[seed % CORE_MR_SORTS.length];
      const heur = seed % 3 === 0 ? "BSSF" : "CP";
      const res = maxRectsPack(items, packW, packH, sort, heur, allowRot, clr, S.maxSheets, S.minOffcut, 0, 20, {
        sheetFirst: true,
        rotFirst: seed % 2 === 1,
        noisySeed: seed
      });
      push({ sheets: res.sheets, unplaced: res.unplaced, freeFinal: res.freeFinal }, `maxrects/noisy-${heur}/${seed}`);
      const candidate = candidates.length > before ? candidates[candidates.length - 1] : null;
      if (candidate?.unplaced === 0 && candidate.sheets.length === minimumSheetsByArea) break;
    }
  }
  if (!candidates.some((candidate) => candidate.unplaced === 0 && candidate.sheets.length === minimumSheetsByArea)) {
    const randLimit = items.length <= 100 ? randomMaxRectsTrials(items.length) : 32;
    for (let seed = 1; seed <= randLimit; seed++) {
      const before = candidates.length;
      const res = maxRectsPack(items, packW, packH, "area_desc", "WSSF", allowRot, clr, S.maxSheets, S.minOffcut, seed, 10);
      push({ sheets: res.sheets, unplaced: res.unplaced, freeFinal: res.freeFinal }, `maxrects/multistart-wssf/${seed}`);
      const candidate = candidates.length > before ? candidates[candidates.length - 1] : null;
      if (candidate?.unplaced === 0 && candidate.sheets.length === minimumSheetsByArea) break;
    }
  }
  if (!candidates.length) return noValidNestGroup(items, key, S);
  let best = candidates[0];
  candidates.forEach((c) => {
    if (better(c.score, best.score)) best = c;
  });
  consolidateSparseSheets(best, items, SW, SH, packW, packH, clr, allowRot, S.minOffcut);
  if (refineSheetRemnants(best.sheets, items, SW, SH, packW, packH, clr, allowRot, S.minOffcut)) {
    best.score = scoreOf(best.unplaced, best.sheets, sheetArea);
    best.strategy = `${best.strategy}+remnant`;
  }
  const [mat, thk, mid] = key.split("@");
  best.sheets.forEach((s, idx) => {
    s.key = key;
    s.material = mat;
    s.matId = mid && mid !== "def" ? mid : null;
    s.thickness = parseFloat(thk);
    s.index = idx;
    s.strategy = best.strategy;
    s.util = s.usedArea / sheetArea;
  });
  applySheetEdgeOffsets(best.sheets, S);
  const totalArea = items.reduce((a, i) => a + i.w * i.h, 0);
  return {
    key,
    material: mat,
    matId: mid && mid !== "def" ? mid : null,
    thickness: parseFloat(thk),
    sheets: best.sheets,
    partCount: items.length,
    totalArea,
    avgUtil: best.sheets.length ? best.sheets.reduce((a, s) => a + s.util, 0) / best.sheets.length : 0,
    unplaced: best.unplaced,
    unplacedParts: toUnplaced(best.unplacedItems, S),
    strategy: best.strategy
  };
}
function groupParts(parts, S) {
  const groups = /* @__PURE__ */ new Map();
  const pool = parts.filter((p) => p.skipNest !== true);
  const mdfBaseDims = S ? sheetDimsFor("mdf", S) : { w: 2440, h: 1220 };
  const dims24 = usableSheetSize(mdfBaseDims.w, mdfBaseDims.h, S);
  const dims30 = usableSheetSize(3050, 1220, S);
  const uw24 = dims24.width, uh = dims24.height, uw30 = dims30.width, uh30 = dims30.height;
  const fits = (w, h, UW, UH, locked) => w <= UW + 1e-6 && h <= UH + 1e-6 || !locked && h <= UW + 1e-6 && w <= UH + 1e-6;
  pool.forEach((p) => {
    const [, materialId] = nestingMaterialGroupKey(p, S).split("@");
    let key = `${p.material}@${p.thickness}@${materialId}`;
    if (S && p.material === "mdf" && S.mdfSheet === "auto") {
      const locked = !!p.grain;
      if (!fits(p.w, p.h, uw24, uh, locked) && fits(p.w, p.h, uw30, uh30, locked)) key += SHEET_3050_TAG;
    }
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  });
  return groups;
}
function expand(parts, S) {
  const items = [];
  parts.forEach((p) => {
    const solidPlywood = p.material === "plywood" && plyMaterialById(S, p.matId ?? null).solid === true;
    for (let i = 0; i < p.qty; i++) {
      items.push({
        part: p,
        w: p.w,
        h: p.h,
        canRotate: !p.grain && (solidPlywood || !p.noRotate)
      });
    }
  });
  return items;
}
function untransposeGroup(g) {
  g.sheets.forEach((s) => {
    s.placed = s.placed.map((p) => ({ ...p, x: p.y, y: p.x, w: p.h, h: p.w }));
    s.offcuts = s.offcuts.map((o) => ({ ...o, x: o.y, y: o.x, w: o.h, h: o.w }));
  });
}
function fitsInDirection(items, dims, S, direction) {
  const transposed = direction === "Y";
  const frameSettings = transposed ? {
    ...S,
    sheetW: dims.h,
    sheetH: dims.w,
    cncSimulation: { ...S.cncSimulation, origin: transposeOrigin(S.cncSimulation.origin) }
  } : { ...S, sheetW: dims.w, sheetH: dims.h };
  const { width, height } = usableSheetSize(frameSettings.sheetW, frameSettings.sheetH, frameSettings);
  return items.reduce((count, item) => {
    const w = transposed ? item.h : item.w;
    const h = transposed ? item.w : item.h;
    const canRotate = !S.grainLock && item.canRotate && w !== h;
    const fits = w <= width && h <= height;
    const fitsRotated = canRotate && h <= width && w <= height;
    return count + (fits || fitsRotated ? 1 : 0);
  }, 0);
}
function chooseNestDirection(items, dims, S) {
  const alternate = S.nestDirection === "X" ? "Y" : "X";
  const preferredFits = fitsInDirection(items, dims, S, S.nestDirection);
  const alternateFits = fitsInDirection(items, dims, S, alternate);
  return alternateFits > preferredFits ? alternate : S.nestDirection;
}
function prepackSavedOffcuts(itemsIn, key, S, direction) {
  if (!S.useSavedOffcuts || !S.offcutLibrary?.length || !itemsIn.length) {
    return { offcutSheets: [], remaining: itemsIn };
  }
  const [matStr, thkStr, midStr] = key.split("@");
  const material = matStr;
  const thickness = parseFloat(thkStr);
  const groupMatId = midStr && midStr !== "def" ? midStr : defaultPlyId(S);
  const matching = S.offcutLibrary.filter((o) => {
    if (o.material !== material || Math.abs(o.thickness - thickness) > 0.05) return false;
    if (material === "plywood" || material === "back") {
      const offcutMatId = o.matId ?? defaultPlyId(S);
      return offcutMatId === groupMatId;
    }
    return true;
  }).sort((a, b) => b.w * b.h - a.w * a.h);
  if (!matching.length) return { offcutSheets: [], remaining: itemsIn };
  const clr = S.partClearance || S.bitDiameter * 1.05;
  const allowRot = !S.grainLock;
  let remaining = [...itemsIn];
  const offcutSheets = [];
  for (const offcut of matching) {
    if (!remaining.length) break;
    const transposed = direction === "Y";
    const rawW = transposed ? offcut.h : offcut.w;
    const rawH = transposed ? offcut.w : offcut.h;
    const frameS = {
      ...S,
      sheetW: rawW,
      sheetH: rawH,
      cncSimulation: transposed ? { ...S.cncSimulation, origin: transposeOrigin(S.cncSimulation.origin) } : S.cncSimulation
    };
    const { width: oSW, height: oSH } = usableSheetSize(rawW, rawH, frameS);
    if (oSW <= 20 || oSH <= 20) continue;
    const res = maxRectsPack(remaining, oSW + clr, oSH + clr, "area_desc", "CP", allowRot, clr, 1, S.minOffcut, 0, 20, {
      sheetFirst: true,
      rotFirst: true
    });
    if (!res.sheets.length || !res.sheets[0].placed.length) continue;
    attachLargestOffcut(res.sheets, res.freeFinal, oSW, oSH, S.minOffcut);
    trimOffcutsToUsableSheet(res.sheets, oSW, oSH, S.minOffcut);
    if (!layoutIsValid(res.sheets, oSW, oSH)) continue;
    const sheet = res.sheets[0];
    sheet.key = key;
    sheet.material = material;
    sheet.matId = midStr && midStr !== "def" ? midStr : null;
    sheet.thickness = thickness;
    sheet.sheetW = offcut.w;
    sheet.sheetH = offcut.h;
    sheet.isOffcut = true;
    sheet.offcutId = offcut.id;
    sheet.strategy = "offcut-reuse";
    sheet.util = sheet.usedArea / (oSW * oSH);
    applySheetEdgeOffsets([sheet], frameS);
    if (transposed) {
      sheet.placed = sheet.placed.map((p) => ({ ...p, x: p.y, y: p.x, w: p.h, h: p.w }));
      sheet.offcuts = sheet.offcuts.map((o) => ({ ...o, x: o.y, y: o.x, w: o.h, h: o.w }));
    }
    offcutSheets.push(sheet);
    remaining = res.unplaced;
  }
  return { offcutSheets, remaining };
}
function finalizeGroupWithOffcuts(g, offcutSheets, allItems) {
  if (!offcutSheets.length) return g;
  const sheets = [...offcutSheets, ...g.sheets].map((s, idx) => ({ ...s, index: idx }));
  const totalArea = allItems.reduce((a, i) => a + i.w * i.h, 0);
  const avgUtil = sheets.length ? sheets.reduce((a, s) => a + s.util, 0) / sheets.length : 0;
  return {
    ...g,
    sheets,
    partCount: allItems.length,
    totalArea,
    avgUtil,
    strategy: g.sheets.length ? `${offcutSheets.length} offcut + ${g.strategy}` : `${offcutSheets.length} offcut`
  };
}
function nestParts(parts, S) {
  const out = [];
  groupParts(parts, S).forEach((plist, key) => {
    const dims = dimsForGroup(key, S);
    const rawItems = expand(plist, S);
    const direction = chooseNestDirection(rawItems, dims, S);
    const itemsInFrame = direction === "Y" ? rawItems.map((i) => ({ ...i, w: i.h, h: i.w })) : rawItems;
    const { offcutSheets, remaining } = prepackSavedOffcuts(itemsInFrame, key, S, direction);
    const S2 = { ...S, sheetW: dims.w, sheetH: dims.h };
    if (direction === "Y") {
      S2.sheetW = dims.h;
      S2.sheetH = dims.w;
      S2.cncSimulation = { ...S.cncSimulation, origin: transposeOrigin(S.cncSimulation.origin) };
    }
    let g;
    if (remaining.length === 0 && offcutSheets.length > 0) {
      const [mat, thk, mid] = key.split("@");
      g = {
        key,
        material: mat,
        matId: mid && mid !== "def" ? mid : null,
        thickness: parseFloat(thk),
        sheets: [],
        partCount: 0,
        totalArea: 0,
        avgUtil: 0,
        unplaced: 0,
        unplacedParts: [],
        strategy: "offcut-reuse"
      };
    } else {
      g = nestGroupSync(remaining, key, S2);
      g.sheets.forEach((s) => {
        s.sheetW = dims.w;
        s.sheetH = dims.h;
      });
      if (direction === "Y") untransposeGroup(g);
    }
    g.clampAxis = direction;
    g = finalizeGroupWithOffcuts(g, offcutSheets, rawItems);
    out.push(g);
  });
  out.sort((a, b) => a.key.localeCompare(b.key));
  return out;
}

// src/lib/layout2d.ts
var okLayout = (l) => !!l && Number.isFinite(l.x) && Number.isFinite(l.y);
function layoutCabs(cabs) {
  const anyLayout = cabs.some((c) => okLayout(c.layout));
  if (!anyLayout) {
    let x = 0;
    return cabs.map((cab) => {
      const p = { cab, x, y: 0 };
      x += cab.width + 4;
      return p;
    });
  }
  const out = [];
  cabs.filter((c) => okLayout(c.layout)).forEach((c) => out.push({ cab: c, x: c.layout.x, y: c.layout.y }));
  const minX = out.length ? Math.min(...out.map((p) => p.x)) : 0;
  let cursor = out.length ? Math.max(...out.map((p) => p.x + p.cab.width)) + 4 : 0;
  cabs.filter((c) => !okLayout(c.layout)).forEach((cab) => {
    out.push({ cab, x: Math.max(cursor, minX), y: 0 });
    cursor += cab.width + 4;
  });
  return out;
}
function panelPositions(cabs, panels) {
  const pos = layoutCabs(cabs);
  const right = pos.length ? Math.max(...pos.map((p) => p.x + p.cab.width)) : 0;
  let cursor = right + 40;
  return panels.map((pn) => {
    if (okLayout(pn.layout)) return { pn, x: pn.layout.x, y: pn.layout.y };
    const out = { pn, x: cursor, y: 0 };
    cursor += Math.max(60, Number.isFinite(pn.w) ? pn.w : 60) + 30;
    return out;
  });
}

// src/lib/bomCosting.ts
function bomCostKey(category, item, unit) {
  const normalize = (value) => value.normalize("NFKC").replace(/[×]/g, "x").replace(/[—–]/g, "-").replace(/[·]/g, "-").replace(/\s+/g, " ").trim().toLowerCase();
  return JSON.stringify([normalize(category), normalize(item), normalize(unit)]);
}
function normalizeBomCurrency(value) {
  return typeof value === "string" && /^[a-z]{3}$/i.test(value.trim()) ? value.trim().toUpperCase() : "USD";
}
function formatBomMoney(amount, currency) {
  const code = normalizeBomCurrency(currency);
  const formatted = new Intl.NumberFormat(void 0, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount);
  return `${code} ${formatted}`;
}

// src/lib/export.ts
var allParts2 = (c, S, ov = {}, panels = [], rot = {}, skip = {}, size = {}, cutList = {}) => allPartsMerged(c, S, ov, panels, rot, skip, size, cutList);
var matLabel = (S, p) => partMatName(S, p);
function elevationItems(cabs, panels) {
  const pos = layoutCabs(cabs);
  const ppos = panelPositions(cabs, panels);
  return [
    ...pos.map((p) => ({
      x: p.x,
      w: p.cab.width,
      h: p.cab.height,
      lift: p.y,
      label: p.cab.name + (p.cab.qty > 1 ? ` x${p.cab.qty}` : ""),
      sub: `${p.cab.width}x${p.cab.height}x${p.cab.depth}`,
      dashed: false
    })),
    ...ppos.map((p) => ({
      x: p.x,
      w: p.pn.w,
      h: (p.y ?? 0) + p.pn.h,
      lift: p.y ?? 0,
      label: p.pn.name,
      sub: `panel ${Math.round(p.pn.w)}x${Math.round(p.pn.h)}`,
      dashed: true
    }))
  ].sort((a, b) => a.x - b.x);
}
var eF = (n) => Math.round(n * 100) / 100;
var eEsc = (s) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);
function chainDimSvg(pts, X, y) {
  let s = "";
  pts.forEach((p) => {
    s += `<line x1="${eF(X(p))}" y1="${eF(y - 14)}" x2="${eF(X(p))}" y2="${eF(y + 10)}" stroke="#111" stroke-width="0.9"/>`;
  });
  for (let i = 0; i + 1 < pts.length; i++) {
    const xa = X(pts[i]), xb = X(pts[i + 1]);
    s += `<line x1="${eF(xa)}" y1="${eF(y)}" x2="${eF(xb)}" y2="${eF(y)}" stroke="#111" stroke-width="0.9"/>`;
    s += `<path d="M ${eF(xa)} ${eF(y)} l 6 -3 M ${eF(xa)} ${eF(y)} l 6 3" stroke="#111" stroke-width="0.9" fill="none"/>`;
    s += `<path d="M ${eF(xb)} ${eF(y)} l -6 -3 M ${eF(xb)} ${eF(y)} l -6 3" stroke="#111" stroke-width="0.9" fill="none"/>`;
    const lbl = `${Math.round(pts[i + 1] - pts[i])}`;
    if (xb - xa > 30) s += `<text x="${eF((xa + xb) / 2)}" y="${eF(y - 5)}" font-size="11" text-anchor="middle" fill="#111">${lbl}</text>`;
    else s += `<text x="${eF(xb + 4)}" y="${eF(y - 5)}" font-size="10" text-anchor="start" fill="#111">${lbl}</text>`;
  }
  return s;
}
function frontElevationSvg(cabs, panels = []) {
  const items = elevationItems(cabs, panels);
  if (items.length === 0) return "";
  const minX = Math.min(...items.map((i) => i.x));
  const maxX = Math.max(...items.map((i) => i.x + i.w));
  const maxH = Math.max(...items.map((i) => i.h));
  const spanW = Math.max(maxX - minX, 1);
  const single = cabs.length === 1 && panels.length === 0 && items.length === 1;
  const W = single ? Math.min(1560, Math.max(460, Math.round(spanW + 360))) : 1560;
  const H = single ? Math.min(2300, Math.max(680, Math.round(maxH + 340))) : 880;
  const padL = 80, padR = 110, padT = 130, padB = 200;
  const sc = Math.min((W - padL - padR) / Math.max(maxX - minX, 1), (H - padT - padB) / Math.max(maxH, 1));
  const base = H - padB;
  const ox = padL + (W - padL - padR - (maxX - minX) * sc) / 2;
  const X = (mm) => ox + (mm - minX) * sc;
  const Y = (mm) => base - mm * sc;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif">`;
  out += `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
  out += `<text x="${W / 2}" y="36" font-size="20" font-weight="700" text-anchor="middle" fill="#111">Front Elevation \u2014 Dimensioned</text>`;
  out += `<text x="${W / 2}" y="56" font-size="12" text-anchor="middle" fill="#555">${(/* @__PURE__ */ new Date()).toLocaleString()} \xB7 all dimensions in mm</text>`;
  const fx1 = X(minX - 80), fx2 = X(maxX + 80);
  out += `<line x1="${eF(fx1)}" y1="${eF(base)}" x2="${eF(fx2)}" y2="${eF(base)}" stroke="#111" stroke-width="3"/>`;
  for (let tx = fx1 + 8; tx < fx2 - 6; tx += 22) out += `<line x1="${eF(tx)}" y1="${eF(base)}" x2="${eF(tx - 12)}" y2="${eF(base + 12)}" stroke="#111" stroke-width="1"/>`;
  items.forEach((it) => {
    const x1 = X(it.x), x2 = X(it.x + it.w), yTop = Y(it.lift + it.h);
    const dash = it.dashed ? ` stroke-dasharray="8 5"` : "";
    out += `<rect x="${eF(x1)}" y="${eF(yTop)}" width="${eF(x2 - x1)}" height="${eF(base - yTop)}" fill="none" stroke="#111" stroke-width="1.8"${dash}/>`;
    out += `<text x="${eF((x1 + x2) / 2)}" y="${eF(yTop - 34)}" font-size="14" font-weight="700" text-anchor="middle" fill="#111">${eEsc(it.label)}</text>`;
    out += `<text x="${eF((x1 + x2) / 2)}" y="${eF(yTop - 16)}" font-size="11" text-anchor="middle" fill="#444">${eEsc(it.sub)}</text>`;
  });
  const edges = [...new Set(items.flatMap((i) => [i.x, i.x + i.w]).map((e) => Math.round(e)))].sort((a, b) => a - b);
  out += chainDimSvg(edges, X, base + 38);
  out += chainDimSvg([minX, maxX], X, base + 92);
  items.forEach((it) => {
    const hx = X(it.x) - 22;
    const yA = Y(it.lift), yB = Y(it.lift + it.h);
    out += `<line x1="${eF(hx + 8)}" y1="${eF(yA)}" x2="${eF(hx)}" y2="${eF(yA)}" stroke="#111" stroke-width="0.9"/>`;
    out += `<line x1="${eF(hx + 8)}" y1="${eF(yB)}" x2="${eF(hx)}" y2="${eF(yB)}" stroke="#111" stroke-width="0.9"/>`;
    out += `<line x1="${eF(hx)}" y1="${eF(yA)}" x2="${eF(hx)}" y2="${eF(yB)}" stroke="#111" stroke-width="0.9"/>`;
    out += `<path d="M ${eF(hx)} ${eF(yA)} l -3 -5 M ${eF(hx)} ${eF(yA)} l 3 -5" stroke="#111" stroke-width="0.9" fill="none"/>`;
    out += `<path d="M ${eF(hx)} ${eF(yB)} l -3 5 M ${eF(hx)} ${eF(yB)} l 3 5" stroke="#111" stroke-width="0.9" fill="none"/>`;
    out += `<text x="${eF(hx - 6)}" y="${eF((yA + yB) / 2 + 4)}" font-size="11" text-anchor="end" fill="#111">${Math.round(it.lift + it.h)}</text>`;
  });
  out += `</svg>`;
  return out;
}
function renderPartMatrixSvg(seed, size = 38) {
  const n = 9;
  let h1 = 2166136261 >>> 0;
  let h2 = 16777619 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619) >>> 0;
    h2 = Math.imul(h2 + ch * (i + 3), 2246822519) >>> 0;
  }
  const cell = size / n;
  let rects = "";
  for (let r3 = 0; r3 < n; r3++) {
    for (let c = 0; c < n; c++) {
      const isFinder = c === 0 || r3 === n - 1;
      const isTiming = r3 === 0 && c % 2 === 0 || c === n - 1 && r3 % 2 === 0;
      const bitIndex = (r3 * n + c) % 31;
      const mix = (h1 >>> bitIndex % 16 ^ h2 >>> (bitIndex + 7) % 16 ^ r3 * 7 + c * 13) & 1;
      if (isFinder || isTiming || r3 > 0 && c > 0 && r3 < n - 1 && c < n - 1 && mix === 1) {
        rects += `<rect x="${eF(c * cell)}" y="${eF(r3 * cell)}" width="${eF(cell + 0.15)}" height="${eF(cell + 0.15)}" fill="#111827"/>`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">${rects}</svg>`;
}
function labelsHtml(cabs, S, ov = {}, panels = [], rot = {}, size = {}, cutList = {}) {
  const cards = [];
  allParts2(cabs, S, ov, panels, rot, {}, size, cutList).forEach((p, idx) => {
    const partNo = p.partNumber ?? idx + 1;
    const isDivOpp = /vertical divider|sub col divider/i.test(p.name) && !!p.band.left && !p.band.right;
    const frontTag = isDivOpp ? "FRONT: LEFT (opp Side L)" : /side panel L/i.test(p.name) ? "FRONT: RIGHT" : /side panel R/i.test(p.name) ? "FRONT: LEFT" : p.band.top ? "FRONT: TOP" : "";
    const qrSvg = renderPartMatrixSvg(`${partNo}|${p.cabName}|${p.name}|${p.w}x${p.h}x${p.thickness}|${bandStr(p.band)}`, 36);
    for (let i = 0; i < p.qty; i++) {
      const edges = [
        p.band.top ? `<span class="e">TOP</span>` : "",
        p.band.bottom ? `<span class="e">BOT</span>` : "",
        p.band.left ? `<span class="e">LFT</span>` : "",
        p.band.right ? `<span class="e">RGT</span>` : ""
      ].join("");
      const maxd = Math.max(p.w, p.h);
      const sc = 50 / maxd;
      const pw = p.w * sc;
      const ph = p.h * sc;
      cards.push(`<div class="card">
        <div class="toprow">
          <div>
            <div class="hd">#${partNo} \xB7 ${escH(p.cabName)}</div>
            <div class="nm">${escH(p.name)}${p.qty > 1 ? ` (${i + 1}/${p.qty})` : ""}</div>
          </div>
          <div class="qr">${qrSvg}</div>
        </div>
        <div class="dm">${p.w} \xD7 ${p.h} \xD7 ${p.thickness}mm <span>${escH(matLabel(S, p))}</span></div>
        <div class="meta">
          <span class="pill ${p.grain ? "g" : ""}">${p.grain ? "GRAIN LOCKED" : "FREE ROT"}</span>
          ${p.holes.length > 0 ? `<span class="pill h">${p.holes.length} HOLES</span>` : ""}
          ${frontTag ? `<span class="pill f">${escH(frontTag)}</span>` : ""}
        </div>
        <div class="botrow">
          <div class="band">${edges || '<span class="e off">NO BANDING</span>'}</div>
          <svg width="64" height="54" viewBox="0 0 ${eF(pw + 12)} ${eF(ph + 12)}">
            <rect x="6" y="6" width="${eF(pw)}" height="${eF(ph)}" fill="#f8fafc" stroke="#1e293b" stroke-width="1.2"/>
            ${p.band.top ? `<line x1="6" y1="6" x2="${eF(pw + 6)}" y2="6" stroke="#dc2626" stroke-width="2.4"/>` : ""}
            ${p.band.left ? `<line x1="6" y1="6" x2="6" y2="${eF(ph + 6)}" stroke="${isDivOpp ? "#0284c7" : "#dc2626"}" stroke-width="2.6"/>` : ""}
            ${p.band.right ? `<line x1="${eF(pw + 6)}" y1="6" x2="${eF(pw + 6)}" y2="${eF(ph + 6)}" stroke="#0284c7" stroke-width="2.6"/>` : ""}
            ${p.band.bottom ? `<line x1="6" y1="${eF(ph + 6)}" x2="${eF(pw + 6)}" y2="${eF(ph + 6)}" stroke="#dc2626" stroke-width="2.4"/>` : ""}
          </svg>
        </div>
      </div>`);
    }
  });
  return `<!doctype html><html><head><meta charset="utf-8"><title>Production Part Labels</title>
  <style>@page{margin:6mm} body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:0}
  .card{display:inline-flex;flex-direction:column;justify-content:space-between;width:66mm;height:46mm;border:1.4px solid #0f172a;border-radius:2.5mm;margin:1.8mm;padding:2.5mm 3mm;vertical-align:top;overflow:hidden;box-sizing:border-box;page-break-inside:avoid}
  .toprow{display:flex;justify-content:space-between;align-items:flex-start;gap:2mm}
  .qr{flex:none;border:1px solid #cbd5e1;padding:1px;background:#fff;line-height:0}
  .hd{font-size:7.5pt;color:#475569;text-transform:uppercase;letter-spacing:.06em;font-weight:700}
  .nm{font-size:10pt;font-weight:700;margin:.5mm 0;line-height:1.15}
  .dm{font-size:9.5pt;font-family:monospace;font-weight:700}.dm span{color:#475569;font-size:7.5pt;font-weight:400}
  .meta{display:flex;flex-wrap:wrap;gap:1mm;margin:.8mm 0}
  .pill{font-size:6pt;font-weight:700;padding:.3mm 1.4mm;border-radius:1.2mm;background:#e2e8f0;color:#1e293b}
  .pill.g{background:#fef3c7;color:#92400e}
  .pill.h{background:#e0f2fe;color:#075985}
  .pill.f{background:#dbeafe;color:#1d4ed8}
  .botrow{display:flex;align-items:flex-end;justify-content:space-between;gap:2mm}
  .band{display:flex;flex-wrap:wrap;gap:.8mm}.e{display:inline-block;background:#0f172a;color:#fff;font-size:6pt;padding:.35mm 1.5mm;border-radius:1.2mm}
  .e.off{background:#94a3b8}</style></head><body>
  ${cards.join("")}<script>window.onload=()=>window.print()</script></body></html>`;
}
function shopDrawingHtml(cabs, S, project, ov = {}, panels = [], rot = {}, size = {}, cutList = {}) {
  const projName = project?.name?.trim() || "Untitled Project";
  const dateStr = (/* @__PURE__ */ new Date()).toLocaleString();
  const frontSvg = frontElevationSvg(cabs, panels);
  const parts = allParts2(cabs, S, ov, panels, rot, {}, size, cutList);
  const totalQty = parts.reduce((a, p) => a + p.qty, 0);
  const dividerRows = parts.filter((p) => /vertical divider|side panel L/i.test(p.name)).map((p) => {
    const shelfYs = [...new Set(p.holes.filter((h) => h.kind === "shelf").map((h) => Math.round(h.y * 10) / 10))].sort((a, b) => a - b);
    const frontDatum = p.band.left && !p.band.right ? "LEFT (opposite Side L)" : p.band.right ? "RIGHT" : "TOP";
    return `<tr>
        <td>${escH(p.cabName)}</td>
        <td><b>${escH(p.name)}</b></td>
        <td class="num">${p.w} \xD7 ${p.h} \xD7 ${p.thickness}</td>
        <td>${escH(frontDatum)}</td>
        <td class="num">${p.holes.length}</td>
        <td class="mono small">${shelfYs.length ? shelfYs.join(", ") : "\u2014"}</td>
      </tr>`;
  }).join("");
  const cutRows = parts.map(
    (p, i) => `<tr>
        <td class="num">${p.partNumber ?? i + 1}</td>
        <td>${escH(p.cabName)}</td>
        <td>${escH(p.name)}</td>
        <td>${escH(matLabel(S, p))}</td>
        <td class="num">${p.thickness}</td>
        <td class="num">${p.w}</td>
        <td class="num">${p.h}</td>
        <td class="num">${p.qty}</td>
        <td>${escH(bandStr(p.band))}</td>
        <td class="num">${p.holes.length * p.qty}</td>
      </tr>`
  ).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Shop Drawing \u2014 ${escH(projName)}</title>
  <style>@page{margin:10mm;size:A4 landscape}
  *{box-sizing:border-box}
  body{margin:0;padding:10mm;font-family:Arial,Helvetica,sans-serif;color:#0f172a;font-size:10.5px}
  .hdr{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0f172a;padding-bottom:6px;margin-bottom:10px}
  h1{margin:0;font-size:18px} h2{font-size:13px;margin:14px 0 6px;border-bottom:1px solid #cbd5e1;padding-bottom:3px}
  .meta{font-family:monospace;font-size:10px;color:#334155;text-align:right}
  .elev{border:1px solid #cbd5e1;border-radius:6px;padding:6px;background:#fff;margin-bottom:10px}
  .elev svg{width:100%;height:auto;max-height:290px}
  table{width:100%;border-collapse:collapse;margin-top:6px}
  th,td{border:1px solid #94a3b8;padding:4px 6px;text-align:left;font-size:9.5px}
  th{background:#f1f5f9;font-weight:700}
  .num{text-align:right;font-family:monospace} .mono{font-family:monospace} .small{font-size:8.5px}
  .page-break{page-break-before:always}
  </style></head><body>
  <div class="hdr">
    <div>
      <h1>Shop Drawing & CNC Production Sheet \u2014 ${escH(projName)}</h1>
      <div>${cabs.length} cabinets \xB7 ${totalQty} total cut pieces \xB7 Units: mm \xB7 Datum boring & banding sheet</div>
    </div>
    <div class="meta">
      Body ${S.bodyThk}mm \xB7 MDF ${S.mdfThk}mm \xB7 Back ${S.backThk}mm \xB7 Div Deduct ${S.dividerDeduct}mm<br/>
      Shelf pins: \xD8${S.holeDiameter}mm \xB7 ${S.shelfHoleCenter}/${S.shelfHoleSpacing}\xD7${S.shelfHolesPerSide} \xB7 Generated ${escH(dateStr)}
    </div>
  </div>
  <div class="elev">${frontSvg || "<p>No elevation geometry available.</p>"}</div>
  <h2>Side Panel L vs Vertical Divider Boring & Front-Edge Datum Schedule</h2>
  <table>
    <thead><tr><th>Cabinet</th><th>Panel</th><th>Size (mm)</th><th>Front Edge</th><th>Holes</th><th>Shelf Hole Y Elevations (mm from bottom)</th></tr></thead>
    <tbody>${dividerRows || '<tr><td colspan="6">No vertical dividers or Side L shelf borings in project.</td></tr>'}</tbody>
  </table>
  <div class="page-break"></div>
  <h2>Complete Workshop Cut List (${parts.length} line items \xB7 ${totalQty} pcs)</h2>
  <table>
    <thead><tr><th>#</th><th>Cabinet</th><th>Part</th><th>Material</th><th>Thk</th><th>L (mm)</th><th>W (mm)</th><th>Qty</th><th>Banding</th><th>Holes</th></tr></thead>
    <tbody>${cutRows}</tbody>
  </table>
  <script>window.onload=()=>window.print()</script></body></html>`;
}
function clientQuoteHtml(cabs, S, opts = {}) {
  const project = opts.project ?? null;
  const panels = opts.panels ?? [];
  const grain = opts.grain ?? {};
  const rot = opts.rot ?? {};
  const skip = opts.skip ?? {};
  const size = opts.size ?? {};
  const cutList = opts.cutList ?? {};
  const projName = project?.name?.trim() || "Cabinetry Proposal";
  const bomCurrency = normalizeBomCurrency(project?.bomCurrency);
  const customer = opts.customers?.find((c) => c.id === project?.customerId) ?? null;
  const wastePct = wastePctOf(S);
  const partsForArea = allParts2(cabs, S, grain, panels, rot, skip, size, cutList);
  const nesting = nestParts(partsForArea, S);
  const sheetCount = {};
  nesting.forEach((g) => {
    const k = `${g.material}@${g.matId ?? "def"}`;
    sheetCount[k] = (sheetCount[k] ?? 0) + g.sheets.length;
  });
  const materials = {};
  const backArea = {};
  partsForArea.forEach((p) => {
    const m = p.material === "plywood" ? p.matId ?? "plywood" : p.material === "back" ? `back:${p.matId ?? "def"}` : p.material;
    materials[m] = (materials[m] ?? 0) + p.w / 1e3 * (p.h / 1e3) * p.qty;
    if (p.material === "back") backArea[m] = (backArea[m] ?? 0) + p.w / 1e3 * (p.h / 1e3) * p.qty;
  });
  const banding = bandingByMaterial(cabs, S, grain, panels, rot);
  const lines = [];
  (S.plyMaterials ?? []).forEach((pm) => {
    const area = materials[pm.id] ?? 0;
    if (area > 0) {
      const q = sheetCount[`plywood@${pm.id}`] ?? 0;
      const plyDims = pm.sheetW && pm.sheetH ? { w: pm.sheetW, h: pm.sheetH } : S.materialSheets?.plywood ?? { w: S.sheetW, h: S.sheetH };
      lines.push({ category: "Materials", item: `${pm.name} (${plyDims.w}\xD7${plyDims.h})`, qty: q, unit: "sheets", orderQty: q });
    }
  });
  if (materials["mdf"]) {
    const mdfDims = S.mdfSheet === "3050x1220" ? { w: 3050, h: 1220 } : S.materialSheets?.mdf ?? { w: S.sheetW, h: S.sheetH };
    const q = sheetCount["mdf@def"] ?? Math.ceil(materials["mdf"] / (mdfDims.w / 1e3 * (mdfDims.h / 1e3)));
    const mdfLabel = S.mdfSheet === "auto" ? `${mdfDims.w}\xD7${mdfDims.h} auto` : S.mdfSheet;
    lines.push({ category: "Materials", item: `MDF (${mdfLabel})`, qty: q, unit: "sheets", orderQty: q });
  }
  Object.entries(backArea).forEach(([key, area]) => {
    const mid = key.slice("back:".length);
    const pm = plyMaterialById(S, mid === "def" ? null : mid);
    const backDims = S.materialSheets?.back ?? { w: S.sheetW, h: S.sheetH };
    const q = sheetCount[`back@${mid}`] ?? Math.ceil(area / (backDims.w / 1e3 * (backDims.h / 1e3)));
    lines.push({ category: "Materials", item: `Veneer back \u2014 ${pm.name} (${backDims.w}\xD7${backDims.h})`, qty: q, unit: "sheets", orderQty: q });
  });
  banding.forEach((b) => {
    const q = Math.round(b.meters * 10) / 10;
    const item = `Edge banding \u2014 ${b.material}`;
    lines.push({ category: "Materials", item, qty: q, unit: "m", orderQty: bomOrderQty(q, "m", item, wastePct) });
  });
  let qHinges = 0;
  let qRailMm = 0;
  const qSlides = {};
  cabs.forEach((cab) => {
    const qty = cab.qty ?? 1;
    const kick = kickH(cab, S);
    const fullSpan = (stackOn(cab) ? stackedHeights(cab).reduce((a, h) => a + h, 0) : cab.height) - kick;
    const fullDoorActive = stackOn(cab) && !!cab.fullDoor && cab.fullDoor !== "off";
    cab.rows.forEach((row2) => {
      const lays = columnLayout(cab, row2, S);
      row2.columns.forEach((col, ci) => {
        if (col.door && !col.fixed && !fullDoorActive) {
          const allHidden = col.drawers.length > 0 && col.drawers.every((dr) => dr.hidden);
          if (!columnHasDrawers(col) || allHidden) {
            const lay = lays.find((l) => l.col.id === col.id) ?? lays[ci];
            const faceW = lays.length === 1 ? cab.width : columnFaceWidth(cab, lay, S);
            const dd = doorDims(faceW, col.door.full ? fullSpan : row2.h, col.door, S);
            qHinges += qty * dd.count * effectiveHingeCount(col.door, dd.h);
          }
        }
        col.drawers.forEach((dr) => {
          const cm = Math.round(dr.slideDepthCm);
          qSlides[cm] = (qSlides[cm] ?? 0) + qty;
        });
        if (col.rail && col.rail !== "off") {
          const rails = col.rail === "double" ? 2 : 1;
          qRailMm += rails * qty * (lays[ci]?.w ?? cab.width - 2 * S.bodyThk);
        }
      });
    });
    if (fullDoorActive) {
      const raw = cab.fullDoor;
      const fdSuffix = raw.includes("-") ? raw.split("-")[1] : "";
      const fdType = fdSuffix === "double" ? "double" : fdSuffix === "left" || fdSuffix === "right" ? "single" : cab.width > 620 ? "double" : "single";
      const fdSpec = { type: fdType, style: "overlay", swing: fdSuffix === "right" ? "right" : "left", material: raw.startsWith("glass") ? "glass" : "mdf", mdfThk: S.mdfThk, hingeBrand: "Universal 35mm", hasHandle: false, handlePos: "center", full: true, hingeCount: cab.fullDoorHinges };
      const dd = doorDims(cab.width, fullSpan, fdSpec, S);
      qHinges += qty * dd.count * effectiveHingeCount(fdSpec, dd.h);
    }
  });
  const cabQtyMap = new Map(cabs.map((c) => [c.id, c.qty ?? 1]));
  const qGlassAgg = {};
  glassDoorRefs(cabs, S).forEach((g) => {
    const key = g.name.replace(" (reference)", "");
    const cur = qGlassAgg[key] ??= { qty: 0, w: g.w, h: g.h };
    cur.qty += cabQtyMap.get(g.cabId) ?? 1;
  });
  Object.entries(qGlassAgg).forEach(([name, { qty, w, h }]) => {
    lines.push({ category: "Hardware", item: `${name} \xB7 ${w}\xD7${h}`, qty, unit: "pcs", orderQty: qty });
  });
  if (qHinges > 0) {
    const item = "Hinges \u2014 Universal 35mm";
    lines.push({ category: "Hardware", item, qty: qHinges, unit: "pcs", orderQty: bomOrderQty(qHinges, "pcs", item, wastePct) });
  }
  Object.keys(qSlides).map(Number).sort((a, b) => a - b).forEach((cm) => {
    if (qSlides[cm] > 0) lines.push({ category: "Hardware", item: `Drawer slides ${cm}0mm`, qty: qSlides[cm], unit: "pairs", orderQty: qSlides[cm] });
  });
  if (qRailMm > 0) {
    const qty = Math.round(qRailMm / 1e3 * 10) / 10;
    lines.push({ category: "Hardware", item: "Hanging rails", qty, unit: "m", orderQty: qty });
  }
  const shelvesCount = partsForArea.filter((p) => p.name.startsWith("Shelf")).reduce((a, p) => a + p.qty, 0);
  if (shelvesCount > 0) {
    const item = "Shelf pins (32mm)";
    lines.push({ category: "Hardware", item, qty: shelvesCount * 4, unit: "pcs", orderQty: bomOrderQty(shelvesCount * 4, "pcs", item, wastePct) });
  }
  fittingHardwareBom(cabs, S).forEach((fh) => {
    lines.push({ category: "Hardware", item: fh.item, qty: fh.qty, unit: fh.unit, orderQty: fh.qty });
  });
  let directCost = 0;
  for (const row2 of lines) {
    const unitCost = project?.bomUnitCosts?.[bomCostKey(row2.category, row2.item, row2.unit)];
    if (Number.isFinite(unitCost)) directCost += row2.orderQty * unitCost;
  }
  const markupPct = Math.max(0, Number.isFinite(opts.markupPct) ? opts.markupPct : 30);
  const deliveryFee = Math.max(0, Number.isFinite(opts.deliveryFee) ? opts.deliveryFee : 0);
  const installFee = Math.max(0, Number.isFinite(opts.installFee) ? opts.installFee : 0);
  const validDays = Math.max(1, Math.round(opts.validDays ?? 14));
  const marginAmount = directCost * (markupPct / 100);
  const cabinetrySubtotal = directCost + marginAmount;
  const grandTotal = cabinetrySubtotal + deliveryFee + installFee;
  const frontSvg = frontElevationSvg(cabs, panels);
  const cabRows = cabs.map(
    (c, i) => `<tr>
        <td class="num">${i + 1}</td>
        <td><b>${escH(c.name)}</b></td>
        <td>${escH(c.type)}</td>
        <td class="num">${c.width} \xD7 ${c.height} \xD7 ${c.depth} mm</td>
        <td class="num">${c.qty}</td>
        <td>${c.hasFronts !== false ? `${S.mdfThk}mm MDF` : "Open"} \xB7 ${c.hasBack !== false ? `${S.backThk}mm Back` : "No Back"}</td>
      </tr>`
  ).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Client Quote \u2014 ${escH(projName)}</title>
  <style>@page{margin:12mm;size:A4}
  *{box-sizing:border-box}
  body{margin:0;padding:12mm;font-family:Arial,Helvetica,sans-serif;color:#0f172a;font-size:11px;line-height:1.45}
  .banner{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0284c7;padding-bottom:10px;margin-bottom:14px}
  h1{margin:0;font-size:22px;color:#0f172a} h2{font-size:14px;margin:16px 0 6px;color:#0369a1;border-bottom:1px solid #cbd5e1;padding-bottom:3px}
  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}
  .box{border:1px solid #cbd5e1;border-radius:6px;padding:10px;background:#f8fafc}
  table{width:100%;border-collapse:collapse;margin-top:6px}
  th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;font-size:10px}
  th{background:#f1f5f9;font-weight:700}
  .num{text-align:right;font-family:monospace}
  .totals{margin-left:auto;width:320px;margin-top:12px}
  .totals td{font-size:11px}
  .grand td{background:#0f172a;color:#fff;font-size:13px;font-weight:700}
  .elev svg{width:100%;height:auto;max-height:240px;border:1px solid #e2e8f0;border-radius:6px}
  .sig{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:22px}
  .sig .box{height:64px}
  </style></head><body>
  <div class="banner">
    <div>
      <h1>Client Cabinetry Quote</h1>
      <div>${escH(projName)} \xB7 Issue Date: ${escH((/* @__PURE__ */ new Date()).toLocaleDateString())} \xB7 Valid ${validDays} days</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:10px;color:#475569;text-transform:uppercase;font-weight:700">Estimated Proposal Total</div>
      <div style="font-size:22px;font-weight:800;color:#0369a1;font-family:monospace">${escH(formatBomMoney(grandTotal, bomCurrency))}</div>
    </div>
  </div>
  <div class="grid2">
    <div class="box"><b>Prepared For</b><br/>${customer ? `${escH(customer.name)}<br/>${escH(customer.phone || "")} ${customer.email ? "\xB7 " + escH(customer.email) : ""}<br/>${escH(customer.address || "")}` : "Walk-in / Client"}</div>
    <div class="box"><b>Specification Summary</b><br/>Carcass: ${S.bodyThk}mm \xB7 Fronts: ${S.mdfThk}mm MDF \xB7 Back: ${S.backThk}mm<br/>${cabs.length} cabinet units (${cabs.reduce((a, c) => a + Math.max(1, c.qty), 0)} total pcs)</div>
  </div>
  <h2>Elevation Preview</h2>
  <div class="elev">${frontSvg || "<p>No elevation available.</p>"}</div>
  <h2>Scope of Cabinetry</h2>
  <table>
    <thead><tr><th>#</th><th>Unit</th><th>Category</th><th>Dimensions (W \xD7 H \xD7 D)</th><th>Qty</th><th>Construction</th></tr></thead>
    <tbody>${cabRows}</tbody>
  </table>
  <h2>Investment Summary</h2>
  <table class="totals">
    <tbody>
      <tr><td>Materials & Hardware Base</td><td class="num">${escH(formatBomMoney(directCost, bomCurrency))}</td></tr>
      <tr><td>Fabrication & Margin (${markupPct}%)</td><td class="num">${escH(formatBomMoney(marginAmount, bomCurrency))}</td></tr>
      <tr><td>Delivery</td><td class="num">${escH(formatBomMoney(deliveryFee, bomCurrency))}</td></tr>
      <tr><td>Installation</td><td class="num">${escH(formatBomMoney(installFee, bomCurrency))}</td></tr>
      <tr class="grand"><td>Total Quote</td><td class="num">${escH(formatBomMoney(grandTotal, bomCurrency))}</td></tr>
    </tbody>
  </table>
  ${opts.quoteNotes ? `<div class="box" style="margin-top:12px"><b>Terms & Notes:</b><br/>${escH(opts.quoteNotes).replace(/\n/g, "<br/>")}</div>` : ""}
  <div class="sig">
    <div class="box"><b>Client Acceptance & Date</b></div>
    <div class="box"><b>Workshop Approval</b></div>
  </div>
  <script>window.onload=()=>window.print()</script></body></html>`;
}
function escH(s) {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);
}

// src/lib/toolpath.ts
function stepoverPercent(tool) {
  return Number.isFinite(tool.stepOverPercent) && tool.stepOverPercent > 0 ? Math.min(tool.stepOverPercent, 100) : 40;
}
function selectedTool(profile, toolNumber, kind) {
  const tool = profile.tools?.find((candidate) => candidate.toolNumber === toolNumber && candidate.enabled && candidate.kind === kind) ?? profile.tools?.find((candidate) => candidate.enabled && candidate.kind === kind);
  if (tool) return tool;
  return {
    toolNumber,
    name: kind === "drill" ? "Drill" : "Router tool",
    kind,
    enabled: true,
    diameter: profile.toolDiameter,
    maxStepDown: profile.maxStepDown,
    stepOverPercent: 40,
    spindleSpeed: profile.spindleSpeed,
    feedRate: profile.feedRate,
    plungeRate: profile.plungeRate
  };
}
function toolAssignments(input, drillToolDiameter) {
  if (typeof input === "number") {
    const profile = {
      id: "legacy",
      name: "Legacy tool",
      controller: "grbl",
      spindleSpeed: 0,
      spindleSpeedConfigured: false,
      toolDiameter: input,
      maxStepDown: 3,
      feedRate: 2400,
      plungeRate: 600,
      rapidRate: 6e3,
      tools: [],
      activeCutToolNumber: 1,
      activeDrillToolNumber: 2
    };
    return {
      profile,
      cutTool: selectedTool(profile, 1, "router"),
      drillTool: { ...selectedTool(profile, 2, "router"), diameter: drillToolDiameter ?? input }
    };
  }
  const atcCutTool = input.operationToolingId === ATC_OPERATION_TOOLING_RULES_ID ? input.tools.find((tool) => tool.toolNumber === ATC_T4_CUT_TOOL_NUMBER) : void 0;
  return {
    profile: input,
    cutTool: atcCutTool ?? selectedTool(input, input.activeCutToolNumber, "router"),
    drillTool: input.activeDrillToolNumber === 0 ? selectedTool(input, input.activeCutToolNumber, "router") : selectedTool(input, input.activeDrillToolNumber, "drill")
  };
}
function offsetPolygon(points, offset) {
  if (points.length < 3 || !points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return null;
  const area = points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + x * ny - nx * y;
  }, 0) / 2;
  if (Math.abs(area) < 0.01) return null;
  const orientation = area > 0 ? 1 : -1;
  const edges = points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    const dx = next[0] - point[0];
    const dy = next[1] - point[1];
    const length = Math.hypot(dx, dy);
    if (length < 0.01) return null;
    const nx = orientation * dy / length;
    const ny = -orientation * dx / length;
    return { point: [point[0] + nx * offset, point[1] + ny * offset], dx, dy };
  });
  if (edges.some((edge) => edge === null)) return null;
  const output = [];
  for (let i = 0; i < edges.length; i++) {
    const previous = edges[(i + edges.length - 1) % edges.length];
    const current = edges[i];
    const determinant = previous.dx * current.dy - previous.dy * current.dx;
    if (Math.abs(determinant) < 1e-8) return null;
    const qx = current.point[0] - previous.point[0];
    const qy = current.point[1] - previous.point[1];
    const t = (qx * current.dy - qy * current.dx) / determinant;
    output.push([previous.point[0] + t * previous.dx, previous.point[1] + t * previous.dy]);
  }
  return output;
}
function rectanglePath(x, y, width, height, offset) {
  if (![x, y, width, height, offset].every(Number.isFinite) || width <= 0 || height <= 0) return null;
  const w = width + offset * 2;
  const h = height + offset * 2;
  if (w <= 0 || h <= 0) return null;
  return [[x - offset, y - offset], [x + width + offset, y - offset], [x + width + offset, y + height + offset], [x - offset, y + height + offset]];
}
function pathsForGroove(part, grooveIndex, toolRadius, stepOverPercent) {
  const groove = part.grooves[grooveIndex];
  const horizontal = Math.abs(groove.x2 - groove.x1) >= Math.abs(groove.y2 - groove.y1);
  const toolDiameter = toolRadius * 2;
  if (groove.width < toolDiameter) return [];
  const laneSpacing = toolDiameter * Math.min(stepOverPercent, 100) / 100;
  const passCount = Math.max(1, Math.ceil((groove.width - toolDiameter) / laneSpacing) + 1);
  const lineOffsets = Array.from(
    { length: passCount },
    (_, index) => passCount === 1 ? 0 : -groove.width / 2 + toolRadius + index * (groove.width - toolDiameter) / (passCount - 1)
  );
  if (horizontal) {
    const left = Math.min(groove.x1, groove.x2) + toolRadius;
    const right = Math.max(groove.x1, groove.x2) - toolRadius;
    const centerY = (groove.y1 + groove.y2) / 2;
    return right > left ? lineOffsets.map((offset, index) => ({
      id: `groove-${grooveIndex}-pass-${index + 1}`,
      kind: "groove",
      points: [[left, centerY + offset], [right, centerY + offset]],
      closed: false
    })) : [];
  }
  const bottom = Math.min(groove.y1, groove.y2) + toolRadius;
  const top = Math.max(groove.y1, groove.y2) - toolRadius;
  const centerX = (groove.x1 + groove.x2) / 2;
  return top > bottom ? lineOffsets.map((offset, index) => ({
    id: `groove-${grooveIndex}-pass-${index + 1}`,
    kind: "groove",
    points: [[centerX + offset, bottom], [centerX + offset, top]],
    closed: false
  })) : [];
}
function generateToolpaths(part, toolInput, drillToolDiameter) {
  const { cutTool, drillTool } = toolAssignments(toolInput, drillToolDiameter);
  const toolDiameter = cutTool.diameter;
  if (!Number.isFinite(toolDiameter) || toolDiameter <= 0 || !Number.isFinite(drillTool.diameter) || drillTool.diameter <= 0) return [];
  const atcTooling = typeof toolInput !== "number" && toolInput.operationToolingId === ATC_OPERATION_TOOLING_RULES_ID;
  const t5ClearTool = atcTooling ? toolInput.tools.find((tool) => tool.toolNumber === ATC_T5_LINEAR_CLEAR_TOOL_NUMBER) : void 0;
  const t4CutTool = atcTooling ? toolInput.tools.find((tool) => tool.toolNumber === ATC_T4_CUT_TOOL_NUMBER) : void 0;
  const radius = toolDiameter / 2;
  const boundary = part.shape === "poly" && part.outline.length >= 3 ? offsetPolygon(part.outline, radius) : rectanglePath(0, 0, part.w, part.h, radius);
  const paths = [];
  if (boundary) paths.push({ id: "part-profile", kind: "profile", points: boundary, closed: true, toolNumber: cutTool.toolNumber, toolDiameter });
  for (const cutout of part.cutouts ?? []) {
    if (cutout.shape === "circle") {
      const pathRadius = (cutout.diameter ?? 0) / 2 - radius;
      if (pathRadius > 0) paths.push({ id: `cutout-${cutout.id}`, kind: "cutout", center: [cutout.x, cutout.y], radius: pathRadius, closed: true, toolNumber: cutTool.toolNumber, toolDiameter });
    } else {
      const points = rectanglePath(cutout.x, cutout.y, cutout.width ?? 0, cutout.height ?? 0, -radius);
      if (points) paths.push({ id: `cutout-${cutout.id}`, kind: "cutout", points, closed: true, toolNumber: cutTool.toolNumber, toolDiameter });
    }
  }
  part.holes.forEach((hole, index) => {
    const assignedHoleTool = atcTooling ? t4CutTool ?? cutTool : drillTool.kind === "drill" && Math.abs(hole.dia - drillTool.diameter) <= 0.1 ? drillTool : drillTool.kind === "router" ? drillTool : cutTool;
    const holeDepth = atcTooling && (hole.kind === "shelf" || hole.kind === "slide") ? ATC_SHELF_DRAWER_HOLE_DEPTH : hole.depth;
    if (assignedHoleTool.kind === "drill" && Math.abs(hole.dia - assignedHoleTool.diameter) <= 0.1) {
      paths.push({
        id: `hole-${index}`,
        kind: "hole",
        center: [hole.x, hole.y],
        radius: 0,
        closed: false,
        toolNumber: assignedHoleTool.toolNumber,
        toolDiameter: assignedHoleTool.diameter,
        depth: holeDepth
      });
      return;
    }
    const holeTool = assignedHoleTool;
    const pathRadius = (hole.dia - holeTool.diameter) / 2;
    if (pathRadius > 0) {
      const laneSpacing = holeTool.diameter * stepoverPercent(holeTool) / 100;
      let ring = 1;
      for (let radius2 = pathRadius; radius2 > 0.1; radius2 -= laneSpacing) {
        paths.push({
          id: `hole-${index}-ring-${ring++}`,
          kind: "hole",
          center: [hole.x, hole.y],
          radius: radius2,
          closed: true,
          toolNumber: holeTool.toolNumber,
          toolDiameter: holeTool.diameter,
          depth: holeDepth
        });
      }
      paths.push({
        id: `hole-${index}-center`,
        kind: "hole",
        center: [hole.x, hole.y],
        radius: 0,
        closed: false,
        toolNumber: holeTool.toolNumber,
        toolDiameter: holeTool.diameter,
        depth: holeDepth
      });
    } else {
      paths.push({
        id: `hole-${index}`,
        kind: "hole",
        center: [hole.x, hole.y],
        radius: 0,
        closed: false,
        toolNumber: holeTool.toolNumber,
        toolDiameter: holeTool.diameter,
        depth: holeDepth
      });
    }
  });
  part.grooves.forEach((groove, index) => {
    const grooveTool = atcTooling ? groove.kind === "slot" ? t4CutTool ?? cutTool : groove.kind === "back-groove" && groove.width < (t5ClearTool?.diameter ?? 6) ? t4CutTool ?? cutTool : t5ClearTool ?? cutTool : cutTool;
    const grooveRadius = grooveTool.diameter / 2;
    paths.push(...pathsForGroove(part, index, grooveRadius, stepoverPercent(grooveTool)).map((path) => ({
      ...path,
      toolNumber: grooveTool.toolNumber,
      toolDiameter: grooveTool.diameter,
      ...atcTooling && groove.kind === "slot" ? { depth: ATC_DRAWER_SLOT_DEPTH } : {},
      ...atcTooling && groove.kind !== "slot" ? { depth: Math.min(part.thickness, ATC_T5_LINEAR_CLEAR_DEPTH) } : {}
    })));
  });
  return paths;
}

// src/lib/dxf.ts
var LAYERS = [
  ["SHEET", 8],
  ["CUT", 7],
  ["BANDING", 1],
  ["CLAMP_HOLES", 6],
  ["SHELF_HOLES", 2],
  ["HINGE_HOLES", 3],
  ["FITTING_HOLES", 3],
  ["SLIDE_HOLES", 4],
  ["DRAWER_GROOVE", 5],
  ["SLOT", 6],
  ["CUTOUTS", 5],
  ["LABEL", 2]
];
var DXF_GRID_ROWS = 5;
var holeLayer = (kind) => kind === "shelf" ? "SHELF_HOLES" : kind === "hinge" ? "HINGE_HOLES" : kind === "fitting" ? "FITTING_HOLES" : "SLIDE_HOLES";
var isDrawerBoxPart = (p) => /drawer/i.test(p.name) && !/front/i.test(p.name);
var esc = (s) => s.replace(/[^\x20-\x7E]/g, "?");
function header() {
  let s = "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n";
  s += "0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n";
  LAYERS.forEach(([name, color]) => {
    s += `0
LAYER
2
${name}
70
0
62
${color}
6
CONTINUOUS
`;
  });
  s += "0\nENDTAB\n0\nENDSEC\n";
  return s;
}
var line = (l, x1, y1, x2, y2) => `0
LINE
8
${l}
10
${r(x1)}
20
${r(y1)}
30
0
11
${r(x2)}
21
${r(y2)}
31
0
`;
var circle = (l, x, y, rad) => `0
CIRCLE
8
${l}
10
${r(x)}
20
${r(y)}
30
0
40
${r(rad)}
`;
var text = (l, x, y, h, t) => `0
TEXT
8
${l}
10
${r(x)}
20
${r(y)}
30
0
40
${r(h)}
1
${esc(t)}
`;
var r = (n) => (Math.round(n * 1e3) / 1e3).toString();
function buildDxfForSheet(sheet, labels, opts) {
  let e = "";
  const ox = 0;
  sheet.placed.forEach((pp) => {
    const { x, y, part } = pp;
    if (part.material === "glass" || part.reference) return;
    const pts = placedOutline(pp);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      e += line("CUT", ox + x + a[0], y + a[1], ox + x + b[0], y + b[1]);
    }
    part.holes.forEach((hl) => {
      if (hl.kind === "hinge") return;
      const [hx, hy] = pp.rotated ? rotPoint(hl.x, hl.y, part.w) : [hl.x, hl.y];
      e += circle(holeLayer(hl.kind), ox + x + hx, y + hy, hl.dia / 2);
    });
    part.grooves.forEach((gr) => {
      const layer = gr.kind === "slot" || gr.kind === "back-groove" ? "SLOT" : "DRAWER_GROOVE";
      const corners = [
        [gr.x1, gr.y1],
        [gr.x2, gr.y1],
        [gr.x2, gr.y2],
        [gr.x1, gr.y2]
      ].map((c) => pp.rotated ? rotPoint(c[0], c[1], part.w) : [c[0], c[1]]);
      for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        e += line(layer, ox + x + a[0], y + a[1], ox + x + b[0], y + b[1]);
      }
    });
    (part.cutouts ?? []).forEach((cutout) => {
      const mapPoint = (px, py) => pp.rotated ? rotPoint(px, py, part.w) : [px, py];
      if (cutout.shape === "circle") {
        const dia = cutout.diameter;
        if (!Number.isFinite(cutout.x) || !Number.isFinite(cutout.y) || !Number.isFinite(dia) || !dia || dia <= 0) return;
        const [cx, cy] = mapPoint(cutout.x, cutout.y);
        e += circle("CUTOUTS", ox + x + cx, y + cy, dia / 2);
        return;
      }
      const width = cutout.width;
      const height = cutout.height;
      if (!Number.isFinite(cutout.x) || !Number.isFinite(cutout.y) || !Number.isFinite(width) || !Number.isFinite(height) || !width || !height || width <= 0 || height <= 0) return;
      const corners = [
        mapPoint(cutout.x, cutout.y),
        mapPoint(cutout.x + width, cutout.y),
        mapPoint(cutout.x + width, cutout.y + height),
        mapPoint(cutout.x, cutout.y + height)
      ];
      for (let i = 0; i < corners.length; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % corners.length];
        e += line("CUTOUTS", ox + x + a[0], y + a[1], ox + x + b[0], y + b[1]);
      }
    });
    if ((opts?.bandMarkers ?? true) && part.shape === "rect" && !isDrawerBoxPart(part)) {
      const b = part.band;
      const phys = pp.rotated ? { top: b.left, right: b.top, bottom: b.right, left: b.bottom } : { top: b.top, right: b.right, bottom: b.bottom, left: b.left };
      const W = pp.w;
      const H = pp.h;
      const ins = 8;
      const len = 25;
      const half = 7;
      const step = 60;
      const tri = (px, py, dx, dy) => {
        const bx = px - dx * len;
        const by = py - dy * len;
        const ox2 = -dy * half;
        const oy = dx * half;
        e += line("BANDING", px, py, bx + ox2, by + oy);
        e += line("BANDING", bx + ox2, by + oy, bx - ox2, by - oy);
        e += line("BANDING", bx - ox2, by - oy, px, py);
      };
      const arrows = (edge) => {
        const horizontal = edge === "top" || edge === "bottom";
        const span = horizontal ? W : H;
        const n = span >= 2 * step + 40 ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const p = span / 2 + (i - (n - 1) / 2) * step;
          if (edge === "top") tri(ox + x + p, y + H - ins, 0, 1);
          else if (edge === "bottom") tri(ox + x + p, y + ins, 0, -1);
          else if (edge === "left") tri(ox + x + ins, y + p, -1, 0);
          else tri(ox + x + W - ins, y + p, 1, 0);
        }
      };
      if (phys.top) arrows("top");
      if (phys.bottom) arrows("bottom");
      if (phys.left) arrows("left");
      if (phys.right) arrows("right");
    }
    if (labels) {
      const pw = pp.w;
      const ph = pp.h;
      const lines = [
        part.cabName,
        part.name,
        `${part.w} x ${part.h}${pp.rotated ? " R90" : ""}`
      ].filter(Boolean);
      const pad = Math.min(6, pw * 0.04, ph * 0.04);
      const avail = Math.max(4, pw - 2 * pad);
      const longest = lines.reduce((a, s) => Math.max(a, s.length), 1);
      let size = Math.min(avail / (0.62 * longest), (ph - 2 * pad) / (lines.length * 1.5), 14);
      size = Math.max(1.6, size);
      const tx = ox + x + pad;
      const top = y + ph / 2 + (lines.length - 1) * size * 1.4 / 2;
      lines.forEach((ln, i) => {
        e += text("LABEL", tx, top - i * size * 1.4 - size / 2, size, ln);
      });
    }
  });
  return e;
}
function buildDxfFromSheets(sel, S, labels, extra = "") {
  let out = header();
  out += "0\nSECTION\n2\nENTITIES\n";
  const mx = S.nestFrom.includes("right");
  const my = S.nestFrom.includes("top");
  const GAP_X = 500;
  const GAP_Y = 400;
  let slot = 0;
  sel.forEach(({ sheet }) => {
    const SW = sheet.sheetW || S.sheetW;
    const SH = sheet.sheetH || S.sheetH;
    const UW = SW - 2 * S.sheetMargin;
    const UH = SH - 2 * S.sheetMargin;
    const grow = slot % DXF_GRID_ROWS;
    const gcol = Math.floor(slot / DXF_GRID_ROWS);
    const xOffset = gcol * (SW + GAP_X);
    const yOffset = -grow * (SH + GAP_Y);
    slot++;
    const shifted = {
      ...sheet,
      placed: sheet.placed.map((pp) => ({
        ...pp,
        x: S.sheetMargin + (mx ? UW - pp.x - pp.w : pp.x),
        y: S.sheetMargin + (my ? UH - pp.y - pp.h : pp.y)
      }))
    };
    let frame = "";
    frame += line("SHEET", 0, 0, SW, 0);
    frame += line("SHEET", SW, 0, SW, SH);
    frame += line("SHEET", SW, SH, 0, SH);
    frame += line("SHEET", 0, SH, 0, 0);
    if (labels) {
      const title = partMatName(S, { material: sheet.material, matId: sheet.matId }).replace("\xB7", "-");
      frame += text(
        "LABEL",
        0,
        SH + 40,
        46,
        `Sheet ${sheet.index + 1} - ${title} ${sheet.thickness}mm - ${SW}x${SH} - util ${(sheet.util * 100).toFixed(1)}% - ${sheet.placed.length} parts`
      );
    }
    const clamp2 = S.clampHoles === false ? "" : buildClampHoles(shifted, S);
    out += offsetEntities(frame, xOffset, yOffset);
    const body = buildDxfForSheet(shifted, labels, { bandMarkers: S.bandMarkers !== false });
    out += offsetEntities(body, xOffset, yOffset);
    out += offsetEntities(clamp2, xOffset, yOffset);
  });
  out += extra;
  out += "0\nENDSEC\n0\nEOF\n";
  return out;
}
var plyGroupMatch = (g, matId, defId) => g.matId === (matId ?? null) || g.matId === null && matId === defId;
function buildDxf(cabs, S, material, labels, ov = {}, matId, panels = [], rot = {}, skip = {}, size = {}) {
  const groups = nestParts(allParts(cabs, S, ov, panels, rot, skip, size), S).filter(
    (g) => (!material || g.material === material) && // veneer back follows the cabinet plywood — split per material just like plywood
    (material !== "plywood" && material !== "back" || plyGroupMatch(g, matId, S.defaultPlyId))
  );
  const sel = [];
  groups.forEach((g) => g.sheets.forEach((sheet) => sel.push({ key: g.key, sheet })));
  return buildDxfFromSheets(sel, S, labels, "");
}
function buildClampHoles(sheet, S) {
  const SW = sheet.sheetW || S.sheetW;
  const SH = sheet.sheetH || S.sheetH;
  const placed = sheet.placed;
  const isFree = (cx, cy, r3) => placed.every((p) => {
    const nx = Math.max(p.x, Math.min(cx, p.x + p.w));
    const ny = Math.max(p.y, Math.min(cy, p.y + p.h));
    return Math.hypot(cx - nx, cy - ny) > r3 + 5;
  });
  const R = 5;
  const cands = [];
  const edges = [20, SW / 6, SW / 3, SW / 2, 2 * SW / 3, 5 * SW / 6, SW - 20];
  const rows = [20, SH / 4, SH / 2, 3 * SH / 4, SH - 20];
  for (const x of edges) for (const y of rows) cands.push({ x, y });
  const holes = [];
  for (const c of cands) {
    if (holes.length >= 15) break;
    if (!isFree(c.x, c.y, R)) continue;
    if (holes.some((h) => Math.hypot(h.x - c.x, h.y - c.y) < 300)) continue;
    holes.push(c);
  }
  let e = "";
  for (const h of holes) e += circle("CLAMP_HOLES", h.x, h.y, R);
  return e;
}
function offsetEntities(fragment, dx, dy) {
  const lines = fragment.split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const code = lines[i];
    if ((code === "10" || code === "11") && i + 1 < lines.length) {
      out.push(code, String(parseFloat(lines[i + 1]) + dx));
      i++;
    } else if ((code === "20" || code === "21") && i + 1 < lines.length) {
      out.push(code, String(parseFloat(lines[i + 1]) + dy));
      i++;
    } else {
      out.push(code);
    }
  }
  return out.join("\n");
}

// tests/polyboard.regression.test.ts
var baseSettings = {
  ...JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
  manufacturingMethods: defaultManufacturingMethods(),
  activeMethodId: DEFAULT_METHOD_ID
};
{
  const cab = { ...makeCabinet("base", 600, 720, 560, "Std Base"), hasToeKick: true };
  const parts = generateCabinetParts(cab, baseSettings);
  const top = parts.find((p) => p.panelKey === "top");
  const sideL = parts.find((p) => p.panelKey === "side-L");
  const kickFront = parts.find((p) => p.panelKey === "kick-front");
  import_strict.default.ok(top && sideL && kickFront, "standard base with toe kick emits top, side-L, and toe kick front");
  import_strict.default.equal(top.w, 600 - 2 * baseSettings.bodyThk, "underpass top fits between side panels");
  import_strict.default.equal(sideL.h, 720 - baseSettings.kickHeight, "underpass side spans full carcass box height");
  import_strict.default.equal(
    parts.flatMap((p) => p.holes).filter((h) => h.kind === "fitting").length,
    0,
    "standard flush method emits zero fitting holes"
  );
  import_strict.default.equal(
    parts.flatMap((p) => p.grooves).filter((g) => g.kind === "back-groove").length,
    0,
    "applied back emits no back-groove channel"
  );
}
{
  const kitchenSettings = {
    ...baseSettings,
    activeMethodId: "method-grooved-kitchen"
  };
  const cab = { ...makeCabinet("base", 800, 720, 560, "Overpass Kitchen Base"), hasToeKick: true };
  const BH = 720 - kitchenSettings.kickHeight;
  const method = kitchenSettings.manufacturingMethods.find((m) => m.id === "method-grooved-kitchen");
  const joint = solveCarcassJoints(cab, kitchenSettings, method, BH, kitchenSettings.mdfThk, kitchenSettings.backThk);
  import_strict.default.equal(joint.topOver, true);
  import_strict.default.equal(joint.bottomOver, true);
  import_strict.default.equal(joint.topW, 800, "overpass top spans full cabinet width");
  import_strict.default.equal(joint.bottomW, 800, "overpass bottom spans full cabinet width");
  import_strict.default.equal(joint.sideH, BH - 2 * kitchenSettings.bodyThk, "sides shrink by top + bottom thickness");
  import_strict.default.equal(joint.backMode, "grooved");
  const parts = generateCabinetParts(cab, kitchenSettings);
  const sideL = parts.find((p) => p.panelKey === "side-L");
  const sideR = parts.find((p) => p.panelKey === "side-R");
  const top = parts.find((p) => p.panelKey === "top");
  const bottom = parts.find((p) => p.panelKey === "bottom");
  const back = parts.find((p) => p.name === "Back");
  import_strict.default.equal(top.w, 800);
  import_strict.default.equal(bottom.w, 800);
  import_strict.default.equal(sideL.h, BH - 2 * kitchenSettings.bodyThk);
  import_strict.default.ok(sideL.grooves.some((g) => g.kind === "back-groove"), "side-L has back-groove channel");
  import_strict.default.ok(sideR.grooves.some((g) => g.kind === "back-groove"), "side-R has back-groove channel");
  import_strict.default.ok(top.grooves.some((g) => g.kind === "back-groove"), "top has back-groove channel");
  import_strict.default.ok(bottom.grooves.some((g) => g.kind === "back-groove"), "bottom has back-groove channel");
  const insideW = 800 - 2 * kitchenSettings.bodyThk;
  const minExpectedBack = Math.min(insideW + 2 * joint.grooveDepthMm - 1, BH - 2 * kitchenSettings.bodyThk + 2 * joint.grooveDepthMm - 1);
  import_strict.default.equal(Math.min(back.w, back.h), minExpectedBack, "grooved back stretches cleanly into the side/top/bottom grooves");
  const fittingHoles = parts.flatMap((p) => p.holes).filter((h) => h.kind === "fitting");
  import_strict.default.ok(fittingHoles.length > 0, "overpass confirmat/cabineo method produces CNC fitting bores");
  const hw = fittingHardwareBom([cab], kitchenSettings);
  import_strict.default.ok(hw.some((r3) => r3.item.includes("Confirmat") && r3.qty > 0), "BOM counts Confirmat screws");
}
{
  const euroSettings = {
    ...baseSettings,
    activeMethodId: "method-euro-minifix"
  };
  const cab = { ...makeCabinet("base", 600, 720, 560, "Euro Cam Base"), hasToeKick: true };
  cab.panelOverrides = {
    "side-L": {
      band: { top: true, bottom: true, left: true, right: true },
      edgeThicknessMm: 2,
      frontInsetMm: 10,
      rearInsetMm: 5,
      grainLock: false
    }
  };
  const parts = generateCabinetParts(cab, euroSettings);
  const sideL = parts.find((p) => p.panelKey === "side-L");
  const sideR = parts.find((p) => p.panelKey === "side-R");
  import_strict.default.equal(sideL.edgeThicknessMm, 2, "PanelOverride custom edge gauge is applied");
  import_strict.default.deepEqual(sideL.band, { top: true, bottom: true, left: true, right: true }, "PanelOverride 4-edge banding wins");
  import_strict.default.equal(sideL.grain, false, "PanelOverride grainLock overrides default grain");
  import_strict.default.equal(sideL.w, sideR.w - 15, "PanelOverride frontInset (10) + rearInset (5) reduces side-L depth by 15mm");
  import_strict.default.ok(!parts.some((p) => p.panelKey === "kick-front"), "legs plinth mode omits plywood kick box parts");
  const hw = fittingHardwareBom([cab], euroSettings);
  import_strict.default.ok(hw.some((r3) => r3.item.includes("Minifix") && r3.qty > 0), "Minifix cams are summed into BOM");
  import_strict.default.ok(hw.some((r3) => r3.item.includes("Wood Dowel") && r3.qty > 0), "paired wood dowels are summed into BOM");
  import_strict.default.ok(hw.some((r3) => r3.item.includes("Adjustable Plinth Leg") && r3.qty === 4), "4 plinth legs are added for <850mm base");
}
{
  const migrated = migrateManufacturingMethods(void 0);
  import_strict.default.ok(migrated.length >= 4 && migrated.some((m) => m.id === DEFAULT_METHOD_ID), "method migration populates defaults cleanly");
}
{
  const room = applyRoomPreset("u-shape");
  import_strict.default.equal(room.walls.length, 3, "U-shape room preset creates 3 architectural walls");
  room.fillers.push({
    id: "f-1",
    label: "Left Scribe",
    x: 0,
    y: 0,
    z: 0,
    width: 60,
    height: 720,
    depth: 560,
    mat: "plywood"
  });
  const sink = { ...makeCabinet("sinkBase", 800, 720, 560, "Sink-01"), hasToeKick: true };
  sink.plan = { x: 60, z: 0 };
  const hob = makeCabinet("cooktopBase", 800, 720, 560, "Hob-01");
  hob.plan = { x: 860, z: 0 };
  const returnedCab = makeCabinet("base", 600, 720, 560, "Return-01");
  returnedCab.plan = { x: 1800, z: 400, rotDeg: 90 };
  const slabs = computeAutoCountertopRuns([sink, hob, returnedCab], room);
  import_strict.default.equal(slabs.length, 2, "adjacent base cabinets merge into one slab, separate Z/X run forms second slab");
  import_strict.default.equal(slabs[0].width, 1600, "merged sink + hob slab spans combined width");
  import_strict.default.equal(slabs[0].cutouts.length, 2, "sink and cooktop bases auto-generate countertop cutouts");
  const project = {
    name: "Kitchen Test",
    client: "",
    ref: "KT-01",
    notes: "",
    room
  };
  const roomParts = generateRoomParts(project, [sink, hob], baseSettings);
  import_strict.default.ok(roomParts.some((p) => p.name === "Left Scribe"), "room filler emits cuttable panel");
  import_strict.default.ok(roomParts.some((p) => p.name.startsWith("Countertop Slab")), "countertop slab enters project parts");
  import_strict.default.ok(roomParts.some((p) => p.name.startsWith("Continuous Plinth Fascia")), "continuous plinth strip emits cuttable strip");
  const legacyCount = allPartsMerged([sink, hob], baseSettings).length;
  const mergedWithRoom = allProjectPartsMerged([sink, hob], baseSettings, project);
  import_strict.default.ok(mergedWithRoom.length > legacyCount, "allProjectPartsMerged includes cabinet parts plus room parts");
}
{
  const euroSettings = {
    ...baseSettings,
    activeMethodId: "method-euro-minifix"
  };
  const cab = makeCabinet("base", 600, 720, 560, "CAM Test");
  const parts = generateCabinetParts(cab, euroSettings);
  const top = parts.find((p) => p.panelKey === "top");
  const tp = generateToolpaths(top, euroSettings.machineProfiles[0]);
  import_strict.default.ok(tp.some((op) => op.kind === "hole"), "fitting bores map to CAM drill ops");
  import_strict.default.ok(tp.some((op) => op.kind === "groove"), "back-groove maps to CAM groove op");
  const dxf = buildDxf([cab], euroSettings, "plywood", true);
  import_strict.default.ok(dxf.includes("FITTING_HOLES"), "DXF export puts fitting bores on FITTING_HOLES layer");
  import_strict.default.ok(dxf.includes("ENTITIES") && dxf.includes("ENDSEC"), "DXF export succeeds with fitting bores and back-grooves");
}
console.log("PASS polyboard: methods, overpass/underpass joints, grooved backs, panel overrides, fittings BOM, and room mode");
{
  const wsMethod = baseSettings.manufacturingMethods.find((m) => m.id === WORKSHOP_METHOD_ID);
  import_strict.default.ok(wsMethod, "built-in Workshop 16.5mm White method exists");
  import_strict.default.equal(WORKSHOP_165_SNAPSHOT.bodyThk, 16.5);
  import_strict.default.equal(WORKSHOP_165_SNAPSHOT.dividerDeduct, 33);
  import_strict.default.equal(WORKSHOP_165_SNAPSHOT.shelfHoleCenter, 39);
  import_strict.default.equal(WORKSHOP_165_SNAPSHOT.shelfHoleSpacing, 32);
  import_strict.default.equal(WORKSHOP_165_SNAPSHOT.shelfHolesPerSide, 3);
  const jsonPath = (0, import_node_path.resolve)(process.cwd(), "public/assets/aistudio/1______a79645c5.json");
  const rawJson = (0, import_node_fs.readFileSync)(jsonPath, "utf8");
  const imported = extractMethodFromProjectJson(rawJson, "Imported 16.5 White", 8);
  import_strict.default.ok(imported.method && !imported.error, "extractMethodFromProjectJson parses uploaded project JSON cleanly");
  import_strict.default.equal(imported.method.workshopSettings?.bodyThk, 16.5);
  import_strict.default.equal(imported.method.workshopSettings?.mdfThk, 19);
  import_strict.default.equal(imported.method.workshopSettings?.backThk, 5);
  import_strict.default.equal(imported.method.workshopSettings?.dividerDeduct, 33);
  import_strict.default.equal(imported.method.workshopSettings?.plyName, "Polyboard WHITE");
  const wsSettings = applyMethodWorkshopSettings(baseSettings, imported.method);
  import_strict.default.equal(wsSettings.bodyThk, 16.5);
  import_strict.default.equal(wsSettings.dividerDeduct, 33);
  import_strict.default.equal(wsSettings.shelfHoleCenter, 39);
  import_strict.default.equal(wsSettings.shelfHolesPerSide, 3);
}
{
  const jsonPath = (0, import_node_path.resolve)(process.cwd(), "public/assets/aistudio/1______a79645c5.json");
  const projectJson = JSON.parse((0, import_node_fs.readFileSync)(jsonPath, "utf8").replace(/^\uFEFF/, ""));
  const cab9 = projectJson.cabinets[8];
  import_strict.default.ok(cab9 && cab9.width === 750 && cab9.height === 1800, "Cabinet #9 loaded from uploaded JSON");
  const migratedSettings = {
    ...baseSettings,
    ...projectJson.settings,
    manufacturingMethods: migrateManufacturingMethods(projectJson.settings.manufacturingMethods),
    activeMethodId: WORKSHOP_METHOD_ID
  };
  const parts = generateCabinetParts(cab9, migratedSettings);
  const sideL = parts.find((p) => p.name === "Side panel L");
  const div = parts.find((p) => p.name === "Vertical divider R1C1");
  import_strict.default.ok(sideL && div, "Cabinet #9 generates both Side panel L and Vertical divider R1C1");
  import_strict.default.equal(sideL.band.right, true, "Side panel L front edge is on RIGHT");
  import_strict.default.equal(div.band.left, true, "Vertical divider R1C1 front edge is on LEFT (opposite Side panel L)");
  import_strict.default.equal(!!div.band.right, false, "Vertical divider R1C1 rear edge is NOT front-banded");
  const sideShelfYs = [...new Set(sideL.holes.filter((h) => h.kind === "shelf").map((h) => h.y))].sort((a, b) => a - b);
  const divShelfYs = [...new Set(div.holes.filter((h) => h.kind === "shelf").map((h) => h.y))].sort((a, b) => a - b);
  import_strict.default.equal(sideShelfYs.length, 4);
  import_strict.default.equal(divShelfYs.length, 4);
  for (let i = 0; i < 4; i++) {
    import_strict.default.ok(Math.abs(sideShelfYs[i] - 16.5 - divShelfYs[i]) < 0.25, `shelf ${i + 1} divider Y matches Side L in cabinet coords`);
  }
  import_strict.default.ok(Math.abs(divShelfYs[0] - (div.h - divShelfYs[3])) < 0.25, "Vertical divider shelf grid has symmetric top & bottom margins");
  const sideLFromFront = sideL.w - Math.max(...sideL.holes.filter((h) => h.kind === "shelf").map((h) => h.x));
  const divFromFront = Math.min(...div.holes.filter((h) => h.kind === "shelf").map((h) => h.x));
  import_strict.default.ok(Math.abs(sideLFromFront - divFromFront) < 0.25, "Vertical divider shelf pin distance from front edge equals Side panel L");
  const shortSettings = applyMethodWorkshopSettings(baseSettings, baseSettings.manufacturingMethods.find((m) => m.id === WORKSHOP_METHOD_ID));
  const shortCab = makeCabinet("custom", 750, 340, 500, "Short Div Cab");
  shortCab.hasFronts = false;
  shortCab.hasBack = true;
  shortCab.rows = [
    {
      id: "r1",
      h: 340,
      columns: [
        mkColumn({ shelves: 1, w: 400 }),
        mkColumn({ shelves: 0, w: 200 })
      ]
    }
  ];
  const shortParts = generateCabinetParts(shortCab, shortSettings);
  const shortDiv = shortParts.find((p) => p.name === "Vertical divider R1C1");
  import_strict.default.ok(shortDiv && shortDiv.h < 330, `short divider height ${shortDiv?.h} < 330mm`);
  const shortDivYs = shortDiv.holes.filter((h) => h.kind === "shelf").map((h) => h.y);
  const avgShortY = shortDivYs.reduce((a, b) => a + b, 0) / shortDivYs.length;
  import_strict.default.ok(Math.abs(avgShortY - shortDiv.h / 2) < 0.25, `short divider (<330mm) single shelf centers on h/2 (${shortDiv.h / 2}), got ${avgShortY}`);
  const extracted = extractMethodFromCabinet(cab9, migratedSettings, "Cab 9 Method");
  import_strict.default.equal(extracted.name, "Cab 9 Method");
  import_strict.default.equal(extracted.workshopSettings?.bodyThk, 16.5);
}
{
  const alcove = buildFromCatalogPreset("wardrobe-split-shelf-alcove", {}, [], baseSettings);
  const hiddenTower = buildFromCatalogPreset("wardrobe-hidden-drawers-tower", {}, [alcove], baseSettings);
  const bookcase = buildFromCatalogPreset("tall-bookcase-display", {}, [alcove, hiddenTower], baseSettings);
  const media = buildFromCatalogPreset("media-floating-console", {}, [alcove, hiddenTower, bookcase], baseSettings);
  import_strict.default.ok(alcove && hiddenTower && bookcase && media, "all 4 Khazana presets build valid cabinets");
  import_strict.default.equal(alcove.rows[0]?.columns.length, 2, "Wardrobe Split Shelf + 200mm Alcove creates 2 columns");
  import_strict.default.equal(alcove.rows[0]?.columns[1]?.w, 200, "Second alcove column is 200mm wide");
  const cab1 = { ...alcove, layout: { x: 0, y: 0 }, plan: { x: 0, z: 0 } };
  const snapFlush = snapCabinetNextInRun(hiddenTower, [cab1], true);
  import_strict.default.equal(snapFlush.layoutX, cab1.width, "flush snap places next cabinet at exact right edge without gap");
  import_strict.default.equal(snapFlush.planX, cab1.width);
  const snapGap = snapCabinetNextInRun(hiddenTower, [cab1], false);
  import_strict.default.equal(snapGap.layoutX, cab1.width + 4, "non-flush snap keeps legacy 4mm gap");
}
{
  const wsSettings = applyMethodWorkshopSettings(baseSettings, baseSettings.manufacturingMethods.find((m) => m.id === WORKSHOP_METHOD_ID));
  const cab = buildFromCatalogPreset("wardrobe-split-shelf-alcove", {}, [], wsSettings);
  const lbl = labelsHtml([cab], wsSettings);
  import_strict.default.ok(lbl.includes('shape-rendering="crispEdges"'), "labelsHtml embeds deterministic offline SVG matrix barcode");
  import_strict.default.ok(lbl.includes("FRONT: LEFT (opp Side L)"), "labelsHtml flags Vertical divider opposite-Side-L front datum");
  const shop = shopDrawingHtml([cab], wsSettings, { name: "Villa Test", client: "Client A", ref: "V-1", notes: "" });
  import_strict.default.ok(shop.includes("Shop Drawing"), "shopDrawingHtml emits shop drawing sheet");
  import_strict.default.ok(shop.includes("Vertical divider R1C1"), "shopDrawingHtml boring table includes Vertical divider R1C1");
  const quote = clientQuoteHtml([cab], wsSettings, {
    project: {
      name: "Quote Test",
      client: "Client B",
      ref: "Q-9",
      notes: "",
      bomCurrency: "USD",
      bomUnitCosts: {
        "Materials::Polyboard WHITE (2440\xD71220)::sheets": 100
      }
    },
    markupPct: 25,
    deliveryFee: 50,
    installFee: 150,
    quoteNotes: "Valid for 14 days"
  });
  import_strict.default.ok(quote.includes("Client Cabinetry Quote"), "clientQuoteHtml emits commercial client proposal");
  import_strict.default.ok(quote.includes("Valid for 14 days"), "clientQuoteHtml embeds quote notes");
  import_strict.default.ok(quote.includes("Fabrication & Margin (25%)"), "clientQuoteHtml displays configured markup percentage");
}
console.log("PASS polyboard: workshop 16.5mm method, cab #9 divider alignment/centering, Khazana presets, shop drawing & client quote");
