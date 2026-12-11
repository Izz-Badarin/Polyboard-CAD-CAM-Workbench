// tests/artcamTdb.test.ts
import assert from "node:assert/strict";

// src/lib/atcTools.ts
var ATC_TDB_TOOL_LIBRARY_ID = "atc-tools-tdb-v2";
var ATC_OPERATION_TOOLING_RULES_ID = "atc-t5-clear-t4-cut-configurable-clamp-v5";
var ATC_T5_LINEAR_CLEAR_TOOL_NUMBER = 5;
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
var TAG_PATTERN = /tpmDB_[A-Za-z]+/g;
var STRING_MARKER = [255, 254, 255];
function findTags(bytes2) {
  const ascii = Array.from(bytes2, (byte) => String.fromCharCode(byte)).join("");
  return [...ascii.matchAll(TAG_PATTERN)].map((match) => ({
    name: match[0],
    start: match.index ?? 0,
    end: (match.index ?? 0) + match[0].length
  }));
}
function readStringRecords(bytes2, start, end) {
  const records = [];
  for (let index = start; index + 4 <= end; index++) {
    if (bytes2[index] !== STRING_MARKER[0] || bytes2[index + 1] !== STRING_MARKER[1] || bytes2[index + 2] !== STRING_MARKER[2]) continue;
    const characterCount = bytes2[index + 3];
    const valueStart = index + 4;
    const valueEnd = valueStart + characterCount * 2;
    if (valueEnd > end) continue;
    const value = new TextDecoder("utf-16le").decode(bytes2.subarray(valueStart, valueEnd)).trim();
    records.push({ start: index, end: valueEnd, value });
    index = valueEnd - 1;
  }
  return records;
}
function readStrings(bytes2, start, end) {
  return readStringRecords(bytes2, start, end).map(({ value }) => value).filter(Boolean);
}
function parseDiameter(name) {
  const millimeters = name.match(/(\d+(?:\.\d+)?)\s*mm\b/i);
  const trailingToolSize = name.match(/(?:^T\d+\s+)?(?:.+?\s+)?(\d+(?:\.\d+)?)\s*$/i);
  const value = Number(millimeters?.[1] ?? trailingToolSize?.[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}
function parseToolShape(name, recordType) {
  if (/\bend[\s-]*mill\b/i.test(name)) return "end-mill";
  if (/\bslot[\s-]*drill\b/i.test(name)) return "slot-drill";
  if (/\bball(?:[\s-]*nose)?\b/i.test(name)) return "ball-nose";
  if (/round[\s-]*over/i.test(name)) return "roundover";
  if (/\bv[\s-]*bit\b/i.test(name)) return "v-bit";
  if (/\bhand(?:\b|\d)/i.test(name)) return "hand";
  if (/conical/i.test(name)) return "conical";
  if (/ogee|raised[\s-]*panel/i.test(name)) return "moulding";
  if (/BallnoseTool/i.test(recordType)) return "ball-nose";
  if (/RoundoverTool/i.test(recordType)) return "roundover";
  if (/VBitTool/i.test(recordType)) return "v-bit";
  if (/SlotDrillTool/i.test(recordType)) return "slot-drill";
  if (/DrillTool/i.test(recordType)) return "drill";
  return "unknown";
}
function readPositiveDouble(bytes2, offset) {
  if (offset + 8 > bytes2.length) return null;
  const value = new DataView(bytes2.buffer, bytes2.byteOffset, bytes2.byteLength).getFloat64(offset, true);
  return Number.isFinite(value) && value > 0 ? value : null;
}
function readParameters(bytes2, offset) {
  const block = bytes2.subarray(offset);
  const fluteCount = block.length >= 36 ? new DataView(block.buffer, block.byteOffset, block.byteLength).getUint32(32, true) : 0;
  return {
    stepOverMm: readPositiveDouble(block, 0),
    spindleSpeedRpm: readPositiveDouble(block, 8),
    feedRateMmPerSec: readPositiveDouble(block, 16),
    plungeRateMmPerSec: readPositiveDouble(block, 24),
    fluteCount: fluteCount > 0 && fluteCount <= 20 ? fluteCount : null
  };
}
function parseTool(recordType, nameRecord, descriptionRecord, parameterBytes) {
  const name = nameRecord.value.trim();
  if (!name) return null;
  const slot = name.match(/^T(\d{1,2})\b/i);
  const parameters = readParameters(parameterBytes, 0);
  return {
    recordType,
    name,
    description: descriptionRecord?.value ?? "",
    slotNumber: slot ? Number(slot[1]) : null,
    diameter: parseDiameter(name),
    kind: /DrillTool$/i.test(recordType) && !/SlotDrillTool$/i.test(recordType) ? "drill" : "router",
    toolShape: parseToolShape(name, recordType),
    ...parameters
  };
}
function parseToolRecords(recordType, bytes2, start, end) {
  const strings = readStringRecords(bytes2, start, end);
  const tools = [];
  for (let index = 0; index < strings.length; index += 2) {
    const name = strings[index];
    if (!name) continue;
    const description = strings[index + 1];
    const parameterStart = description?.end ?? name.end;
    const parameterEnd = strings[index + 2]?.start ?? end;
    const tool = parseTool(
      recordType,
      name,
      description,
      bytes2.subarray(parameterStart, parameterEnd)
    );
    if (tool) tools.push(tool);
  }
  return tools;
}
function parseArtcamTdb(input) {
  const bytes2 = input instanceof Uint8Array ? input : new Uint8Array(input);
  const tags = findTags(bytes2);
  if (!tags.some((tag2) => tag2.name === "tpmDB_GroupStart")) {
    throw new Error("This file is not a supported ArtCAM tool database or its group records are damaged.");
  }
  const roots = [];
  const stack = [];
  for (let index = 0; index < tags.length; index++) {
    const tag2 = tags[index];
    const nextTagStart = tags[index + 1]?.start ?? bytes2.length;
    if (tag2.name === "tpmDB_GroupStart") {
      const strings = readStrings(bytes2, tag2.end, nextTagStart);
      const group = {
        name: strings[0] ?? `Tool group ${roots.length + 1}`,
        notes: strings[1] ?? "",
        tools: [],
        groups: []
      };
      if (stack.length) stack[stack.length - 1].groups.push(group);
      else roots.push(group);
      stack.push(group);
      continue;
    }
    if (tag2.name === "tpmDB_GroupEnd") {
      stack.pop();
      continue;
    }
    if (!stack.length || !/Tool$/i.test(tag2.name)) continue;
    stack[stack.length - 1].tools.push(...parseToolRecords(tag2.name, bytes2, tag2.end, nextTagStart));
  }
  if (!roots.length) throw new Error("The ArtCAM database has no readable tool groups.");
  return roots;
}
function createArtcamTdbProfile(group, id, fileName) {
  const tools = Array.from({ length: 12 }, (_, index) => ({
    toolNumber: index + 1,
    name: "",
    kind: "router",
    toolShape: "unknown",
    enabled: false,
    diameter: 0,
    maxStepDown: 0,
    stepOverPercent: 40,
    spindleSpeed: 0,
    feedRate: 0,
    plungeRate: 0
  }));
  const warnings = [];
  const assignedSlots = /* @__PURE__ */ new Set();
  for (const source of group.tools) {
    const slot = source.slotNumber;
    if (slot == null) {
      warnings.push(`${source.name}: no T1\u2013T12 slot number was found; not assigned.`);
      continue;
    }
    if (slot < 1 || slot > tools.length) {
      warnings.push(`${source.name}: T${slot} is outside the supported T1\u2013T12 ATC range; not assigned.`);
      continue;
    }
    if (assignedSlots.has(slot)) {
      warnings.push(`T${slot} appears more than once in ${group.name}; the first record was kept.`);
      continue;
    }
    assignedSlots.add(slot);
    if (!source.diameter) {
      warnings.push(`${source.name}: cutter diameter was not clear in its name; T${slot} is disabled.`);
      tools[slot - 1] = {
        ...tools[slot - 1],
        name: source.name,
        sourceDescription: source.description,
        sourceRecordType: source.recordType,
        toolShape: source.toolShape
      };
      continue;
    }
    const current = tools[slot - 1];
    tools[slot - 1] = {
      ...current,
      name: source.name,
      kind: source.kind,
      toolShape: source.toolShape,
      sourceRecordType: source.recordType,
      enabled: source.toolShape === "end-mill" || source.toolShape === "slot-drill" || source.toolShape === "drill",
      diameter: source.diameter,
      sourceStepOverMm: source.stepOverMm ?? void 0,
      sourceSpindleSpeedRpm: source.spindleSpeedRpm ?? void 0,
      sourceFeedRateMmPerSec: source.feedRateMmPerSec ?? void 0,
      sourcePlungeRateMmPerSec: source.plungeRateMmPerSec ?? void 0,
      sourceFluteCount: source.fluteCount ?? void 0,
      stepOverPercent: source.stepOverMm != null && source.diameter ? source.stepOverMm / source.diameter * 100 : 0,
      spindleSpeed: source.spindleSpeedRpm ?? 0,
      feedRate: (source.feedRateMmPerSec ?? 0) * 60,
      plungeRate: (source.plungeRateMmPerSec ?? 0) * 60,
      sourceDescription: source.description
    };
    if (!source.stepOverMm || !source.spindleSpeedRpm || !source.feedRateMmPerSec || !source.plungeRateMmPerSec) {
      warnings.push(`${source.name}: one or more ArtCAM cutting values are missing; review this tool before use.`);
    }
    if (!["end-mill", "slot-drill", "drill"].includes(source.toolShape)) {
      warnings.push(`${source.name}: imported as ${source.toolShape}; the 2D toolpath simulator does not model this cutter shape, so the slot is disabled.`);
    }
  }
  const mappedCutTool = tools.find(
    (tool) => tool.toolNumber === ATC_T4_CUT_TOOL_NUMBER && tool.enabled && tool.toolShape === "end-mill"
  );
  const mappedGrooveTool = tools.find(
    (tool) => tool.toolNumber === ATC_T5_LINEAR_CLEAR_TOOL_NUMBER && tool.enabled && tool.toolShape === "end-mill"
  );
  const activeCutter = mappedCutTool ?? tools.find((tool) => tool.enabled && tool.kind === "router");
  if (!activeCutter) throw new Error(`Group "${group.name}" has no slotted router tool with a readable diameter.`);
  const activeDrill = tools.find((tool) => tool.enabled && tool.kind === "drill");
  const name = `${fileName.replace(/\.tdb$/i, "")} \xB7 ${group.name}`;
  return {
    id,
    name,
    controller: "syntec-atc",
    toolLibraryId: ARTCAM_TDB_TOOL_LIBRARY_ID,
    operationToolingId: mappedCutTool && mappedGrooveTool ? ATC_OPERATION_TOOLING_RULES_ID : "",
    spindleSpeed: activeCutter.spindleSpeed,
    spindleSpeedConfigured: activeCutter.spindleSpeed > 0,
    toolDiameter: activeCutter.diameter,
    maxStepDown: activeCutter.maxStepDown,
    feedRate: activeCutter.feedRate,
    plungeRate: activeCutter.plungeRate,
    rapidRate: 0,
    tools,
    activeCutToolNumber: activeCutter.toolNumber,
    activeDrillToolNumber: activeDrill?.toolNumber ?? 0,
    sourceTdbGroup: group.name,
    sourceTdbWarnings: [
      ...warnings,
      "ArtCAM step-over, spindle, feed, and plunge values were imported. Maximum step-down and rapid rate still require machine-specific setup and verification."
    ]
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

// tests/artcamTdb.test.ts
function stringRecord(value) {
  const characters = [...value];
  return [
    255,
    254,
    255,
    characters.length,
    ...characters.flatMap((character) => {
      const code = character.charCodeAt(0);
      return [code & 255, code >> 8];
    })
  ];
}
function tag(name, ...strings) {
  return [...new TextEncoder().encode(name), ...strings.flatMap(stringRecord)];
}
function toolRecord(recordType, tools) {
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
    })
  ];
}
var bytes = new Uint8Array([
  ...tag("tpmDB_GroupStart", "ATC TOOLS", "Local database"),
  ...toolRecord("tpmDB_SlotDrillTool", [
    { name: "T3 End Mill 12.7 mm", description: "Primary end mill", diameter: 12.7, stepOverMm: 3.175, spindleSpeedRpm: 15e3, feedRateMmPerSec: 100, plungeRateMmPerSec: 75 },
    { name: "T4 End Mill 4mm", description: "Fine end mill", diameter: 4, stepOverMm: 1.6, spindleSpeedRpm: 15e3, feedRateMmPerSec: 100, plungeRateMmPerSec: 75 },
    { name: "T5 End Mill 5 mm", description: "Small end mill", diameter: 5, stepOverMm: 2, spindleSpeedRpm: 15e3, feedRateMmPerSec: 100, plungeRateMmPerSec: 75 }
  ]),
  ...toolRecord("tpmDB_BallnoseTool", [
    { name: "T6 Ball Nose 6 mm", description: "Finish tool", diameter: 6, stepOverMm: 0.72, spindleSpeedRpm: 15e3, feedRateMmPerSec: 100, plungeRateMmPerSec: 75 }
  ]),
  ...toolRecord("tpmDB_RoundoverTool", [
    { name: "T9 Roundover 9.525mm", description: "Edge tool", diameter: 9.525, stepOverMm: 0.667, spindleSpeedRpm: 15e3, feedRateMmPerSec: 200, plungeRateMmPerSec: 70 },
    { name: "T10 End Mill 19.05 mm", description: "Large end mill", diameter: 19.05, stepOverMm: 6.668, spindleSpeedRpm: 15e3, feedRateMmPerSec: 200, plungeRateMmPerSec: 100 }
  ]),
  ...toolRecord("tpmDB_VBitTool", [
    { name: "T11 V-Bit 32 mm 90 degree", description: "Engraving tool", diameter: 32, stepOverMm: 7.5, spindleSpeedRpm: 15e3, feedRateMmPerSec: 100, plungeRateMmPerSec: 50 },
    { name: "T12 HAND38", description: "Handle cutter", diameter: 38, stepOverMm: 13.3, spindleSpeedRpm: 15e3, feedRateMmPerSec: 100, plungeRateMmPerSec: 50 },
    { name: "Ball 19.05", description: "Unassigned library cutter", diameter: 19.05, stepOverMm: 2.286, spindleSpeedRpm: 15e3, feedRateMmPerSec: 100, plungeRateMmPerSec: 50 }
  ]),
  ...tag("tpmDB_GroupEnd")
]);
var groups = parseArtcamTdb(bytes);
assert.equal(groups[0].name, "ATC TOOLS");
assert.equal(groups[0].notes, "Local database");
assert.equal(groups[0].tools.length, 9, "multiple tool entries in one ArtCAM record type must all be retained");
assert.deepEqual(groups[0].tools.map(({ slotNumber }) => slotNumber), [3, 4, 5, 6, 9, 10, 11, 12, null]);
assert.deepEqual(groups[0].tools.map(({ toolShape }) => toolShape), [
  "end-mill",
  "end-mill",
  "end-mill",
  "ball-nose",
  "roundover",
  "end-mill",
  "v-bit",
  "hand",
  "ball-nose"
]);
assert.deepEqual(
  groups[0].tools[0] && {
    stepOverMm: groups[0].tools[0].stepOverMm,
    spindleSpeedRpm: groups[0].tools[0].spindleSpeedRpm,
    feedRateMmPerSec: groups[0].tools[0].feedRateMmPerSec,
    plungeRateMmPerSec: groups[0].tools[0].plungeRateMmPerSec,
    fluteCount: groups[0].tools[0].fluteCount
  },
  { stepOverMm: 3.175, spindleSpeedRpm: 15e3, feedRateMmPerSec: 100, plungeRateMmPerSec: 75, fluteCount: 3 }
);
var profile = createArtcamTdbProfile(groups[0], "local-atc", "Local.tdb");
assert.equal(profile.activeCutToolNumber, 4);
assert.equal(profile.activeDrillToolNumber, 0);
assert.equal(profile.tools[2].enabled, true);
assert.equal(profile.tools[2].toolShape, "end-mill");
assert.equal(profile.tools[2].sourceRecordType, "tpmDB_SlotDrillTool");
assert.equal(profile.tools[2].diameter, 12.7);
assert.equal(profile.tools[2].sourceStepOverMm, 3.175);
assert.equal(profile.tools[2].stepOverPercent, 25);
assert.equal(profile.tools[2].spindleSpeed, 15e3);
assert.equal(profile.tools[2].feedRate, 6e3, "source mm/sec converts to the app's mm/min rate");
assert.equal(profile.tools[2].plungeRate, 4500);
assert.equal(profile.tools[3].enabled, true, "T4 is preserved when it shares a SlotDrillTool block");
assert.deepEqual(
  profile.tools.filter((tool) => tool.enabled).map((tool) => tool.toolNumber),
  [3, 4, 5, 10]
);
assert.equal(profile.operationToolingId, ATC_OPERATION_TOOLING_RULES_ID, "a known T4/T5 end-mill pair receives the cabinet operation map");
assert.equal(profile.tools[5].enabled, false, "ball-nose geometry is listed but disabled for the 2D production toolpath");
assert.equal(profile.tools[8].enabled, false, "roundover geometry is listed but disabled for the 2D production toolpath");
var migratedProfile = migrateSettings({
  ...DEFAULT_SETTINGS,
  machineProfiles: [profile],
  activeMachineProfileId: profile.id
}).machineProfiles[0];
assert.equal(migratedProfile.operationToolingId, ATC_OPERATION_TOOLING_RULES_ID, "settings migration preserves the verified T4/T5 operation map");
assert.equal(profile.tools[2].maxStepDown, 0, "do not invent a maximum step-down absent from the source record");
assert.equal(profile.rapidRate, 0, "rapid rate is a machine setting, not a tool parameter");
assert.ok(profile.sourceTdbWarnings?.some((warning) => warning.includes("Ball 19.05: no T1\u2013T12 slot number")));
assert.throws(
  () => parseArtcamTdb(new Uint8Array([1, 2, 3])),
  /not a supported ArtCAM tool database/
);
console.log("PASS ArtCAM TDB: grouped tools, slots, shapes, machining values, units, and safe defaults");
