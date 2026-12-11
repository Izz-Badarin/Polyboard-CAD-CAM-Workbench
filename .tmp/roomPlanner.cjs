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

// tests/roomPlanner.regression.test.ts
var import_strict = __toESM(require("node:assert/strict"), 1);

// src/lib/atcTools.ts
var ATC_TDB_TOOL_LIBRARY_ID = "atc-tools-tdb-v2";
var ATC_OPERATION_TOOLING_RULES_ID = "atc-t5-clear-t4-cut-configurable-clamp-v5";
var ATC_T4_CUT_TOOL_NUMBER = 4;
var ATC_T5_TOOL_NUMBER = 5;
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
function migrateRoomConfig(raw) {
  const def = defaultRoomConfig(raw?.preset ?? "straight");
  if (!raw || typeof raw !== "object") return def;
  const walls = Array.isArray(raw.walls) && raw.walls.length ? raw.walls.filter((w) => w && Number.isFinite(w.x1) && Number.isFinite(w.y1) && Number.isFinite(w.x2) && Number.isFinite(w.y2)).map((w, i) => ({
    id: w.id || `wall-${i + 1}`,
    label: w.label || `Wall ${i + 1}`,
    x1: w.x1,
    y1: w.y1,
    x2: w.x2,
    y2: w.y2,
    height: Number.isFinite(w.height) && w.height > 200 ? w.height : 2400,
    thickness: Number.isFinite(w.thickness) && w.thickness >= 20 ? w.thickness : 120
  })) : def.walls;
  const wallMap = new Map(walls.map((w) => [w.id, w]));
  const openings = Array.isArray(raw.openings) ? raw.openings.filter((op) => op && typeof op.wallId === "string" && wallMap.has(op.wallId)).map((op, i) => {
    const wall = wallMap.get(op.wallId);
    const wallLen = Math.max(100, Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1));
    const kind = op.kind === "window" || op.kind === "archway" ? op.kind : "door";
    const widthMm = Number.isFinite(op.widthMm) && op.widthMm >= 300 ? Math.min(op.widthMm, wallLen - 20) : kind === "window" ? 1200 : 900;
    const maxOffset = Math.max(0, wallLen - widthMm);
    const offsetMm = Number.isFinite(op.offsetMm) ? Math.max(0, Math.min(maxOffset, op.offsetMm)) : Math.max(0, (wallLen - widthMm) / 2);
    const heightMm = Number.isFinite(op.heightMm) && op.heightMm >= 300 ? Math.min(op.heightMm, wall.height) : kind === "window" ? 1100 : 2100;
    const sillMm = Number.isFinite(op.sillMm) && op.sillMm >= 0 ? Math.min(op.sillMm, Math.max(0, wall.height - heightMm)) : kind === "window" ? 900 : 0;
    return {
      id: op.id || `opening-${i + 1}`,
      wallId: op.wallId,
      kind,
      offsetMm: Math.round(offsetMm),
      widthMm: Math.round(widthMm),
      heightMm: Math.round(heightMm),
      sillMm: Math.round(sillMm),
      swing: op.swing === "right" || op.swing === "double" ? op.swing : "left",
      openInward: op.openInward ?? true,
      label: op.label
    };
  }) : [];
  const fillers = Array.isArray(raw.fillers) ? raw.fillers.filter((f) => f && Number.isFinite(f.width) && f.width > 0 && Number.isFinite(f.height) && f.height > 0) : [];
  const ct = raw.countertop;
  return {
    preset: raw.preset ?? def.preset,
    walls,
    openings,
    fillers,
    countertop: {
      enabled: ct?.enabled ?? def.countertop.enabled,
      autoFromBase: ct?.autoFromBase ?? def.countertop.autoFromBase,
      thickness: Number.isFinite(ct?.thickness) && (ct.thickness ?? 0) >= 10 ? ct.thickness : def.countertop.thickness,
      frontOverhang: Number.isFinite(ct?.frontOverhang) && (ct.frontOverhang ?? 0) >= 0 ? ct.frontOverhang : def.countertop.frontOverhang,
      sideOverhang: Number.isFinite(ct?.sideOverhang) && (ct.sideOverhang ?? 0) >= 0 ? ct.sideOverhang : def.countertop.sideOverhang,
      backsplashH: Number.isFinite(ct?.backsplashH) && (ct.backsplashH ?? 0) >= 0 ? ct.backsplashH : def.countertop.backsplashH,
      materialName: ct?.materialName?.trim() || def.countertop.materialName,
      color: ct?.color || def.countertop.color,
      cutouts: Array.isArray(ct?.cutouts) ? ct.cutouts : []
    },
    continuousPlinth: raw.continuousPlinth ?? def.continuousPlinth,
    snapToWall: raw.snapToWall ?? def.snapToWall,
    snapToNeighbor: raw.snapToNeighbor ?? def.snapToNeighbor,
    snapToGrid: raw.snapToGrid ?? def.snapToGrid,
    snapGridMm: Number.isFinite(raw.snapGridMm) && (raw.snapGridMm ?? 0) >= 1 ? raw.snapGridMm : def.snapGridMm,
    cabinetClearanceMm: Number.isFinite(raw.cabinetClearanceMm) && (raw.cabinetClearanceMm ?? 0) >= 0 ? raw.cabinetClearanceMm : def.cabinetClearanceMm,
    showWallsIn3D: raw.showWallsIn3D ?? def.showWallsIn3D,
    showCountertopIn3D: raw.showCountertopIn3D ?? def.showCountertopIn3D,
    showDimensions: raw.showDimensions ?? def.showDimensions
  };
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
var DEFAULT_SLIDE_CM = 50;
var DRAWER_HOLE_PATTERNS = {
  25: [39, 71, 167, 231],
  30: [39, 71, 167, 231],
  35: [39, 71, 167, 231],
  40: [39, 71, 167, 263],
  45: [39, 71, 167, 263],
  50: [39, 71, 263, 341]
};
function getDrawerHolePattern(slideDepthCm) {
  const d = Math.round(slideDepthCm);
  if (DRAWER_HOLE_PATTERNS[d]) return DRAWER_HOLE_PATTERNS[d];
  const lower = [...AVAILABLE_DRAWER_DEPTHS].reverse().find((x) => x <= d);
  return DRAWER_HOLE_PATTERNS[lower ?? AVAILABLE_DRAWER_DEPTHS[0]];
}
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
var HINGE_BRANDS = ["Blum Clip Top", "Blum Clip Top Blumotion", "Universal 35mm"];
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

// src/lib/roomPlanner.ts
function footprint(cabinet) {
  const rotation = ((cabinet.plan?.rotDeg ?? 0) % 360 + 360) % 360;
  const swapped = Math.round(rotation / 90) % 2 !== 0;
  return {
    x: cabinet.plan?.x ?? cabinet.layout?.x ?? 0,
    z: cabinet.plan?.z ?? 0,
    width: swapped ? cabinet.depth : cabinet.width,
    depth: swapped ? cabinet.width : cabinet.depth
  };
}
function getRoomDimensions(room2) {
  const walls = room2.walls.filter(
    (wall) => [wall.x1, wall.y1, wall.x2, wall.y2, wall.height].every(Number.isFinite)
  );
  if (!walls.length) return { width: 3600, depth: 3e3, height: 2400 };
  const xs = walls.flatMap((wall) => [wall.x1, wall.x2]);
  const zs = walls.flatMap((wall) => [wall.y1, wall.y2]);
  const width = Math.max(...xs) - Math.min(...xs);
  const depth = Math.max(...zs) - Math.min(...zs);
  return {
    width: width >= 500 ? width : 3600,
    depth: depth >= 500 ? depth : 3e3,
    height: Math.max(500, ...walls.map((wall) => wall.height))
  };
}
function createRectangularRoom(room2, { width, depth, height }) {
  const values = [width, depth, height];
  if (values.some((value) => !Number.isFinite(value) || value < 500 || value > 5e4)) {
    throw new RangeError("Room width, depth, and height must be between 500 mm and 50,000 mm.");
  }
  const thickness = room2.walls.find((wall2) => Number.isFinite(wall2.thickness) && wall2.thickness >= 20)?.thickness ?? 120;
  const wall = (id, label, x1, y1, x2, y2) => ({
    id,
    label,
    x1,
    y1,
    x2,
    y2,
    height: Math.round(height),
    thickness
  });
  return {
    ...room2,
    preset: "custom",
    walls: [
      wall("room-front", "Front wall", 0, 0, Math.round(width), 0),
      wall("room-right", "Right wall", Math.round(width), 0, Math.round(width), Math.round(depth)),
      wall("room-back", "Back wall", Math.round(width), Math.round(depth), 0, Math.round(depth)),
      wall("room-left", "Left wall", 0, Math.round(depth), 0, 0)
    ]
  };
}
function findRoomPlacement(cabinet, cabinets, room2, grid = 100) {
  if (!Number.isFinite(grid) || grid < 1) throw new RangeError("Placement grid must be at least 1 mm.");
  const { width, depth } = getRoomDimensions(room2);
  const target = footprint({ ...cabinet, plan: { ...cabinet.plan, x: 0, z: 0 } });
  const occupied = cabinets.map(footprint);
  for (let z = 0; z + target.depth <= depth; z += grid) {
    for (let x = 0; x + target.width <= width; x += grid) {
      const overlaps = occupied.some(
        (part) => x < part.x + part.width && x + target.width > part.x && z < part.z + part.depth && z + target.depth > part.z
      );
      if (!overlaps) return { x, z, fits: true };
    }
  }
  return { x: 0, z: 0, fits: false };
}
function autoArrangeRoomCabinets(cabinets, room2, grid = 100) {
  const arranged = [];
  const unplacedIds = [];
  const byId = /* @__PURE__ */ new Map();
  const largestFirst = [...cabinets].sort(
    (a, b) => b.width * b.depth - a.width * a.depth
  );
  for (const cabinet of largestFirst) {
    const placement = findRoomPlacement(cabinet, arranged, room2, grid);
    if (!placement.fits) {
      unplacedIds.push(cabinet.id);
      continue;
    }
    const updated = {
      ...cabinet,
      plan: { ...cabinet.plan, x: placement.x, z: placement.z },
      layout: { x: placement.x, y: 0 }
    };
    arranged.push(updated);
    byId.set(updated.id, updated);
  }
  if (unplacedIds.length) return { cabinets, unplacedIds };
  return { cabinets: cabinets.map((cabinet) => byId.get(cabinet.id) ?? cabinet), unplacedIds };
}
function getRoomPlacementIssues(cabinets, room2) {
  const { width, depth } = getRoomDimensions(room2);
  const placed = cabinets.map((cabinet) => ({ cabinet, ...footprint(cabinet) }));
  const issues = [];
  for (let i = 0; i < placed.length; i++) {
    const current = placed[i];
    if (![current.x, current.z, current.width, current.depth].every(Number.isFinite) || current.width <= 0 || current.depth <= 0 || current.x < 0 || current.z < 0 || current.x + current.width > width || current.z + current.depth > depth) {
      issues.push({
        cabinetId: current.cabinet.id,
        kind: "outside-room",
        message: `${current.cabinet.name} has an invalid footprint or extends beyond the room boundary.`
      });
    }
    for (let j = i + 1; j < placed.length; j++) {
      const other = placed[j];
      if (current.x < other.x + other.width && current.x + current.width > other.x && current.z < other.z + other.depth && current.z + current.depth > other.z) {
        issues.push({
          cabinetId: current.cabinet.id,
          kind: "overlap",
          message: `${current.cabinet.name} overlaps ${other.cabinet.name}.`
        });
      }
    }
  }
  return issues;
}
function canPlaceRoomCabinet(candidate, cabinets, room2) {
  const { width, depth } = getRoomDimensions(room2);
  const candidateFootprint = footprint(candidate);
  if (![candidateFootprint.x, candidateFootprint.z, candidateFootprint.width, candidateFootprint.depth].every(Number.isFinite) || candidateFootprint.width <= 0 || candidateFootprint.depth <= 0 || candidateFootprint.x < 0 || candidateFootprint.z < 0 || candidateFootprint.x + candidateFootprint.width > width || candidateFootprint.z + candidateFootprint.depth > depth) return false;
  return cabinets.filter((cabinet) => cabinet.id !== candidate.id).every((cabinet) => {
    const other = footprint(cabinet);
    if (![other.x, other.z, other.width, other.depth].every(Number.isFinite) || other.width <= 0 || other.depth <= 0) return false;
    return candidateFootprint.x >= other.x + other.width || candidateFootprint.x + candidateFootprint.width <= other.x || candidateFootprint.z >= other.z + other.depth || candidateFootprint.z + candidateFootprint.depth <= other.z;
  });
}
function cabinetFootprint(cabinet) {
  const rotDeg = ((cabinet.plan?.rotDeg ?? 0) % 360 + 360) % 360;
  const swapped = Math.round(rotDeg / 90) % 2 !== 0;
  return {
    x: cabinet.plan?.x ?? cabinet.layout?.x ?? 0,
    z: cabinet.plan?.z ?? 0,
    width: swapped ? cabinet.depth : cabinet.width,
    depth: swapped ? cabinet.width : cabinet.depth,
    rotDeg
  };
}
function wallLength(wall) {
  return Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
}
function roomPolygonCentroid(walls) {
  if (!walls.length) return { x: 1800, y: 1500 };
  const pts = walls.flatMap((w) => [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]);
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}
function createLShapeRoom(room2, opts) {
  const W = Math.max(1200, Math.min(5e4, Math.round(opts.width)));
  const D = Math.max(1200, Math.min(5e4, Math.round(opts.depth)));
  const wCut = Math.max(600, Math.min(W - 600, Math.round(opts.wingWidth ?? W * 0.45)));
  const dCut = Math.max(600, Math.min(D - 600, Math.round(opts.wingDepth ?? D * 0.45)));
  const H = Math.max(500, Math.min(1e4, Math.round(opts.height)));
  const T = room2.walls.find((w) => Number.isFinite(w.thickness) && w.thickness >= 20)?.thickness ?? 120;
  const pts = [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: D },
    { x: wCut, y: D },
    { x: wCut, y: dCut },
    { x: 0, y: dCut }
  ];
  const walls = pts.map((p, i) => {
    const next = pts[(i + 1) % pts.length];
    return {
      id: `wall-l-${i + 1}`,
      label: `Wall ${i + 1}`,
      x1: p.x,
      y1: p.y,
      x2: next.x,
      y2: next.y,
      height: H,
      thickness: T
    };
  });
  return { ...room2, preset: "l-shape", walls, openings: [] };
}
function createUShapeRoom(room2, opts) {
  const W = Math.max(1800, Math.min(5e4, Math.round(opts.width)));
  const D = Math.max(1500, Math.min(5e4, Math.round(opts.depth)));
  const H = Math.max(500, Math.min(1e4, Math.round(opts.height)));
  const T = room2.walls.find((w) => Number.isFinite(w.thickness) && w.thickness >= 20)?.thickness ?? 120;
  const sideWing = Math.max(600, Math.round((W - (opts.alcoveWidth ?? W * 0.42)) / 2));
  const bayDepth = Math.max(600, Math.min(D - 600, Math.round(opts.alcoveDepth ?? D * 0.48)));
  const pts = [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: D },
    { x: W - sideWing, y: D },
    { x: W - sideWing, y: bayDepth },
    { x: sideWing, y: bayDepth },
    { x: sideWing, y: D },
    { x: 0, y: D }
  ];
  const walls = pts.map((p, i) => {
    const next = pts[(i + 1) % pts.length];
    return {
      id: `wall-u-${i + 1}`,
      label: `Wall ${i + 1}`,
      x1: p.x,
      y1: p.y,
      x2: next.x,
      y2: next.y,
      height: H,
      thickness: T
    };
  });
  return { ...room2, preset: "u-shape", walls, openings: [] };
}
function createPolygonRoom(room2, points, height = 2400) {
  if (points.length < 3) return room2;
  const H = Math.max(500, Math.min(1e4, Math.round(height)));
  const T = room2.walls.find((w) => Number.isFinite(w.thickness) && w.thickness >= 20)?.thickness ?? 120;
  const walls = points.map((p, i) => {
    const next = points[(i + 1) % points.length];
    return {
      id: `wall-poly-${i + 1}`,
      label: `Wall ${i + 1}`,
      x1: Math.round(p.x),
      y1: Math.round(p.y),
      x2: Math.round(next.x),
      y2: Math.round(next.y),
      height: H,
      thickness: T
    };
  });
  return { ...room2, preset: "custom", walls, openings: [] };
}
function detectClosedRoomLoop(walls, tolMm = 20) {
  if (walls.length < 3) return null;
  const remaining = [...walls];
  const first2 = remaining.shift();
  const poly = [{ x: first2.x1, y: first2.y1 }, { x: first2.x2, y: first2.y2 }];
  let guard = 0;
  while (remaining.length > 0 && guard++ < 64) {
    const tip = poly[poly.length - 1];
    let matchIdx = -1;
    let flip = false;
    for (let i = 0; i < remaining.length; i++) {
      const w = remaining[i];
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
    const nextWall = remaining.splice(matchIdx, 1)[0];
    const endPt = flip ? { x: nextWall.x1, y: nextWall.y1 } : { x: nextWall.x2, y: nextWall.y2 };
    if (remaining.length === 0) {
      if (Math.hypot(endPt.x - poly[0].x, endPt.y - poly[0].y) <= tolMm) {
        return poly;
      }
      return null;
    }
    poly.push(endPt);
  }
  return null;
}
function clampOpeningToWall(opening, wall) {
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
    sillMm
  };
}
function createRoomOpening(wall, kind, offsetMm) {
  const len = Math.max(100, wallLength(wall));
  const defWidth = kind === "window" ? Math.min(1200, Math.round(len * 0.6)) : kind === "archway" ? Math.min(1100, Math.round(len * 0.6)) : Math.min(900, Math.round(len * 0.6));
  const rawOffset = offsetMm ?? Math.max(0, (len - defWidth) / 2);
  const opening = {
    id: `open-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    wallId: wall.id,
    kind,
    offsetMm: rawOffset,
    widthMm: defWidth,
    heightMm: kind === "window" ? 1100 : 2100,
    sillMm: kind === "window" ? 900 : 0,
    swing: kind === "door" ? "left" : void 0,
    openInward: true,
    label: kind === "door" ? "Door" : kind === "window" ? "Window" : "Archway"
  };
  return clampOpeningToWall(opening, wall);
}
function resizeWallSegment(room2, wallId, newLengthMm, anchor = "start", moveConnected = true) {
  const target = room2.walls.find((w) => w.id === wallId);
  if (!target || !Number.isFinite(newLengthMm) || newLengthMm < 200) return room2;
  const curLen = wallLength(target);
  if (curLen < 1) return room2;
  const ux = (target.x2 - target.x1) / curLen;
  const uy = (target.y2 - target.y1) / curLen;
  const oldPt = anchor === "start" ? { x: target.x2, y: target.y2 } : { x: target.x1, y: target.y1 };
  const newPt = anchor === "start" ? { x: Math.round(target.x1 + ux * newLengthMm), y: Math.round(target.y1 + uy * newLengthMm) } : { x: Math.round(target.x2 - ux * newLengthMm), y: Math.round(target.y2 - uy * newLengthMm) };
  const dx = newPt.x - oldPt.x;
  const dy = newPt.y - oldPt.y;
  const nextWalls = room2.walls.map((w) => {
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
  const nextOpenings = (room2.openings ?? []).map((op) => {
    const w = wallMap.get(op.wallId);
    return w ? clampOpeningToWall(op, w) : op;
  });
  return { ...room2, preset: "custom", walls: nextWalls, openings: nextOpenings };
}
function snapCabinetInRoom(cabinet, rawX, rawZ, cabinets, room2, opts) {
  let rotDeg = ((opts?.currentRotDeg ?? cabinet.plan?.rotDeg ?? 0) % 360 + 360) % 360;
  let swapped = Math.round(rotDeg / 90) % 2 !== 0;
  let w = swapped ? cabinet.depth : cabinet.width;
  let d = swapped ? cabinet.width : cabinet.depth;
  const gridStep = room2.snapToGrid !== false ? Math.max(1, room2.snapGridMm ?? 25) : 1;
  const clearance = Math.max(0, room2.cabinetClearanceMm ?? 0);
  const WALL_SNAP_TOL = 120;
  const NEIGHBOR_SNAP_TOL = 95;
  const guides = [];
  let x = Math.round(rawX / gridStep) * gridStep;
  let z = Math.round(rawZ / gridStep) * gridStep;
  let wallId = cabinet.plan?.wallId;
  let snappedTo;
  const others = cabinets.filter((c) => c.id !== cabinet.id).map((c) => ({ cab: c, ...cabinetFootprint(c) }));
  if (room2.snapToWall && room2.walls.length > 0) {
    const CORNER_SNAP_TOL = 65;
    const cx = rawX + w / 2;
    const cz = rawZ + d / 2;
    const centroid = roomPolygonCentroid(room2.walls);
    let bestH = null;
    let bestV = null;
    for (const wall of room2.walls) {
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
            wall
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
            wall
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
  if (room2.snapToNeighbor && others.length > 0) {
    let bestXDist = NEIGHBOR_SNAP_TOL;
    let snappedXVal = null;
    let snappedXGuide = null;
    let bestZDist = NEIGHBOR_SNAP_TOL;
    let snappedZVal = null;
    let snappedZGuide = null;
    for (const o of others) {
      const zOverlap = z < o.z + o.depth + 80 && z + d > o.z - 80;
      const xOverlap = x < o.x + o.width + 80 && x + w > o.x - 80;
      if (zOverlap) {
        const snapRight = o.x + o.width + clearance;
        if (Math.abs(x - snapRight) < bestXDist) {
          bestXDist = Math.abs(x - snapRight);
          snappedXVal = snapRight;
          snappedXGuide = { x1: o.x + o.width, y1: Math.min(z, o.z), x2: o.x + o.width, y2: Math.max(z + d, o.z + o.depth), kind: "neighbor" };
          snappedTo = snappedTo ? `${snappedTo} + ${o.cab.name}` : o.cab.name;
        }
        const snapLeft = o.x - w - clearance;
        if (Math.abs(x - snapLeft) < bestXDist) {
          bestXDist = Math.abs(x - snapLeft);
          snappedXVal = snapLeft;
          snappedXGuide = { x1: o.x, y1: Math.min(z, o.z), x2: o.x, y2: Math.max(z + d, o.z + o.depth), kind: "neighbor" };
          snappedTo = snappedTo ? `${snappedTo} + ${o.cab.name}` : o.cab.name;
        }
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
function computeCabinetDistances(target, cabinets, room2) {
  const fp = cabinetFootprint(target);
  const midY = fp.z + fp.depth / 2;
  const midX = fp.x + fp.width / 2;
  let leftMm = null;
  let leftLabel = "Wall";
  let leftLine = null;
  let rightMm = null;
  let rightLabel = "Wall";
  let rightLine = null;
  let backMm = null;
  let backLabel = "Wall";
  let backLine = null;
  let frontMm = null;
  let frontLabel = "Wall";
  let frontLine = null;
  for (const wall of room2.walls) {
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
    frontLine
  };
}
function detectRoomIssuesExtended(cabinets, room2) {
  const baseIssues = getRoomPlacementIssues(cabinets, room2).map((issue, i) => ({
    id: `base-${issue.cabinetId}-${i}`,
    cabinetId: issue.cabinetId,
    kind: issue.kind,
    severity: "err",
    message: issue.message
  }));
  const openings = room2.openings ?? [];
  if (!openings.length) return baseIssues;
  const wallMap = new Map(room2.walls.map((w) => [w.id, w]));
  for (const cab of cabinets) {
    const fp = cabinetFootprint(cab);
    const cabElevationTop = (cab.layout?.y ?? 0) + cab.height;
    for (const op of openings) {
      const wall = wallMap.get(op.wallId);
      if (!wall) continue;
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
      if (fp.x < maxOX + 20 && fp.x + fp.width > minOX - 20 && fp.z < maxOY + pad && fp.z + fp.depth > minOY - pad) {
        const nearH = Math.abs(wall.y1 - wall.y2) <= 12 && Math.min(Math.abs(fp.z - minOY), Math.abs(fp.z + fp.depth - minOY)) < pad && fp.x < maxOX - 5 && fp.x + fp.width > minOX + 5;
        const nearV = Math.abs(wall.x1 - wall.x2) <= 12 && Math.min(Math.abs(fp.x - minOX), Math.abs(fp.x + fp.width - minOX)) < pad && fp.z < maxOY - 5 && fp.z + fp.depth > minOY + 5;
        if (nearH || nearV) {
          baseIssues.push({
            id: `open-${cab.id}-${op.id}`,
            cabinetId: cab.id,
            kind: "opening-conflict",
            severity: "warn",
            message: `${cab.name} conflicts with ${op.label || op.kind} on ${wall.label || "wall"}.`
          });
        }
      }
    }
  }
  return baseIssues;
}

// tests/roomPlanner.regression.test.ts
var room = createRectangularRoom(defaultRoomConfig("straight"), {
  width: 3600,
  depth: 3e3,
  height: 2700
});
import_strict.default.deepEqual(getRoomDimensions(room), { width: 3600, depth: 3e3, height: 2700 });
import_strict.default.equal(room.walls.length, 4, "a rectangular room has four walls");
import_strict.default.throws(
  () => createRectangularRoom(room, { width: 400, depth: 3e3, height: 2700 }),
  /between 500 mm and 50,000 mm/,
  "room dimensions reject physically invalid values"
);
var first = makeCabinet("base", 600, 720, 560, "Base 1", DEFAULT_SETTINGS);
first.plan = { x: 0, z: 0 };
var second = makeCabinet("base", 600, 720, 560, "Base 2", DEFAULT_SETTINGS);
import_strict.default.deepEqual(findRoomPlacement(second, [first], room), { x: 600, z: 0, fits: true });
second.plan = { x: 600, z: 0 };
import_strict.default.deepEqual(getRoomPlacementIssues([first, second], room), [], "touching cabinet edges do not count as overlap");
second.plan = { x: 300, z: 0 };
import_strict.default.equal(getRoomPlacementIssues([first, second], room)[0]?.kind, "overlap");
import_strict.default.equal(canPlaceRoomCabinet({ ...second, plan: { x: 100, z: 0 } }, [first], room), false);
import_strict.default.equal(canPlaceRoomCabinet({ ...second, plan: { x: 600, z: 0 } }, [first], room), true);
second.plan = { x: 3500, z: 0 };
import_strict.default.equal(getRoomPlacementIssues([second], room)[0]?.kind, "outside-room");
var overlapping = makeCabinet("base", 600, 720, 560, "Base 3", DEFAULT_SETTINGS);
overlapping.plan = { x: 0, z: 0 };
var autoArrangeResult = autoArrangeRoomCabinets([first, overlapping], room);
import_strict.default.deepEqual(autoArrangeResult.unplacedIds, [], "auto arrange fits cabinets when room space is available");
import_strict.default.deepEqual(
  getRoomPlacementIssues(autoArrangeResult.cabinets, room),
  [],
  "auto arrange removes existing overlaps"
);
import_strict.default.deepEqual(
  [autoArrangeResult.cabinets[0].plan?.x, autoArrangeResult.cabinets[1].plan?.x],
  [0, 600],
  "auto arrange preserves cabinet order while placing sequentially"
);
var tightRoom = createRectangularRoom(room, { width: 700, depth: 700, height: 2700 });
var tightRoomResult = autoArrangeRoomCabinets([first, overlapping], tightRoom);
import_strict.default.deepEqual(
  tightRoomResult.unplacedIds,
  [overlapping.id],
  "auto arrange reports cabinets that cannot fit"
);
import_strict.default.equal(
  tightRoomResult.cabinets[1].plan?.x,
  overlapping.plan?.x,
  "atomic auto arrange leaves the entire layout unchanged when any cabinet cannot fit"
);
import_strict.default.equal(tightRoomResult.cabinets[0].plan?.x, first.plan?.x, "atomic auto arrange does not partially move cabinets");
var lRoom = createLShapeRoom(room, { width: 4200, depth: 3600, height: 2600 });
import_strict.default.equal(lRoom.walls.length, 6, "L-shape room has 6 perimeter walls");
import_strict.default.equal(detectClosedRoomLoop(lRoom.walls)?.length, 6, "L-shape room forms a closed polygon loop");
var uRoom = createUShapeRoom(room, { width: 4400, depth: 3600, height: 2600 });
import_strict.default.equal(uRoom.walls.length, 8, "U-shape room has 8 perimeter walls");
import_strict.default.equal(detectClosedRoomLoop(uRoom.walls)?.length, 8, "U-shape room forms a closed polygon loop");
var polyRoom = createPolygonRoom(room, [
  { x: 0, y: 0 },
  { x: 3e3, y: 0 },
  { x: 3e3, y: 2e3 },
  { x: 2e3, y: 3e3 },
  { x: 0, y: 3e3 }
], 2500);
import_strict.default.equal(detectClosedRoomLoop(polyRoom.walls)?.length, 5, "custom polygon loop is closed");
var frontWall = room.walls[0];
var rightWall = room.walls[1];
var door = createRoomOpening(rightWall, "door", 1e3);
var win = createRoomOpening(frontWall, "window", 800);
var roomWithOpenings = { ...room, openings: [door, win] };
var lowUnderWindow = makeCabinet("base", 600, 720, 560, "Base Under Win", DEFAULT_SETTINGS);
lowUnderWindow.plan = { x: 900, z: 0, rotDeg: 0 };
import_strict.default.equal(
  detectRoomIssuesExtended([lowUnderWindow], roomWithOpenings).filter((i) => i.kind === "opening-conflict").length,
  0,
  "720mm base cabinet fits safely beneath a 900mm window sill"
);
var tallBlockingWindow = makeCabinet("tall", 600, 2100, 560, "Tall Blocking Win", DEFAULT_SETTINGS);
tallBlockingWindow.plan = { x: 900, z: 0, rotDeg: 0 };
import_strict.default.equal(
  detectRoomIssuesExtended([tallBlockingWindow], roomWithOpenings).some((i) => i.kind === "opening-conflict"),
  true,
  "2100mm tall cabinet placed across a 900mm window reports an opening conflict"
);
var runCabinets = [];
for (let i = 0; i < 5; i++) {
  const cab = makeCabinet("base", 600, 720, 560, `Run ${i + 1}`, DEFAULT_SETTINGS);
  const snap = snapCabinetInRoom(cab, i * 600 + 35, 18, runCabinets, room, { autoRotateToWall: true });
  cab.plan = { x: snap.x, z: snap.z, rotDeg: snap.rotDeg, wallId: snap.wallId };
  cab.layout = { x: snap.x, y: 0 };
  runCabinets.push(cab);
}
import_strict.default.deepEqual(
  runCabinets.map((c) => c.plan?.x),
  [0, 600, 1200, 1800, 2400],
  "5 base cabinets snap flush at 0, 600, 1200, 1800, 2400 mm"
);
import_strict.default.deepEqual(getRoomPlacementIssues(runCabinets, room), [], "5 snapped base cabinets have zero overlaps");
var resized = resizeWallSegment(room, "room-front", 4200, "start", true);
import_strict.default.equal(getRoomDimensions(resized).width, 4200, "resizing front wall updates room width and connected right wall");
var midCab = runCabinets[2];
var distances = computeCabinetDistances(midCab, runCabinets, room);
import_strict.default.equal(distances.leftMm, 0, "snapped middle cabinet has 0mm left clearance to neighbor");
import_strict.default.equal(distances.rightMm, 0, "snapped middle cabinet has 0mm right clearance to neighbor");
import_strict.default.equal(distances.backMm, 0, "snapped middle cabinet has 0mm back clearance to north wall");
var serialized = JSON.stringify(roomWithOpenings);
var migrated = migrateRoomConfig(JSON.parse(serialized));
import_strict.default.equal(migrated.openings?.length, 2, "migrateRoomConfig preserves valid wall openings after JSON roundtrip");
import_strict.default.equal(migrated.snapGridMm, roomWithOpenings.snapGridMm, "migrateRoomConfig preserves grid snap step");
console.log("PASS room planner: dimensions, L/U/polygon shapes, openings, smart snapping, resize, distances, and roundtrip checks");
