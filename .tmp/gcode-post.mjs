// tests/gcode.post.test.ts
import assert from "node:assert/strict";

// src/lib/atcTools.ts
var ATC_TDB_GROUP_NOTES = "No notes";
var ATC_TDB_TOOL_LIBRARY_ID = "atc-tools-tdb-v2";
var ATC_OPERATION_TOOLING_RULES_ID = "atc-t5-clear-t4-cut-configurable-clamp-v5";
var ATC_T5_LINEAR_CLEAR_TOOL_NUMBER = 5;
var ATC_T5_LINEAR_CLEAR_DEPTH = 8;
var ATC_T4_CUT_TOOL_NUMBER = 4;
var ATC_T5_TOOL_NUMBER = 5;
var ATC_CLAMP_HOLE_DIAMETER = 10;
var ATC_CLAMP_HOLE_DEFAULT_DEPTH = 6;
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
    homeX: 0,
    homeY: 3e3,
    parkZ: 100,
    defaultSafeZ: 50,
    defaultWorkOffset: "G54",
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

// src/lib/artcamTdb.ts
var ARTCAM_TDB_TOOL_LIBRARY_ID = "artcam-2018-tdb-v1";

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
function applyPanelOverrideToPart(part2, cab, method, axis = "none") {
  const key = part2.panelKey;
  const ov = key ? cab.panelOverrides?.[key] : void 0;
  let next = {
    ...part2,
    edgeThicknessMm: ov?.edgeThicknessMm ?? part2.edgeThicknessMm ?? method.edgeThicknessMm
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
function pushSafeFittingHole(part2, x, y, dia, depth) {
  const rad = dia / 2;
  if (x - rad < 2 || x + rad > part2.w - 2 || y - rad < 2 || y + rad > part2.h - 2) return false;
  const maxDepth = Math.max(4, Math.min(depth, part2.thickness));
  for (const existing of part2.holes) {
    if (Math.hypot(existing.x - x, existing.y - y) < (existing.dia + dia) / 2 + 1.5) return false;
  }
  for (const gr of part2.grooves) {
    const nx = Math.max(Math.min(gr.x1, gr.x2), Math.min(x, Math.max(gr.x1, gr.x2)));
    const ny = Math.max(Math.min(gr.y1, gr.y2), Math.min(y, Math.max(gr.y1, gr.y2)));
    if (Math.hypot(x - nx, y - ny) < rad + 1) return false;
  }
  const hole = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, dia, depth: maxDepth, kind: "fitting" };
  part2.holes.push(hole);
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

// src/lib/defaults.ts
var uid = () => Math.random().toString(36).slice(2, 10);
var DEFAULT_PLY_ID = "ply-default";
var DEFAULT_PLY_COLOR = "#b78a58";
var DOMICILE_PROFILE_ID = "domicile-standard";
var DEFAULT_DRAWER_PROFILE_ID = DOMICILE_PROFILE_ID;
var DEFAULT_MACHINE_PROFILE_ID = "generic-router-estimate";
function defaultMachineTools(toolDiameter = 4, maxStepDown = 3, feedRate = 2400, plungeRate = 600) {
  return Array.from({ length: 12 }, (_, index) => {
    const toolNumber = index + 1;
    if (toolNumber === 1) return { toolNumber, name: "End mill", kind: "router", enabled: true, diameter: toolDiameter, maxStepDown, stepOverPercent: 40, spindleSpeed: 0, feedRate, plungeRate };
    if (toolNumber === 2) return { toolNumber, name: "Drill bit", kind: "drill", enabled: true, diameter: 4.9, maxStepDown: 3, stepOverPercent: 40, spindleSpeed: 0, feedRate: 1200, plungeRate: 400 };
    return { toolNumber, name: "", kind: "router", enabled: false, diameter: 4, maxStepDown: 3, stepOverPercent: 40, spindleSpeed: 0, feedRate: 2400, plungeRate: 600, passDepth: 3 };
  });
}
var defaultMachineProfiles = () => [
  createSyntecAtcProfile(DEFAULT_MACHINE_PROFILE_ID)
];
var STOCK_PLY_NAME = "Default Polyboard";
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
var PREVIOUS_DEFAULT_SLIDE_HOLE_PATTERNS = {
  "25": [39, 71, 125, 217],
  "30": [39, 71, 150, 267],
  "35": [39, 71, 175, 317],
  "40": [39, 71, 200, 367],
  "45": [39, 71, 225, 417],
  "50": [39, 71, 250, 467]
};
var LEGACY_SHARED_SLIDE_HOLE_PATTERN = [39, 71, 167, 231];
function normalizeSlidePatterns(p) {
  const out = {};
  for (const k of [...AVAILABLE_DRAWER_DEPTHS.map(String), "kitchen"]) {
    const arr = p?.[k];
    out[k] = Array.isArray(arr) && arr.length ? arr.map(Number) : [...DEFAULT_SLIDE_HOLE_PATTERNS[k]];
  }
  return out;
}
function migrateSettings(raw) {
  const base = { ...DEFAULT_SETTINGS, ...raw ?? {} };
  const savedMachineProfiles = Array.isArray(raw?.machineProfiles) ? raw.machineProfiles : defaultMachineProfiles();
  const defaultAtcProfile = createSyntecAtcProfile("atc-migration-default");
  base.machineProfiles = savedMachineProfiles.filter((profile2) => profile2 && typeof profile2.id === "string").map((profile2) => {
    if (profile2.customConfigured === true || profile2.toolLibraryId === "custom-cnc-v1") {
      const fallbackTools = defaultMachineTools();
      const tools2 = Array.from({ length: 12 }, (_, index) => {
        const toolNumber = index + 1;
        const savedTool = Array.isArray(profile2.tools) ? profile2.tools.find((tool) => tool.toolNumber === toolNumber) : void 0;
        return { ...fallbackTools[index], ...savedTool ?? {}, toolNumber };
      });
      const validControllers2 = /* @__PURE__ */ new Set(["grbl", "mach3", "linuxcnc", "syntec-atc", "artcam-atc", "iso-tap"]);
      const controller = validControllers2.has(profile2.controller) ? profile2.controller : "syntec-atc";
      const activeCutTool = tools2.find(
        (tool) => tool.toolNumber === profile2.activeCutToolNumber && tool.enabled && tool.kind === "router"
      ) ?? tools2.find((tool) => tool.enabled && tool.kind === "router") ?? tools2[0];
      return {
        ...profile2,
        id: profile2.id || uid(),
        name: typeof profile2.name === "string" && profile2.name.trim() ? profile2.name.trim() : "Custom CNC Machine",
        customConfigured: true,
        controller,
        tools: tools2,
        activeCutToolNumber: activeCutTool?.toolNumber ?? 1,
        activeDrillToolNumber: tools2.some(
          (tool) => tool.toolNumber === profile2.activeDrillToolNumber && tool.enabled && tool.kind === "drill"
        ) ? profile2.activeDrillToolNumber : 0
      };
    }
    if (profile2.toolLibraryId === ARTCAM_TDB_TOOL_LIBRARY_ID) {
      const defaults = defaultMachineTools();
      const tools2 = Array.from({ length: 12 }, (_, index) => {
        const toolNumber = index + 1;
        const savedTool = Array.isArray(profile2.tools) ? profile2.tools.find((tool) => tool.toolNumber === toolNumber) : void 0;
        return { ...defaults[index], ...savedTool ?? {}, toolNumber };
      });
      const activeCutTool = tools2.find(
        (tool) => tool.toolNumber === profile2.activeCutToolNumber && tool.enabled && tool.kind === "router"
      ) ?? tools2.find((tool) => tool.enabled && tool.kind === "router");
      const hasCabinetToolMap = tools2.some(
        (tool) => tool.toolNumber === ATC_T4_CUT_TOOL_NUMBER && tool.enabled && tool.toolShape === "end-mill"
      ) && tools2.some(
        (tool) => tool.toolNumber === ATC_T5_LINEAR_CLEAR_TOOL_NUMBER && tool.enabled && tool.toolShape === "end-mill"
      );
      return {
        ...profile2,
        id: profile2.id || uid(),
        controller: "syntec-atc",
        operationToolingId: hasCabinetToolMap ? ATC_OPERATION_TOOLING_RULES_ID : "",
        tools: tools2,
        activeCutToolNumber: hasCabinetToolMap ? ATC_T4_CUT_TOOL_NUMBER : activeCutTool?.toolNumber ?? 1,
        activeDrillToolNumber: tools2.some(
          (tool) => tool.toolNumber === profile2.activeDrillToolNumber && tool.enabled && tool.kind === "drill"
        ) ? profile2.activeDrillToolNumber : 0,
        sourceTdbWarnings: Array.isArray(profile2.sourceTdbWarnings) ? profile2.sourceTdbWarnings : []
      };
    }
    const legacySyntecAtcPreset = profile2.controller === "syntec-atc" && (profile2.toolLibraryId === "atc-tools-tdb-v1" || profile2.name === "Syntec ATC \xB7 ATC TOOLS.tdb");
    const importedAtcToolLibrary = profile2.toolLibraryId === ATC_TDB_TOOL_LIBRARY_ID || profile2.toolLibraryId === "atc-tools-tdb-v1" || profile2.name === "Syntec ATC \xB7 ATC TOOLS.tdb" || profile2.name === "Syntec ATC \xB7 ATC CNC.tdb";
    const migrateToTdbTools = !importedAtcToolLibrary;
    const initializeReferenceToolData = !profile2.tools?.length || profile2.tools.some((tool) => !Number.isFinite(tool.stepOverPercent) || !Number.isFinite(tool.spindleSpeed));
    const initializeAtcTooling = profile2.operationToolingId !== ATC_OPERATION_TOOLING_RULES_ID;
    const savedProfileName = typeof profile2.name === "string" && profile2.name.trim() ? profile2.name.trim() : "Machine profile";
    const tools = Array.from({ length: 12 }, (_, index) => {
      const toolNumber = index + 1;
      const savedTool = Array.isArray(profile2.tools) ? profile2.tools.find((tool) => tool.toolNumber === toolNumber) : void 0;
      const sourceTool = ATC_TOOL_LIBRARY.find((tool) => tool.toolNumber === toolNumber);
      const fallback = defaultAtcProfile.tools[index];
      return {
        ...fallback,
        ...!migrateToTdbTools ? savedTool ?? {} : {},
        toolNumber,
        name: sourceTool?.name ?? fallback.name,
        toolShape: sourceTool?.toolShape ?? fallback.toolShape,
        kind: !migrateToTdbTools && !(initializeAtcTooling && toolNumber === ATC_T5_TOOL_NUMBER && savedTool?.kind === "drill" && Math.abs((savedTool.diameter ?? 0) - 5) <= 0.1) ? savedTool?.kind === "drill" ? "drill" : fallback.kind : fallback.kind,
        enabled: legacySyntecAtcPreset ? fallback.enabled : migrateToTdbTools ? fallback.enabled : initializeAtcTooling && [
          ATC_T4_CUT_TOOL_NUMBER,
          ATC_T5_LINEAR_CLEAR_TOOL_NUMBER
        ].includes(toolNumber) ? true : typeof savedTool?.enabled === "boolean" ? savedTool.enabled : fallback.enabled,
        diameter: sourceTool?.diameter ?? fallback.diameter,
        sourceDescription: sourceTool?.sourceDescription,
        sourceStepOverMm: sourceTool?.sourceStepOverMm,
        sourceSpindleSpeedRpm: sourceTool?.sourceSpindleSpeedRpm,
        sourceFeedRateMmPerSec: sourceTool?.sourceFeedRateMmPerSec,
        sourcePlungeRateMmPerSec: sourceTool?.sourcePlungeRateMmPerSec,
        maxStepDown: legacySyntecAtcPreset || migrateToTdbTools || initializeReferenceToolData ? fallback.maxStepDown : savedTool && Number.isFinite(savedTool.maxStepDown) && savedTool.maxStepDown > 0 ? savedTool.maxStepDown : fallback.maxStepDown,
        stepOverPercent: legacySyntecAtcPreset || initializeReferenceToolData || !savedTool || !Number.isFinite(savedTool.stepOverPercent) ? fallback.stepOverPercent : savedTool.stepOverPercent,
        spindleSpeed: legacySyntecAtcPreset || initializeReferenceToolData || !savedTool || !Number.isFinite(savedTool.spindleSpeed) ? fallback.spindleSpeed : savedTool.spindleSpeed,
        feedRate: legacySyntecAtcPreset || migrateToTdbTools || initializeReferenceToolData ? fallback.feedRate : savedTool && Number.isFinite(savedTool.feedRate) && savedTool.feedRate > 0 ? savedTool.feedRate : fallback.feedRate,
        plungeRate: legacySyntecAtcPreset || migrateToTdbTools || initializeReferenceToolData ? fallback.plungeRate : savedTool && Number.isFinite(savedTool.plungeRate) && savedTool.plungeRate > 0 ? savedTool.plungeRate : fallback.plungeRate,
        passDepth: 0
      };
    });
    const activeCutToolNumber = tools.find((tool) => tool.toolNumber === ATC_T4_CUT_TOOL_NUMBER)?.toolNumber ?? tools.find((tool) => tool.enabled && tool.kind === "router")?.toolNumber ?? 1;
    const requestedDrillTool = tools.find(
      (tool) => tool.toolNumber === profile2.activeDrillToolNumber && tool.enabled && tool.kind === "drill"
    );
    const activeDrillToolNumber = requestedDrillTool?.toolNumber ?? tools.find((tool) => tool.enabled && tool.kind === "drill")?.toolNumber ?? 0;
    return {
      ...profile2,
      id: profile2.id || uid(),
      name: legacySyntecAtcPreset || savedProfileName === "Syntec ATC \xB7 ATC TOOLS.tdb" ? "Syntec ATC \xB7 ATC CNC.tdb" : migrateToTdbTools && (savedProfileName === "GRBL router" || savedProfileName === "Generic router (estimate only)") ? "Syntec ATC \xB7 ATC CNC.tdb" : savedProfileName,
      controller: "syntec-atc",
      toolLibraryId: ATC_TDB_TOOL_LIBRARY_ID,
      operationToolingId: ATC_OPERATION_TOOLING_RULES_ID,
      spindleSpeedConfigured: legacySyntecAtcPreset || initializeReferenceToolData ? defaultAtcProfile.spindleSpeedConfigured : !migrateToTdbTools && profile2.spindleSpeedConfigured === true,
      spindleSpeed: legacySyntecAtcPreset || initializeReferenceToolData ? defaultAtcProfile.spindleSpeed : !migrateToTdbTools && profile2.spindleSpeedConfigured === true && Number.isFinite(profile2.spindleSpeed) && profile2.spindleSpeed > 0 ? profile2.spindleSpeed : 0,
      toolDiameter: defaultAtcProfile.toolDiameter,
      maxStepDown: legacySyntecAtcPreset || migrateToTdbTools ? 0 : Number.isFinite(profile2.maxStepDown) ? profile2.maxStepDown : 0,
      feedRate: legacySyntecAtcPreset || migrateToTdbTools ? 0 : Number.isFinite(profile2.feedRate) ? profile2.feedRate : 0,
      plungeRate: legacySyntecAtcPreset || migrateToTdbTools ? 0 : Number.isFinite(profile2.plungeRate) ? profile2.plungeRate : 0,
      rapidRate: legacySyntecAtcPreset || migrateToTdbTools ? 0 : Number.isFinite(profile2.rapidRate) ? profile2.rapidRate : 0,
      tools,
      activeCutToolNumber,
      activeDrillToolNumber
    };
  }).map((profile2) => {
    const firstTool = profile2.tools.find((tool) => tool.toolNumber === profile2.activeCutToolNumber);
    return {
      ...profile2,
      toolDiameter: firstTool.diameter,
      maxStepDown: firstTool.maxStepDown,
      feedRate: firstTool.feedRate,
      plungeRate: firstTool.plungeRate
    };
  });
  const savedCncSimulation = raw?.cncSimulation;
  const cncDefaults = DEFAULT_SETTINGS.cncSimulation;
  const positiveCncValue = (value, fallback) => typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
  const validControllers = /* @__PURE__ */ new Set(["grbl", "mach3", "linuxcnc", "syntec-atc", "artcam-atc", "iso-tap"]);
  const validOffsets = /* @__PURE__ */ new Set(["G54", "G55", "G56", "G57", "G58", "G59"]);
  const validHoldDown = /* @__PURE__ */ new Set(["tabs", "onion-skin", "both"]);
  const validPark = /* @__PURE__ */ new Set(["safe-z", "g28", "g53-z0"]);
  base.cncSimulation = {
    safeZ: positiveCncValue(savedCncSimulation?.safeZ, cncDefaults.safeZ),
    origin: savedCncSimulation?.origin === "bottom-right" || savedCncSimulation?.origin === "top-left" || savedCncSimulation?.origin === "top-right" ? savedCncSimulation.origin : cncDefaults.origin,
    grooveDepth: positiveCncValue(savedCncSimulation?.grooveDepth, cncDefaults.grooveDepth),
    tabCount: typeof savedCncSimulation?.tabCount === "number" && Number.isInteger(savedCncSimulation.tabCount) && savedCncSimulation.tabCount >= 2 ? savedCncSimulation.tabCount : cncDefaults.tabCount,
    tabWidth: positiveCncValue(savedCncSimulation?.tabWidth, cncDefaults.tabWidth),
    tabThickness: positiveCncValue(savedCncSimulation?.tabThickness, cncDefaults.tabThickness),
    playbackSpeed: positiveCncValue(savedCncSimulation?.playbackSpeed, cncDefaults.playbackSpeed),
    showToolEnvelope: typeof savedCncSimulation?.showToolEnvelope === "boolean" ? savedCncSimulation.showToolEnvelope : cncDefaults.showToolEnvelope,
    showTabMarkers: typeof savedCncSimulation?.showTabMarkers === "boolean" ? savedCncSimulation.showTabMarkers : cncDefaults.showTabMarkers,
    controller: savedCncSimulation?.controller && validControllers.has(savedCncSimulation.controller) ? savedCncSimulation.controller : cncDefaults.controller,
    emitMetricG21: typeof savedCncSimulation?.emitMetricG21 === "boolean" ? savedCncSimulation.emitMetricG21 : cncDefaults.emitMetricG21,
    workOffset: savedCncSimulation?.workOffset && validOffsets.has(savedCncSimulation.workOffset) ? savedCncSimulation.workOffset : cncDefaults.workOffset,
    rampEnabled: typeof savedCncSimulation?.rampEnabled === "boolean" ? savedCncSimulation.rampEnabled : cncDefaults.rampEnabled,
    rampLengthMm: positiveCncValue(savedCncSimulation?.rampLengthMm, cncDefaults.rampLengthMm ?? 24),
    holdDownMode: savedCncSimulation?.holdDownMode && validHoldDown.has(savedCncSimulation.holdDownMode) ? savedCncSimulation.holdDownMode : cncDefaults.holdDownMode,
    onionSkinMm: positiveCncValue(savedCncSimulation?.onionSkinMm, cncDefaults.onionSkinMm ?? 0.3),
    useCannedDrill: typeof savedCncSimulation?.useCannedDrill === "boolean" ? savedCncSimulation.useCannedDrill : cncDefaults.useCannedDrill,
    vacuumControl: typeof savedCncSimulation?.vacuumControl === "boolean" ? savedCncSimulation.vacuumControl : false,
    parkMode: savedCncSimulation?.parkMode && validPark.has(savedCncSimulation.parkMode) ? savedCncSimulation.parkMode : cncDefaults.parkMode,
    optimizeRapids: typeof savedCncSimulation?.optimizeRapids === "boolean" ? savedCncSimulation.optimizeRapids : cncDefaults.optimizeRapids,
    viewMode: savedCncSimulation?.viewMode === "3d" ? "3d" : "2d",
    machineHomeX: typeof savedCncSimulation?.machineHomeX === "number" && Number.isFinite(savedCncSimulation.machineHomeX) ? savedCncSimulation.machineHomeX : 0,
    machineHomeY: typeof savedCncSimulation?.machineHomeY === "number" && Number.isFinite(savedCncSimulation.machineHomeY) ? savedCncSimulation.machineHomeY : 3e3,
    machineParkZ: positiveCncValue(savedCncSimulation?.machineParkZ, cncDefaults.machineParkZ ?? 100)
  };
  for (const profile2 of base.machineProfiles) {
    let activeCutTool = profile2.tools.find(
      (tool) => tool.toolNumber === profile2.activeCutToolNumber && tool.enabled && tool.kind === "router"
    );
    if (!activeCutTool) {
      activeCutTool = profile2.tools.find((tool) => tool.enabled && tool.kind === "router");
      if (!activeCutTool) {
        activeCutTool = profile2.tools.find((tool) => tool.toolNumber === 1);
        const defaultRouter = defaultMachineTools(profile2.toolDiameter, profile2.maxStepDown, profile2.feedRate, profile2.plungeRate)[0];
        Object.assign(activeCutTool, defaultRouter);
      }
      profile2.activeCutToolNumber = activeCutTool.toolNumber;
    }
    let activeDrillTool = profile2.activeDrillToolNumber === 0 ? void 0 : profile2.tools.find(
      (tool) => tool.toolNumber === profile2.activeDrillToolNumber && tool.enabled && tool.kind === "drill"
    );
    if (profile2.activeDrillToolNumber !== 0 && !activeDrillTool) {
      activeDrillTool = profile2.tools.find((tool) => tool.toolNumber === 2 && tool.toolNumber !== activeCutTool.toolNumber);
      if (!activeDrillTool) {
        activeDrillTool = profile2.tools.find((tool) => tool.toolNumber !== activeCutTool.toolNumber);
      }
      const defaultDrill = defaultMachineTools()[1];
      Object.assign(activeDrillTool, defaultDrill);
      profile2.activeDrillToolNumber = activeDrillTool.toolNumber;
    }
    const firstTool = profile2.toolLibraryId === ARTCAM_TDB_TOOL_LIBRARY_ID || profile2.customConfigured === true || profile2.toolLibraryId === "custom-cnc-v1" ? profile2.tools.find((tool) => tool.toolNumber === profile2.activeCutToolNumber) ?? profile2.tools.find((tool) => tool.enabled && tool.kind === "router") ?? profile2.tools[0] : profile2.tools.find((tool) => tool.toolNumber === 1);
    profile2.toolDiameter = firstTool.diameter;
    profile2.maxStepDown = firstTool.maxStepDown;
    profile2.feedRate = firstTool.feedRate;
    profile2.plungeRate = firstTool.plungeRate;
  }
  if (!base.machineProfiles.length) base.machineProfiles = defaultMachineProfiles();
  if (!base.machineProfiles.some((profile2) => profile2.id === base.activeMachineProfileId)) {
    base.activeMachineProfileId = base.machineProfiles[0].id;
  }
  base.toolpathValidationRecords = Array.isArray(raw?.toolpathValidationRecords) ? raw.toolpathValidationRecords.filter(
    (record) => !!record && typeof record.id === "string" && typeof record.jobName === "string" && typeof record.partKey === "string" && typeof record.geometrySignature === "string" && typeof record.profileId === "string" && Number.isFinite(record.appCutDistanceMm) && Number.isFinite(record.appEstimatedSeconds) && Number.isFinite(record.referenceCutDistanceMm) && Number.isFinite(record.referenceSeconds) && typeof record.recordedAt === "string"
  ) : [];
  if (raw?.drawerBottomThk == null) base.drawerBottomThk = base.backThk;
  if (raw?.kitchenDrawerBoxThk == null) base.kitchenDrawerBoxThk = base.bodyThk;
  const patArr = raw?.slideHolePattern;
  const savedPatterns = raw?.slideHolePatterns;
  if ((!savedPatterns || typeof savedPatterns !== "object" || Array.isArray(savedPatterns)) && Array.isArray(patArr) && patArr.length) {
    base.slideHolePatterns = Object.fromEntries(AVAILABLE_DRAWER_DEPTHS.map((k) => [String(k), patArr.map(Number)]));
  }
  base.slideHolePatterns = normalizeSlidePatterns(base.slideHolePatterns);
  const lengthKeys = AVAILABLE_DRAWER_DEPTHS.map(String);
  const legacyPatternRepeatedForEveryLength = !Array.isArray(patArr) && lengthKeys.every(
    (key) => JSON.stringify(base.slideHolePatterns[key]) === JSON.stringify(LEGACY_SHARED_SLIDE_HOLE_PATTERN)
  );
  if (legacyPatternRepeatedForEveryLength) {
    for (const key of lengthKeys) base.slideHolePatterns[key] = [...DEFAULT_SLIDE_HOLE_PATTERNS[key]];
  }
  for (const key of lengthKeys) {
    if (JSON.stringify(base.slideHolePatterns[key]) === JSON.stringify(PREVIOUS_DEFAULT_SLIDE_HOLE_PATTERNS[key])) {
      base.slideHolePatterns[key] = [...DEFAULT_SLIDE_HOLE_PATTERNS[key]];
    }
  }
  base.drawerProfiles = normalizeDrawerProfiles(raw?.drawerProfiles ?? [{
    ...domicileProfile(),
    holePatterns: Object.fromEntries(AVAILABLE_DRAWER_DEPTHS.map((cm) => [String(cm), [...base.slideHolePatterns[String(cm)]]]))
  }]);
  if (!base.drawerProfiles.some((p) => p.id === base.defaultDrawerProfileId && !p.archived)) {
    base.defaultDrawerProfileId = DOMICILE_PROFILE_ID;
  }
  const domicile = base.drawerProfiles.find((profile2) => profile2.id === DOMICILE_PROFILE_ID);
  if (domicile) {
    const profilePatternsAreSame = lengthKeys.every((key) => {
      const current = domicile.parametersByLength?.[key]?.holePatternX ?? domicile.holePatterns[key];
      const first = domicile.parametersByLength?.[lengthKeys[0]]?.holePatternX ?? domicile.holePatterns[lengthKeys[0]];
      return JSON.stringify(current) === JSON.stringify(first);
    });
    base.drawerProfiles = base.drawerProfiles.map((profile2) => {
      if (profile2.id !== DOMICILE_PROFILE_ID) return profile2;
      let holePatterns = profile2.holePatterns;
      let parametersByLength = profile2.parametersByLength ?? {};
      let changed = false;
      for (const cm of AVAILABLE_DRAWER_DEPTHS) {
        const key = String(cm);
        const current = profile2.parametersByLength?.[key]?.holePatternX ?? profile2.holePatterns[key];
        const untouchedDefault = JSON.stringify(current) === JSON.stringify(DEFAULT_SLIDE_HOLE_PATTERNS[key]) || JSON.stringify(current) === JSON.stringify(PREVIOUS_DEFAULT_SLIDE_HOLE_PATTERNS[key]);
        const duplicateLegacyPattern = profilePatternsAreSame && JSON.stringify(base.slideHolePatterns[key]) !== JSON.stringify(current);
        if (untouchedDefault && JSON.stringify(current) !== JSON.stringify(base.slideHolePatterns[key]) || duplicateLegacyPattern) {
          if (!changed) holePatterns = { ...profile2.holePatterns };
          if (!changed) parametersByLength = { ...parametersByLength };
          holePatterns[key] = [...base.slideHolePatterns[key]];
          parametersByLength[key] = { ...parametersByLength[key] ?? {}, holePatternX: [...base.slideHolePatterns[key]] };
          changed = true;
        }
      }
      return changed ? { ...profile2, holePatterns, parametersByLength } : profile2;
    });
  }
  base.sheetW = 2440;
  base.sheetH = 1220;
  if (base.mdfSheet !== "3050x1220" && base.mdfSheet !== "2440x1220") base.mdfSheet = "auto";
  const normDim = (v, fb) => typeof v === "number" && Number.isFinite(v) && v >= 200 ? Math.round(v) : fb;
  const savedSheets = raw?.materialSheets;
  base.materialSheets = {
    plywood: {
      w: normDim(savedSheets?.plywood?.w, 2440),
      h: normDim(savedSheets?.plywood?.h, 1220)
    },
    back: {
      w: normDim(savedSheets?.back?.w, 2440),
      h: normDim(savedSheets?.back?.h, 1220)
    },
    mdf: {
      w: normDim(savedSheets?.mdf?.w, base.mdfSheet === "3050x1220" ? 3050 : 2440),
      h: normDim(savedSheets?.mdf?.h, 1220)
    }
  };
  base.offcutLibrary = Array.isArray(raw?.offcutLibrary) ? raw.offcutLibrary.filter((o) => o && typeof o.id === "string" && Number.isFinite(o.w) && o.w >= 100 && Number.isFinite(o.h) && o.h >= 100 && Number.isFinite(o.thickness) && o.thickness > 0).map((o) => ({
    id: o.id,
    material: o.material,
    matId: o.matId ?? null,
    thickness: Number(o.thickness),
    w: Math.round(o.w),
    h: Math.round(o.h),
    ...typeof o.label === "string" && o.label.trim() ? { label: o.label.trim() } : {},
    ...typeof o.createdAt === "string" ? { createdAt: o.createdAt } : {}
  })) : [];
  base.useSavedOffcuts = raw?.useSavedOffcuts === true;
  const savedLib = Array.isArray((raw ?? {}).plyMaterials) ? (raw ?? {}).plyMaterials : null;
  const lib = (savedLib && savedLib.length ? savedLib : defaultPlyMaterials()).map((m) => ({
    id: m.id || uid(),
    name: (m.name || "Plywood").trim(),
    color: /^#[0-9a-fA-F]{6}$/.test(m.color || "") ? m.color : DEFAULT_PLY_COLOR,
    opacity: Math.min(1, Math.max(0.05, Number(m.opacity) || 1)),
    solid: m.solid === true,
    grainRot: m.grainRot === 90 ? 90 : 0,
    ...typeof m.sheetW === "number" && Number.isFinite(m.sheetW) && m.sheetW >= 200 ? { sheetW: Math.round(m.sheetW) } : {},
    ...typeof m.sheetH === "number" && Number.isFinite(m.sheetH) && m.sheetH >= 200 ? { sheetH: Math.round(m.sheetH) } : {}
  }));
  for (const m of lib) {
    if (m.id === DEFAULT_PLY_ID && m.name === STOCK_PLY_NAME && m.color === DEFAULT_PLY_COLOR && !m.solid) {
      m.name = "Plywood White";
      m.color = PLY_WHITE;
      m.solid = true;
    }
  }
  base.plyMaterials = lib;
  base.defaultPlyId = lib.some((m) => m.id === base.defaultPlyId) ? base.defaultPlyId : lib[0].id;
  base.bomWastePct = wastePctOf(base);
  base.manufacturingMethods = migrateManufacturingMethods(raw?.manufacturingMethods);
  base.activeMethodId = base.manufacturingMethods.some((m) => m.id === raw?.activeMethodId) ? raw.activeMethodId : DEFAULT_METHOD_ID;
  if (!raw?.colorEdge || raw.colorEdge === "#f5b33c") base.colorEdge = "#0284c7";
  return base;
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
var SETTINGS_META = [
  { key: "bodyThk", label: "Body / box plywood thickness", unit: "mm", group: "Materials" },
  { key: "mdfThk", label: "MDF door & drawer front thickness", unit: "mm", group: "Materials" },
  { key: "backThk", label: "Back panel thickness", unit: "mm", group: "Materials" },
  { key: "glassThk", label: "Glass / aluminum front thickness", unit: "mm", group: "Materials" },
  { key: "drawerThk", label: "Drawer box side thickness", unit: "mm", group: "Materials" },
  { key: "hiddenFrontDeduct", label: "Hidden drawer front deduction (57 new / 90 legacy)", unit: "mm", group: "Construction" },
  { key: "hiddenFrontInset", label: "Hidden drawer front inlay depth", unit: "mm", group: "Construction" },
  { key: "bitDiameter", label: "Router bit diameter", unit: "mm", group: "Drilling" },
  { key: "holeDiameter", label: "Shelf pin hole diameter", unit: "mm", group: "Drilling" },
  { key: "slideHoleDiameter", label: "Drawer slide hole diameter", unit: "mm", group: "Drilling" },
  { key: "grooveWidth", label: "Drawer groove width", unit: "mm", group: "Drilling" },
  { key: "grooveFromBottom", label: "Groove distance from bottom", unit: "mm", group: "Drilling" },
  { key: "grooveShorter", label: "Groove shorter than slider by", unit: "mm", group: "Drilling" },
  { key: "slotWidth", label: "Linear slot width (side panels)", unit: "mm", group: "Drilling" },
  { key: "slotFromFront", label: "Linear slot center from front edge", unit: "mm", group: "Drilling" },
  { key: "drawerHoleYStart", label: "First drawer slide-hole Y (from bottom)", unit: "mm", group: "Drilling" },
  { key: "drawerHoleYStep", label: "Drawer slide-hole Y step", unit: "mm", group: "Drilling" },
  { key: "kitchenHoleYStart", label: "Kitchen drawer \u2014 first slide-hole Y (from bottom)", unit: "mm", group: "Kitchen drawer" },
  { key: "kitchenHoleLastOffset", label: "Kitchen drawer \u2014 last slide-hole offset", unit: "mm", group: "Kitchen drawer" },
  { key: "drawerBoxFrontDeduct", label: "Drawer box width \u2212 front (divider)", unit: "mm", group: "Drilling" },
  { key: "drawerBoxBackDeduct", label: "Drawer box width \u2212 back", unit: "mm", group: "Drilling" },
  { key: "drawerBoxHiddenExtra", label: "Drawer box width \u2212 extra (hidden)", unit: "mm", group: "Drilling" },
  { key: "drawerBoxDepthFix", label: "Drawer box depth = slide \u2212 offset", unit: "mm", group: "Drilling" },
  { key: "drawerBottomThk", label: "Drawer bottom sheet thickness", unit: "mm", group: "Drawer construction" },
  { key: "drawerSideHeightDeduct", label: "Drawer side height deduction from front", unit: "mm", group: "Drawer construction" },
  { key: "drawerFrontBackHeightDeduct", label: "Drawer front/back height deduction from side", unit: "mm", group: "Drawer construction" },
  { key: "drawerSideMinHeight", label: "Minimum drawer side height", unit: "mm", group: "Drawer construction" },
  { key: "drawerFrontBackMinHeight", label: "Minimum drawer front/back height", unit: "mm", group: "Drawer construction" },
  { key: "drawerBoxMinWidth", label: "Minimum drawer box width", unit: "mm", group: "Drawer construction" },
  { key: "drawerBoxMinDepth", label: "Minimum drawer box depth", unit: "mm", group: "Drawer construction" },
  { key: "drawerGrooveMinLength", label: "Minimum drawer groove length", unit: "mm", group: "Drawer construction" },
  { key: "drawerBottomWidthExtra", label: "Drawer bottom width extra", unit: "mm", group: "Drawer construction" },
  { key: "drawerCornerHoleOffset", label: "Drawer connector hole inset", unit: "mm", group: "Drawer construction" },
  { key: "drawerCornerHoleDiameter", label: "Drawer connector hole diameter", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBottomWidthDeduct", label: "Kitchen drawer bottom width deduction", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBackWidthDeduct", label: "Kitchen drawer back width deduction", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerHiddenExtra", label: "Kitchen hidden drawer extra width deduction", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBottomDepthDeduct", label: "Kitchen drawer bottom depth deduction", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerMinWidth", label: "Minimum kitchen drawer width", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerMinDepth", label: "Minimum kitchen drawer depth", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBottomThicknessRatio", label: "Kitchen drawer bottom thickness ratio", unit: "ratio", group: "Drawer construction" },
  { key: "kitchenDrawerBoxThk", label: "Kitchen drawer box thickness", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBottomYOffset", label: "Kitchen drawer bottom vertical position", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBackMaxHeight", label: "Maximum kitchen drawer back height", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBackYOffset", label: "Kitchen drawer back vertical position", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBackInset", label: "Kitchen drawer back depth inset", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBackHeightThreshold", label: "Kitchen drawer back height threshold", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBackHeightShort", label: "Kitchen drawer back height below threshold", unit: "mm", group: "Drawer construction" },
  { key: "kitchenDrawerBackHeightTall", label: "Kitchen drawer back height above threshold", unit: "mm", group: "Drawer construction" },
  { key: "dividerDeduct", label: "Vertical divider height deduction", unit: "mm", group: "Construction" },
  { key: "shelfGapMin", label: "Shelf gap minimum", unit: "mm", group: "Shelf system" },
  { key: "shelfGapMax", label: "Shelf gap maximum", unit: "mm", group: "Shelf system" },
  { key: "shelfGapTarget", label: "Shelf gap target", unit: "mm", group: "Shelf system" },
  { key: "shelfIncrease", label: "Shelf width shaving", unit: "mm", group: "Shelf system" },
  { key: "shelfFrontSetback", label: "Shelf front setback", unit: "mm", group: "Shelf system" },
  { key: "shelfHoleCenter", label: "Pin column offset from edges", unit: "mm", group: "Shelf system" },
  { key: "shelfHoleSpacing", label: "Pin hole spacing", unit: "mm", group: "Shelf system" },
  { key: "shelfHolesPerSide", label: "Pin holes per shelf position", unit: "n", group: "Shelf system" },
  { key: "kickHeight", label: "Toe kick height", unit: "mm", group: "Construction" },
  { key: "kickDepth", label: "Toe kick recess depth", unit: "mm", group: "Construction" },
  { key: "doorGap", label: "Front reveal gap", unit: "mm", group: "Construction" },
  { key: "sheetMargin", label: "Sheet edge margin", unit: "mm", group: "Nesting" },
  { key: "partClearance", label: "Part clearance (kerf)", unit: "mm", group: "Nesting" },
  { key: "maxSheets", label: "Max sheets per material", unit: "n", group: "Nesting" },
  { key: "timeBudget", label: "Optimizer time budget", unit: "s/group", group: "Nesting" },
  { key: "sheetFullThreshold", label: "Sheet full threshold (0\u20131)", unit: "ratio", group: "Nesting" },
  { key: "minOffcut", label: "Min offcut dimension", unit: "mm", group: "Nesting" },
  { key: "bomWastePct", label: "BOM waste / loss allowance (net \u2192 order qty)", unit: "%", group: "BOM" }
];
function validateSettings(settings) {
  const issues = [];
  const machineProfileIds = /* @__PURE__ */ new Set();
  for (const profile2 of settings.machineProfiles ?? []) {
    const usesImportedTdb = profile2.toolLibraryId === ATC_TDB_TOOL_LIBRARY_ID || profile2.toolLibraryId === ARTCAM_TDB_TOOL_LIBRARY_ID;
    let hasUnsetTdbMachineData = false;
    if (!profile2.id || machineProfileIds.has(profile2.id)) {
      issues.push({ level: "error", message: "Machine/tool profile ids must be present and unique." });
    }
    machineProfileIds.add(profile2.id);
    if (!profile2.name.trim()) issues.push({ level: "error", message: "Machine/tool profile names cannot be empty." });
    for (const [label, value] of [
      ["tool diameter", profile2.toolDiameter],
      ["maximum step-down", profile2.maxStepDown],
      ["cutting feed", profile2.feedRate],
      ["plunge feed", profile2.plungeRate],
      ["rapid feed", profile2.rapidRate]
    ]) {
      if (!Number.isFinite(value) || value <= 0) {
        const unsetTdbValue = usesImportedTdb && label !== "tool diameter" && Number.isFinite(value) && value === 0;
        if (unsetTdbValue) hasUnsetTdbMachineData = true;
        else issues.push({ level: "error", message: `${profile2.name}: ${label} must be a finite value greater than zero.` });
      }
    }
    if (!Number.isFinite(profile2.spindleSpeed) || profile2.spindleSpeed < 0 || profile2.spindleSpeedConfigured && profile2.spindleSpeed <= 0) {
      issues.push({ level: "error", message: `${profile2.name}: spindle speed must be a finite, non-negative value.` });
    }
    if (profile2.tools.length !== 12 || new Set(profile2.tools.map((tool) => tool.toolNumber)).size !== 12) {
      issues.push({ level: "error", message: `${profile2.name}: configure all twelve unique tool slots (T1\u2013T12).` });
    }
    for (const tool of profile2.tools) {
      if (!Number.isInteger(tool.toolNumber) || tool.toolNumber < 1 || tool.toolNumber > 12) {
        issues.push({ level: "error", message: `${profile2.name}: tool numbers must be from T1 to T12.` });
      }
      if (tool.enabled && !tool.name.trim()) issues.push({ level: "error", message: `${profile2.name}: enabled T${tool.toolNumber} needs a name.` });
      if (tool.enabled) {
        for (const [label, value] of [
          ["diameter", tool.diameter],
          ["maximum step-down", tool.maxStepDown],
          ["spindle speed", tool.spindleSpeed],
          ["cut feed", tool.feedRate],
          ["plunge feed", tool.plungeRate]
        ]) {
          if (!Number.isFinite(value) || value <= 0) {
            const unsetTdbValue = usesImportedTdb && label !== "diameter" && Number.isFinite(value) && value === 0;
            if (unsetTdbValue) hasUnsetTdbMachineData = true;
            else issues.push({ level: "error", message: `${profile2.name} T${tool.toolNumber}: ${label} must be a finite value greater than zero.` });
          }
        }
        if (!Number.isFinite(tool.stepOverPercent) || tool.stepOverPercent <= 0 || tool.stepOverPercent > 100) {
          issues.push({ level: "error", message: `${profile2.name} T${tool.toolNumber}: stepover must be greater than zero and at most 100% of cutter diameter.` });
        }
      }
    }
    if (hasUnsetTdbMachineData) {
      issues.push({
        level: "warning",
        message: `${profile2.name}: some tool feeds or the rapid rate are still unset; confirm them from the machine before CNC export.`
      });
    }
    if (!profile2.tools.some((tool) => tool.toolNumber === profile2.activeCutToolNumber && tool.enabled && tool.kind === "router")) {
      issues.push({ level: "error", message: `${profile2.name}: active cutting tool must be an enabled router tool.` });
    }
    if (profile2.activeDrillToolNumber !== 0 && !profile2.tools.some((tool) => tool.toolNumber === profile2.activeDrillToolNumber && tool.enabled && tool.kind === "drill")) {
      issues.push({ level: "error", message: `${profile2.name}: active drill tool must be enabled and configured as a drill.` });
    }
  }
  if (!(settings.machineProfiles ?? []).some((profile2) => profile2.id === settings.activeMachineProfileId)) {
    issues.push({ level: "error", message: "Select a valid active machine/tool profile." });
  }
  for (const meta of SETTINGS_META) {
    const value = settings[meta.key];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      issues.push({ level: "error", message: `${meta.label} must be a finite number.` });
    } else if (value < 0) {
      issues.push({ level: "error", message: `${meta.label} cannot be negative.` });
    }
  }
  if (settings.sheetFullThreshold < 0 || settings.sheetFullThreshold > 1) {
    issues.push({ level: "error", message: "Sheet full threshold must be between 0 and 1." });
  }
  if (settings.shelfGapMin > settings.shelfGapMax) {
    issues.push({ level: "error", message: "Minimum shelf gap cannot exceed maximum shelf gap." });
  }
  if (settings.shelfGapTarget < settings.shelfGapMin || settings.shelfGapTarget > settings.shelfGapMax) {
    issues.push({ level: "warning", message: "Shelf gap target is outside the configured minimum/maximum range." });
  }
  for (const lengthCm of AVAILABLE_DRAWER_DEPTHS) {
    const key = String(lengthCm);
    const pattern = settings.slideHolePatterns?.[key];
    if (!Array.isArray(pattern) || pattern.length === 0) {
      issues.push({ level: "warning", message: `${lengthCm * 10}mm slide has no Settings hole pattern; drilling will use its geometric fallback.` });
      continue;
    }
    const invalid = pattern.filter((position) => !Number.isFinite(position) || position <= 0 || position >= lengthCm * 10);
    if (invalid.length) {
      issues.push({ level: "error", message: `${lengthCm * 10}mm slide hole positions must be positive and less than the slide length (${invalid.join(", ")}mm are invalid).` });
    }
    if (new Set(pattern).size !== pattern.length) {
      issues.push({ level: "error", message: `${lengthCm * 10}mm slide hole pattern contains duplicate positions.` });
    }
  }
  const kitchenPattern = settings.slideHolePatterns?.kitchen ?? [];
  const invalidKitchen = kitchenPattern.filter((position) => !Number.isFinite(position) || position <= 0 || position >= 500);
  if (invalidKitchen.length) {
    issues.push({ level: "error", message: `Kitchen slide hole positions must be positive and less than 500mm (${invalidKitchen.join(", ")}mm are invalid).` });
  }
  if (new Set(kitchenPattern).size !== kitchenPattern.length) {
    issues.push({ level: "error", message: "Kitchen slide hole pattern contains duplicate positions." });
  }
  return issues;
}

// src/lib/nesting.ts
function nestingMaterialGroupKey(part2, S) {
  const matId = part2.material === "plywood" ? part2.matId ?? (S ? defaultPlyId(S) : "def") : part2.matId ?? "def";
  return `${part2.material}@${matId}`;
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
      const rot = opts.find((r) => r ? fitsRot : fits) ?? (!fits && fitsRot);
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

// src/lib/cutoutChecks.ts
function cutoutBounds(cutout) {
  if (cutout.shape === "circle") {
    const radius = (cutout.diameter ?? 0) / 2;
    return { left: cutout.x - radius, right: cutout.x + radius, bottom: cutout.y - radius, top: cutout.y + radius };
  }
  return {
    left: cutout.x,
    right: cutout.x + (cutout.width ?? 0),
    bottom: cutout.y,
    top: cutout.y + (cutout.height ?? 0)
  };
}
function overlaps(a, b) {
  return a.left < b.right - 0.01 && a.right > b.left + 0.01 && a.bottom < b.top - 0.01 && a.top > b.bottom + 0.01;
}
function circleIntersectsBounds(circle, bounds) {
  const nearestX = Math.max(bounds.left, Math.min(circle.x, bounds.right));
  const nearestY = Math.max(bounds.bottom, Math.min(circle.y, bounds.top));
  return Math.hypot(circle.x - nearestX, circle.y - nearestY) < circle.radius - 0.01;
}
function cutoutIntersectsHole(cutout, hole) {
  const holeCircle = { x: hole.x, y: hole.y, radius: hole.dia / 2 };
  if (cutout.shape === "circle") {
    return Math.hypot(cutout.x - holeCircle.x, cutout.y - holeCircle.y) < (cutout.diameter ?? 0) / 2 + holeCircle.radius - 0.01;
  }
  return circleIntersectsBounds(holeCircle, cutoutBounds(cutout));
}
function grooveBounds(groove) {
  return {
    left: Math.min(groove.x1, groove.x2),
    right: Math.max(groove.x1, groove.x2),
    bottom: Math.min(groove.y1, groove.y2),
    top: Math.max(groove.y1, groove.y2)
  };
}
function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function cutoutFitsPolygon(cutout, outline) {
  if (outline.length < 3) return false;
  if (cutout.shape === "circle") {
    const radius = (cutout.diameter ?? 0) / 2;
    return pointInPolygon(cutout.x, cutout.y, outline) && outline.every(([x, y], i) => {
      const [nx, ny] = outline[(i + 1) % outline.length];
      return distanceToSegment(cutout.x, cutout.y, x, y, nx, ny) >= radius - 0.01;
    });
  }
  const bounds = cutoutBounds(cutout);
  const corners = [
    [bounds.left, bounds.bottom],
    [bounds.right, bounds.bottom],
    [bounds.right, bounds.top],
    [bounds.left, bounds.top]
  ];
  if (!corners.every(([x, y]) => pointInPolygon(x, y, outline))) return false;
  const intersects = (a, b, c, d) => {
    const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const abC = cross(a, b, c);
    const abD = cross(a, b, d);
    const cdA = cross(c, d, a);
    const cdB = cross(c, d, b);
    return abC * abD < -0.01 && cdA * cdB < -0.01;
  };
  for (let i = 0; i < outline.length; i++) {
    const edgeA = outline[i];
    const edgeB = outline[(i + 1) % outline.length];
    if (corners.some((corner, j) => intersects(corner, corners[(j + 1) % corners.length], edgeA, edgeB))) return false;
  }
  return true;
}
function cutoutGeometryIssues(part2) {
  const cutouts = part2.cutouts ?? [];
  const issues = [];
  for (let i = 0; i < cutouts.length; i++) {
    const cutout = cutouts[i];
    const name = cutout.label || cutout.id;
    if (part2.shape === "poly" && !cutoutFitsPolygon(cutout, part2.outline)) {
      issues.push(`Cutout "${name}" does not fit entirely within the shaped panel outline.`);
    }
    for (const hole of part2.holes) {
      if (cutoutIntersectsHole(cutout, hole)) {
        issues.push(`Cutout "${name}" intersects a ${hole.kind} drilling hole (\xD8${hole.dia}mm).`);
      }
    }
    for (const groove of part2.grooves) {
      if (overlaps(cutoutBounds(cutout), grooveBounds(groove))) {
        issues.push(`Cutout "${name}" intersects a ${groove.kind === "slot" ? "slot" : "groove"}.`);
      }
    }
    for (let j = i + 1; j < cutouts.length; j++) {
      const other = cutouts[j];
      let intersects;
      if (cutout.shape === "circle" && other.shape === "circle") {
        intersects = Math.hypot(cutout.x - other.x, cutout.y - other.y) < ((cutout.diameter ?? 0) + (other.diameter ?? 0)) / 2 - 0.01;
      } else if (cutout.shape === "circle") {
        intersects = circleIntersectsBounds({ x: cutout.x, y: cutout.y, radius: (cutout.diameter ?? 0) / 2 }, cutoutBounds(other));
      } else if (other.shape === "circle") {
        intersects = circleIntersectsBounds({ x: other.x, y: other.y, radius: (other.diameter ?? 0) / 2 }, cutoutBounds(cutout));
      } else {
        intersects = overlaps(cutoutBounds(cutout), cutoutBounds(other));
      }
      if (intersects) issues.push(`Cutouts "${name}" and "${other.label || other.id}" overlap.`);
    }
  }
  return issues;
}

// src/lib/toolpath.ts
var distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function stepoverPercent(tool) {
  return Number.isFinite(tool.stepOverPercent) && tool.stepOverPercent > 0 ? Math.min(tool.stepOverPercent, 100) : 40;
}
function selectedTool(profile2, toolNumber, kind) {
  const tool = profile2.tools?.find((candidate) => candidate.toolNumber === toolNumber && candidate.enabled && candidate.kind === kind) ?? profile2.tools?.find((candidate) => candidate.enabled && candidate.kind === kind);
  if (tool) return tool;
  return {
    toolNumber,
    name: kind === "drill" ? "Drill" : "Router tool",
    kind,
    enabled: true,
    diameter: profile2.toolDiameter,
    maxStepDown: profile2.maxStepDown,
    stepOverPercent: 40,
    spindleSpeed: profile2.spindleSpeed,
    feedRate: profile2.feedRate,
    plungeRate: profile2.plungeRate
  };
}
function toolAssignments(input, drillToolDiameter) {
  if (typeof input === "number") {
    const profile2 = {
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
      profile: profile2,
      cutTool: selectedTool(profile2, 1, "router"),
      drillTool: { ...selectedTool(profile2, 2, "router"), diameter: drillToolDiameter ?? input }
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
function pathsForGroove(part2, grooveIndex, toolRadius, stepOverPercent) {
  const groove = part2.grooves[grooveIndex];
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
function generateToolpaths(part2, toolInput, drillToolDiameter) {
  const { cutTool, drillTool } = toolAssignments(toolInput, drillToolDiameter);
  const toolDiameter = cutTool.diameter;
  if (!Number.isFinite(toolDiameter) || toolDiameter <= 0 || !Number.isFinite(drillTool.diameter) || drillTool.diameter <= 0) return [];
  const atcTooling = typeof toolInput !== "number" && toolInput.operationToolingId === ATC_OPERATION_TOOLING_RULES_ID;
  const t5ClearTool = atcTooling ? toolInput.tools.find((tool) => tool.toolNumber === ATC_T5_LINEAR_CLEAR_TOOL_NUMBER) : void 0;
  const t4CutTool = atcTooling ? toolInput.tools.find((tool) => tool.toolNumber === ATC_T4_CUT_TOOL_NUMBER) : void 0;
  const radius = toolDiameter / 2;
  const boundary = part2.shape === "poly" && part2.outline.length >= 3 ? offsetPolygon(part2.outline, radius) : rectanglePath(0, 0, part2.w, part2.h, radius);
  const paths = [];
  if (boundary) paths.push({ id: "part-profile", kind: "profile", points: boundary, closed: true, toolNumber: cutTool.toolNumber, toolDiameter });
  for (const cutout of part2.cutouts ?? []) {
    if (cutout.shape === "circle") {
      const pathRadius = (cutout.diameter ?? 0) / 2 - radius;
      if (pathRadius > 0) paths.push({ id: `cutout-${cutout.id}`, kind: "cutout", center: [cutout.x, cutout.y], radius: pathRadius, closed: true, toolNumber: cutTool.toolNumber, toolDiameter });
    } else {
      const points = rectanglePath(cutout.x, cutout.y, cutout.width ?? 0, cutout.height ?? 0, -radius);
      if (points) paths.push({ id: `cutout-${cutout.id}`, kind: "cutout", points, closed: true, toolNumber: cutTool.toolNumber, toolDiameter });
    }
  }
  part2.holes.forEach((hole, index) => {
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
  part2.grooves.forEach((groove, index) => {
    const grooveTool = atcTooling ? groove.kind === "slot" ? t4CutTool ?? cutTool : groove.kind === "back-groove" && groove.width < (t5ClearTool?.diameter ?? 6) ? t4CutTool ?? cutTool : t5ClearTool ?? cutTool : cutTool;
    const grooveRadius = grooveTool.diameter / 2;
    paths.push(...pathsForGroove(part2, index, grooveRadius, stepoverPercent(grooveTool)).map((path) => ({
      ...path,
      toolNumber: grooveTool.toolNumber,
      toolDiameter: grooveTool.diameter,
      ...atcTooling && groove.kind === "slot" ? { depth: ATC_DRAWER_SLOT_DEPTH } : {},
      ...atcTooling && groove.kind !== "slot" ? { depth: Math.min(part2.thickness, ATC_T5_LINEAR_CLEAR_DEPTH) } : {}
    })));
  });
  return paths;
}
function pathLength(path) {
  if (path.center && path.radius != null) return Math.PI * 2 * path.radius;
  const points = path.points ?? [];
  const segments = points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0);
  return segments + (path.closed && points.length > 2 ? distance(points[points.length - 1], points[0]) : 0);
}
function pathBounds(path, expansion) {
  if (path.center && path.radius != null) {
    const radius = path.radius + expansion;
    return { left: path.center[0] - radius, right: path.center[0] + radius, bottom: path.center[1] - radius, top: path.center[1] + radius };
  }
  const points = path.points ?? [];
  if (!points.length) return null;
  return {
    left: Math.min(...points.map(([x]) => x)) - expansion,
    right: Math.max(...points.map(([x]) => x)) + expansion,
    bottom: Math.min(...points.map(([, y]) => y)) - expansion,
    top: Math.max(...points.map(([, y]) => y)) + expansion
  };
}
function pointRectDistance(x, y, rect) {
  return Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.bottom - y, 0, y - rect.top));
}
function segmentsIntersect(a, b, c, d) {
  const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const abC = cross(a, b, c);
  const abD = cross(a, b, d);
  const cdA = cross(c, d, a);
  const cdB = cross(c, d, b);
  return abC * abD < 0 && cdA * cdB < 0;
}
function pointSegmentDistance(point, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSquared));
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
}
function segmentRectDistance(a, b, rect) {
  const corners = [[rect.left, rect.bottom], [rect.right, rect.bottom], [rect.right, rect.top], [rect.left, rect.top]];
  if (a[0] >= rect.left && a[0] <= rect.right && a[1] >= rect.bottom && a[1] <= rect.top || b[0] >= rect.left && b[0] <= rect.right && b[1] >= rect.bottom && b[1] <= rect.top || corners.some((corner, index) => segmentsIntersect(a, b, corner, corners[(index + 1) % corners.length]))) return 0;
  return Math.min(
    pointRectDistance(a[0], a[1], rect),
    pointRectDistance(b[0], b[1], rect),
    ...corners.map((corner) => pointSegmentDistance(corner, a, b))
  );
}
function pathHitsClamp(path, clamp2, toolRadius) {
  const rect = { left: clamp2.x, right: clamp2.x + clamp2.width, bottom: clamp2.y, top: clamp2.y + clamp2.height };
  if (path.center && path.radius != null) {
    const minDistance = pointRectDistance(path.center[0], path.center[1], rect);
    const maxDistance = Math.max(
      ...[
        [rect.left, rect.bottom],
        [rect.right, rect.bottom],
        [rect.right, rect.top],
        [rect.left, rect.top]
      ].map(([x, y]) => Math.hypot(path.center[0] - x, path.center[1] - y))
    );
    return minDistance <= path.radius + toolRadius && maxDistance >= Math.max(0, path.radius - toolRadius);
  }
  const points = path.points ?? [];
  const segments = points.slice(1).map((point, index) => [points[index], point]);
  if (path.closed && points.length > 2) segments.push([points[points.length - 1], points[0]]);
  return segments.some(([a, b]) => segmentRectDistance(a, b, rect) <= toolRadius);
}
function validateToolpathSetup(part2, profile2, setup2, paths = generateToolpaths(part2, profile2)) {
  const issues = [];
  for (const message of cutoutGeometryIssues(part2)) issues.push({ level: "error", message });
  for (let i = 0; i < part2.holes.length; i++) {
    for (let j = i + 1; j < part2.holes.length; j++) {
      const a = part2.holes[i];
      const b = part2.holes[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < (a.dia + b.dia) / 2 - 0.01) {
        issues.push({ level: "error", message: `${a.kind} and ${b.kind} drilling holes overlap; their cutter sweeps collide.` });
      }
    }
    const hole = part2.holes[i];
    for (const groove of part2.grooves) {
      const bounds = { left: Math.min(groove.x1, groove.x2), right: Math.max(groove.x1, groove.x2), bottom: Math.min(groove.y1, groove.y2), top: Math.max(groove.y1, groove.y2) };
      const nearestX = Math.max(bounds.left, Math.min(hole.x, bounds.right));
      const nearestY = Math.max(bounds.bottom, Math.min(hole.y, bounds.top));
      if (Math.hypot(hole.x - nearestX, hole.y - nearestY) < hole.dia / 2 - 0.01) {
        issues.push({ level: "error", message: `${hole.kind} drilling hole intersects a ${groove.kind === "slot" ? "slot" : "groove"} cutter path.` });
      }
    }
  }
  for (let i = 0; i < part2.grooves.length; i++) {
    const a = part2.grooves[i];
    const aBounds = { left: Math.min(a.x1, a.x2), right: Math.max(a.x1, a.x2), bottom: Math.min(a.y1, a.y2), top: Math.max(a.y1, a.y2) };
    for (let j = i + 1; j < part2.grooves.length; j++) {
      const b = part2.grooves[j];
      const bBounds = { left: Math.min(b.x1, b.x2), right: Math.max(b.x1, b.x2), bottom: Math.min(b.y1, b.y2), top: Math.max(b.y1, b.y2) };
      if (aBounds.left < bBounds.right && aBounds.right > bBounds.left && aBounds.bottom < bBounds.top && aBounds.top > bBounds.bottom) {
        issues.push({ level: "error", message: `${a.kind === "slot" ? "Slot" : "Groove"} and ${b.kind === "slot" ? "slot" : "groove"} cutter sweeps intersect.` });
      }
    }
  }
  const { cutTool, drillTool } = toolAssignments(profile2);
  const drillToolIsUsed = profile2.activeDrillToolNumber !== 0 && paths.some((path) => path.toolNumber === profile2.activeDrillToolNumber);
  const positiveValues = [
    [`T${cutTool.toolNumber} cutter diameter`, cutTool.diameter],
    [`T${cutTool.toolNumber} maximum step-down`, cutTool.maxStepDown],
    [`T${cutTool.toolNumber} cut feed`, cutTool.feedRate],
    [`T${cutTool.toolNumber} plunge feed`, cutTool.plungeRate],
    ...drillToolIsUsed ? [
      [`T${drillTool.toolNumber} drill diameter`, drillTool.diameter],
      [`T${drillTool.toolNumber} drill step-down`, drillTool.maxStepDown],
      [`T${drillTool.toolNumber} drill feed`, drillTool.feedRate],
      [`T${drillTool.toolNumber} drill plunge feed`, drillTool.plungeRate]
    ] : [],
    ["rapid rate", profile2.rapidRate],
    ["stock width", setup2.stockWidth],
    ["stock height", setup2.stockHeight],
    ["stock thickness", setup2.stockThickness],
    ["safe Z", setup2.safeZ]
  ];
  for (const [label, value] of positiveValues) {
    if (!Number.isFinite(value) || value <= 0) issues.push({ level: "error", message: `${label} must be a finite value greater than zero.` });
  }
  const toolNumbersUsed = new Set(paths.map((path) => path.toolNumber));
  for (const toolNumber of toolNumbersUsed) {
    const tool = profile2.tools?.find((candidate) => candidate.toolNumber === toolNumber);
    if (!tool && profile2.tools?.length) {
      issues.push({ level: "error", message: `T${toolNumber} is assigned to a toolpath but is missing from the machine profile.` });
      continue;
    }
    if (!tool) continue;
    if (!tool.enabled) issues.push({ level: "error", message: `T${toolNumber} is assigned to a toolpath but is disabled in the machine profile.` });
    const unsupportedImportedShape = Boolean(tool.sourceRecordType) && (tool.toolShape === "unknown" || !["end-mill", "slot-drill", "drill"].includes(tool.toolShape ?? ""));
    if (unsupportedImportedShape) {
      issues.push({ level: "error", message: `T${toolNumber} is ${tool.toolShape}; the 2D toolpath simulator only supports round end mills and drills.` });
    }
    const processValuesCheckedAbove = toolNumber === cutTool.toolNumber || drillToolIsUsed && toolNumber === drillTool.toolNumber;
    if (!processValuesCheckedAbove && [tool.diameter, tool.maxStepDown, tool.feedRate, tool.plungeRate].some((value) => !Number.isFinite(value) || value <= 0)) {
      issues.push({ level: "error", message: `T${toolNumber} must have positive finite diameter, step-down, cutting feed, and plunge feed values.` });
    }
    const spindleSpeed = tool.spindleSpeed > 0 ? tool.spindleSpeed : profile2.spindleSpeedConfigured ? profile2.spindleSpeed : 0;
    if (!Number.isFinite(spindleSpeed) || spindleSpeed <= 0) {
      issues.push({ level: "error", message: `T${toolNumber} must have a positive finite spindle RPM from its TDB record or machine profile.` });
    }
    if (!Number.isFinite(tool.stepOverPercent) || tool.stepOverPercent <= 0 || tool.stepOverPercent > 100) {
      issues.push({ level: "error", message: `T${toolNumber} stepover must be greater than zero and at most 100% of cutter diameter.` });
    }
  }
  for (const path of paths) {
    if (path.depth != null && (!Number.isFinite(path.depth) || path.depth <= 0 || path.depth > part2.thickness)) {
      issues.push({ level: "error", message: `${path.kind} toolpath depth must be greater than zero and no deeper than the part thickness (${part2.thickness}mm).` });
    }
  }
  if (setup2.stockThickness + 0.01 < part2.thickness) {
    issues.push({ level: "error", message: `Stock thickness (${setup2.stockThickness}mm) is less than the part cutting depth (${part2.thickness}mm).` });
  }
  if (!paths.some((path) => path.kind === "profile")) {
    issues.push({ level: "error", message: "The part outline cannot be offset into a valid cutter path." });
  }
  part2.holes.forEach((hole, holeIndex) => {
    const holePaths = paths.filter((path) => path.id === `hole-${holeIndex}` || path.id.startsWith(`hole-${holeIndex}-`));
    const pathTool = holePaths.length ? profile2.tools?.find((tool) => tool.toolNumber === holePaths[0].toolNumber) : void 0;
    const holeTool = pathTool ?? (drillTool.kind === "drill" ? drillTool : cutTool);
    if (holeTool.kind === "drill") {
      if (holeTool.diameter > hole.dia) issues.push({ level: "error", message: `T${holeTool.toolNumber} drill \xD8${holeTool.diameter}mm is larger than the ${hole.kind} hole \xD8${hole.dia}mm.` });
      else if (Math.abs(hole.dia - holeTool.diameter) > 0.1) issues.push({ level: "warning", message: `${hole.kind} hole \xD8${hole.dia}mm differs from T${holeTool.toolNumber} drill \xD8${holeTool.diameter}mm; check the intended drilling strategy.` });
    } else if (holeTool.diameter >= hole.dia) {
      issues.push({ level: "error", message: `T${holeTool.toolNumber} router \xD8${holeTool.diameter}mm cannot clear the ${hole.kind} hole \xD8${hole.dia}mm.` });
    }
    if (holePaths.some((path) => path.depth != null && path.depth > part2.thickness)) {
      issues.push({ level: "error", message: `The ${hole.kind} hole depth exceeds the part thickness.` });
    }
  });
  (part2.cutouts ?? []).forEach((cutout) => {
    const tooSmall = cutout.shape === "circle" ? (cutout.diameter ?? 0) <= cutTool.diameter : Math.min(cutout.width ?? 0, cutout.height ?? 0) <= cutTool.diameter;
    if (tooSmall) issues.push({ level: "error", message: `Cutout "${cutout.label || cutout.id}" is too small for T${cutTool.toolNumber} (\xD8${cutTool.diameter}mm).` });
  });
  part2.grooves.forEach((groove, index) => {
    const groovePath = paths.find((path) => path.id.startsWith(`groove-${index}-`));
    const grooveTool = groovePath ? profile2.tools?.find((tool2) => tool2.toolNumber === groovePath.toolNumber) : void 0;
    const tool = grooveTool ?? cutTool;
    if (groove.width < tool.diameter) issues.push({ level: "error", message: `${groove.kind === "slot" ? "Slot" : "Groove"} width ${groove.width}mm is smaller than T${tool.toolNumber} (\xD8${tool.diameter}mm).` });
  });
  const stockLeft = (part2.w - setup2.stockWidth) / 2;
  const stockBottom = (part2.h - setup2.stockHeight) / 2;
  for (const path of paths) {
    const swept = pathBounds(path, path.toolDiameter / 2);
    if (swept && (swept.left < stockLeft - 0.01 || swept.right > stockLeft + setup2.stockWidth + 0.01 || swept.bottom < stockBottom - 0.01 || swept.top > stockBottom + setup2.stockHeight + 0.01)) {
      issues.push({ level: "error", message: `The ${path.kind} cutter path does not fit inside the configured stock.` });
      break;
    }
    if (!swept) continue;
    for (const clamp2 of setup2.clamps) {
      if (![clamp2.x, clamp2.y, clamp2.width, clamp2.height].every(Number.isFinite) || clamp2.width <= 0 || clamp2.height <= 0) {
        issues.push({ level: "error", message: "Clamp zones must have finite coordinates and positive width/height." });
        break;
      }
      const clampRight = clamp2.x + clamp2.width;
      const clampTop = clamp2.y + clamp2.height;
      if (clamp2.x < stockLeft || clamp2.y < stockBottom || clampRight > stockLeft + setup2.stockWidth || clampTop > stockBottom + setup2.stockHeight) {
        issues.push({ level: "warning", message: `Clamp "${clamp2.id}" extends outside the configured stock area.` });
      }
      if (pathHitsClamp(path, clamp2, path.toolDiameter / 2)) {
        issues.push({ level: "error", message: `T${path.toolNumber} ${path.kind} cutter sweep may hit clamp "${clamp2.id}".` });
      }
    }
  }
  return issues;
}
function estimatePartToolpath(part2, profile2) {
  const { cutTool, drillTool } = toolAssignments(profile2);
  const paths = generateToolpaths(part2, profile2);
  const toolForPath = (path) => profile2.tools.find((tool) => tool.toolNumber === path.toolNumber) ?? (path.toolNumber === drillTool.toolNumber ? drillTool : cutTool);
  const depthForPath = (path) => path.depth ?? (path.kind === "hole" ? part2.holes[Number(path.id.slice("hole-".length).split("-")[0])]?.depth ?? 0 : part2.thickness);
  const passesForPath = (path) => Math.max(1, Math.ceil(depthForPath(path) / toolForPath(path).maxStepDown));
  const cuttingDistanceMm = paths.reduce((sum, path) => sum + pathLength(path) * passesForPath(path), 0) * part2.qty;
  const plungeDistanceMm = paths.reduce((sum, path) => sum + (path.kind === "hole" && path.radius === 0 ? depthForPath(path) * passesForPath(path) : 0), 0) * part2.qty;
  const operationCount = paths.length;
  const rapidDistanceMm = Math.max(0, operationCount - 1) * Math.hypot(part2.w, part2.h) * part2.qty;
  const cuttingSeconds = paths.reduce((sum, path) => {
    const tool = toolForPath(path);
    return sum + pathLength(path) * passesForPath(path) * part2.qty / tool.feedRate * 60;
  }, 0);
  const plungeSeconds = paths.reduce((sum, path) => {
    if (path.kind !== "hole" || path.radius !== 0) return sum;
    const tool = toolForPath(path);
    return sum + depthForPath(path) * passesForPath(path) * part2.qty / tool.plungeRate * 60;
  }, 0);
  const rapidSeconds = rapidDistanceMm / profile2.rapidRate * 60;
  const passes = paths.reduce((sum, path) => sum + passesForPath(path), 0) * part2.qty;
  return { cuttingDistanceMm, plungeDistanceMm, rapidDistanceMm, estimatedSeconds: cuttingSeconds + plungeSeconds + rapidSeconds, passes };
}

// src/lib/gcode.ts
var CNC_CLAMP_HOLE_EDGE_CLEARANCE = 10;
function validateSyntecMachineCoordinates(options2, stockThickness) {
  if (options2.machineHomeX != null && !Number.isFinite(options2.machineHomeX) || options2.machineHomeY != null && !Number.isFinite(options2.machineHomeY)) {
    return ["Syntec home X and Y coordinates must be finite values."];
  }
  const parkZ = options2.machineParkZ ?? 100;
  return !Number.isFinite(parkZ) || parkZ <= stockThickness ? [`Syntec park Z must be a finite value above the stock thickness (${number(stockThickness)}mm).`] : [];
}
function controllerName(controller) {
  if (controller === "grbl") return "GRBL";
  if (controller === "mach3") return "Mach3";
  if (controller === "linuxcnc") return "LinuxCNC";
  if (controller === "iso-tap") return "ISO G-code (mm)";
  if (controller === "artcam-atc") return "ArtCAM ATC reference";
  return "Syntec-MM-Arcs-ATC";
}
function cncProgramExtension(controller) {
  if (controller === "syntec-atc" || controller === "artcam-atc") return ".TXT";
  if (controller === "iso-tap") return ".tap";
  return ".nc";
}
function cncProgramFormatLabel(controller) {
  if (controller === "syntec-atc") return "Syntec-MM-Arcs-ATC (*.TXT)";
  if (controller === "artcam-atc") return "ArtCAM ATC reference \xB7 one tool (*.TXT)";
  if (controller === "iso-tap") return "ISO G-code \xB7 mm (*.tap)";
  return `${controllerName(controller)} (*.nc)`;
}
function safeComment(value) {
  return value.replace(/[()\r\n]/g, " ").replace(/[^\x20-\x7E]/g, "?").trim().slice(0, 100);
}
function number(value) {
  return Number(value.toFixed(3)).toString();
}
function artcamNumber(value) {
  return value.toFixed(4);
}
function contourPoints(path) {
  if (path.center && path.radius != null) {
    if (path.radius <= 0) return [path.center];
    const segments = Math.max(48, Math.ceil(Math.PI * 2 * path.radius / 2));
    return Array.from({ length: segments + 1 }, (_, index) => {
      const angle = index / segments * Math.PI * 2;
      return [path.center[0] + Math.cos(angle) * path.radius, path.center[1] + Math.sin(angle) * path.radius];
    });
  }
  const points = path.points ?? [];
  if (path.closed && points.length > 2) return [...points, points[0]];
  return points;
}
function pathDepth(part2, path, options2) {
  if (Number.isFinite(path.depth)) return path.depth;
  if (path.kind === "hole") {
    const index = Number(path.id.slice("hole-".length).split("-")[0]);
    return part2.holes[index]?.depth ?? 0;
  }
  if (path.kind === "groove") return options2.grooveDepth;
  return part2.thickness;
}
function xyAtOrigin([x, y], setup2, stockLeft, stockBottom) {
  const localX = x - stockLeft;
  const localY = y - stockBottom;
  return [
    setup2.origin.includes("right") ? setup2.stockWidth - localX : localX,
    setup2.origin.includes("top") ? setup2.stockHeight - localY : localY
  ];
}
function pathLength2(points) {
  return points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point[0] - points[index][0], point[1] - points[index][1]), 0);
}
function cumulativeDistances(points) {
  const distances = [0];
  for (let index = 1; index < points.length; index++) {
    distances.push(distances[index - 1] + Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
  }
  return distances;
}
function conventionalCutPoints(path, points, origin) {
  if (!path.closed || path.kind === "groove" || points.length < 3) return points;
  const [firstX, firstY] = points[0];
  const [lastX, lastY] = points[points.length - 1];
  const contour = points.length > 3 && Math.hypot(firstX - lastX, firstY - lastY) < 1e-8 ? points.slice(0, -1) : points;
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
function pointAtDistance(points, distance2) {
  let remaining = distance2;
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
function contourBreaks(points, tabCount, tabWidth) {
  const length = pathLength2(points);
  const breaks = /* @__PURE__ */ new Set([0, length]);
  let travelled = 0;
  for (let index = 1; index < points.length; index++) {
    travelled += Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]);
    breaks.add(travelled);
  }
  for (let index = 0; index < tabCount; index++) {
    const center = (index + 0.5) * length / tabCount;
    breaks.add(Math.max(0, center - tabWidth / 2));
    breaks.add(Math.min(length, center + tabWidth / 2));
  }
  return [...breaks].sort((a, b) => a - b);
}
function generateCncProgram(part2, profile2, setup2, options2) {
  const paths = generateToolpaths(part2, profile2);
  const issues = validateToolpathSetup(part2, profile2, setup2, paths).filter((issue) => issue.level === "error").map((issue) => issue.message);
  const cutTool = profile2.tools?.find((tool) => tool.toolNumber === profile2.activeCutToolNumber);
  const drillTool = profile2.activeDrillToolNumber === 0 ? void 0 : profile2.tools?.find((tool) => tool.toolNumber === profile2.activeDrillToolNumber);
  const isSupportedController = profile2.controller === "grbl" || profile2.controller === "mach3" || profile2.controller === "linuxcnc" || profile2.controller === "iso-tap" || profile2.controller === "syntec-atc" || profile2.controller === "artcam-atc";
  if (!isSupportedController) {
    issues.push("Choose a supported CNC post-processor in Settings \u2192 Workshop.");
  }
  if (!cutTool?.enabled || cutTool.kind !== "router") issues.push("The active cutting tool must be enabled and configured as a router/end mill.");
  if (profile2.activeDrillToolNumber !== 0 && (!drillTool?.enabled || drillTool.kind !== "drill")) {
    issues.push("The active drilling tool must be enabled and configured as a drill, or disable the drill assignment to route holes with the cutter.");
  }
  for (const [label, tool] of [["cutter", cutTool], ...drillTool ? [["drill", drillTool]] : []]) {
    if (tool && [tool.diameter, tool.maxStepDown, tool.feedRate, tool.plungeRate].some((value) => !Number.isFinite(value) || value <= 0)) {
      issues.push(`The active ${label} must have positive finite diameter, step-down, cutting feed, and plunge feed values.`);
    }
  }
  part2.holes.forEach((hole, index) => {
    const holePath = paths.find((path) => path.id === `hole-${index}` || path.id.startsWith(`hole-${index}-`));
    const holeDepth = holePath?.depth ?? hole.depth;
    if (!Number.isFinite(holeDepth) || holeDepth <= 0 || holeDepth > part2.thickness) {
      issues.push(`Hole ${index + 1} depth must be greater than zero and no deeper than the part.`);
    }
    const holeTool = holePath ? profile2.tools.find((tool) => tool.toolNumber === holePath.toolNumber) : void 0;
    if (holeTool?.kind === "drill" && Math.abs(hole.dia - holeTool.diameter) > 0.1) {
      issues.push(`Hole ${index + 1} is \xD8${number(hole.dia)}mm but T${holeTool.toolNumber} is \xD8${number(holeTool.diameter)}mm; direct drilling will not create the specified diameter.`);
    }
    if (holeTool?.kind === "router" && holeTool.diameter >= hole.dia) {
      issues.push(`Hole ${index + 1} is too small to area-clear with T${holeTool.toolNumber} (\xD8${number(holeTool.diameter)}mm).`);
    }
  });
  if (part2.grooves.length > 0 && profile2.operationToolingId !== ATC_OPERATION_TOOLING_RULES_ID && (!Number.isFinite(options2.grooveDepth) || options2.grooveDepth <= 0 || options2.grooveDepth > part2.thickness)) {
    issues.push("Groove depth must be greater than zero and no deeper than the part thickness.");
  }
  const holdDownMode = options2.holdDownMode ?? "tabs";
  const usesTabs = holdDownMode === "tabs" || holdDownMode === "both";
  const usesOnionSkin = holdDownMode === "onion-skin" || holdDownMode === "both";
  if (usesTabs) {
    if (!Number.isInteger(options2.tabCount) || options2.tabCount < 2) issues.push("Use at least two holding tabs on each closed contour.");
    if (!Number.isFinite(options2.tabWidth) || options2.tabWidth <= 0) issues.push("Tab width must be greater than zero.");
    if (!Number.isFinite(options2.tabThickness) || options2.tabThickness <= 0 || options2.tabThickness >= part2.thickness) {
      issues.push("Tab thickness must be greater than zero and less than the part thickness.");
    }
  }
  if (usesOnionSkin) {
    const skin = options2.onionSkinMm ?? 0;
    if (!Number.isFinite(skin) || skin <= 0 || skin >= part2.thickness) {
      issues.push("Onion-skin thickness must be greater than zero and less than the part thickness.");
    }
  }
  if (profile2.controller === "artcam-atc") {
    if (!Number.isInteger(options2.toolNumber)) issues.push("Select one tool for the ArtCAM-reference single-tool file.");
    else if (!profile2.tools.some((tool) => tool.toolNumber === options2.toolNumber && tool.enabled)) {
      issues.push(`T${options2.toolNumber} must be an enabled tool in the active machine profile.`);
    }
    if (!paths.some((path) => path.toolNumber === options2.toolNumber)) issues.push(`No part operations use T${options2.toolNumber ?? "(selected tool)"}.`);
    if (setup2.safeZ <= setup2.stockThickness) issues.push("ArtCAM-reference safe Z must be above the sheet top surface (stock thickness).");
  }
  if (profile2.controller === "syntec-atc" && setup2.safeZ <= setup2.stockThickness) {
    issues.push("Syntec safe Z must be above the sheet top surface (stock thickness) because this post uses bottom-referenced Z.");
  }
  if (profile2.controller === "syntec-atc") {
    issues.push(...validateSyntecMachineCoordinates(options2, setup2.stockThickness));
  }
  if (usesTabs) {
    for (const path of paths.filter((candidate) => candidate.closed && candidate.kind !== "hole")) {
      const length = pathLength2(contourPoints(path));
      if (options2.tabCount > 0 && options2.tabWidth * options2.tabCount >= length) {
        issues.push(`${path.id}: tab width/count exceed the contour length.`);
      }
      if (options2.tabWidth <= path.toolDiameter) {
        issues.push(`${path.id}: holding tab width must exceed the ${number(path.toolDiameter)}mm cutter diameter.`);
      }
    }
  }
  for (const issue of validateToolpathSetup(part2, profile2, setup2, paths)) {
    if (issue.level === "warning" && issue.message.startsWith("Clamp ") && issue.message.includes("extends outside")) {
      issues.push(issue.message);
    }
  }
  if (issues.length) return { program: "", issues: [...new Set(issues)], moves: [] };
  const outputPaths = profile2.controller === "artcam-atc" ? paths.filter((path) => path.toolNumber === options2.toolNumber) : paths;
  return renderProgram(part2, profile2, setup2, options2, outputPaths, (part2.w - setup2.stockWidth) / 2, (part2.h - setup2.stockHeight) / 2);
}
function placedPoint(placed, margin, [x, y]) {
  const local = placed.rotated ? [y, placed.part.w - x] : [x, y];
  return [placed.x + margin + local[0], placed.y + margin + local[1]];
}
function cncProfileStartNodePoints(points) {
  if (points.length < 2) return points;
  return points.flatMap((point, index) => {
    const next = points[(index + 1) % points.length];
    return [point, [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2]];
  });
}
function cncRestoreProfileStartNodePoints(rotatedPoints, selectedNode) {
  if (!rotatedPoints.length || !Number.isFinite(selectedNode)) return rotatedPoints;
  const offset = (Math.trunc(selectedNode) % rotatedPoints.length + rotatedPoints.length) % rotatedPoints.length;
  return rotatedPoints.map(
    (_, index) => rotatedPoints[(index - offset + rotatedPoints.length) % rotatedPoints.length]
  );
}
function cncSheetPartOrder(sheet, _clampHoles = [], margin = 0) {
  if (!sheet.placed.length) return [];
  const parts = sheet.placed.map((placed, index) => ({
    index,
    partNumber: placed.part.partNumber,
    originDistance: Math.hypot(placed.x + margin, placed.y + margin),
    area: placed.w * placed.h,
    x: placed.x,
    y: placed.y
  }));
  if (parts.some((part2) => Number.isFinite(part2.partNumber))) {
    return parts.sort((a, b) => {
      const aNumber = Number.isFinite(a.partNumber) ? a.partNumber : Number.POSITIVE_INFINITY;
      const bNumber = Number.isFinite(b.partNumber) ? b.partNumber : Number.POSITIVE_INFINITY;
      return aNumber - bNumber || a.index - b.index;
    }).map((placed) => placed.index);
  }
  return parts.sort(
    (a, b) => b.originDistance - a.originDistance || a.area - b.area || b.y - a.y || b.x - a.x || a.index - b.index
  ).map((placed) => placed.index);
}
function cncSheetDefaultStartNodes(sheet, profile2, margin, partOrder) {
  void partOrder;
  return Object.fromEntries(sheet.placed.flatMap((placed, index) => {
    const profilePath = generateToolpaths(placed.part, profile2).find((path) => path.kind === "profile" && path.closed && path.points?.length);
    if (!profilePath?.points) return [];
    const nodes = cncProfileStartNodePoints(profilePath.points);
    const placedNodes = nodes.map((point) => placedPoint(placed, margin, point));
    const minY = Math.min(...placedNodes.map(([, y]) => y));
    const centerX = (Math.min(...placedNodes.map(([x]) => x)) + Math.max(...placedNodes.map(([x]) => x))) / 2;
    const bottomEdgeMidpoints = placedNodes.map((point, node) => ({ point, node })).filter(({ node, point }) => node % 2 === 1 && point[1] <= minY + 1e-5);
    const candidates = bottomEdgeMidpoints.length ? bottomEdgeMidpoints : placedNodes.map((point, node) => ({ point, node })).filter(({ node }) => node % 2 === 1);
    const nodeIndex = candidates.sort(
      (a, b) => Math.abs(a.point[0] - centerX) - Math.abs(b.point[0] - centerX) || a.node - b.node
    )[0]?.node ?? 0;
    return [[index, nodeIndex]];
  }));
}
function generateCncSheetToolpaths(sheet, profile2, margin, grooveDepth, partOrder, startNodesByPart = {}, screwHoles2 = []) {
  const indexes = Array.from({ length: sheet.placed.length }, (_, index) => index);
  const requestedOrder = partOrder ?? cncSheetPartOrder(sheet);
  const orderIndexes = [...new Set(requestedOrder.filter((index) => Number.isInteger(index) && index >= 0 && index < indexes.length))];
  const orderedIndexes = [...orderIndexes, ...indexes.filter((index) => !orderIndexes.includes(index))];
  const defaultStartNodes = cncSheetDefaultStartNodes(sheet, profile2, margin, orderedIndexes);
  const partRanks = new Map(orderedIndexes.map((index, rank) => [index, rank]));
  const operationPriority = { hole: 0, groove: 1, cutout: 2, profile: 3 };
  const partPaths = orderedIndexes.flatMap((index) => {
    const placed = sheet.placed[index];
    const cncPart = drawerSlideGrooveForCnc(placed.part, profile2);
    return generateToolpaths(cncPart, profile2).map((path, operationIndex) => ({ path, operationIndex })).map(({ path, operationIndex }) => {
      const requestedNode = startNodesByPart[index] ?? defaultStartNodes[index] ?? 0;
      const profilePoints = path.kind === "profile" && path.closed && path.points?.length ? cncProfileStartNodePoints(path.points) : path.points;
      const pointCount = profilePoints?.length ?? 0;
      const nodeIndex = pointCount && Number.isFinite(requestedNode) ? (Math.trunc(requestedNode) % pointCount + pointCount) % pointCount : 0;
      const points = path.kind === "profile" && path.closed && profilePoints?.length ? profilePoints.map((_, pointIndex) => profilePoints[(pointIndex + nodeIndex) % profilePoints.length]) : path.points;
      return {
        path: {
          ...path,
          id: `part-${index + 1}-${path.id}`,
          ...path.center ? { center: placedPoint(placed, margin, path.center) } : {},
          ...points ? { points: points.map((point) => placedPoint(placed, margin, point)) } : {},
          depth: path.depth ?? (path.kind === "groove" ? grooveDepth : placed.part.thickness)
        },
        operationIndex,
        partIndex: index
      };
    });
  }).sort(
    (a, b) => operationPriority[a.path.kind] - operationPriority[b.path.kind] || (partRanks.get(a.partIndex) ?? 0) - (partRanks.get(b.partIndex) ?? 0) || a.operationIndex - b.operationIndex
  ).map(({ path }) => path);
  const screwHolePaths2 = (screwHoles2 ?? []).map((hole, index) => ({
    id: `sheet-screw-hole-${index + 1}`,
    kind: "hole",
    center: [hole.x, hole.y],
    radius: 0,
    closed: false,
    toolNumber: hole.toolNumber,
    toolDiameter: hole.diameter,
    depth: hole.depth
  }));
  return [...screwHolePaths2, ...partPaths];
}
function drawerSlideGrooveForCnc(part2, profile2) {
  const slideLength = part2.drawerSlideLengthMm;
  if (typeof slideLength !== "number" || !Number.isFinite(slideLength) || slideLength <= 0 || !part2.grooves.length) return part2;
  const drawerGrooveTool = profile2.tools.find((tool) => tool.toolNumber === 3);
  return {
    ...part2,
    grooves: part2.grooves.map((groove) => {
      if (groove.kind === "slot") return groove;
      const horizontal = part2.drawerSlideAxis ? part2.drawerSlideAxis === "x" : Math.abs(groove.x2 - groove.x1) >= Math.abs(groove.y2 - groove.y1);
      const sideLength = horizontal ? part2.w : part2.h;
      if (sideLength <= 0) return groove;
      const grooveLength = slideLength;
      const acrossOffset = horizontal ? (Math.min(groove.y1, groove.y2) + Math.max(groove.y1, groove.y2)) / 2 : (Math.min(groove.x1, groove.x2) + Math.max(groove.x1, groove.x2)) / 2;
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
          width
        };
      }
      return {
        ...groove,
        x1: acrossOffset - width / 2,
        y1: start,
        x2: acrossOffset + width / 2,
        y2: end,
        width
      };
    })
  };
}
function cncSheetClampHoleLocations(sheet, margin, diameter = ATC_CLAMP_HOLE_DIAMETER, partClearance = 5, origin = "bottom-left", clampAxis = "X") {
  if (!sheet.placed.length || ![margin, diameter, partClearance].every(Number.isFinite) || margin < 0 || diameter <= 0 || partClearance < 0) return [];
  const holeRadius = diameter / 2;
  const edgeSafe = holeRadius + CNC_CLAMP_HOLE_EDGE_CLEARANCE;
  const sideX = origin.includes("left") ? edgeSafe : sheet.sheetW - edgeSafe;
  const sideY = origin.includes("bottom") ? edgeSafe : sheet.sheetH - edgeSafe;
  const candidates = [];
  const positionsAlong = (length) => {
    const start = edgeSafe;
    const end = length - edgeSafe;
    if (end < start) return [];
    const intervals = Math.max(2, Math.ceil((end - start) / 250));
    return Array.from({ length: intervals + 1 }, (_, index) => start + (end - start) * index / intervals);
  };
  if (clampAxis === "X") positionsAlong(sheet.sheetH).forEach((y) => candidates.push([sideX, y]));
  else positionsAlong(sheet.sheetW).forEach((x) => candidates.push([x, sideY]));
  const validHole = ([x, y]) => sheet.placed.every((placed) => {
    const left = placed.x + margin;
    const right = left + placed.w;
    const bottom = placed.y + margin;
    const top = bottom + placed.h;
    const dx = Math.max(left - x, 0, x - right);
    const dy = Math.max(bottom - y, 0, y - top);
    return Math.hypot(dx, dy) >= holeRadius + partClearance;
  });
  const holes = [];
  for (const candidate of candidates) {
    if (!validHole(candidate) || holes.some(([x, y]) => Math.hypot(x - candidate[0], y - candidate[1]) < 30)) continue;
    holes.push(candidate);
  }
  return holes;
}
function canMoveCncPart(sheet, partIndex, x, y, margin, clearance, origin = "bottom-left", clampAxis = "X") {
  const moving = sheet.placed[partIndex];
  if (!moving || ![x, y, margin, clearance].every(Number.isFinite) || margin < 0 || clearance < 0) return false;
  const { left: leftMargin, right: rightMargin, bottom: bottomMargin, top: topMargin } = nestSheetEdgeMargins(margin, clearance, origin, clampAxis);
  if (x + margin < leftMargin || y + margin < bottomMargin || x + moving.w + margin > sheet.sheetW - rightMargin || y + moving.h + margin > sheet.sheetH - topMargin) return false;
  return sheet.placed.every((other, otherIndex) => {
    if (otherIndex === partIndex) return true;
    const separated = x + moving.w + clearance <= other.x || other.x + other.w + clearance <= x || y + moving.h + clearance <= other.y || other.y + other.h + clearance <= y;
    return separated;
  });
}
function generateCncSheetProgram(sheet, profile2, setup2, options2, unplacedCount = 0) {
  const issues = [];
  if (!sheet.placed.length) issues.push("The selected sheet has no placed parts.");
  if (unplacedCount > 0) issues.push(`${unplacedCount} part(s) remain unplaced in this material group; resolve nesting before generating a sheet program.`);
  if (Math.abs(setup2.stockWidth - sheet.sheetW) > 0.01 || Math.abs(setup2.stockHeight - sheet.sheetH) > 0.01) {
    issues.push("Simulation stock dimensions must match the selected nested sheet.");
  }
  if ((profile2.controller === "artcam-atc" || profile2.controller === "syntec-atc") && Math.abs(setup2.stockThickness - sheet.thickness) > 0.01) {
    issues.push(`${profile2.controller === "syntec-atc" ? "Syntec" : "ArtCAM-reference"} stock thickness must match the selected nested sheet for bottom-referenced Z output.`);
  }
  if (!Number.isFinite(options2.sheetMargin) || options2.sheetMargin < 0) issues.push("Sheet margin must be a finite non-negative value.");
  if (options2.requireClampHoles && (options2.screwHoles?.length ?? 0) < 3) {
    issues.push(`At least 3 clamp holes must fit along the selected X0 or Y0 edge; adjust the layout or disable clamp holes.`);
  }
  const holdDownMode = options2.holdDownMode ?? "tabs";
  const usesTabs = holdDownMode === "tabs" || holdDownMode === "both";
  const usesOnionSkin = holdDownMode === "onion-skin" || holdDownMode === "both";
  if (usesTabs) {
    if (!Number.isInteger(options2.tabCount) || options2.tabCount < 2) issues.push("Use at least two holding tabs on each closed contour.");
    if (!Number.isFinite(options2.tabWidth) || options2.tabWidth <= 0) issues.push("Tab width must be greater than zero.");
    if (!Number.isFinite(options2.tabThickness) || options2.tabThickness <= 0 || options2.tabThickness >= sheet.thickness) {
      issues.push("Tab thickness must be greater than zero and less than the sheet thickness.");
    }
  }
  if (usesOnionSkin) {
    const skin = options2.onionSkinMm ?? 0;
    if (!Number.isFinite(skin) || skin <= 0 || skin >= sheet.thickness) {
      issues.push("Onion-skin thickness must be greater than zero and less than the sheet thickness.");
    }
  }
  const activeCutTool = profile2.tools.find((tool) => tool.toolNumber === profile2.activeCutToolNumber);
  const activeDrillTool = profile2.activeDrillToolNumber === 0 ? void 0 : profile2.tools.find((tool) => tool.toolNumber === profile2.activeDrillToolNumber);
  if (!activeCutTool?.enabled || activeCutTool.kind !== "router") issues.push("The active cutting tool must be enabled and configured as a router/end mill.");
  if (profile2.activeDrillToolNumber !== 0 && (!activeDrillTool?.enabled || activeDrillTool.kind !== "drill")) {
    issues.push("The active drilling tool must be enabled and configured as a drill, or disable the drill assignment to route holes with the cutter.");
  }
  const isSupportedController = profile2.controller === "grbl" || profile2.controller === "mach3" || profile2.controller === "linuxcnc" || profile2.controller === "iso-tap" || profile2.controller === "syntec-atc" || profile2.controller === "artcam-atc";
  if (!isSupportedController) {
    issues.push("Choose a supported CNC post-processor in Settings \u2192 Workshop.");
  }
  if (!sheet.placed.length) return { program: "", issues: [...new Set(issues)], moves: [] };
  if (profile2.controller === "artcam-atc") {
    if (!Number.isInteger(options2.toolNumber)) issues.push("Select one tool for the ArtCAM-reference single-tool file.");
    else if (!profile2.tools.some((tool) => tool.toolNumber === options2.toolNumber && tool.enabled)) {
      issues.push(`T${options2.toolNumber} must be an enabled tool in the active machine profile.`);
    }
    if (setup2.safeZ <= sheet.thickness) issues.push("ArtCAM-reference safe Z must be above the sheet top surface (stock thickness).");
  }
  if (profile2.controller === "syntec-atc" && setup2.safeZ <= sheet.thickness) {
    issues.push("Syntec safe Z must be above the sheet top surface (stock thickness) because this post uses bottom-referenced Z.");
  }
  if (profile2.controller === "syntec-atc") {
    issues.push(...validateSyntecMachineCoordinates(options2, sheet.thickness));
  }
  if (issues.length) return { program: "", issues: [...new Set(issues)], moves: [] };
  const paths = generateCncSheetToolpaths(
    sheet,
    profile2,
    options2.sheetMargin,
    options2.grooveDepth,
    options2.partOrder,
    options2.startNodesByPart,
    options2.screwHoles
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
      const left = placed.x + options2.sheetMargin;
      const right = left + placed.w;
      const bottom = placed.y + options2.sheetMargin;
      const top = bottom + placed.h;
      return minX < right && maxX > left && minY < top && maxY > bottom;
    });
    if (collision) {
      issues.push(`${path.id}: selected slide groove cutter envelope would cut neighboring part "${collision.part.name}"; move the part or use a shorter slide.`);
    }
  }
  for (const [index, hole] of (options2.screwHoles ?? []).entries()) {
    if (![hole.x, hole.y, hole.diameter, hole.depth].every(Number.isFinite) || hole.diameter <= 0 || hole.depth <= 0 || hole.depth > sheet.thickness) {
      issues.push(`Screw hole ${index + 1} must have finite coordinates and a positive depth no greater than the sheet thickness.`);
      continue;
    }
    if (hole.depth >= sheet.thickness) {
      issues.push(`Sheet clamping hole ${index + 1} must not pass through the sheet.`);
    }
    if (Math.abs(hole.diameter - ATC_CLAMP_HOLE_DIAMETER) > 0.1) {
      issues.push(`Sheet clamping hole ${index + 1} must be \xD8${ATC_CLAMP_HOLE_DIAMETER}mm.`);
    }
    const holeRadius = hole.diameter / 2;
    if (hole.x < holeRadius + CNC_CLAMP_HOLE_EDGE_CLEARANCE || sheet.sheetW - hole.x < holeRadius + CNC_CLAMP_HOLE_EDGE_CLEARANCE || hole.y < holeRadius + CNC_CLAMP_HOLE_EDGE_CLEARANCE || sheet.sheetH - hole.y < holeRadius + CNC_CLAMP_HOLE_EDGE_CLEARANCE) {
      issues.push(`Screw hole ${index + 1} must keep at least ${CNC_CLAMP_HOLE_EDGE_CLEARANCE}mm between the hole edge and the sheet edge.`);
    }
    const tool = profile2.tools.find((candidate) => candidate.toolNumber === hole.toolNumber);
    if (!tool?.enabled || tool.kind !== "drill" || Math.abs(tool.diameter - hole.diameter) > 0.1) {
      issues.push(`Screw hole ${index + 1} requires an enabled T${hole.toolNumber} drill matching the \xD8${number(hole.diameter)}mm hole.`);
    }
    for (const placed of sheet.placed) {
      const left = placed.x + options2.sheetMargin;
      const right = left + placed.w;
      const bottom = placed.y + options2.sheetMargin;
      const top = bottom + placed.h;
      const dx = Math.max(left - hole.x, 0, hole.x - right);
      const dy = Math.max(bottom - hole.y, 0, hole.y - top);
      const minDistance = hole.diameter / 2 + (options2.screwHolePartClearance ?? 0);
      if (Math.hypot(dx, dy) < minDistance) {
        issues.push(`Screw hole ${index + 1} is too close to part "${placed.part.name}"; move the part or disable screw holes.`);
        break;
      }
    }
  }
  if (profile2.controller === "artcam-atc" && !paths.some((path) => path.toolNumber === options2.toolNumber)) {
    issues.push(`No sheet operations use T${options2.toolNumber ?? "(selected tool)"}.`);
  }
  if (issues.length) return { program: "", issues: [...new Set(issues)], moves: [] };
  const sheetPart = {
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
    cutouts: []
  };
  for (const [index, placed] of sheet.placed.entries()) {
    const partPaths = generateToolpaths(placed.part, profile2);
    const allowance = Math.max(options2.sheetMargin, (activeCutTool?.diameter ?? 0) / 2) + 1;
    const localSetup = {
      ...setup2,
      stockWidth: placed.part.w + allowance * 2,
      stockHeight: placed.part.h + allowance * 2,
      stockThickness: sheet.thickness,
      clamps: []
    };
    issues.push(...validateToolpathSetup(placed.part, profile2, localSetup, partPaths).filter((issue) => issue.level === "error").map((issue) => `Part ${index + 1} (${placed.part.name}): ${issue.message}`));
    if (placed.part.grooves.length > 0 && (!Number.isFinite(options2.grooveDepth) || options2.grooveDepth <= 0 || options2.grooveDepth > placed.part.thickness)) {
      issues.push(`Part ${index + 1} (${placed.part.name}): groove depth must be greater than zero and no deeper than the part.`);
    }
  }
  issues.push(...validateToolpathSetup(sheetPart, profile2, setup2, paths).filter((issue) => issue.level === "error").map((issue) => issue.message));
  if (usesTabs) {
    for (const path of paths.filter((candidate) => candidate.closed && candidate.kind !== "hole")) {
      const length = pathLength2(contourPoints(path));
      if (options2.tabCount > 0 && options2.tabWidth * options2.tabCount >= length) issues.push(`${path.id}: tab width/count exceed the contour length.`);
      if (activeCutTool && options2.tabWidth <= activeCutTool.diameter) issues.push(`${path.id}: holding tab width must exceed the ${number(activeCutTool.diameter)}mm cutter diameter.`);
    }
  }
  if (issues.length) return { program: "", issues: [...new Set(issues)], moves: [] };
  let outputPaths = profile2.controller === "artcam-atc" ? paths.filter((path) => path.toolNumber === options2.toolNumber) : paths;
  if (options2.optimizeRapids && profile2.controller !== "syntec-atc") {
    const requestedOrder = options2.partOrder ?? cncSheetPartOrder(sheet);
    const lastPartIdx = requestedOrder.at(-1);
    const lastProfileId = lastPartIdx != null ? `part-${lastPartIdx + 1}-part-profile` : void 0;
    outputPaths = optimizeSheetPathOrder(outputPaths, setup2.origin, lastProfileId);
  }
  const pieceNumbersByPartIndex = Object.fromEntries(
    sheet.placed.map((placed, index) => [index, Number.isFinite(placed.part.partNumber) ? placed.part.partNumber : null])
  );
  return renderProgram(
    sheetPart,
    profile2,
    setup2,
    { ...options2, pieceNumbersByPartIndex },
    outputPaths,
    0,
    0
  );
}
function pathAnchorPoints(path, origin) {
  const pts = conventionalCutPoints(path, contourPoints(path), origin);
  if (!pts.length) return { start: [0, 0], end: [0, 0] };
  return { start: pts[0], end: pts[pts.length - 1] };
}
function optimizeSheetPathOrder(paths, origin, lastProfileId) {
  const screwHoles2 = paths.filter((p) => p.id.startsWith("sheet-screw-hole-"));
  const rest = paths.filter((p) => !p.id.startsWith("sheet-screw-hole-"));
  const ordered = [];
  let cursor = [0, 0];
  const pickNearest = (pool, pinnedLastId) => {
    const remaining = [...pool];
    let pinned;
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
  if (screwHoles2.length) pickNearest(screwHoles2);
  const kinds = ["hole", "groove", "cutout", "profile"];
  for (const kind of kinds) {
    const bucket = rest.filter((p) => p.kind === kind);
    if (!bucket.length) continue;
    const toolOrder = [];
    for (const p of bucket) {
      if (!toolOrder.includes(p.toolNumber)) toolOrder.push(p.toolNumber);
    }
    for (let ti = 0; ti < toolOrder.length; ti++) {
      const tn = toolOrder[ti];
      const sub = bucket.filter((p) => p.toolNumber === tn);
      const pinId = kind === "profile" && lastProfileId && sub.some((p) => p.id === lastProfileId) ? lastProfileId : void 0;
      pickNearest(sub, pinId);
    }
  }
  return ordered;
}
function buildPassSchedule(path, depth, stepDown, options2, isArtcamReference, pointCount) {
  const isTabbedCapable = path.kind !== "hole" && (!isArtcamReference || path.kind === "profile") && path.closed && pointCount > 2;
  const holdDownMode = options2.holdDownMode ?? "tabs";
  const onionSkin = options2.onionSkinMm ?? 0;
  if (path.kind === "profile" && isTabbedCapable && (holdDownMode === "onion-skin" || holdDownMode === "both") && Number.isFinite(onionSkin) && onionSkin > 0 && onionSkin < depth) {
    const roughDepth = depth - onionSkin;
    const roughPasses = Math.max(1, Math.ceil(roughDepth / stepDown));
    const schedule = [];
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
      useTabs: holdDownMode !== "onion-skin" && isTabbedCapable && pass === passCount
    };
  });
}
function buildRampPrefix(sheetPts, rampLength) {
  const dists = cumulativeDistances(sheetPts);
  const totalLen = dists[dists.length - 1] ?? 0;
  if (sheetPts.length < 2 || totalLen <= 1e-6) {
    return { rampPts: sheetPts.slice(0, 1), rampDistances: [0], rampEndIndex: 0, remainingStartDist: 0 };
  }
  const target = Math.max(0.5, Math.min(rampLength, totalLen));
  const rampPts = [sheetPts[0]];
  const rampDistances = [0];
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
function renderProgram(part2, profile2, setup2, options2, paths, stockLeft, stockBottom) {
  const activeCutTool = profile2.tools.find((tool) => tool.toolNumber === profile2.activeCutToolNumber);
  if (!activeCutTool) return { program: "", issues: ["The active cutting tool is not configured."], moves: [] };
  const toolRuns = [];
  for (const path of paths) {
    const currentRun = toolRuns.at(-1);
    if (currentRun?.toolNumber === path.toolNumber) currentRun.paths.push(path);
    else toolRuns.push({ toolNumber: path.toolNumber, paths: [path] });
  }
  const isArtcamReference = profile2.controller === "artcam-atc";
  const isSyntec = profile2.controller === "syntec-atc";
  const isBottomReferenced = isArtcamReference || isSyntec;
  const workOffset = options2.workOffset ?? "G54";
  const parkMode = options2.parkMode ?? "safe-z";
  const vacuumControl = options2.vacuumControl === true && !isSyntec;
  const emitMetricG21 = options2.emitMetricG21 === true;
  const useCannedDrill = options2.useCannedDrill === true;
  const rampEnabled = options2.rampEnabled === true;
  const rampLengthMm = Math.max(2, Math.min(80, options2.rampLengthMm ?? 20));
  const useArcForAllPosts = true;
  const clearanceTopRel = isBottomReferenced ? setup2.safeZ - setup2.stockThickness : setup2.safeZ;
  const machineHomeX = options2.machineHomeX ?? 0;
  const machineHomeY = options2.machineHomeY ?? 3e3;
  const machineParkZ = options2.machineParkZ ?? 100;
  const firstTool = toolRuns[0] && profile2.tools.find((candidate) => candidate.toolNumber === toolRuns[0].toolNumber);
  if (isArtcamReference && (!options2.toolNumber || toolRuns.length !== 1 || !firstTool)) {
    return { program: "", issues: ["ArtCAM-reference output requires exactly one configured tool per file."], moves: [] };
  }
  const lines = [];
  const moves = [];
  let curPos = [0, 0, clearanceTopRel];
  const emitLine = (text) => {
    lines.push(text);
    return lines.length;
  };
  const recordMove = (lineNumber, spec) => {
    const from = [curPos[0], curPos[1], curPos[2]];
    const to = [spec.to[0], spec.to[1], spec.to[2]];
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
      distanceMm
    });
    curPos = to;
  };
  const emitArcSubMoves = (lineNumber, center, fromPt, toPt, fromZ, toZ, clockwise, opKind, opId, toolNumber, toolDiameter, passNumber, totalPasses, feedRate) => {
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
        feedRate
      });
    }
  };
  if (isArtcamReference && firstTool) {
    emitLine(`(CNC-PRO ${controllerName(profile2.controller)} program - single tool)`);
    emitLine(`(STOCK) (X=${setup2.stockWidth.toFixed(3)}, Y=${setup2.stockHeight.toFixed(3)}, Z=${setup2.stockThickness.toFixed(3)})`);
    emitLine(`(XY work zero: ${setup2.origin}; Z0: bottom of stock; verify ${workOffset} setup)`);
    emitLine(`(Verify the controller, tool length offset, spindle direction, workholding and clearances before cycle start)`);
    if (emitMetricG21) emitLine("G21");
    emitLine(`G90 G80 ${workOffset}`);
    emitLine(`T${firstTool.toolNumber}`);
    emitLine(`G43 H${firstTool.toolNumber}`);
    emitLine(`(TOOL NUMBER:${firstTool.toolNumber}) (${firstTool.diameter.toFixed(3)} mm dia. ${safeComment(firstTool.name)})`);
    emitLine(`G0 Z${artcamNumber(setup2.safeZ)}`);
    emitLine(`M3 S${artcamNumber(firstTool.spindleSpeed > 0 ? firstTool.spindleSpeed : profile2.spindleSpeed)}`);
    if (vacuumControl) emitLine("M8");
  } else if (isSyntec) {
    emitLine(`(${safeComment(part2.name)})`);
    emitLine(`(STOCK) (X=${setup2.stockWidth.toFixed(3)}, Y=${setup2.stockHeight.toFixed(3)}, Z=${setup2.stockThickness.toFixed(3)})`);
    emitLine(`G90 G80 ${workOffset}`);
  } else {
    emitLine(`(CNC-PRO ${controllerName(profile2.controller)} program)`);
    emitLine(`(${safeComment(part2.cabName)} - ${safeComment(part2.name)})`);
    emitLine(`(Units: mm; XY work zero: ${setup2.origin}; Z0: top of stock)`);
    emitLine(`(Verify tooling, work offsets, workholding, spindle direction and clearances before cycle start)`);
    emitLine("G21");
    emitLine("G90");
    emitLine("G17");
    emitLine("G94");
    emitLine(workOffset);
    emitLine(`G0 Z${number(setup2.safeZ)}`);
  }
  let directionCommentAdded = false;
  for (const [runIndex, { toolNumber, paths: toolPaths }] of toolRuns.entries()) {
    const tool = profile2.tools.find((candidate) => candidate.toolNumber === toolNumber) ?? activeCutTool;
    const spindleSpeed = tool.spindleSpeed > 0 ? tool.spindleSpeed : profile2.spindleSpeed;
    const rapidRate = profile2.rapidRate > 0 ? profile2.rapidRate : 6e3;
    if (isArtcamReference) {
      if (toolNumber !== options2.toolNumber) return { program: "", issues: ["ArtCAM-reference output cannot mix tools in one file."], moves: [] };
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
          feedRate: rapidRate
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
          feedRate: rapidRate
        });
        emitLine(`M3 S${Math.round(spindleSpeed)}`);
      }
    } else {
      emitLine("");
      emitLine(`(Tool T${toolNumber}: ${safeComment(tool.name)} dia ${number(tool.diameter)} mm)`);
      if (vacuumControl && runIndex > 0) emitLine("M9");
      emitLine("M5");
      if (profile2.controller === "grbl") {
        emitLine(`M0 (Install T${toolNumber} - ${safeComment(tool.name)} - then resume)`);
      } else {
        emitLine(`T${toolNumber} M6`);
      }
      emitLine(`S${number(spindleSpeed)} M3`);
      emitLine("G4 P2");
      if (vacuumControl) emitLine("M8");
    }
    const format = isBottomReferenced ? artcamNumber : number;
    const clearanceZ = format(setup2.safeZ);
    const plungeFeedStr = isSyntec ? String(Math.round(tool.plungeRate)) : format(tool.plungeRate);
    const cutFeedStr = isSyntec ? String(Math.round(tool.feedRate)) : format(tool.feedRate);
    const zCoord = (topRelDepth) => isBottomReferenced ? artcamNumber(setup2.stockThickness + topRelDepth) : number(topRelDepth);
    for (const path of toolPaths) {
      const depth = pathDepth(part2, path, options2);
      const stepDown = tool.maxStepDown;
      if (!Number.isFinite(depth) || depth <= 0 || !Number.isFinite(stepDown) || stepDown <= 0) {
        return { program: "", issues: [`${path.id}: operation depth and tool step-down must be positive finite values.`], moves: [] };
      }
      const rawSheetPts = conventionalCutPoints(path, contourPoints(path), setup2.origin);
      if (!rawSheetPts.length) continue;
      if (!directionCommentAdded) {
        emitLine("(Cut direction: conventional; external profiles CW, internal contours CCW)");
        directionCommentAdded = true;
      }
      emitLine("");
      emitLine(`(${safeComment(path.kind)}: ${safeComment(path.id)})`);
      const ownerNumber = Number(path.id.match(/^part-(\d+)-/)?.[1]);
      const pieceNumber = ownerNumber > 0 ? options2.pieceNumbersByPartIndex?.[ownerNumber - 1] : null;
      if (pieceNumber != null && Number.isFinite(pieceNumber)) emitLine(`(PIECE NUMBER: ${pieceNumber})`);
      const isDirectDrill = path.kind === "hole" && path.radius === 0;
      if (isDirectDrill && useCannedDrill) {
        const sheetPt = rawSheetPts[0];
        const mPt = xyAtOrigin(sheetPt, setup2, stockLeft, stockBottom);
        const rTopRel = Math.min(clearanceTopRel, 2);
        const rZ = isBottomReferenced ? artcamNumber(setup2.stockThickness + rTopRel) : number(rTopRel);
        const targetZ = zCoord(-depth);
        const lClear = emitLine(`G0 Z${clearanceZ}`);
        recordMove(lClear, {
          kind: "retract",
          operationKind: path.kind,
          operationId: path.id,
          toolNumber,
          toolDiameter: path.toolDiameter,
          passNumber: 1,
          totalPasses: 1,
          to: [curPos[0], curPos[1], clearanceTopRel],
          feedRate: rapidRate
        });
        const lRapid = emitLine(`G0 X${format(mPt[0])} Y${format(mPt[1])}`);
        recordMove(lRapid, {
          kind: "rapid",
          operationKind: path.kind,
          operationId: path.id,
          toolNumber,
          toolDiameter: path.toolDiameter,
          passNumber: 1,
          totalPasses: 1,
          to: [sheetPt[0], sheetPt[1], clearanceTopRel],
          feedRate: rapidRate
        });
        const isPeck = depth > stepDown + 1e-5;
        const drillLine = isPeck ? `G83 X${format(mPt[0])} Y${format(mPt[1])} Z${targetZ} R${rZ} Q${format(stepDown)} F${plungeFeedStr}` : `G81 X${format(mPt[0])} Y${format(mPt[1])} Z${targetZ} R${rZ} F${plungeFeedStr}`;
        const lDrill = emitLine(drillLine);
        recordMove(lDrill, {
          kind: "plunge",
          operationKind: path.kind,
          operationId: path.id,
          toolNumber,
          toolDiameter: path.toolDiameter,
          passNumber: 1,
          totalPasses: 1,
          to: [sheetPt[0], sheetPt[1], -depth],
          feedRate: tool.plungeRate
        });
        recordMove(lDrill, {
          kind: "retract",
          operationKind: path.kind,
          operationId: path.id,
          toolNumber,
          toolDiameter: path.toolDiameter,
          passNumber: 1,
          totalPasses: 1,
          to: [sheetPt[0], sheetPt[1], rTopRel],
          feedRate: rapidRate
        });
        emitLine("G80");
        const lExit = emitLine(`G0 Z${clearanceZ}`);
        recordMove(lExit, {
          kind: "retract",
          operationKind: path.kind,
          operationId: path.id,
          toolNumber,
          toolDiameter: path.toolDiameter,
          passNumber: 1,
          totalPasses: 1,
          to: [sheetPt[0], sheetPt[1], clearanceTopRel],
          feedRate: rapidRate
        });
        continue;
      }
      const schedule = buildPassSchedule(path, depth, stepDown, options2, isArtcamReference, rawSheetPts.length);
      const totalPasses = schedule.length;
      const originalDistances = cumulativeDistances(rawSheetPts);
      const contourLength = originalDistances[originalDistances.length - 1];
      const tabCenters = Array.from({ length: options2.tabCount }, (_, index) => (index + 0.5) * contourLength / options2.tabCount);
      let prevPassDepth = 0;
      for (let passIdx = 0; passIdx < totalPasses; passIdx++) {
        const passNumber = passIdx + 1;
        const { passDepth, useTabs } = schedule[passIdx];
        const distances = useTabs ? contourBreaks(rawSheetPts, options2.tabCount, options2.tabWidth) : originalDistances;
        const sheetPassPts = useTabs ? distances.map((distance2) => pointAtDistance(rawSheetPts, distance2)) : rawSheetPts;
        const xy = sheetPassPts.map((point) => xyAtOrigin(point, setup2, stockLeft, stockBottom));
        const lClear = emitLine(`G0 Z${clearanceZ}`);
        recordMove(lClear, {
          kind: "retract",
          operationKind: path.kind,
          operationId: path.id,
          toolNumber,
          toolDiameter: path.toolDiameter,
          passNumber,
          totalPasses,
          to: [curPos[0], curPos[1], clearanceTopRel],
          feedRate: rapidRate
        });
        const lRapid = emitLine(`G0 X${format(xy[0][0])} Y${format(xy[0][1])}`);
        recordMove(lRapid, {
          kind: "rapid",
          operationKind: path.kind,
          operationId: path.id,
          toolNumber,
          toolDiameter: path.toolDiameter,
          passNumber,
          totalPasses,
          to: [sheetPassPts[0][0], sheetPassPts[0][1], clearanceTopRel],
          feedRate: rapidRate
        });
        const cutZ = isBottomReferenced ? artcamNumber(setup2.stockThickness - passDepth) : `-${number(passDepth)}`;
        const useArc = useArcForAllPosts && path.center && path.radius != null && path.radius > 0 && !useTabs;
        if (isDirectDrill) {
          const lPlunge2 = emitLine(`G1 Z${cutZ} F${plungeFeedStr}`);
          recordMove(lPlunge2, {
            kind: "plunge",
            operationKind: path.kind,
            operationId: path.id,
            toolNumber,
            toolDiameter: path.toolDiameter,
            passNumber,
            totalPasses,
            to: [sheetPassPts[0][0], sheetPassPts[0][1], -passDepth],
            feedRate: tool.plungeRate
          });
          const lRetract = emitLine(`G0 Z${clearanceZ}`);
          recordMove(lRetract, {
            kind: "retract",
            operationKind: path.kind,
            operationId: path.id,
            toolNumber,
            toolDiameter: path.toolDiameter,
            passNumber,
            totalPasses,
            to: [sheetPassPts[0][0], sheetPassPts[0][1], clearanceTopRel],
            feedRate: rapidRate
          });
          prevPassDepth = passDepth;
          continue;
        }
        if (useArc) {
          const centerSheet = path.center;
          const center = xyAtOrigin(centerSheet, setup2, stockLeft, stockBottom);
          const start = xy[0];
          const oppositeSheet = [centerSheet[0] - path.radius, centerSheet[1]];
          const opposite = xyAtOrigin(oppositeSheet, setup2, stockLeft, stockBottom);
          const originMirrors = setup2.origin.includes("right") !== setup2.origin.includes("top");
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
              kind: "plunge",
              operationKind: path.kind,
              operationId: path.id,
              toolNumber,
              toolDiameter: path.toolDiameter,
              passNumber,
              totalPasses,
              to: [sheetPassPts[0][0], sheetPassPts[0][1], entryZTopRel],
              feedRate: tool.plungeRate
            });
            const lHelix1 = emitLine(
              `${motion} X${format(opposite[0])} Y${format(opposite[1])} Z${zCoord(midZTopRel)} I${format(i1)} J${format(j1)} F${cutFeedStr}`
            );
            emitArcSubMoves(
              lHelix1,
              centerSheet,
              sheetPassPts[0],
              oppositeSheet,
              entryZTopRel,
              midZTopRel,
              sheetClockwise,
              path.kind,
              path.id,
              toolNumber,
              path.toolDiameter,
              passNumber,
              totalPasses,
              tool.feedRate
            );
            const lHelix2 = emitLine(
              `${motion} X${format(start[0])} Y${format(start[1])} Z${cutZ} I${format(i2)} J${format(j2)}`
            );
            emitArcSubMoves(
              lHelix2,
              centerSheet,
              oppositeSheet,
              sheetPassPts[0],
              midZTopRel,
              -passDepth,
              sheetClockwise,
              path.kind,
              path.id,
              toolNumber,
              path.toolDiameter,
              passNumber,
              totalPasses,
              tool.feedRate
            );
            const lFlat1 = emitLine(
              `${motion} X${format(opposite[0])} Y${format(opposite[1])} I${format(i1)} J${format(j1)} F${cutFeedStr}`
            );
            emitArcSubMoves(
              lFlat1,
              centerSheet,
              sheetPassPts[0],
              oppositeSheet,
              -passDepth,
              -passDepth,
              sheetClockwise,
              path.kind,
              path.id,
              toolNumber,
              path.toolDiameter,
              passNumber,
              totalPasses,
              tool.feedRate
            );
            const lFlat2 = emitLine(
              `${motion} X${format(start[0])} Y${format(start[1])} I${format(i2)} J${format(j2)}${isSyntec ? "" : ` F${cutFeedStr}`}`
            );
            emitArcSubMoves(
              lFlat2,
              centerSheet,
              oppositeSheet,
              sheetPassPts[0],
              -passDepth,
              -passDepth,
              sheetClockwise,
              path.kind,
              path.id,
              toolNumber,
              path.toolDiameter,
              passNumber,
              totalPasses,
              tool.feedRate
            );
          } else {
            const lPlunge2 = emitLine(`G1 Z${cutZ} F${plungeFeedStr}`);
            recordMove(lPlunge2, {
              kind: "plunge",
              operationKind: path.kind,
              operationId: path.id,
              toolNumber,
              toolDiameter: path.toolDiameter,
              passNumber,
              totalPasses,
              to: [sheetPassPts[0][0], sheetPassPts[0][1], -passDepth],
              feedRate: tool.plungeRate
            });
            const lArc1 = emitLine(
              `${motion} X${format(opposite[0])} Y${format(opposite[1])} I${format(i1)} J${format(j1)} F${cutFeedStr}`
            );
            emitArcSubMoves(
              lArc1,
              centerSheet,
              sheetPassPts[0],
              oppositeSheet,
              -passDepth,
              -passDepth,
              sheetClockwise,
              path.kind,
              path.id,
              toolNumber,
              path.toolDiameter,
              passNumber,
              totalPasses,
              tool.feedRate
            );
            const lArc2 = emitLine(
              `${motion} X${format(start[0])} Y${format(start[1])} I${format(i2)} J${format(j2)}${isSyntec ? "" : ` F${cutFeedStr}`}`
            );
            emitArcSubMoves(
              lArc2,
              centerSheet,
              oppositeSheet,
              sheetPassPts[0],
              -passDepth,
              -passDepth,
              sheetClockwise,
              path.kind,
              path.id,
              toolNumber,
              path.toolDiameter,
              passNumber,
              totalPasses,
              tool.feedRate
            );
          }
          prevPassDepth = passDepth;
          continue;
        }
        if (rampEnabled && sheetPassPts.length >= 2) {
          const entryDepth = prevPassDepth;
          const lStartPlunge = emitLine(`G1 Z${zCoord(-entryDepth)} F${plungeFeedStr}`);
          recordMove(lStartPlunge, {
            kind: "plunge",
            operationKind: path.kind,
            operationId: path.id,
            toolNumber,
            toolDiameter: path.toolDiameter,
            passNumber,
            totalPasses,
            to: [sheetPassPts[0][0], sheetPassPts[0][1], -entryDepth],
            feedRate: tool.plungeRate
          });
          const { rampPts, rampDistances, rampEndIndex, remainingStartDist } = buildRampPrefix(sheetPassPts, rampLengthMm);
          const rampSpan = Math.max(1e-6, remainingStartDist);
          if (!path.closed) {
            const midDepth = entryDepth + (passDepth - entryDepth) * 0.5;
            for (let i = 1; i < rampPts.length; i++) {
              const frac = rampDistances[i] / rampSpan;
              const rz = -(entryDepth + (midDepth - entryDepth) * frac);
              const mp = xyAtOrigin(rampPts[i], setup2, stockLeft, stockBottom);
              const lr = emitLine(`G1 X${format(mp[0])} Y${format(mp[1])} Z${zCoord(rz)} F${cutFeedStr}`);
              recordMove(lr, {
                kind: "ramp",
                operationKind: path.kind,
                operationId: path.id,
                toolNumber,
                toolDiameter: path.toolDiameter,
                passNumber,
                totalPasses,
                to: [rampPts[i][0], rampPts[i][1], rz],
                feedRate: tool.feedRate
              });
            }
            for (let i = rampPts.length - 2; i >= 0; i--) {
              const frac = 1 - rampDistances[i] / rampSpan;
              const rz = -(midDepth + (passDepth - midDepth) * frac);
              const mp = xyAtOrigin(rampPts[i], setup2, stockLeft, stockBottom);
              const lr = emitLine(`G1 X${format(mp[0])} Y${format(mp[1])} Z${zCoord(rz)} F${cutFeedStr}`);
              recordMove(lr, {
                kind: "ramp",
                operationKind: path.kind,
                operationId: path.id,
                toolNumber,
                toolDiameter: path.toolDiameter,
                passNumber,
                totalPasses,
                to: [rampPts[i][0], rampPts[i][1], rz],
                feedRate: tool.feedRate
              });
            }
            for (let index = 1; index < xy.length; index++) {
              const point = xy[index];
              const sPt = sheetPassPts[index];
              const z = -passDepth;
              if (isBottomReferenced) {
                const move = `X${artcamNumber(point[0])} Y${artcamNumber(point[1])} Z${artcamNumber(setup2.stockThickness + z)}`;
                const lc = emitLine(isSyntec && index > 1 ? move : `G1 ${move} F${cutFeedStr}`);
                recordMove(lc, {
                  kind: "cut",
                  operationKind: path.kind,
                  operationId: path.id,
                  toolNumber,
                  toolDiameter: path.toolDiameter,
                  passNumber,
                  totalPasses,
                  to: [sPt[0], sPt[1], z],
                  feedRate: tool.feedRate
                });
              } else {
                const lc = emitLine(`G1 X${number(point[0])} Y${number(point[1])} Z${number(z)} F${number(tool.feedRate)}`);
                recordMove(lc, {
                  kind: "cut",
                  operationKind: path.kind,
                  operationId: path.id,
                  toolNumber,
                  toolDiameter: path.toolDiameter,
                  passNumber,
                  totalPasses,
                  to: [sPt[0], sPt[1], z],
                  feedRate: tool.feedRate
                });
              }
            }
          } else {
            for (let i = 1; i < rampPts.length; i++) {
              const midpoint = ((rampDistances[i - 1] ?? 0) + (rampDistances[i] ?? 0)) / 2;
              const inTab = useTabs && tabCenters.some((center) => Math.abs(midpoint - center) <= options2.tabWidth / 2 + 1e-8);
              const targetDepth = inTab ? Math.max(0, passDepth - options2.tabThickness) : passDepth;
              const frac = rampDistances[i] / rampSpan;
              const rz = -(entryDepth + (targetDepth - entryDepth) * frac);
              const mp = xyAtOrigin(rampPts[i], setup2, stockLeft, stockBottom);
              const lr = emitLine(`G1 X${format(mp[0])} Y${format(mp[1])} Z${zCoord(rz)} F${cutFeedStr}`);
              recordMove(lr, {
                kind: "ramp",
                operationKind: path.kind,
                operationId: path.id,
                toolNumber,
                toolDiameter: path.toolDiameter,
                passNumber,
                totalPasses,
                to: [rampPts[i][0], rampPts[i][1], rz],
                feedRate: tool.feedRate
              });
            }
            for (let index = rampEndIndex + 1; index < xy.length; index++) {
              const point = xy[index];
              const sPt = sheetPassPts[index];
              const prevDist = index === rampEndIndex + 1 ? Math.max(distances[index - 1] ?? 0, remainingStartDist) : distances[index - 1] ?? 0;
              const midpoint = (prevDist + (distances[index] ?? 0)) / 2;
              const inTab = useTabs && tabCenters.some((center) => Math.abs(midpoint - center) <= options2.tabWidth / 2 + 1e-8);
              const z = inTab ? -Math.max(0, passDepth - options2.tabThickness) : -passDepth;
              if (isBottomReferenced) {
                const move = `X${artcamNumber(point[0])} Y${artcamNumber(point[1])} Z${artcamNumber(setup2.stockThickness + z)}`;
                const lc = emitLine(isSyntec && index > rampEndIndex + 1 ? move : `G1 ${move} F${cutFeedStr}`);
                recordMove(lc, {
                  kind: "cut",
                  operationKind: path.kind,
                  operationId: path.id,
                  toolNumber,
                  toolDiameter: path.toolDiameter,
                  passNumber,
                  totalPasses,
                  to: [sPt[0], sPt[1], z],
                  feedRate: tool.feedRate
                });
              } else {
                const lc = emitLine(`G1 X${number(point[0])} Y${number(point[1])} Z${number(z)} F${number(tool.feedRate)}`);
                recordMove(lc, {
                  kind: "cut",
                  operationKind: path.kind,
                  operationId: path.id,
                  toolNumber,
                  toolDiameter: path.toolDiameter,
                  passNumber,
                  totalPasses,
                  to: [sPt[0], sPt[1], z],
                  feedRate: tool.feedRate
                });
              }
            }
            for (let i = 1; i < rampPts.length; i++) {
              const midpoint = ((rampDistances[i - 1] ?? 0) + (rampDistances[i] ?? 0)) / 2;
              const inTab = useTabs && tabCenters.some((center) => Math.abs(midpoint - center) <= options2.tabWidth / 2 + 1e-8);
              const z = inTab ? -Math.max(0, passDepth - options2.tabThickness) : -passDepth;
              const mp = xyAtOrigin(rampPts[i], setup2, stockLeft, stockBottom);
              const lc = emitLine(`G1 X${format(mp[0])} Y${format(mp[1])} Z${zCoord(z)} F${cutFeedStr}`);
              recordMove(lc, {
                kind: "cut",
                operationKind: path.kind,
                operationId: path.id,
                toolNumber,
                toolDiameter: path.toolDiameter,
                passNumber,
                totalPasses,
                to: [rampPts[i][0], rampPts[i][1], z],
                feedRate: tool.feedRate
              });
            }
          }
          prevPassDepth = passDepth;
          continue;
        }
        const lPlunge = emitLine(`G1 Z${cutZ} F${plungeFeedStr}`);
        recordMove(lPlunge, {
          kind: "plunge",
          operationKind: path.kind,
          operationId: path.id,
          toolNumber,
          toolDiameter: path.toolDiameter,
          passNumber,
          totalPasses,
          to: [sheetPassPts[0][0], sheetPassPts[0][1], -passDepth],
          feedRate: tool.plungeRate
        });
        for (let index = 1; index < xy.length; index++) {
          const point = xy[index];
          const sPt = sheetPassPts[index];
          const midpoint = ((distances[index - 1] ?? 0) + (distances[index] ?? 0)) / 2;
          const inTab = useTabs && tabCenters.some((center) => Math.abs(midpoint - center) <= options2.tabWidth / 2 + 1e-8);
          const z = inTab ? -Math.max(0, passDepth - options2.tabThickness) : -passDepth;
          if (isBottomReferenced) {
            const move = `X${artcamNumber(point[0])} Y${artcamNumber(point[1])} Z${artcamNumber(setup2.stockThickness + z)}`;
            const lc = emitLine(isSyntec && index > 1 ? move : `G1 ${move} F${cutFeedStr}`);
            recordMove(lc, {
              kind: "cut",
              operationKind: path.kind,
              operationId: path.id,
              toolNumber,
              toolDiameter: path.toolDiameter,
              passNumber,
              totalPasses,
              to: [sPt[0], sPt[1], z],
              feedRate: tool.feedRate
            });
          } else {
            const lc = emitLine(`G1 X${number(point[0])} Y${number(point[1])} Z${number(z)} F${number(tool.feedRate)}`);
            recordMove(lc, {
              kind: "cut",
              operationKind: path.kind,
              operationId: path.id,
              toolNumber,
              toolDiameter: path.toolDiameter,
              passNumber,
              totalPasses,
              to: [sPt[0], sPt[1], z],
              feedRate: tool.feedRate
            });
          }
        }
        prevPassDepth = passDepth;
      }
      const lOpRetract = emitLine(`G0 Z${clearanceZ}`);
      recordMove(lOpRetract, {
        kind: "retract",
        operationKind: path.kind,
        operationId: path.id,
        toolNumber,
        toolDiameter: path.toolDiameter,
        passNumber: totalPasses,
        totalPasses,
        to: [curPos[0], curPos[1], clearanceTopRel],
        feedRate: rapidRate
      });
    }
  }
  emitLine("");
  if (isSyntec) {
    const lEndZ = emitLine(`G0 Z${artcamNumber(machineParkZ)}`);
    recordMove(lEndZ, {
      kind: "retract",
      operationKind: "system",
      operationId: "program-end",
      toolNumber: activeCutTool.toolNumber,
      toolDiameter: activeCutTool.diameter,
      passNumber: 1,
      totalPasses: 1,
      to: [curPos[0], curPos[1], machineParkZ],
      feedRate: profile2.rapidRate > 0 ? profile2.rapidRate : 6e3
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
      feedRate: profile2.rapidRate > 0 ? profile2.rapidRate : 6e3
    });
    emitLine("M5");
    emitLine("M30");
  } else {
    if (vacuumControl) emitLine("M9");
    emitLine("M5");
    const lEndZ = emitLine(`G0 Z${isArtcamReference ? artcamNumber(setup2.safeZ) : number(setup2.safeZ)}`);
    recordMove(lEndZ, {
      kind: "retract",
      operationKind: "system",
      operationId: "program-end",
      toolNumber: activeCutTool.toolNumber,
      toolDiameter: activeCutTool.diameter,
      passNumber: 1,
      totalPasses: 1,
      to: [curPos[0], curPos[1], clearanceTopRel],
      feedRate: profile2.rapidRate > 0 ? profile2.rapidRate : 6e3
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
    extension: cncProgramExtension(profile2.controller)
  };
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
  for (const r of c.rows) for (const col of r.columns) if (col.door) {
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
  const r = covers.find((c) => c.side === "R");
  return r ? coverThk(r, S) : 0;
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
    const liveProfile = S.drawerProfiles?.find((profile2) => profile2.id === dr.profileId);
    if (liveProfile) return liveProfile;
    if (dr.profileSnapshot?.id === dr.profileId) return dr.profileSnapshot;
  }
  return resolveDrawerProfile(dr.profileId, S);
}
function drawerSettingsFor(drawer, S, isKitchen = false) {
  const profile2 = drawerProfileOf(drawer, S);
  const length = Math.round(drawer.slideDepthCm);
  const sharedKitchenLength = isKitchen && (length === 45 || length === 50);
  const key = String(sharedKitchenLength ? 50 : length);
  const params = sharedKitchenLength ? { ...profile2.parametersByLength?.["45"], ...profile2.parametersByLength?.["50"] } : profile2.parametersByLength?.[key] ?? {};
  const pattern = drawer.profileId ? params.holePatternX : void 0;
  return {
    ...S,
    ...params,
    drawerBoxBackDeduct: params.drawerBoxBackDeduct ?? profile2.boxBackDeductByLength?.[key] ?? profile2.boxBackDeduct ?? S.drawerBoxBackDeduct,
    drawerBoxDepthFix: params.drawerBoxDepthFix ?? profile2.boxDepthFixByLength?.[key] ?? profile2.boxDepthFix ?? S.drawerBoxDepthFix,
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
    const profile2 = drawerProfileOf(dr, S);
    let profileKey = key;
    if (isKitchen && (dCm === 45 || dCm === 50)) {
      profileKey = profile2.parametersByLength?.["50"]?.holePatternX || profile2.holePatterns["50"] ? "50" : "45";
    }
    const pat = profile2.parametersByLength?.[profileKey]?.holePatternX ?? profile2.holePatterns[profileKey];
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
    const part2 = {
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
    const axis = part2.panelKey?.startsWith("side-") || part2.panelKey?.startsWith("upright:") ? "depth-w" : part2.panelKey === "top" || part2.panelKey === "bottom" || part2.panelKey?.startsWith("shelf:") || part2.panelKey?.startsWith("row:") ? "depth-h" : "none";
    const resolved = applyPanelOverrideToPart(part2, cab, method, axis);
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
  for (const part2 of parts) {
    const cutouts = (cab.cutouts ?? []).filter(
      (cutout) => cutout.partName === part2.name && Math.abs(cutout.partW - part2.w) < 0.05 && Math.abs(cutout.partH - part2.h) < 0.05
    );
    if (cutouts.length) {
      part2.cutouts = cutouts.map(({ id, shape, x, y, width, height, diameter, label }) => ({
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
  cab.rows.forEach((r) => {
    r.columns.forEach((c, ci) => {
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
    const rows = cab.rows.map((r, i) => ({ r, i })).filter(({ r }) => (r.box ?? 0) === bi);
    let y0 = 0;
    rows.forEach(({ r, i }, idx) => {
      const lays = columnLayout(cab, r, S);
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
          h: Math.max(20, r.h - S.dividerDeduct),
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
        buildColumn(cab, S, mk, lay, faceW, r.h, y0, tag, {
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
          dividerRowH: r.h,
          dividerRowY: y0
        });
      });
      y0 += r.h;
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
    const total = nested.reduce((a, r) => a + r.h, 0) || 1;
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
    const part2 = sides.first ? sides.L : sides.dividerL;
    if (!part2) return;
    const divYOff = !sides.first && centerDivY ? Math.max(0, (divBaseH - part2.h) / 2) : 0;
    const rawY = !sides.first && forcedY !== void 0 ? forcedY : sides.first ? y - ySideOff : y - divBaseY - divYOff;
    const flipX = !sides.first && !!part2.band.left && !part2.band.right;
    const holeX = flipX ? D - x : x;
    part2.holes.push({ x: holeX, y: clamp(rawY, 8, part2.h - 8), dia, depth: 12, kind });
    if (kind === "slide") part2.drawerSlideFrontEdge = flipX ? "left" : "right";
  };
  const drillRight = (x, y, dia, kind, forcedY) => {
    const part2 = sides.last ? sides.R : sides.dividerR;
    if (!part2) return;
    const divYOff = !sides.last && centerDivY ? Math.max(0, (divBaseH - part2.h) / 2) : 0;
    const rawY = !sides.last && forcedY !== void 0 ? forcedY : sides.last ? y - ySideOff : y - divBaseY - divYOff;
    const flipX = sides.last || !!part2.band.left && !part2.band.right;
    const holeX = flipX ? D - x : x;
    part2.holes.push({ x: holeX, y: clamp(rawY, 8, part2.h - 8), dia, depth: 12, kind });
    if (kind === "slide") part2.drawerSlideFrontEdge = flipX ? "left" : "right";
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

// src/lib/zip.ts
var encoder = new TextEncoder();
function write16(view, offset, value) {
  view.setUint16(offset, value, true);
}
function write32(view, offset, value) {
  view.setUint32(offset, value >>> 0, true);
}
function crc32(bytes) {
  let crc = 4294967295;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc >>> 1 ^ (crc & 1 ? 3988292384 : 0);
  }
  return (crc ^ 4294967295) >>> 0;
}
function createZipArchive(entries) {
  if (!entries.length) throw new Error("Cannot create an empty CNC export archive.");
  if (entries.length > 65535) throw new Error("The CNC export archive contains too many files.");
  const localRecords = [];
  const centralRecords = [];
  let localOffset = 0;
  for (const entry of entries) {
    if (!entry.name || entry.name.includes("/") || entry.name.includes("\\") || entry.name.includes("..")) {
      throw new Error(`Invalid CNC archive filename: ${entry.name}`);
    }
    const name = encoder.encode(entry.name);
    const content = encoder.encode(entry.content);
    if (name.length > 65535 || content.length > 4294967295) throw new Error(`CNC archive entry is too large: ${entry.name}`);
    const crc = crc32(content);
    const local = new Uint8Array(30 + name.length + content.length);
    const localView = new DataView(local.buffer);
    write32(localView, 0, 67324752);
    write16(localView, 4, 20);
    write16(localView, 6, 2048);
    write16(localView, 8, 0);
    write32(localView, 14, crc);
    write32(localView, 18, content.length);
    write32(localView, 22, content.length);
    write16(localView, 26, name.length);
    local.set(name, 30);
    local.set(content, 30 + name.length);
    localRecords.push(local);
    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    write32(centralView, 0, 33639248);
    write16(centralView, 4, 20);
    write16(centralView, 6, 20);
    write16(centralView, 8, 2048);
    write16(centralView, 10, 0);
    write32(centralView, 16, crc);
    write32(centralView, 20, content.length);
    write32(centralView, 24, content.length);
    write16(centralView, 28, name.length);
    write32(centralView, 42, localOffset);
    central.set(name, 46);
    centralRecords.push(central);
    localOffset += local.length;
  }
  const centralSize = centralRecords.reduce((sum, record) => sum + record.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  write32(endView, 0, 101010256);
  write16(endView, 8, entries.length);
  write16(endView, 10, entries.length);
  write32(endView, 12, centralSize);
  write32(endView, 16, localOffset);
  const archive = new Uint8Array(localOffset + centralSize + end.length);
  let offset = 0;
  for (const record of localRecords) {
    archive.set(record, offset);
    offset += record.length;
  }
  for (const record of centralRecords) {
    archive.set(record, offset);
    offset += record.length;
  }
  archive.set(end, offset);
  return archive;
}

// tests/gcode.post.test.ts
var profile = {
  ...DEFAULT_SETTINGS.machineProfiles[0],
  controller: "grbl",
  toolLibraryId: void 0,
  operationToolingId: void 0,
  activeCutToolNumber: 1,
  activeDrillToolNumber: 2,
  spindleSpeed: 12e3,
  spindleSpeedConfigured: true,
  rapidRate: 3e3,
  tools: DEFAULT_SETTINGS.machineProfiles[0].tools.map((tool) => tool.toolNumber === 1 ? { ...tool, enabled: true, diameter: 4, maxStepDown: 3, spindleSpeed: 12e3, feedRate: 900, plungeRate: 250 } : tool.toolNumber === 2 ? { ...tool, name: "Test drill", kind: "drill", enabled: true, diameter: 4.9, maxStepDown: 3, spindleSpeed: 12e3, feedRate: 500, plungeRate: 150 } : tool)
};
var part = {
  cabId: "gcode-test",
  cabName: "Post test",
  name: "Panel",
  w: 100,
  h: 50,
  qty: 1,
  material: "plywood",
  thickness: 9,
  band: {},
  holes: [{ x: 50, y: 25, dia: 4.9, depth: 6, kind: "shelf" }],
  grooves: [{ x1: 20, y1: 35, x2: 80, y2: 35, width: 8, kind: "slot" }],
  cutouts: [],
  shape: "rect",
  outline: [],
  grain: false,
  note: ""
};
var setup = {
  stockWidth: 150,
  stockHeight: 100,
  stockThickness: 9,
  safeZ: 10,
  origin: "bottom-left",
  clamps: [{ id: "center-hold-down", x: 40, y: 10, width: 10, height: 10 }]
};
var windingArea = (points) => points.reduce((sum, [x, y], index) => {
  const [nextX, nextY] = points[(index + 1) % points.length];
  return sum + x * nextY - nextX * y;
}, 0) / 2;
var windingFixture = [[0, 0], [10, 0], [10, 8], [0, 8]];
for (const origin of ["bottom-left", "bottom-right", "top-left", "top-right"]) {
  const mirrored = origin.includes("right") !== origin.includes("top");
  const profilePath = { id: "profile", kind: "profile", points: windingFixture, closed: true, toolNumber: 1, toolDiameter: 4 };
  const innerPath = { ...profilePath, id: "cutout", kind: "cutout" };
  const profilePoints = conventionalCutPoints(profilePath, windingFixture, origin);
  const innerPoints = conventionalCutPoints(innerPath, windingFixture, origin);
  assert.equal(profilePoints[0], windingFixture[0], `${origin} conventional profile direction preserves its selected start point`);
  assert.equal(Math.sign(windingArea(profilePoints)) * (mirrored ? -1 : 1), -1, `${origin} external profile runs clockwise in machine coordinates`);
  assert.equal(Math.sign(windingArea(innerPoints)) * (mirrored ? -1 : 1), 1, `${origin} internal contour runs counter-clockwise in machine coordinates`);
}
var options = { grooveDepth: 6, tabCount: 4, tabWidth: 10, tabThickness: 2 };
var grbl = generateCncProgram(part, profile, setup, options);
assert.deepEqual(grbl.issues, [], "valid setup produces a machine program");
assert.deepEqual(
  generateToolpaths(part, profile).find((path) => path.kind === "profile")?.points,
  [[-2, -2], [102, -2], [102, 52], [-2, 52]],
  "outside profile centerline is offset outward by half the configured 4 mm cutter diameter"
);
assert.ok(grbl.program.startsWith("(CNC-PRO GRBL program)"), "GRBL post is selected from the active profile");
assert.ok(grbl.program.includes("G21\nG90\nG17\nG94\nG54"), "program explicitly sets metric absolute XY-plane feed-per-minute mode and work offset");
assert.ok(grbl.program.includes("M0 (Install T1"), "GRBL uses a manual tool-change pause");
assert.ok(grbl.program.includes("M0 (Install T2"), "drilling uses the configured drill tool slot");
assert.ok(grbl.program.includes("S12000 M3"), "program uses the configured spindle speed");
assert.ok(grbl.program.includes("Z-9"), "outer profile cuts to full part thickness");
assert.ok(grbl.program.includes("Z-7"), "final contour pass raises Z across holding tabs");
assert.ok(grbl.program.includes("(groove: groove-0-pass-1)"), "groove lanes are included in the program");
assert.ok(grbl.program.includes("(hole: hole-0)"), "drilling operation is included in the program");
assert.ok(grbl.program.endsWith("M5\nG0 Z10\nM30\n%"), "program stops spindle, retracts and ends");
var cncSheet = {
  index: 0,
  key: "plywood@9@def",
  material: "plywood",
  matId: null,
  thickness: 9,
  sheetW: 320,
  sheetH: 160,
  placed: [
    { part, x: 0, y: 0, w: part.w, h: part.h, rotated: false },
    { part: { ...part, name: "Panel 2", holes: [], grooves: [] }, x: 150, y: 0, w: part.w, h: part.h, rotated: false },
    { part, x: 250, y: 35, w: part.h, h: part.w, rotated: true }
  ],
  offcuts: [],
  util: 0.2,
  usedArea: 1e4,
  strategy: "test"
};
var sheetSetup = {
  stockWidth: cncSheet.sheetW,
  stockHeight: cncSheet.sheetH,
  stockThickness: cncSheet.thickness,
  safeZ: 10,
  origin: "bottom-left",
  clamps: [{ id: "sheet-clamp", x: 200, y: 100, width: 20, height: 20 }]
};
var sheetToolpaths = generateCncSheetToolpaths(cncSheet, profile, 10, options.grooveDepth);
assert.deepEqual(sheetToolpaths.find((path) => path.id === "part-3-hole-0")?.center, [285, 95], "rotated board holes are transformed into their nested sheet coordinates");
assert.deepEqual(sheetToolpaths.find((path) => path.id === "part-1-hole-0")?.center, [60, 35], "unrotated board holes keep their nested sheet location including margin");
assert.deepEqual(
  sheetToolpaths.filter((path) => path.kind === "profile").map((path) => path.id),
  ["part-3-part-profile", "part-2-part-profile", "part-1-part-profile"],
  "sheet toolpaths use the origin-relative part order"
);
var reorderedToolpaths = generateCncSheetToolpaths(cncSheet, profile, 10, options.grooveDepth, [2, 0, 1]);
assert.deepEqual(reorderedToolpaths[0].id, "part-3-hole-0", "custom part order begins with the requested board's drilling operations");
var globalOperationOrder = reorderedToolpaths.map((path) => ({ hole: 0, groove: 1, cutout: 2, profile: 3 })[path.kind]);
assert.deepEqual(globalOperationOrder, [...globalOperationOrder].sort((a, b) => a - b), "all sheet holes run before slots, cutouts, and outside profiles");
assert.ok(reorderedToolpaths.findIndex((path) => path.id === "part-3-part-profile") > reorderedToolpaths.findIndex((path) => path.id === "part-3-hole-0"), "nested board holes are drilled before releasing the board profile");
assert.deepEqual(reorderedToolpaths.find((path) => path.id === "part-3-hole-0")?.center, [285, 95], "changing machining order does not move a rotated board's nested hole");
assert.deepEqual(reorderedToolpaths.find((path) => path.id === "part-1-hole-0")?.center, [60, 35], "changing machining order does not move an unrotated board's nested hole");
var baselineStart = generateCncSheetToolpaths(cncSheet, profile, 10, options.grooveDepth, [], { 0: 0 }).find((path) => path.id === "part-1-part-profile")?.points;
var selectedStart = generateCncSheetToolpaths(cncSheet, profile, 10, options.grooveDepth, [], { 0: 2 }).find((path) => path.id === "part-1-part-profile")?.points;
assert.ok(baselineStart?.length && selectedStart?.length, "sheet profiles expose selectable start nodes");
assert.deepEqual(cncProfileStartNodePoints([[0, 0], [4, 0], [4, 2], [0, 2]]), [
  [0, 0],
  [2, 0],
  [4, 0],
  [4, 1],
  [4, 2],
  [2, 2],
  [0, 2],
  [0, 1]
], "closed profiles expose both vertex and edge-midpoint nodes");
assert.deepEqual(
  cncRestoreProfileStartNodePoints([[2, 0], [4, 0], [4, 1], [4, 2], [2, 2], [0, 2], [0, 1], [0, 0]], 1),
  [[0, 0], [2, 0], [4, 0], [4, 1], [4, 2], [2, 2], [0, 2], [0, 1]],
  "selected starts preserve canonical clickable point indices after the path rotates"
);
assert.equal(baselineStart?.length, 8, "rectangular sheet profiles include four vertex nodes and four midpoint nodes");
assert.deepEqual(selectedStart?.[0], baselineStart?.[2], "selecting a different start node changes the first profile cut point");
assert.deepEqual(selectedStart?.slice(1), [...baselineStart.slice(3), ...baselineStart.slice(0, 2)], "the profile path continues around the closed contour from the selected start node");
var midpointStart = generateCncSheetToolpaths(cncSheet, profile, 10, options.grooveDepth, [], { 0: 1 }).find((path) => path.id === "part-1-part-profile")?.points;
assert.deepEqual(midpointStart?.[0], baselineStart?.[1], "the selected profile start can be at an edge midpoint");
assert.deepEqual(cncSheetPartOrder(cncSheet), [2, 1, 0], "default order cuts farthest from the sheet origin first and ends with the nearest part");
assert.deepEqual(cncSheetDefaultStartNodes(cncSheet, profile, 10, [2, 1, 0]), {
  0: 1,
  1: 1,
  2: 3
}, "default starts use the midpoint of each part's bottom-most edge, including rotated parts");
var finalPartProfile = generateCncSheetToolpaths(cncSheet, profile, 10, options.grooveDepth, [2, 1, 0], { 0: 0 }).find((path) => path.id === "part-1-part-profile");
assert.deepEqual(finalPartProfile?.points?.[0], baselineStart?.[0], "the last-cut part honors the user's selected start node");
var numberedSheet = {
  ...cncSheet,
  placed: [
    { ...cncSheet.placed[0], part: { ...part, partNumber: 20 } },
    { ...cncSheet.placed[1], part: { ...part, partNumber: 1 } },
    { ...cncSheet.placed[2], part: { ...part, partNumber: 10 } }
  ]
};
assert.deepEqual(cncSheetPartOrder(numberedSheet), [1, 2, 0], "printed piece numbers take precedence over spatial cut order");
var clampOrderSheet = {
  ...cncSheet,
  placed: [
    { ...cncSheet.placed[0], x: 250, y: 450 },
    { ...cncSheet.placed[1], x: 35, y: 300 },
    { ...cncSheet.placed[2], x: 300, y: 25 }
  ]
};
var clampAwareOrder = cncSheetPartOrder(clampOrderSheet, [[12.5, 310], [12.5, 480]], 10);
assert.deepEqual(clampAwareOrder, [0, 1, 2], "parts are ordered by distance from X0/Y0 regardless of clamp-hole proximity");
var referenceSequenceSheet = {
  ...cncSheet,
  index: 2,
  sheetH: 800,
  placed: [
    { ...cncSheet.placed[0], x: 500, y: 600, w: 80, h: 100 },
    { ...cncSheet.placed[0], x: 400, y: 600, w: 80, h: 100 },
    { ...cncSheet.placed[0], x: 300, y: 600, w: 80, h: 100 },
    { ...cncSheet.placed[0], x: 600, y: 600, w: 80, h: 100 },
    { ...cncSheet.placed[0], x: 200, y: 600, w: 80, h: 100 },
    { ...cncSheet.placed[0], x: 700, y: 600, w: 80, h: 100 },
    { ...cncSheet.placed[0], x: 700, y: 200, w: 80, h: 100 },
    { ...cncSheet.placed[0], x: 200, y: 200, w: 80, h: 100 }
  ]
};
assert.deepEqual(
  cncSheetPartOrder(referenceSequenceSheet, [[205, 205]], 10),
  [5, 3, 0, 6, 1, 2, 4, 7],
  "sheet order progresses from the farthest part to the part nearest X0/Y0"
);
var referenceSequenceSheet1 = { ...referenceSequenceSheet, index: 0, placed: referenceSequenceSheet.placed.slice(0, 5) };
var referenceSequenceSheet2 = { ...referenceSequenceSheet, index: 1, placed: referenceSequenceSheet.placed.slice(0, 4) };
assert.deepEqual(cncSheetPartOrder(referenceSequenceSheet1, [[510, 610]], 10), [3, 0, 1, 2, 4], "all sheets end with the part nearest X0/Y0");
assert.deepEqual(cncSheetPartOrder(referenceSequenceSheet2, [[510, 610]], 10), [3, 0, 1, 2], "all sheets use the same origin-relative order");
assert.equal(
  cncSheetPartOrder({ ...referenceSequenceSheet1, placed: referenceSequenceSheet1.placed.slice(0, 3) }, [[510, 610]], 10).at(-1),
  2,
  "the last-numbered part is nearest to X0/Y0"
);
var sameOrderParts = {
  ...cncSheet,
  placed: [
    { ...cncSheet.placed[0], x: 300, y: 400, w: 100, h: 100 },
    { ...cncSheet.placed[1], x: 400, y: 300, w: 50, h: 50 }
  ]
};
assert.deepEqual(cncSheetPartOrder(sameOrderParts), [1, 0], "smaller parts are cut first when origin distance ties");
var nestedClampSheet = nestParts([part], DEFAULT_SETTINGS)[0].sheets[0];
var nestedPart = nestedClampSheet.placed[0];
var nestedLeft = DEFAULT_SETTINGS.sheetMargin + nestedPart.x;
var nestedBottom = DEFAULT_SETTINGS.sheetMargin + nestedPart.y;
assert.ok(nestedLeft >= NEST_ORIGIN_EDGE_CLEARANCE, "Nesting reserves 25mm from X0 for clamp holes");
assert.ok(nestedBottom >= Math.max(DEFAULT_SETTINGS.sheetMargin, NEST_OTHER_EDGE_CLEARANCE), "Nesting keeps Y0 at its configured minimum when clamping uses only X0");
assert.ok(nestedClampSheet.sheetW - DEFAULT_SETTINGS.sheetMargin - nestedPart.x - nestedPart.w >= NEST_OTHER_EDGE_CLEARANCE, "the opposite X edge keeps at least 4mm clearance");
assert.ok(nestedClampSheet.sheetH - DEFAULT_SETTINGS.sheetMargin - nestedPart.y - nestedPart.h >= NEST_OTHER_EDGE_CLEARANCE, "the opposite Y edge keeps at least 4mm clearance");
assert.equal(nestedLeft, NEST_ORIGIN_EDGE_CLEARANCE, "Nesting starts at the X0 clamp clearance instead of centering the part");
assert.equal(nestedBottom, Math.max(DEFAULT_SETTINGS.sheetMargin, NEST_OTHER_EDGE_CLEARANCE), "Nesting starts at the minimum Y0 clearance instead of centering the part");
var clampLocations = cncSheetClampHoleLocations(
  nestedClampSheet,
  DEFAULT_SETTINGS.sheetMargin,
  ATC_CLAMP_HOLE_DIAMETER,
  Math.max(5, DEFAULT_SETTINGS.partClearance),
  "bottom-left",
  "X"
);
assert.ok(clampLocations.length >= 3, "at least three clamping holes are placed along the selected X0 edge");
assert.ok(clampLocations.every(([x, y]) => x >= 15 && x <= nestedClampSheet.sheetW - 15 && y >= 15 && y <= nestedClampSheet.sheetH - 15), "\xD810 clamp holes keep the tool-edge clearance from sheet boundaries");
assert.ok(clampLocations.every(([x]) => x === 15), "clamping holes use only the selected X0 edge");
assert.ok(clampLocations.every(([x, y]) => nestedClampSheet.placed.every((placed) => {
  const left = placed.x + DEFAULT_SETTINGS.sheetMargin;
  const bottom = placed.y + DEFAULT_SETTINGS.sheetMargin;
  const dx = Math.max(left - x, 0, x - left - placed.w);
  const dy = Math.max(bottom - y, 0, y - bottom - placed.h);
  return Math.hypot(dx, dy) >= ATC_CLAMP_HOLE_DIAMETER / 2 + DEFAULT_SETTINGS.partClearance;
})), "\xD810 clamp holes stay outside every cabinet piece with the configured part clearance");
var yEdgeClampLocations = cncSheetClampHoleLocations(nestedClampSheet, DEFAULT_SETTINGS.sheetMargin, ATC_CLAMP_HOLE_DIAMETER, Math.max(5, DEFAULT_SETTINGS.partClearance), "bottom-left", "Y");
assert.ok(yEdgeClampLocations.every(([, y]) => y === 15), "Y-axis nesting puts all \xD810 clamp holes on the single Y0 edge");
var noClampSpace = {
  ...nestedClampSheet,
  sheetW: 120,
  sheetH: 80,
  placed: [{ part: { ...part, w: 120, h: 80 }, x: 0, y: 0, w: 120, h: 80, rotated: false }]
};
assert.equal(cncSheetClampHoleLocations(noClampSpace, 0).length, 0, "no clamp holes are proposed if the sheet has no origin-side clearance");
var screwHoles = [
  ...clampLocations.map(([x, y]) => ({ x, y, diameter: ATC_CLAMP_HOLE_DIAMETER, depth: ATC_CLAMP_HOLE_DEFAULT_DEPTH, toolNumber: 10 }))
];
var screwHolePaths = generateCncSheetToolpaths(
  nestedClampSheet,
  profile,
  DEFAULT_SETTINGS.sheetMargin,
  options.grooveDepth,
  [],
  {},
  screwHoles
);
assert.deepEqual(screwHolePaths.slice(0, 4).map((path) => path.id), [
  "sheet-screw-hole-1",
  "sheet-screw-hole-2",
  "sheet-screw-hole-3",
  "sheet-screw-hole-4"
], "sheet screw holes are emitted before board operations");
assert.deepEqual(screwHolePaths[0].center, clampLocations[0], "clamping-hole preview uses the generated edge-space coordinate");
var verifiedScrewProfile = {
  ...profile,
  activeDrillToolNumber: 10,
  tools: profile.tools.map((tool) => tool.toolNumber === 10 ? { ...tool, enabled: true, kind: "drill", diameter: ATC_CLAMP_HOLE_DIAMETER, maxStepDown: 3, feedRate: 500, plungeRate: 150 } : tool)
};
var screwSheet = {
  ...cncSheet,
  placed: [{ part: { ...part, holes: [], grooves: [] }, x: 25, y: 25, w: part.w, h: part.h, rotated: false }]
};
var localScrewHoles = cncSheetClampHoleLocations(screwSheet, 20, ATC_CLAMP_HOLE_DIAMETER, 5, "bottom-left").map(([x, y]) => ({ x, y, diameter: ATC_CLAMP_HOLE_DIAMETER, depth: ATC_CLAMP_HOLE_DEFAULT_DEPTH, toolNumber: 10 }));
var screwProgram = generateCncSheetProgram(
  screwSheet,
  verifiedScrewProfile,
  { ...sheetSetup, clamps: [] },
  {
    ...options,
    sheetMargin: 20,
    screwHoles: localScrewHoles,
    requireClampHoles: true,
    screwHolePartClearance: 5
  }
);
assert.deepEqual(screwProgram.issues, [], "verified \xD810mm clamp drilling does not require clamp zones");
assert.equal((screwProgram.program.match(/\(hole: sheet-screw-hole-/g) ?? []).length, localScrewHoles.length, "Syntec/GRBL sheet program includes every available clamp hole");
assert.ok(screwProgram.program.includes("M0 (Install T10") && screwProgram.program.includes("Z-6"), "\xD810 clamp holes use the explicitly configured drill and shallow 6mm depth");
var deeperClampProgram = generateCncSheetProgram(screwSheet, verifiedScrewProfile, { ...sheetSetup, clamps: [] }, {
  ...options,
  sheetMargin: 20,
  screwHoles: localScrewHoles.map((hole) => ({ ...hole, depth: 7 }))
});
assert.deepEqual(deeperClampProgram.issues, [], "a user-configured shallow depth is allowed when it stays within stock thickness");
assert.ok(generateCncSheetProgram(screwSheet, verifiedScrewProfile, { ...sheetSetup, clamps: [] }, {
  ...options,
  sheetMargin: 20,
  screwHoles: localScrewHoles.slice(0, 2),
  requireClampHoles: true
}).issues.some((issue) => issue.includes("At least 3 clamp holes")), "clamp export requires at least three holes when clamping is enabled");
assert.ok(generateCncSheetProgram({ ...screwSheet, thickness: 6 }, verifiedScrewProfile, { ...sheetSetup, stockThickness: 6, clamps: [] }, {
  ...options,
  sheetMargin: 20,
  screwHoles: localScrewHoles
}).issues.some((issue) => issue.includes("must not pass through")), "\xD810 clamp drilling is prevented from breaking through a 6mm sheet");
var unverifiedScrewProfile = {
  ...profile,
  tools: profile.tools.map((tool) => tool.toolNumber === 10 ? { ...tool, enabled: false } : tool)
};
assert.ok(generateCncSheetProgram(
  screwSheet,
  unverifiedScrewProfile,
  { ...sheetSetup, clamps: [] },
  { ...options, sheetMargin: 20, screwHoles: localScrewHoles }
).issues.some((issue) => issue.includes("requires an enabled T10 drill")), "clamp-hole output blocks unless the selected matching drill is enabled");
assert.equal(canMoveCncPart(cncSheet, 0, 15, 15, 10, 4), true, "part rearrangement accepts a clear in-bounds placement respecting the origin-side margin");
assert.equal(canMoveCncPart(cncSheet, 0, 15, 0, 10, 4), true, "rearrangement does not impose a 25mm reserve on the non-clamp Y0 edge");
assert.equal(canMoveCncPart(cncSheet, 0, 10, 15, 10, 4), false, "rearrangement preserves the 25mm clearance on the selected X0 clamp edge");
assert.equal(canMoveCncPart(cncSheet, 0, 155, 10, 10, 4), false, "part rearrangement rejects overlaps with other boards");
assert.equal(canMoveCncPart(cncSheet, 0, 210, 10, 10, 4), false, "part rearrangement rejects positions beyond the sheet margin");
var cutoutSheet = {
  ...cncSheet,
  placed: [{
    ...cncSheet.placed[0],
    part: { ...part, cutouts: [{ id: "window", shape: "rect", x: 30, y: 20, width: 20, height: 10 }] }
  }]
};
var cutoutOrder = generateCncSheetToolpaths(cutoutSheet, profile, 10, options.grooveDepth).map((path) => path.kind);
assert.deepEqual(cutoutOrder, ["hole", "groove", "groove", "groove", "groove", "cutout", "profile"], "internal cutouts follow holes and all slot lanes but remain before the outer part profile");
var sheetProgram = generateCncSheetProgram(cncSheet, profile, sheetSetup, { ...options, sheetMargin: 10 });
assert.deepEqual(sheetProgram.issues, [], "valid setup generates G-code for the complete nested sheet");
assert.ok(["part-1-part-profile", "part-2-part-profile", "part-3-part-profile"].every((id) => sheetProgram.program.includes(id)), "sheet G-code includes profile toolpaths for every placed board");
assert.ok(sheetToolpaths.filter((path) => path.kind === "profile").every(
  (path) => path.points?.length && sheetProgram.program.includes(`G0 X${path.points[0][0]} Y${path.points[0][1]}`)
), "sheet G-code begins each normal and rotated profile at its selected bottom-edge start point");
assert.equal((sheetProgram.program.match(/\(profile: part-/g) ?? []).length, 3, "sheet G-code cuts only the placed board profiles, not an outer sheet profile");
var reorderedProgram = generateCncSheetProgram(cncSheet, profile, sheetSetup, { ...options, sheetMargin: 10, partOrder: [2, 0, 1] });
assert.deepEqual(reorderedProgram.issues, [], "custom part order retains the same sheet export validations");
assert.ok(reorderedProgram.program.indexOf("(profile: part-3-part-profile)") < reorderedProgram.program.indexOf("(profile: part-1-part-profile)"), "sheet G-code follows the operator-selected board order");
assert.ok(reorderedProgram.program.includes("part-3-hole-0") && reorderedProgram.program.includes("G0 X285 Y95"), "selected board order still emits the hole at the rotated board's original nest coordinate");
assert.ok(reorderedProgram.program.indexOf("(hole: part-3-hole-0)") < reorderedProgram.program.indexOf("(profile: part-3-part-profile)"), "nested hole drilling precedes the board's outside profile cut");
assert.ok(
  reorderedProgram.program.indexOf("(hole: part-") < reorderedProgram.program.indexOf("(groove: part-") && reorderedProgram.program.indexOf("(groove: part-") < reorderedProgram.program.indexOf("(profile: part-"),
  "sheet G-code completes every hole before any slot, and all slots before outside profiles"
);
var artcamSheet = generateCncSheetProgram(
  cncSheet,
  { ...profile, controller: "artcam-atc" },
  { ...sheetSetup, safeZ: 20 },
  { ...options, sheetMargin: 10, partOrder: [2, 0, 1], toolNumber: 1 }
);
assert.deepEqual(artcamSheet.issues, [], "ArtCAM-reference sheet export validates a single selected tool");
var rotatedStart = sheetToolpaths.find((path) => path.id === "part-3-part-profile")?.points?.[0];
assert.ok(
  rotatedStart && artcamSheet.program.includes("(profile: part-3-part-profile)") && artcamSheet.program.includes(`G0 X${rotatedStart[0].toFixed(4)} Y${rotatedStart[1].toFixed(4)}`),
  "single-tool sheet output preserves the selected start point on the rotated part"
);
assert.ok(!artcamSheet.program.includes("(hole: part-") && !artcamSheet.program.includes("T2"), "single-tool sheet output excludes operations assigned to other tools");
assert.ok(generateCncSheetProgram(cncSheet, { ...profile, controller: "artcam-atc" }, { ...sheetSetup, safeZ: 5 }, { ...options, sheetMargin: 10, toolNumber: 1 }).issues.some((issue) => issue.includes("safe Z must be above")), "ArtCAM-reference sheet export blocks an unsafe clearance height");
assert.ok(generateCncSheetProgram(cncSheet, { ...profile, controller: "artcam-atc" }, { ...sheetSetup, safeZ: 20, stockThickness: 10 }, { ...options, sheetMargin: 10, toolNumber: 1 }).issues.some((issue) => issue.includes("stock thickness must match")), "ArtCAM-reference sheet export blocks inconsistent bottom-Z stock thickness");
var syntecSheet = generateCncSheetProgram(
  cncSheet,
  { ...profile, controller: "syntec-atc" },
  { ...sheetSetup, safeZ: 50 },
  { ...options, sheetMargin: 10 }
);
assert.deepEqual(syntecSheet.issues, [], "Syntec sheet output accepts a safe clearance above its bottom-referenced stock");
assert.ok(syntecSheet.program.includes("Z0.0000") && !syntecSheet.program.includes("Z-9"), "Syntec sheet output uses four-decimal positive bottom-referenced Z");
assert.ok(generateCncSheetProgram(
  cncSheet,
  { ...profile, controller: "syntec-atc" },
  { ...sheetSetup, safeZ: 5 },
  { ...options, sheetMargin: 10 }
).issues.some((issue) => issue.includes("safe Z must be above")), "Syntec sheet export blocks a clearance below the stock top");
assert.ok(generateCncSheetProgram(
  cncSheet,
  { ...profile, controller: "syntec-atc" },
  { ...sheetSetup, safeZ: 50, stockThickness: 10 },
  { ...options, sheetMargin: 10 }
).issues.some((issue) => issue.includes("stock thickness must match")), "Syntec sheet export blocks inconsistent bottom-Z stock thickness");
assert.deepEqual(generateCncSheetProgram(cncSheet, profile, { ...sheetSetup, clamps: [] }, { ...options, sheetMargin: 10 }).issues, [], "vacuum sheet G-code does not require modeled clamp zones");
assert.ok(generateCncSheetProgram(cncSheet, profile, sheetSetup, { ...options, sheetMargin: 10 }, 1).issues.some((issue) => issue.includes("remain unplaced")), "sheet G-code is blocked when nesting leaves parts unplaced");
var zip = createZipArchive([{ name: "sheet-1.nc", content: sheetProgram.program }, { name: "sheet-2.nc", content: reorderedProgram.program }]);
assert.equal(new DataView(zip.buffer, zip.byteOffset, zip.byteLength).getUint32(0, true), 67324752, "all-sheet export produces a valid ZIP local-file header");
assert.equal(new DataView(zip.buffer, zip.byteOffset + zip.length - 22, 22).getUint32(0, true), 101010256, "all-sheet ZIP contains a valid end-of-directory record");
assert.ok(new TextDecoder().decode(zip).includes("sheet-1.nc") && new TextDecoder().decode(zip).includes("sheet-2.nc"), "all-sheet ZIP includes a separate CNC file for each sheet");
assert.throws(() => createZipArchive([{ name: "../unsafe.nc", content: "G90" }]), /Invalid CNC archive filename/, "ZIP exporter rejects path traversal filenames");
var bottomRight = generateCncProgram(part, { ...profile, controller: "linuxcnc" }, { ...setup, origin: "bottom-right" }, options);
assert.deepEqual(bottomRight.issues, [], "LinuxCNC output accepts a valid origin/setup");
assert.ok(bottomRight.program.startsWith("(CNC-PRO LinuxCNC program)"), "LinuxCNC post is selected");
assert.ok(bottomRight.program.includes("T1 M6"), "LinuxCNC uses its tool-change syntax");
assert.ok(bottomRight.program.includes("G0 X127 Y23"), "bottom-right work origin transforms the toolpath into stock coordinates");
var mach3 = generateCncProgram(part, { ...profile, controller: "mach3" }, setup, options);
assert.ok(mach3.program.startsWith("(CNC-PRO Mach3 program)"), "Mach3 post is selected");
assert.ok(mach3.program.includes("T2 M6"), "Mach3 uses its tool-change syntax");
assert.deepEqual(ATC_TOOL_LIBRARY.map(({ toolNumber, name, diameter, toolShape }) => [toolNumber, name, diameter, toolShape]), [
  [3, "T3 End Mill 12.7 mm", 12.7, "end-mill"],
  [4, "T4 End Mill 4mm", 4, "end-mill"],
  [5, "T5 End Mill 5 mm", 5, "end-mill"],
  [6, "T6 Ball Nose 6 mm", 6, "ball-nose"],
  [9, "T9 Roundover 9.525mm", 9.525, "roundover"],
  [10, "T10 End Mill 19.05 mm", 19.05, "end-mill"],
  [11, "T11 V-Bit 32 mm 90 degree", 32, "v-bit"],
  [12, "T12 HAND 38", 38, "hand"]
], "the ATC tool preset matches the assigned tools and shapes in the supplied TDB");
assert.deepEqual(
  ATC_TOOL_LIBRARY.map((tool) => [
    tool.toolNumber,
    tool.sourceStepOverMm,
    tool.sourceSpindleSpeedRpm,
    tool.sourceFeedRateMmPerSec,
    tool.sourcePlungeRateMmPerSec
  ]),
  [
    [3, 3.175, 15e3, 100, 75],
    [4, 1.6, 15e3, 100, 75],
    [5, 2, 15e3, 100, 75],
    [6, 0.72, 15e3, 100, 75],
    [9, 0.667, 15e3, 150, 70],
    [10, 6.668, 15e3, 200, 100],
    [11, 7.5, 15e3, 100, 50],
    [12, 13.3, 15e3, 100, 50]
  ],
  "all twelve tool slots load stepover, spindle, feed and plunge values from the TDB"
);
assert.ok(ATC_TOOL_LIBRARY.every((tool) => tool.sourceDescription || tool.toolNumber === 12), "TDB descriptions are retained where present");
assert.equal(ATC_TDB_GROUP_NOTES, "No notes", "the ATC group's note field is imported");
var unconfiguredAtcProfile = createSyntecAtcProfile("syntec-default");
assert.equal(unconfiguredAtcProfile.tools[3].maxStepDown, 0, "the TDB does not provide a maximum step-down");
assert.equal(unconfiguredAtcProfile.tools[3].feedRate, 6e3, "TDB feed in mm/sec is converted to internal mm/min");
var syntecProfile = {
  ...unconfiguredAtcProfile,
  tools: unconfiguredAtcProfile.tools.map((tool) => tool.enabled ? { ...tool, maxStepDown: 3 } : tool)
};
var numberedSyntecSheet = {
  ...numberedSheet,
  thickness: 16.5,
  placed: numberedSheet.placed.map((placed) => ({
    ...placed,
    part: { ...placed.part, thickness: 16.5 }
  }))
};
var numberedSyntecProgram = generateCncSheetProgram(
  numberedSyntecSheet,
  { ...syntecProfile, rapidRate: 3e3 },
  { ...sheetSetup, stockThickness: 16.5, safeZ: 50 },
  { ...options, sheetMargin: 10, partOrder: cncSheetPartOrder(numberedSyntecSheet), optimizeRapids: true }
);
assert.deepEqual(numberedSyntecProgram.issues, [], "numbered Syntec sheet exports validate before sequencing");
var numberedProfileSequence = numberedSyntecProgram.program.split("\n").flatMap((line, index, lines) => {
  if (!line.startsWith("(profile: part-")) return [];
  const pieceNumber = lines[index + 1]?.match(/^\(PIECE NUMBER: (\d+)\)$/)?.[1];
  return pieceNumber ? [Number(pieceNumber)] : [];
});
assert.deepEqual(numberedProfileSequence, [1, 10, 20], "Syntec preserves printed piece-number order even when rapid optimization is requested");
assert.deepEqual(
  [syntecProfile.tools[3].maxStepDown, syntecProfile.tools[3].stepOverPercent, syntecProfile.tools[3].feedRate, syntecProfile.tools[3].plungeRate],
  [3, 40, 6e3, 4500],
  "T4 retains its TDB stepover and 100/75 mm/sec process values; step-down is set separately"
);
assert.deepEqual(
  [syntecProfile.tools[4].maxStepDown, syntecProfile.tools[4].stepOverPercent, syntecProfile.tools[4].feedRate, syntecProfile.tools[4].plungeRate],
  [3, 40, 6e3, 4500],
  "T5 process values are retained without assigning it a \xD810mm clamp-hole size"
);
assert.deepEqual([syntecProfile.spindleSpeed, syntecProfile.spindleSpeedConfigured], [15e3, true], "the reference spindle speed is loaded into the Syntec preset");
assert.equal(syntecProfile.rapidRate, 0, "the source file does not invent a rapid rate");
assert.equal(syntecProfile.operationToolingId, ATC_OPERATION_TOOLING_RULES_ID, "the imported ATC preset enables the Syntec operation-tooling map");
assert.equal(syntecProfile.tools[2].enabled, false, "T3 at 12.7mm is not enabled for 5.7mm grooves");
assert.equal(syntecProfile.tools[3].enabled, true, "T4 is enabled for its explicit area-clear operations");
assert.equal(syntecProfile.tools[4].enabled && syntecProfile.tools[4].kind, "router", "the T5 end mill remains a router and cannot be mistaken for an \xD810 clamp drill");
assert.equal(syntecProfile.activeDrillToolNumber, 0, "the default profile does not invent a clamp drill assignment");
assert.equal(syntecProfile.tools[3].spindleSpeed, 15e3, "T4 spindle RPM is loaded from the tool database");
assert.ok(Math.abs(syntecProfile.tools[8].stepOverPercent - 0.667 / 9.525 * 100) < 1e-8, "T9 stepover percent is derived from the exact TDB lane spacing");
var drawerSide = {
  ...part,
  name: "Drawer side R1 #1",
  w: 293,
  h: 300,
  drawerSlideLengthMm: 300,
  drawerSlideAxis: "x",
  holes: [{ x: 20, y: 30, dia: 5, depth: 6, kind: "slide" }],
  grooves: [{ x1: 10, y1: 12, x2: 283, y2: 17.7, width: 5.7 }]
};
var drawerSideSheet = {
  ...cncSheet,
  sheetW: 800,
  sheetH: 500,
  placed: [{ part: drawerSide, x: 0, y: 0, w: drawerSide.w, h: drawerSide.h, rotated: false }]
};
var drawerPartGrooves = generateToolpaths(drawerSide, syntecProfile).filter((path) => path.kind === "groove");
assert.equal(drawerPartGrooves.length, 2, "the 5mm T5 cutter fits the 5.7mm drawer groove at part level");
assert.ok(
  drawerPartGrooves.every((path) => path.toolNumber === 5 && (path.points?.[0][0] ?? 0) > drawerSide.grooves[0].x1),
  "part-level paths use T5 without extending the modeled groove beyond the part"
);
var drawerSheetPaths = generateCncSheetToolpaths(drawerSideSheet, syntecProfile, 10, options.grooveDepth);
var drawerSheetGroove = drawerSheetPaths.find((path) => path.id === "part-1-groove-0-pass-1");
assert.deepEqual(
  drawerSheetGroove?.points,
  [[9, 21], [304, 21]],
  "CNC sheet simulation uses the full selected 300mm slide length along its modeled slide axis"
);
assert.deepEqual([
  Math.abs(drawerSheetGroove.points[1][0] - drawerSheetGroove.points[0][0]) + drawerSheetGroove.toolDiameter,
  (drawerSheetGroove.points[0][0] + drawerSheetGroove.points[1][0]) / 2 - 10
], [300, 146.5], "the cutter envelope matches the selected slide length and remains centered");
assert.ok(
  Math.abs(drawerSheetGroove.points[0][1] - 10 - 11) < 1e-8,
  "the groove remains centered at the modeled across-axis position"
);
assert.deepEqual(
  [drawerSheetGroove?.toolNumber, drawerSheetGroove?.depth],
  [ATC_T5_LINEAR_CLEAR_TOOL_NUMBER, ATC_T5_LINEAR_CLEAR_DEPTH],
  "drawer-side grooves use the enabled 5mm T5 cutter and its configured depth"
);
assert.deepEqual(
  drawerSide.grooves,
  [{ x1: 10, y1: 12, x2: 283, y2: 17.7, width: 5.7 }],
  "CNC-only groove adjustments do not change the stored part, Nesting, or DXF geometry"
);
assert.equal(
  mergePieces([drawerSide, { ...drawerSide, drawerSlideLengthMm: 310 }]).length,
  2,
  "parts with identical board geometry but different slide lengths are not merged into one CNC operation"
);
var rotatedDrawerSheet = {
  ...drawerSideSheet,
  placed: [{ part: drawerSide, x: 50, y: 60, w: drawerSide.h, h: drawerSide.w, rotated: true }]
};
assert.deepEqual(
  generateCncSheetToolpaths(rotatedDrawerSheet, syntecProfile, 10, options.grooveDepth).find((path) => path.id === "part-1-groove-0-pass-1")?.points,
  [[71, 364], [71, 69]],
  "rotated drawer sides keep the full selected slide groove on its original axis"
);
var depthFixByLength = Object.fromEntries(AVAILABLE_DRAWER_DEPTHS.map((length, index) => [String(length), 4 + index * 2]));
var slideSettings = {
  ...DEFAULT_SETTINGS,
  drawerProfiles: DEFAULT_SETTINGS.drawerProfiles.map((drawerProfile) => drawerProfile.id === DEFAULT_SETTINGS.defaultDrawerProfileId ? { ...drawerProfile, boxDepthFixByLength: depthFixByLength } : drawerProfile)
};
for (const slideLengthCm of AVAILABLE_DRAWER_DEPTHS) {
  const drawerCabinet = makeCabinet("base", 600, 720, 560, `Drawer slide ${slideLengthCm} regression`);
  drawerCabinet.rows[0].columns[0].drawers = [{
    id: `slide-${slideLengthCm}`,
    frontHeight: 220,
    hidden: false,
    slideDepthCm: slideLengthCm,
    profileId: slideSettings.defaultDrawerProfileId
  }];
  drawerCabinet.rows[0].columns[0].door = null;
  const generatedSide = generateCabinetParts(drawerCabinet, slideSettings).find((candidate) => candidate.name.includes("Drawer side"));
  assert.ok(generatedSide, `${slideLengthCm}cm hardware produces drawer sides`);
  assert.equal(
    generatedSide.drawerSlideLengthMm,
    slideLengthCm * 10,
    `${slideLengthCm}cm drawer side carries its selected nominal slide length into CNC machining`
  );
  assert.equal(
    generatedSide.w,
    slideLengthCm * 10 - depthFixByLength[String(slideLengthCm)],
    `${slideLengthCm}cm slide generates its profile-adjusted drawer-side depth`
  );
  assert.equal(
    generatedSide.drawerSlideAxis,
    "x",
    `${slideLengthCm}cm slide groove starts on the generated drawer-depth axis`
  );
  const cutListSide = rotatePartOnce(generatedSide);
  assert.equal(
    cutListSide.drawerSlideAxis,
    "y",
    `${slideLengthCm}cm slide groove axis follows the cut-list part rotation`
  );
  assert.equal(
    rotatePartManual(cutListSide).drawerSlideAxis,
    "x",
    `${slideLengthCm}cm slide groove axis follows a manual part rotation`
  );
  for (const nestRotated of [false, true]) {
    const slideSideLength = cutListSide.drawerSlideAxis === "x" ? cutListSide.w : cutListSide.h;
    const sheetAxis = (cutListSide.drawerSlideAxis === "x" ? 0 : 1) ^ Number(nestRotated);
    const slideSheet = {
      ...drawerSideSheet,
      placed: [{
        part: cutListSide,
        x: 100,
        y: 100,
        w: nestRotated ? cutListSide.h : cutListSide.w,
        h: nestRotated ? cutListSide.w : cutListSide.h,
        rotated: nestRotated
      }]
    };
    const slidePath = generateCncSheetToolpaths(slideSheet, syntecProfile, 10, options.grooveDepth).find((path) => path.id === "part-1-groove-0-pass-1");
    assert.ok(slidePath?.points, `${slideLengthCm}cm slide generates a CNC groove centerline`);
    const axisStart = Math.min(slidePath.points[0][sheetAxis], slidePath.points[1][sheetAxis]) - 100 - 10;
    const axisEnd = Math.max(slidePath.points[0][sheetAxis], slidePath.points[1][sheetAxis]) - 100 - 10;
    assert.equal(
      axisEnd - axisStart + slidePath.toolDiameter,
      slideLengthCm * 10,
      `${slideLengthCm}cm CNC groove cutter envelope matches the selected slide length`
    );
    assert.equal(
      (axisStart + axisEnd) / 2,
      slideSideLength / 2,
      `${slideLengthCm}cm CNC groove is centered on the drawer side along the slide axis`
    );
  }
}
var interferingDrawerSheet = {
  ...drawerSideSheet,
  placed: [
    drawerSideSheet.placed[0],
    { part: { ...part, name: "Neighboring panel", holes: [], grooves: [] }, x: 296, y: 0, w: 100, h: 100, rotated: false }
  ]
};
var drawerSheetProgramResult = generateCncSheetProgram(
  interferingDrawerSheet,
  { ...syntecProfile, rapidRate: 6e3 },
  { ...setup, stockWidth: interferingDrawerSheet.sheetW, stockHeight: interferingDrawerSheet.sheetH, stockThickness: interferingDrawerSheet.thickness, safeZ: 50, clamps: [] },
  { ...options, sheetMargin: 10, tabWidth: 12, tabThickness: 2 }
);
assert.ok(
  drawerSheetProgramResult.issues.some((issue) => issue.includes("selected slide groove cutter envelope would cut neighboring part")),
  "sheet export blocks a full-length selected-slide groove if its cutter envelope overlaps another part"
);
var unconfiguredSyntec = generateCncProgram(part, syntecProfile, setup, options);
assert.equal(unconfiguredSyntec.program, "", "the imported preset cannot emit a program before its rapid rate is configured");
var sourceRatePart = { ...part, thickness: 18 };
var sourceRateSetup = { ...setup, stockThickness: 18 };
var sourceRateBase = createSyntecAtcProfile("source-rates");
var sourceRateProfile = {
  ...sourceRateBase,
  rapidRate: 6e3,
  tools: sourceRateBase.tools.map((tool) => tool.enabled ? { ...tool, maxStepDown: 3 } : tool)
};
var sourceRateProgram = generateCncProgram(sourceRatePart, sourceRateProfile, { ...sourceRateSetup, safeZ: 50 }, options);
assert.deepEqual(sourceRateProgram.issues, [], "TDB rates and an explicit step-down/rapid setup allow a checked program");
assert.ok(sourceRateProgram.program.includes("M3 S15000"), "tool start uses the selected T4 spindle RPM from the TDB");
assert.ok(sourceRateProgram.program.includes("F6000") && sourceRateProgram.program.includes("F4500"), "Syntec G-code emits mm/min-converted feed and plunge values for G94");
syntecProfile.spindleSpeed = 12e3;
syntecProfile.spindleSpeedConfigured = true;
syntecProfile.rapidRate = 6e3;
syntecProfile.tools[0] = { ...syntecProfile.tools[0], maxStepDown: 3, feedRate: 900, plungeRate: 250 };
syntecProfile.tools[3] = { ...syntecProfile.tools[3], maxStepDown: 2, feedRate: 700, plungeRate: 200 };
syntecProfile.tools[4] = { ...syntecProfile.tools[4], maxStepDown: 3, feedRate: 500, plungeRate: 150 };
syntecProfile.maxStepDown = 3;
syntecProfile.feedRate = 900;
syntecProfile.plungeRate = 250;
assert.deepEqual(
  validateSettings({ ...DEFAULT_SETTINGS, machineProfiles: [syntecProfile], activeMachineProfileId: syntecProfile.id }).filter((issue) => issue.message.startsWith(syntecProfile.name)),
  [],
  "a Syntec profile without a configured clamp drill is valid for routed part features"
);
var migratedSyntec = migrateSettings({
  ...DEFAULT_SETTINGS,
  machineProfiles: [syntecProfile],
  activeMachineProfileId: syntecProfile.id
});
assert.equal(migratedSyntec.machineProfiles[0].controller, "syntec-atc", "migration preserves Syntec post selection");
var migratedCncDefaults = migrateSettings({ ...DEFAULT_SETTINGS, cncSimulation: void 0 }).cncSimulation;
assert.equal(migratedCncDefaults.safeZ, DEFAULT_SETTINGS.cncSimulation.safeZ, "older projects receive safe default CNC tab settings");
assert.equal(DEFAULT_SETTINGS.cncSimulation.safeZ, 50, "new CNC setups default to the Syntec post's 50 mm safe Z");
var savedCncSettings = migrateSettings({
  ...DEFAULT_SETTINGS,
  cncSimulation: { ...DEFAULT_SETTINGS.cncSimulation, safeZ: 25, origin: "top-right", playbackSpeed: 2 }
}).cncSimulation;
assert.deepEqual([savedCncSettings.safeZ, savedCncSettings.origin, savedCncSettings.playbackSpeed], [25, "top-right", 2], "saved CNC tab settings survive project migration");
var migratedArtcam = migrateSettings({
  ...DEFAULT_SETTINGS,
  machineProfiles: [{ ...profile, id: "artcam-migration", name: "Legacy machine", controller: "artcam-atc" }],
  activeMachineProfileId: "artcam-migration"
});
assert.equal(migratedArtcam.machineProfiles[0].controller, "syntec-atc", "legacy post profiles migrate to the only supported Syntec output");
assert.equal(migratedArtcam.machineProfiles[0].tools[2].name, "T3 End Mill 12.7 mm", "migrated profiles use the supplied ATC TDB slot names");
assert.equal(migratedArtcam.machineProfiles[0].tools[3].kind, "router", "migrated profiles do not fabricate a non-TDB drill slot");
assert.equal(migratedArtcam.machineProfiles[0].tools[3].feedRate, 6e3, "legacy tool feed loads from its TDB record");
assert.equal(migratedSyntec.machineProfiles[0].toolLibraryId, "atc-tools-tdb-v2", "migration marks the Syntec profile as sourced from the corrected TDB library");
assert.equal(migratedSyntec.machineProfiles[0].activeDrillToolNumber, 0, "migration does not assign the T5 5mm end mill as an \xD810 clamp drill");
assert.equal(migratedSyntec.machineProfiles[0].operationToolingId, ATC_OPERATION_TOOLING_RULES_ID, "migration records the current operation-tooling map");
assert.equal(migratedSyntec.machineProfiles[0].tools[8].sourceDescription, ATC_TOOL_LIBRARY.find((tool) => tool.toolNumber === 9)?.sourceDescription, "migration adds the T9 source description to a saved ATC profile");
var migratedLegacyTooling = migrateSettings({
  ...DEFAULT_SETTINGS,
  machineProfiles: [{
    ...syntecProfile,
    operationToolingId: "atc-t3-clear-t4-cut-t5-drill-v2",
    activeCutToolNumber: 1,
    activeDrillToolNumber: 0,
    tools: syntecProfile.tools.map((tool) => tool.toolNumber === 3 || tool.toolNumber === 5 ? { ...tool, enabled: false, kind: "router" } : tool)
  }],
  activeMachineProfileId: syntecProfile.id
}).machineProfiles[0];
assert.equal(migratedLegacyTooling.operationToolingId, ATC_OPERATION_TOOLING_RULES_ID, "saved profiles migrate from the previous Syntec operation map");
assert.equal(migratedLegacyTooling.activeCutToolNumber, 4, "migration pins the active cutting tool to T4");
assert.deepEqual(
  migratedLegacyTooling.tools.slice(2, 5).map((tool) => [tool.enabled, tool.kind]),
  [[false, "router"], [true, "router"], [true, "router"]],
  "migration enables only the mapped T4/T5 cutters and preserves T3's disabled state"
);
assert.equal(migratedLegacyTooling.activeDrillToolNumber, 0, "legacy profiles require an explicitly configured \xD810mm drill for sheet hold-down");
var migratedPhysicalDrill = migrateSettings({
  ...DEFAULT_SETTINGS,
  machineProfiles: [{
    ...syntecProfile,
    operationToolingId: "atc-t3-clear-t4-cut-t5-clamp-drill-v3",
    activeDrillToolNumber: 5,
    tools: syntecProfile.tools.map((tool) => tool.toolNumber === 5 ? { ...tool, kind: "drill", diameter: 5 } : tool.toolNumber === 10 ? { ...tool, kind: "drill", enabled: true, diameter: ATC_CLAMP_HOLE_DIAMETER } : tool)
  }],
  activeMachineProfileId: syntecProfile.id
}).machineProfiles[0];
assert.equal(migratedPhysicalDrill.tools[4].kind, "router", "migration corrects the legacy T5 5mm end-mill classification");
assert.equal(migratedPhysicalDrill.tools[9].kind, "drill", "migration preserves a separately configured physical clamp drill");
assert.equal(migratedPhysicalDrill.activeDrillToolNumber, 10, "migration selects the real enabled \xD810mm drill instead of legacy T5");
var legacyAtcProfile = {
  ...syntecProfile,
  name: "Syntec ATC \xB7 ATC TOOLS.tdb",
  toolLibraryId: "atc-tools-tdb-v1",
  spindleSpeed: 0,
  spindleSpeedConfigured: false,
  rapidRate: 6e3,
  tools: syntecProfile.tools.map(({ sourceDescription: _description, sourceValue: _value, stepOverPercent: _stepOverPercent, ...tool }) => ({
    ...tool,
    maxStepDown: 3,
    feedRate: 2400,
    plungeRate: 600
  }))
};
var repairedAtcProfile = migrateSettings({
  ...DEFAULT_SETTINGS,
  machineProfiles: [legacyAtcProfile],
  activeMachineProfileId: legacyAtcProfile.id
}).machineProfiles[0];
assert.equal(repairedAtcProfile.tools[8].sourceStepOverMm, 0.667, "migration restores T9's source stepover from the supplied TDB");
assert.equal(repairedAtcProfile.tools[0].feedRate, 0, "unassigned tool slots remain empty rather than acquiring guessed TDB values");
assert.equal(repairedAtcProfile.tools[3].maxStepDown, 0, "migration does not retain an unsupported step-down value");
assert.equal(repairedAtcProfile.tools[3].feedRate, 6e3, "migration applies the exact T4 feed from the source TDB");
assert.equal(repairedAtcProfile.tools[3].plungeRate, 4500, "migration applies the exact T4 plunge from the source TDB");
assert.equal(repairedAtcProfile.tools[3].stepOverPercent, 40, "migration initializes T4 stepover from its source value");
assert.equal(repairedAtcProfile.spindleSpeed, 15e3, "migration applies the reference spindle speed to older tool profiles");
assert.equal(repairedAtcProfile.tools[6].feedRate, 0, "unassigned T7 is not populated from another cutter's values");
assert.equal(repairedAtcProfile.rapidRate, 0, "migration clears the guessed rapid rate from an older generated ATC preset");
assert.equal(repairedAtcProfile.tools[3].enabled, true, "migration enables T4 once for the imported ATC operation map");
var syntecPart = {
  ...part,
  thickness: 16.5,
  holes: [
    { ...part.holes[0], depth: 6 },
    { ...part.holes[0], x: 75, y: 10, dia: 5, depth: 6, kind: "hinge" }
  ],
  grooves: [
    { ...part.grooves[0], kind: "slot" },
    { ...part.grooves[0], x1: 20, y1: 20, x2: 80, y2: 20, kind: "linear" }
  ]
};
var syntecSetup = { ...setup, stockThickness: 16.5, safeZ: 50, clamps: [] };
var syntecPaths = generateToolpaths(syntecPart, syntecProfile);
assert.ok(syntecPaths.some((path) => path.id.startsWith("hole-0-") && path.toolNumber === 4 && path.depth === ATC_SHELF_DRAWER_HOLE_DEPTH), "T4 area-clears shelf holes to the configured 12 mm depth");
assert.deepEqual(
  generateToolpaths({
    ...syntecPart,
    holes: [{ ...syntecPart.holes[0], dia: 12 }]
  }, syntecProfile).filter((path) => path.id.startsWith("hole-0-ring-")).map((path) => path.radius).map((radius, index) => Math.abs((radius ?? 0) - [4, 2.4, 0.8][index]) < 1e-8),
  [true, true, true],
  "T4 concentric area-clear lanes use 40% of its 4 mm diameter as the maximum stepover"
);
assert.ok(syntecPaths.filter((path) => path.kind === "hole").every((path) => path.toolNumber === 4), "part holes use T4 independently of the configurable sheet-clamp drill");
assert.ok(syntecPaths.some((path) => path.id.startsWith("groove-0-") && path.toolNumber === 4 && path.depth === ATC_DRAWER_SLOT_DEPTH), "T4 cuts drawer slots to the configured 10 mm depth");
assert.ok(syntecPaths.some((path) => path.id.startsWith("groove-1-") && path.toolNumber === ATC_T5_LINEAR_CLEAR_TOOL_NUMBER && path.depth === ATC_T5_LINEAR_CLEAR_DEPTH), "T5 clears non-slot grooves to 8 mm");
assert.ok(
  generateToolpaths(syntecPart, { ...syntecProfile, activeCutToolNumber: 3 }).find((path) => path.kind === "profile")?.toolNumber === 4,
  "Syntec outside profiles stay assigned to T4 even if a legacy profile selected another active cutter"
);
var normalAtcEstimate = estimatePartToolpath(syntecPart, syntecProfile);
var slowerT5Estimate = estimatePartToolpath(syntecPart, {
  ...syntecProfile,
  tools: syntecProfile.tools.map((tool) => tool.toolNumber === 5 ? { ...tool, feedRate: 100 } : tool)
});
assert.ok(slowerT5Estimate.estimatedSeconds > normalAtcEstimate.estimatedSeconds, "toolpath estimates use T5's own configured feed for linear clearing");
assert.ok(generateCncProgram(part, syntecProfile, setup, options).issues.some((issue) => issue.includes("no deeper than the part thickness")), "12 mm holes and 10 mm slots are blocked when the panel is too thin");
var syntec = generateCncProgram(syntecPart, syntecProfile, syntecSetup, options);
assert.deepEqual(syntec.issues, [], "Syntec ATC profile can mill holes with the configured end mill and valid setup");
assert.ok(syntec.program.startsWith("(Panel)\n(STOCK) (X=150.000, Y=100.000, Z=16.500)"), "Syntec output declares stock and matches the supplied post header");
assert.ok(syntec.program.includes("G90 G80 G54\nT4\n(TOOL NUMBER:4) (T4 End Mill 4mm)\nG43 H4"), "Syntec tool start matches the supplied T/G43 post sequence");
assert.ok(syntec.program.includes("G0 Z100.0000\nM5\nG49\nT5\n(TOOL NUMBER:5) (T5 End Mill 5 mm)\nG43 H5\nG0 X0.0000 Y3000.0000\nM3 S15000"), "Syntec tool changes follow the supplied post's retract, stop, offset, tool, home, and spindle sequence");
assert.ok(syntec.program.includes("Z4.5000") && syntec.program.includes("Z6.5000"), "Syntec output uses positive bottom-referenced depth coordinates");
assert.ok(!syntec.program.includes("T4 M6") && !syntec.program.includes("T0 M6") && !syntec.program.includes("T2 M6"), "Syntec output never emits unsupported M6 or invented tool changes");
assert.ok(syntec.program.includes("G3 X") && syntec.program.includes(" I") && syntec.program.includes(" J"), "Syntec post emits circular paths as I/J arcs");
assert.ok(!syntec.program.includes("G21") && !syntec.program.endsWith("%") && syntec.program.endsWith("G0 Z100.0000\nG0 X0.0000 Y3000.0000\nM5\nM30"), "Syntec output follows the post's unit/header and configured park/home ending");
assert.ok(generateCncProgram(syntecPart, syntecProfile, { ...syntecSetup, safeZ: 10 }, options).issues.some((issue) => issue.includes("safe Z must be above")), "Syntec output blocks a clearance below the stock top");
assert.ok(generateCncProgram(syntecPart, syntecProfile, syntecSetup, { ...options, machineParkZ: 16.5 }).issues.some((issue) => issue.includes("park Z must be a finite value above the stock thickness")), "Syntec output blocks a park height that does not clear the stock");
assert.ok(generateCncProgram(syntecPart, syntecProfile, syntecSetup, { ...options, machineHomeX: Number.NaN }).issues.some((issue) => issue.includes("home X and Y coordinates must be finite")), "Syntec output rejects invalid machine-home coordinates");
var mirroredSyntec = generateCncProgram(syntecPart, syntecProfile, { ...syntecSetup, origin: "top-left" }, options);
assert.ok(mirroredSyntec.program.includes("G3 X"), "internal arcs keep the conventional counter-clockwise direction with mirrored work origins");
assert.ok(mirroredSyntec.program.includes("(Cut direction: conventional; external profiles CW, internal contours CCW)"), "program documents its conventional milling direction");
assert.equal(cncProgramExtension("syntec-atc"), ".TXT", "Syntec export uses the requested TXT extension");
assert.equal(cncProgramFormatLabel("syntec-atc"), "Syntec-MM-Arcs-ATC (*.TXT)", "Syntec format label matches the machine format");
assert.equal(cncProgramExtension("grbl"), ".nc", "existing posts retain the NC extension");
var artcamProfile = {
  ...syntecProfile,
  controller: "artcam-atc",
  tools: syntecProfile.tools.map((tool) => tool.toolNumber === 4 ? { ...tool, maxStepDown: 12 } : tool)
};
var artcamSetup = { ...syntecSetup, safeZ: 50 };
var artcam = generateCncProgram(syntecPart, artcamProfile, artcamSetup, { ...options, toolNumber: 4 });
assert.deepEqual(artcam.issues, [], "ArtCAM-reference post generates a selected, configured single-tool file");
assert.ok(artcam.program.startsWith("(CNC-PRO ArtCAM ATC reference program - single tool)\n(STOCK) (X=150.000, Y=100.000, Z=16.500)"), "ArtCAM-reference header declares stock dimensions");
assert.ok(artcam.program.includes("G90 G80 G54\nT4\nG43 H4"), "ArtCAM-reference header matches the sample's work-offset and tool-length sequence");
assert.ok(artcam.program.includes("(TOOL NUMBER:4)") && !artcam.program.includes("T1 M6"), "ArtCAM-reference file uses one selected tool without an unsupported M6");
assert.ok(artcam.program.includes("G1 Z4.5000") && artcam.program.includes("G1 Z6.5000"), "depths are converted from top-down depth to bottom-referenced positive Z");
assert.ok(!artcam.program.includes("Z8.5000"), "ArtCAM-reference slot paths are not interrupted by profile holding tabs");
assert.ok(artcam.program.includes("G3 X") && artcam.program.includes(" I") && artcam.program.includes(" J"), "ArtCAM-reference output uses four-decimal circular I/J arcs");
assert.ok(artcam.program.endsWith("M5\nG0 Z50.0000\nM30") && !artcam.program.endsWith("%"), "ArtCAM-reference ending stops spindle and omits the sample's unverified fixed park");
assert.deepEqual(generateCncProgram(syntecPart, artcamProfile, artcamSetup, options).program, "", "ArtCAM-reference output is blocked until a tool is selected");
assert.ok(generateCncProgram(syntecPart, artcamProfile, { ...artcamSetup, safeZ: 10 }, { ...options, toolNumber: 4 }).issues.some((issue) => issue.includes("safe Z must be above")), "ArtCAM-reference output blocks clearance below the stock top");
assert.equal(cncProgramExtension("artcam-atc"), ".TXT", "ArtCAM-reference export uses the sample TXT extension");
assert.equal(cncProgramFormatLabel("artcam-atc"), "ArtCAM ATC reference \xB7 one tool (*.TXT)", "ArtCAM-reference output is explicitly identified as single-tool");
var unrestrained = generateCncProgram(part, profile, { ...setup, clamps: [] }, options);
assert.ok(unrestrained.program.length > 0, "vacuum-held part program does not require modeled clamp zones");
assert.deepEqual(unrestrained.issues, [], "vacuum workholding does not add clamp-configuration errors");
var unsupportedPost = generateCncProgram(part, { ...profile, controller: "unsupported" }, setup, options);
assert.equal(unsupportedPost.program, "", "unknown controller output is never guessed");
assert.ok(unsupportedPost.issues.some((issue) => issue.includes("supported CNC post-processor")), "unknown controller is explained");
var tdbToolRpm = generateCncProgram(part, { ...profile, spindleSpeedConfigured: false }, setup, options);
assert.ok(tdbToolRpm.program.includes("S12000 M3"), "a saved TDB tool RPM remains usable without the profile fallback");
var missingToolRpm = generateCncProgram(part, {
  ...profile,
  spindleSpeedConfigured: false,
  tools: profile.tools.map((tool) => tool.toolNumber === 1 ? { ...tool, spindleSpeed: 0 } : tool)
}, setup, options);
assert.equal(missingToolRpm.program, "", "program output is blocked when a used tool has no verified spindle RPM");
assert.ok(missingToolRpm.issues.some((issue) => issue.includes("T1 must have a positive finite spindle RPM")), "missing per-tool RPM is explained");
var invalidTabs = generateCncProgram(part, profile, setup, { ...options, tabCount: 1 });
assert.equal(invalidTabs.program, "", "unsafe tab configuration blocks program output");
assert.ok(invalidTabs.issues.some((issue) => issue.includes("at least two holding tabs")), "tab safety requirement is explicit");
var mismatchedDrill = generateCncProgram(
  { ...part, holes: [{ ...part.holes[0], dia: 3 }] },
  { ...profile, tools: profile.tools.map((tool) => tool.toolNumber === 2 ? { ...tool, diameter: 4 } : tool) },
  setup,
  options
);
assert.equal(mismatchedDrill.program, "", "direct drilling blocks a bit diameter that does not match the requested hole");
assert.ok(mismatchedDrill.issues.some((issue) => issue.includes("larger than the shelf hole") || issue.includes("cannot clear the shelf hole")), "drill diameter mismatch is explained");
var tooDeepHole = generateCncProgram(part, profile, setup, options);
assert.deepEqual(tooDeepHole.issues, [], "valid hole depth remains exportable");
var invalidDepthProgram = generateCncProgram(
  { ...part, holes: [{ ...part.holes[0], depth: 10 }] },
  profile,
  setup,
  options
);
assert.equal(invalidDepthProgram.program, "", "hole depth beyond the panel blocks program output");
assert.ok(invalidDepthProgram.issues.some((issue) => issue.includes("no deeper than the part")), "invalid drill depth is explained");
var hingeBore = generateCncProgram(
  { ...part, grooves: [], holes: [{ x: 50, y: 25, dia: 35, depth: 7, kind: "hinge" }] },
  profile,
  { ...setup, clamps: [{ id: "left-hold-down", x: 5, y: 20, width: 10, height: 10 }] },
  options
);
assert.deepEqual(hingeBore.issues, [], "larger hinge cups route with the end mill rather than the shelf-pin drill");
assert.ok(hingeBore.program.includes("(hole: hole-0-ring-1)"), "large holes are pocketed with overlapping concentric tool lanes");
assert.ok(hingeBore.program.includes("(hole: hole-0-center)"), "large-hole pocket clears the center plug");
assert.equal(cncProgramExtension("iso-tap"), ".tap", "ISO post exports with .tap extension");
assert.equal(cncProgramFormatLabel("iso-tap"), "ISO G-code \xB7 mm (*.tap)", "ISO post label identifies metric .tap output");
var isoTapProgram = generateCncProgram(
  part,
  { ...profile, controller: "iso-tap" },
  { ...setup, stockThickness: 9, safeZ: 20, clamps: [] },
  { ...options, workOffset: "G55", vacuumControl: true, parkMode: "g28" }
);
assert.deepEqual(isoTapProgram.issues, [], "ISO .tap post validates cleanly");
assert.equal(isoTapProgram.extension, ".tap", "ISO result carries .tap extension");
assert.ok(isoTapProgram.program.includes("G21\n") && !isoTapProgram.program.includes("G20"), "ISO .tap uses strict metric G21");
assert.ok(isoTapProgram.program.includes("G55\n") && isoTapProgram.program.includes("T1 M6"), "ISO .tap emits requested work offset and tool change");
assert.ok(isoTapProgram.program.includes("M8") && isoTapProgram.program.includes("M9"), "vacuum control emits M8/M9");
assert.ok(isoTapProgram.program.includes("G91 G28 Z0"), "parkMode g28 homes spindle cleanly");
assert.ok(isoTapProgram.program.endsWith("M30\n%"), "ISO .tap finishes with M30 and %");
var syntecMetric = generateCncProgram(
  syntecPart,
  syntecProfile,
  syntecSetup,
  { ...options, emitMetricG21: true, workOffset: "G56", vacuumControl: true, parkMode: "g53-z0" }
);
assert.deepEqual(syntecMetric.issues, [], "metric Syntec G21 option produces valid G-code");
assert.ok(!syntecMetric.program.includes("G21") && syntecMetric.program.includes("G56"), "Syntec retains the supplied unit convention while applying its work offset");
assert.ok(!syntecMetric.program.includes("M8") && !syntecMetric.program.includes("M9"), "Syntec output leaves manual vacuum control untouched");
assert.ok(syntecMetric.program.includes("G0 Z100.0000") && syntecMetric.program.includes("G0 X0.0000 Y3000.0000"), "Syntec retracts to the configured Z park and home XY coordinates");
var artcamMetric = generateCncProgram(
  syntecPart,
  artcamProfile,
  artcamSetup,
  { ...options, toolNumber: 4, emitMetricG21: true }
);
assert.ok(artcamMetric.program.includes("G21"), "ArtCAM G21 appears when enabled");
var rampedOnionCanned = generateCncProgram(
  {
    ...part,
    thickness: 18,
    holes: [
      { x: 30, y: 20, dia: 4.9, depth: 2, kind: "shelf" },
      { x: 60, y: 20, dia: 4.9, depth: 12, kind: "shelf" }
    ]
  },
  profile,
  { ...setup, stockThickness: 18, safeZ: 20, clamps: [] },
  {
    ...options,
    rampEnabled: true,
    rampLengthMm: 25,
    holdDownMode: "both",
    onionSkinMm: 0.6,
    useCannedDrill: true
  }
);
assert.deepEqual(rampedOnionCanned.issues, [], "ramp + onion-skin + both hold-down + canned drill validates cleanly");
assert.ok(rampedOnionCanned.program.includes("G81 ") && rampedOnionCanned.program.includes("G83 ") && rampedOnionCanned.program.includes("G80"), "canned drill emits G81 for shallow holes, G83 peck for deep holes, and G80 cancel");
assert.ok(rampedOnionCanned.program.includes("Z-17.4"), "onion-skin leaves 0.6mm skin before final cleanup pass");
assert.ok((rampedOnionCanned.moves ?? []).some((m) => m.kind === "ramp"), "CncSimMove trace records explicit ramp moves");
var multiPartSheet = {
  index: 0,
  key: "plywood@18@def",
  material: "plywood",
  matId: null,
  thickness: 18,
  sheetW: 1200,
  sheetH: 800,
  placed: [
    { part: { ...part, name: "P1", thickness: 18, holes: [], grooves: [] }, x: 30, y: 30, w: part.w, h: part.h, rotated: false },
    { part: { ...part, name: "P2", thickness: 18, holes: [], grooves: [] }, x: 900, y: 600, w: part.w, h: part.h, rotated: false },
    { part: { ...part, name: "P3", thickness: 18, holes: [], grooves: [] }, x: 880, y: 50, w: part.w, h: part.h, rotated: false },
    { part: { ...part, name: "P4", thickness: 18, holes: [], grooves: [] }, x: 200, y: 600, w: part.w, h: part.h, rotated: false }
  ],
  offcuts: [],
  util: 0.2,
  usedArea: 2e4,
  strategy: "test"
};
var rapidOptResult = generateCncSheetProgram(
  multiPartSheet,
  { ...profile, rapidRate: 6e3 },
  { stockWidth: 1200, stockHeight: 800, stockThickness: 18, safeZ: 25, origin: "bottom-left", clamps: [] },
  { ...options, sheetMargin: 10, optimizeRapids: true, emitMetricG21: true }
);
assert.deepEqual(rapidOptResult.issues, [], "optimized-rapid sheet program succeeds");
var emittedProfiles = [...rapidOptResult.program.matchAll(/\(profile: (part-\d+-part-profile)\)/g)].map((m) => m[1]);
assert.equal(emittedProfiles.length, 4, "all 4 sheet profiles are emitted");
assert.equal(emittedProfiles.at(-1), "part-1-part-profile", "origin-nearest clamped last part stays last even after rapid optimization");
var programLines = rapidOptResult.program.split(/\r?\n/);
assert.ok((rapidOptResult.moves ?? []).length > 10, "sheet program emits line-synced simulation moves");
for (const m of rapidOptResult.moves ?? []) {
  assert.ok(m.lineNumber >= 1 && m.lineNumber <= programLines.length, `lineNumber ${m.lineNumber} is within 1..${programLines.length}`);
  assert.ok(m.from.every(Number.isFinite) && m.to.every(Number.isFinite), "move endpoints are finite sheet-space numbers");
  assert.ok(Number.isFinite(m.distanceMm) && m.distanceMm >= 0, "move distance is non-negative");
}
console.log("PASS G-code posts: GRBL, Mach3, LinuxCNC, ISO .tap, Syntec ATC, ArtCAM, metric G21, ramps, onion-skin, canned drills, rapid opt, and synced 3D moves");
