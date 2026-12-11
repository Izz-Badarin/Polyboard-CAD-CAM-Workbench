// tests/syntecPost.regression.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

// src/lib/syntecPostProcessor.ts
var SYNTEC_CAPABILITY_MATRIX = [
  {
    id: "file-format-crlf",
    label: "File format, extension & CRLF",
    status: "confirmed",
    source: "K4.TXT & PostP config",
    detail: "Uppercase .TXT extension, CRLF line endings, no % wrapper, no G21 unit line."
  },
  {
    id: "header-wcs-tool-init",
    label: "Program header, G90 G80 G54 & tool offset init",
    status: "confirmed",
    source: "K4.TXT lines 1\u20137",
    detail: "(NAME), (STOCK) (X=..., Y=..., Z=...), G90 G80 G54, T4, (TOOL NUMBER:4) (...), G43 H4, G0 X0.0000 Y3060.0000 M3 S15000."
  },
  {
    id: "precision-and-modal-gcode",
    label: "4-decimal coordinates & modal G1/XY/F suppression",
    status: "confirmed",
    source: "K4.TXT lines 8\u201330",
    detail: "X/Y/Z/I/J formatted to 1.4 decimals; S/F/T as integers; G2/G3 incremental I/J arcs; bottom-referenced Z0 spoilboard datum."
  },
  {
    id: "park-and-program-end",
    label: "Park position & program end (M5 / M30)",
    status: "confirmed",
    source: "K4.TXT lines 31\u201334",
    detail: "Retracts to G0 Z100.0000, parks at G0 X0.0000 Y3060.0000, stops spindle with M5, ends with M30."
  },
  {
    id: "multitool-atc-sequence",
    label: "Multi-tool ATC TOOLCHANGE block",
    status: "configured",
    source: "PostP config only (untested in single-tool K4.TXT)",
    detail: "Configured as G0 Z[ZH] \u2192 M5 \u2192 G49 \u2192 T[T] \u2192 G43 H[T] \u2192 G0 X[XH] Y[YH] \u2192 (TOOL NUMBER) \u2192 M3 S[S]; verify M6 necessity & ATC pocket macros on machine."
  },
  {
    id: "ccw-arcs-g3",
    label: "CCW arc interpolation (G3) & WCS G55\u2013G59",
    status: "configured",
    source: "PostP config only",
    detail: "K4.TXT only exercised G2 CW arcs and G54; G3 CCW arcs follow matching incremental I/J syntax."
  },
  {
    id: "machine-travel-and-magazine",
    label: "Physical X/Y/Z travel, max RPM & ATC pocket count",
    status: "unverified",
    source: "Requires machine verification",
    detail: "Not specified in K4.TXT or PostP file; defaults are configurable in Machine Setup Wizard until measured on your router."
  },
  {
    id: "aux-mcodes-vacuum-dust",
    label: "Auxiliary M-codes (vacuum pump, dust hood, pop-up pins)",
    status: "unverified",
    source: "Requires controller macro sheet",
    detail: "K4.TXT contains only M3, M5, M30; no M6, vacuum, or dust-hood M-codes are emitted automatically unless explicitly configured."
  }
];
function formatCoord4(n) {
  const clean = Math.abs(n) < 5e-5 ? 0 : n;
  return clean.toFixed(4);
}
function formatStock3(n) {
  const clean = Math.abs(n) < 5e-4 ? 0 : n;
  return clean.toFixed(3);
}
function formatInt(n) {
  return String(Math.round(n));
}
function toSyntecCrlf(program, ensureTrailingNewline = true) {
  const normalized = program.replace(/\r\n/g, "\n").replace(/\n+$/, "");
  const crlf = normalized.replace(/\n/g, "\r\n");
  return ensureTrailingNewline ? `${crlf}\r
` : crlf;
}
function compileSyntecPostProgram(ir2, options = {}) {
  const lineEnding = options.lineEnding ?? "\r\n";
  const trailingNewline = options.trailingNewline ?? true;
  const preserveSpacing = options.preserveModalSlotSpacing ?? true;
  const wcs = ir2.workOffset ?? "G54";
  const xh = `X${formatCoord4(ir2.homeX)}`;
  const yh = `Y${formatCoord4(ir2.homeY)}`;
  const zh = `Z${formatCoord4(ir2.parkZ)}`;
  const lines = [];
  lines.push(`(${ir2.programName.trim() || "PROGRAM"})`);
  lines.push(
    `(STOCK) (X=${formatStock3(ir2.stock.x)}, Y=${formatStock3(ir2.stock.y)}, Z=${formatStock3(ir2.stock.z)})`
  );
  lines.push(`G90 G80 ${wcs}`);
  let activeTool = null;
  let lastX;
  let lastY;
  let lastZ;
  let lastFeed;
  let modalG = null;
  for (let segIdx = 0; segIdx < ir2.segments.length; segIdx++) {
    const seg = ir2.segments[segIdx];
    const rpm = formatInt(Math.max(1e3, seg.spindleRpm));
    if (activeTool === null) {
      lines.push(`T${formatInt(seg.toolNumber)}`);
      lines.push(`(TOOL NUMBER:${formatInt(seg.toolNumber)}) (${seg.toolDescription})`);
      lines.push(`G43 H${formatInt(seg.toolNumber)}`);
      lines.push(`G0 ${xh} ${yh} M3 S${rpm}`);
      activeTool = seg.toolNumber;
    } else if (seg.toolNumber !== activeTool) {
      lines.push(`G0 ${zh}`);
      lines.push("M5");
      lines.push("G49");
      lines.push(`T${formatInt(seg.toolNumber)}`);
      lines.push(`G43 H${formatInt(seg.toolNumber)}`);
      lines.push(`G0 ${xh} ${yh}`);
      lines.push(`(TOOL NUMBER:${formatInt(seg.toolNumber)}) (${seg.toolDescription})`);
      lines.push(`M3 S${rpm}`);
      activeTool = seg.toolNumber;
      modalG = null;
      lastFeed = void 0;
    }
    if (seg.pieceNumberComment) lines.push(seg.pieceNumberComment);
    if (seg.cutDirectionComment) lines.push(seg.cutDirectionComment);
    for (let mIdx = 0; mIdx < seg.motions.length; mIdx++) {
      const m = seg.motions[mIdx];
      if (m.kind === "rapid") {
        const emitX = m.x !== void 0 && (m.forceFirst || lastX === void 0 || Math.abs(m.x - lastX) > 1e-6);
        const emitY = m.y !== void 0 && (m.forceFirst || lastY === void 0 || Math.abs(m.y - lastY) > 1e-6);
        const emitZ = m.z !== void 0 && (m.forceFirst || lastZ === void 0 || Math.abs(m.z - lastZ) > 1e-6);
        if (m.x !== void 0) lastX = m.x;
        if (m.y !== void 0) lastY = m.y;
        if (m.z !== void 0) lastZ = m.z;
        const xStr = emitX && m.x !== void 0 ? `X${formatCoord4(m.x)}` : "";
        const yStr = emitY && m.y !== void 0 ? `Y${formatCoord4(m.y)}` : "";
        const zStr = emitZ && m.z !== void 0 ? `Z${formatCoord4(m.z)}` : "";
        if (preserveSpacing) {
          const raw = `G0 ${xStr} ${yStr} ${zStr}`;
          lines.push(m.trimEmptyTrailing ? raw.trimEnd() : raw);
        } else {
          lines.push(["G0", xStr, yStr, zStr].filter(Boolean).join(" "));
        }
        modalG = "G0";
        continue;
      }
      if (m.kind === "line") {
        const firstG1 = Boolean(m.forceFirst) || modalG !== "G1";
        const xChanged = m.x !== void 0 && (lastX === void 0 || Math.abs(m.x - lastX) > 1e-6);
        const yChanged = m.y !== void 0 && (lastY === void 0 || Math.abs(m.y - lastY) > 1e-6);
        const zChanged = m.z !== void 0 && (lastZ === void 0 || Math.abs(m.z - lastZ) > 1e-6);
        const fChanged = m.f !== void 0 && (lastFeed === void 0 || Math.abs(m.f - lastFeed) > 0.5);
        const emitX = m.x !== void 0 && (xChanged || firstG1 && m.x !== void 0 && xChanged);
        const emitY = m.y !== void 0 && (yChanged || Boolean(m.repeatYWhenChangedX) && xChanged);
        const emitZ = m.z !== void 0 && zChanged;
        const emitF = m.f !== void 0 && (fChanged || firstG1 && emitZ);
        if (m.x !== void 0) lastX = m.x;
        if (m.y !== void 0) lastY = m.y;
        if (m.z !== void 0) lastZ = m.z;
        if (m.f !== void 0) lastFeed = m.f;
        const xStr = emitX && m.x !== void 0 ? `X${formatCoord4(m.x)}` : "";
        const yStr = emitY && m.y !== void 0 ? `Y${formatCoord4(m.y)}` : "";
        const zStr = emitZ && m.z !== void 0 ? `Z${formatCoord4(m.z)}` : "";
        const fStr = emitF && m.f !== void 0 ? `F${formatInt(m.f)}` : "";
        if (preserveSpacing) {
          if (firstG1) {
            const tail = fStr ? `${zStr} ${fStr}` : `${zStr} `;
            lines.push(`G1 ${xStr} ${yStr} ${tail}`);
          } else {
            const tail = fStr ? `${zStr} ${fStr}` : zStr;
            lines.push(`${xStr} ${yStr} ${tail}`);
          }
        } else {
          lines.push([firstG1 ? "G1" : "", xStr, yStr, zStr, fStr].filter(Boolean).join(" "));
        }
        modalG = "G1";
        continue;
      }
      if (m.kind === "cw_arc" || m.kind === "ccw_arc") {
        const gCode = m.kind === "cw_arc" ? "G2" : "G3";
        const fChanged = m.f !== void 0 && (lastFeed === void 0 || Math.abs(m.f - lastFeed) > 0.5);
        lastX = m.x;
        lastY = m.y;
        if (m.f !== void 0 && (fChanged || modalG !== gCode)) {
          lastFeed = m.f;
        }
        const fPart = m.f !== void 0 && (fChanged || modalG !== gCode) ? ` F${formatInt(m.f)}` : "";
        lines.push(
          `${gCode} X${formatCoord4(m.x)} Y${formatCoord4(m.y)} I${formatCoord4(m.i)} J${formatCoord4(m.j)}${fPart}`
        );
        modalG = gCode;
      }
    }
  }
  lines.push(`G0 ${zh}`);
  lines.push(`G0 ${xh} ${yh}`);
  lines.push("M5");
  lines.push("M30");
  const body = lines.join(lineEnding);
  return trailingNewline ? `${body}${lineEnding}` : body;
}
var K4_GOLDEN_FILENAME = "K4";
function buildK4GoldenIntermediateProgram() {
  const pass = (zDepth) => [
    { kind: "line", z: zDepth, f: 2400, forceFirst: true },
    { kind: "cw_arc", x: 125.5101, y: 185.6478, i: 0, j: 169.5, f: 3600 },
    { kind: "cw_arc", x: 291.2959, y: 356.9595, i: 169.4899, j: 1.8522, f: 3600 },
    { kind: "line", x: 297, y: 357, forceFirst: true },
    { kind: "line", x: 297, y: 372 },
    { kind: "line", x: 43, y: 372, repeatYWhenChangedX: true },
    { kind: "line", x: 43, y: 3 },
    { kind: "line", x: 297, y: 3, repeatYWhenChangedX: true },
    { kind: "line", x: 297, y: 18 },
    { kind: "line", x: 295, y: 18 }
  ];
  return {
    programName: K4_GOLDEN_FILENAME,
    stock: { x: 1220, y: 2750.608, z: 19 },
    workOffset: "G54",
    homeX: 0,
    homeY: 3060,
    parkZ: 100,
    segments: [
      {
        toolNumber: 4,
        toolDescription: "4.000 mm dia. slot drill",
        spindleRpm: 15e3,
        motions: [
          { kind: "rapid", x: 295, y: 18, z: 100, forceFirst: true },
          ...pass(9.5),
          ...pass(0),
          { kind: "rapid", x: 295, y: 18, z: 100 },
          { kind: "rapid", x: 0, y: 3060, z: 100 }
        ]
      }
    ]
  };
}
var K4_GOLDEN_REFERENCE = compileSyntecPostProgram(buildK4GoldenIntermediateProgram(), {
  lineEnding: "\r\n",
  trailingNewline: true,
  preserveModalSlotSpacing: true
});

// src/lib/atcTools.ts
var ATC_TDB_TOOL_LIBRARY_ID = "atc-tools-tdb-v2";
var CUSTOM_CNC_TOOL_LIBRARY_ID = "custom-cnc-v1";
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
var SYNTEC_E60_VERIFIED_MACHINE_ID = "syntec-e60-atc-verified";
function createSyntecE60VerifiedPreset(id = SYNTEC_E60_VERIFIED_MACHINE_ID) {
  const allMat = ["plywood", "mdf", "back"];
  const tools = [
    { toolNumber: 1, toolId: "SYN-T1-COMP6", name: "T1 - 6 mm Compression Cutter", kind: "router", toolShape: "compression", holderInfo: "Configurable ATC Holder #1", enabled: true, diameter: 6, cuttingLength: 24, overallLength: 70, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 9, stepOverPercent: 45, spindleSpeed: 15e3, feedRate: 4800, plungeRate: 2400 },
    { toolNumber: 2, toolId: "SYN-T2-COMP8", name: "T2 - 8 mm Compression Cutter", kind: "router", toolShape: "compression", holderInfo: "Configurable ATC Holder #2", enabled: true, diameter: 8, cuttingLength: 32, overallLength: 80, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 10, stepOverPercent: 45, spindleSpeed: 15e3, feedRate: 5400, plungeRate: 2400 },
    { toolNumber: 3, toolId: "SYN-T3-DRILL5", name: "T3 - 5 mm Drill Bit", kind: "drill", toolShape: "drill", holderInfo: "Configurable ATC Holder #3", enabled: true, diameter: 5, cuttingLength: 35, overallLength: 70, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 15, stepOverPercent: 100, spindleSpeed: 6e3, feedRate: 2400, plungeRate: 2400 },
    { toolNumber: 4, toolId: "SYN-T4-SLOT4", name: "4.000 mm dia. slot drill", kind: "router", toolShape: "slot-drill", holderInfo: "Confirmed K4 Tool T4 (Collet ER32)", enabled: true, diameter: 4, cuttingLength: 22, overallLength: 60, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 9.5, stepOverPercent: 40, spindleSpeed: 15e3, feedRate: 3600, plungeRate: 2400, sourceDescription: "Verified against K4.TXT reference: S15000, F3600 cut, F2400 plunge, Z9.5000 / Z0.0000" },
    { toolNumber: 5, toolId: "SYN-T5-HINGE35", name: "T5 - 35 mm Hinge Boring Tool", kind: "drill", toolShape: "hinge-boring", holderInfo: "Configurable ATC Holder #5", enabled: true, diameter: 35, cuttingLength: 20, overallLength: 70, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 15, stepOverPercent: 100, spindleSpeed: 4500, feedRate: 1800, plungeRate: 1500 },
    { toolNumber: 6, toolId: "SYN-T6-GROOVE6", name: "T6 - 6 mm Groove Cutter", kind: "router", toolShape: "grooving-cutter", holderInfo: "Configurable ATC Holder #6", enabled: true, diameter: 6, cuttingLength: 22, overallLength: 65, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 6, stepOverPercent: 45, spindleSpeed: 15e3, feedRate: 3600, plungeRate: 2400 },
    { toolNumber: 7, toolId: "SYN-T7-DRILL8", name: "T7 - 8 mm Drill Bit", kind: "drill", toolShape: "drill", holderInfo: "Configurable ATC Holder #7", enabled: true, diameter: 8, cuttingLength: 35, overallLength: 70, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 16, stepOverPercent: 100, spindleSpeed: 5500, feedRate: 2400, plungeRate: 2e3 },
    { toolNumber: 8, toolId: "SYN-T8-DRILL10", name: "T8 - 10 mm Clamp/Dowel Drill", kind: "drill", toolShape: "drill", holderInfo: "Configurable ATC Holder #8", enabled: false, diameter: 10, cuttingLength: 38, overallLength: 75, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 18, stepOverPercent: 100, spindleSpeed: 5e3, feedRate: 2e3, plungeRate: 2e3 },
    { toolNumber: 9, toolId: "SYN-T9-UP5", name: "T9 - 5 mm Groove Cutter", kind: "router", toolShape: "upcut", holderInfo: "Configurable ATC Holder #9", enabled: true, diameter: 5, cuttingLength: 22, overallLength: 65, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 6, stepOverPercent: 40, spindleSpeed: 15e3, feedRate: 3600, plungeRate: 2400 },
    { toolNumber: 10, toolId: "SYN-T10-EM12", name: "T10 - 12.7 mm Pocket Mill", kind: "router", toolShape: "end-mill", holderInfo: "Configurable ATC Holder #10", enabled: false, diameter: 12.7, cuttingLength: 32, overallLength: 80, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 10, stepOverPercent: 45, spindleSpeed: 15e3, feedRate: 5400, plungeRate: 2400 },
    { toolNumber: 11, toolId: "SYN-T11-VBIT", name: "T11 - 90\xB0 V-Bit Engraver", kind: "router", toolShape: "v-bit", holderInfo: "Configurable ATC Holder #11", enabled: false, diameter: 22, cuttingLength: 14, overallLength: 65, rotationDir: "CW", compatibleMaterials: ["mdf", "plywood"], maxStepDown: 4, stepOverPercent: 25, spindleSpeed: 15e3, feedRate: 4200, plungeRate: 1800 },
    { toolNumber: 12, toolId: "SYN-T12-SPARE", name: "Spare ATC Slot 12", kind: "router", toolShape: "unknown", holderInfo: "Empty", enabled: false, diameter: 0, maxStepDown: 0, stepOverPercent: 40, spindleSpeed: 0, feedRate: 0, plungeRate: 0 }
  ];
  const t4 = tools.find((t) => t.toolNumber === 4);
  return {
    id,
    name: "Syntec E60 ATC - Verified Reference",
    manufacturer: "Syntec",
    controllerModel: "Syntec E60 (Syntec-MM-Arcs-ATC *.TXT)",
    machineCategory: "nesting",
    axisConfig: "3-Axis XYZ \xB7 ATC (Configurable Magazine)",
    workAreaX: 2440,
    workAreaY: 3060,
    workAreaZ: 160,
    maxSpindleRpm: 24e3,
    toolChangerSlots: 12,
    homeX: 0,
    homeY: 3060,
    parkZ: 100,
    defaultSafeZ: 100,
    defaultWorkOffset: "G54",
    verificationMap: {
      controllerFormat: "confirmed",
      toolChangeParkCoords: "confirmed",
      spindleRpm: "confirmed",
      safeZHeight: "confirmed",
      multiToolSequence: "configured",
      workAreaTravel: "unverified",
      toolChangerSlots: "unverified"
    },
    machineNotes: "Confirmed via K4.TXT: G90 G80 G54, T4 + G43 H4, G0 X0.0000 Y3060.0000 M3 S15000, bottom-referenced Z (Z100.0000 safe/park, Z9.5000 & Z0.0000 cutting), 4-decimal modal X/Y/Z/I/J, CRLF .TXT, M5/M30 end. Configured-only (unverified on hardware): multi-tool G0 Z100 / M5 / G49 / T[T] / G43 H[T] / M3 [S] sequence. Unverified physical limits: table travel, magazine slots, max RPM, vacuum M-codes.",
    postDialectId: "syntec-e60-atc",
    customConfigured: true,
    controller: "syntec-atc",
    toolLibraryId: CUSTOM_CNC_TOOL_LIBRARY_ID,
    operationToolingId: ATC_OPERATION_TOOLING_RULES_ID,
    spindleSpeed: t4.spindleSpeed,
    spindleSpeedConfigured: true,
    toolDiameter: t4.diameter,
    maxStepDown: t4.maxStepDown,
    feedRate: t4.feedRate,
    plungeRate: t4.plungeRate,
    rapidRate: 15e3,
    tools,
    activeCutToolNumber: 4,
    activeDrillToolNumber: 3,
    supportedOperations: [
      "profile",
      "pocket",
      "drill-through",
      "drill-blind",
      "drill-hinge",
      "drill-shelf",
      "groove",
      "rabbet",
      "cutout",
      "engrave"
    ]
  };
}
var OP_STAGE_RANK = {
  "drill-through": { rank: 0, stage: "boring" },
  "drill-blind": { rank: 0, stage: "boring" },
  "drill-shelf": { rank: 0, stage: "boring" },
  "drill-hinge": { rank: 0, stage: "boring" },
  "drill-edge": { rank: 0, stage: "boring" },
  engrave: { rank: 1, stage: "grooving" },
  groove: { rank: 1, stage: "grooving" },
  rabbet: { rank: 1, stage: "grooving" },
  pocket: { rank: 2, stage: "internal" },
  cutout: { rank: 2, stage: "internal" },
  profile: { rank: 3, stage: "profile" }
};
function recommendAtcToolForOperation(opType, targetDiameterMm, profile) {
  const enabled = profile.tools.filter((t) => t.enabled);
  if (opType === "drill-hinge") {
    return enabled.find((t) => t.toolShape === "hinge-boring" || Math.abs(t.diameter - 35) <= 0.5) ?? enabled.find((t) => t.kind === "router" && t.diameter <= 10);
  }
  if (opType === "drill-shelf" || opType === "drill-blind" || opType === "drill-through" || opType === "drill-edge") {
    return enabled.find((t) => t.kind === "drill" && Math.abs(t.diameter - targetDiameterMm) <= 0.25) ?? enabled.find((t) => t.kind === "router" && t.diameter > 0 && t.diameter <= targetDiameterMm);
  }
  if (opType === "groove" || opType === "rabbet") {
    return enabled.find((t) => t.toolShape === "grooving-cutter" && t.diameter <= targetDiameterMm + 0.1) ?? enabled.find((t) => t.kind === "router" && t.diameter > 0 && t.diameter <= targetDiameterMm + 0.1);
  }
  if (opType === "engrave") {
    return enabled.find((t) => t.toolShape === "v-bit") ?? enabled.find((t) => t.kind === "router" && t.diameter <= 6);
  }
  if (opType === "profile" || opType === "cutout" || opType === "pocket") {
    return enabled.find((t) => t.toolNumber === profile.activeCutToolNumber && t.kind === "router") ?? enabled.find((t) => t.toolShape === "compression" || t.toolShape === "slot-drill" || t.kind === "router");
  }
  return enabled[0];
}
function optimizeAtcOperationSequence(operations, profile) {
  const active = operations.filter((o) => o.enabled);
  if (!active.length) {
    return {
      orderedOperations: [],
      steps: [],
      toolChangeCount: 0,
      unoptimizedToolChangeCount: 0,
      savedToolChanges: 0,
      uniqueToolNumbers: []
    };
  }
  let unoptimizedToolChangeCount = 0;
  for (let i = 1; i < active.length; i++) {
    if (active[i].toolNumber !== active[i - 1].toolNumber) {
      unoptimizedToolChangeCount += 1;
    }
  }
  const stageBuckets = /* @__PURE__ */ new Map();
  for (const op of active) {
    const rank = OP_STAGE_RANK[op.type]?.rank ?? 2;
    const arr = stageBuckets.get(rank) ?? [];
    arr.push(op);
    stageBuckets.set(rank, arr);
  }
  const orderedOperations = [];
  let lastToolNumber = null;
  for (const rank of [0, 1, 2, 3]) {
    const bucket = stageBuckets.get(rank);
    if (!bucket?.length) continue;
    const byTool = /* @__PURE__ */ new Map();
    for (const op of bucket) {
      const list = byTool.get(op.toolNumber) ?? [];
      list.push(op);
      byTool.set(op.toolNumber, list);
    }
    const toolOrder = [...byTool.keys()];
    if (lastToolNumber != null && toolOrder.includes(lastToolNumber)) {
      toolOrder.sort((a, b) => a === lastToolNumber ? -1 : b === lastToolNumber ? 1 : 0);
    }
    for (const tn of toolOrder) {
      const opsForTool = byTool.get(tn);
      orderedOperations.push(...opsForTool);
      lastToolNumber = tn;
    }
  }
  const steps = [];
  for (const op of orderedOperations) {
    const prev = steps.at(-1);
    if (prev && prev.toolNumber === op.toolNumber) {
      prev.operations.push(op);
      if (!prev.operationTypes.includes(op.type)) prev.operationTypes.push(op.type);
      continue;
    }
    const toolSlot = profile?.tools.find((t) => t.toolNumber === op.toolNumber);
    const stepIndex = steps.length;
    steps.push({
      sequenceIndex: stepIndex + 1,
      toolNumber: op.toolNumber,
      toolName: toolSlot?.name || `T${op.toolNumber}`,
      holderInfo: toolSlot?.holderInfo ?? "Standard ATC Holder",
      spindleRpm: op.spindleRpm || toolSlot?.spindleSpeed || profile?.spindleSpeed || 15e3,
      operations: [op],
      operationTypes: [op.type],
      stage: OP_STAGE_RANK[op.type]?.stage ?? "internal",
      requiresToolChangeCommand: stepIndex > 0,
      verificationStatus: stepIndex === 0 && op.toolNumber === 4 ? "confirmed-single-tool" : "configured-unverified"
    });
  }
  const toolChangeCount = Math.max(0, steps.length - 1);
  return {
    orderedOperations,
    steps,
    toolChangeCount,
    unoptimizedToolChangeCount,
    savedToolChanges: Math.max(0, unoptimizedToolChangeCount - toolChangeCount),
    uniqueToolNumbers: [...new Set(steps.map((s) => s.toolNumber))]
  };
}

// src/lib/toolpath.ts
function toolpathGeometrySignature(part) {
  return JSON.stringify({
    w: part.w,
    h: part.h,
    thickness: part.thickness,
    shape: part.shape,
    outline: part.outline,
    holes: part.holes.map(({ x, y, dia, depth, kind }) => ({ x, y, dia, depth, kind })),
    grooves: part.grooves.map(({ x1, y1, x2, y2, width, kind }) => ({ x1, y1, x2, y2, width, kind })),
    cutouts: (part.cutouts ?? []).map(({ shape, x, y, width, height, diameter }) => ({ shape, x, y, width, height, diameter }))
  });
}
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
    paths.push(...pathsForGroove(part, index, grooveRadius, stepoverPercent(grooveTool)).map((path2) => ({
      ...path2,
      toolNumber: grooveTool.toolNumber,
      toolDiameter: grooveTool.diameter,
      ...atcTooling && groove.kind === "slot" ? { depth: ATC_DRAWER_SLOT_DEPTH } : {},
      ...atcTooling && groove.kind !== "slot" ? { depth: Math.min(part.thickness, ATC_T5_LINEAR_CLEAR_DEPTH) } : {}
    })));
  });
  return paths;
}

// src/lib/camEngine.ts
function partCanonicalKey(part) {
  const role = part.panelKey ? `${part.panelKey}:${part.name}` : part.name;
  return `${part.cabId}::${role}::${part.material}`;
}
function selectToolForOperation(profile, opType, featureDiameterOrWidth, face = "top") {
  const drillUnit = profile.extensionDrillUnit;
  if (drillUnit?.enabled) {
    if (face.startsWith("edge-") || opType === "drill-edge") {
      const axisTag = face === "edge-left" ? "horizontal-x+" : face === "edge-right" ? "horizontal-x-" : face === "edge-front" ? "horizontal-y+" : "horizontal-y-";
      const match = drillUnit.horizontalSpindles.find((s) => s.enabled && s.orientation === axisTag && Math.abs(s.diameter - featureDiameterOrWidth) <= 0.6) ?? drillUnit.horizontalSpindles.find((s) => s.enabled && Math.abs(s.diameter - featureDiameterOrWidth) <= 0.6) ?? drillUnit.horizontalSpindles.find((s) => s.enabled) ?? null;
      if (match) {
        const refDrill = profile.tools.find((t) => t.enabled && t.kind === "drill") ?? profile.tools[0] ?? null;
        return { tool: refDrill, drillSpindle: match };
      }
    }
    if (opType === "drill-hinge" || opType === "drill-shelf" || opType === "drill-blind" || opType === "drill-through") {
      const vMatch = drillUnit.verticalSpindles.find(
        (s) => s.enabled && Math.abs(s.diameter - featureDiameterOrWidth) <= 0.5
      );
      if (vMatch) {
        const refDrill = profile.tools.find((t) => t.enabled && t.kind === "drill" && Math.abs(t.diameter - vMatch.diameter) <= 0.5) ?? profile.tools.find((t) => t.enabled && t.kind === "drill") ?? profile.tools[0] ?? null;
        return { tool: refDrill, drillSpindle: vMatch };
      }
    }
  }
  const enabled = profile.tools.filter((t) => t.enabled);
  if (opType === "drill-hinge") {
    const hingeTool = enabled.find((t) => t.toolShape === "hinge-boring" && Math.abs(t.diameter - featureDiameterOrWidth) <= 1) ?? enabled.find((t) => t.kind === "drill" && Math.abs(t.diameter - 35) <= 1);
    if (hingeTool) return { tool: hingeTool, drillSpindle: null };
  }
  if (opType === "drill-shelf" || opType === "drill-blind" || opType === "drill-through") {
    const exactDrill = enabled.find((t) => t.kind === "drill" && Math.abs(t.diameter - featureDiameterOrWidth) <= 0.35);
    if (exactDrill) return { tool: exactDrill, drillSpindle: null };
    const smallerRouter = enabled.filter((t) => t.kind === "router" && t.diameter > 0 && t.diameter <= featureDiameterOrWidth + 0.05).sort((a, b) => b.diameter - a.diameter)[0];
    if (smallerRouter) return { tool: smallerRouter, drillSpindle: null };
  }
  if (opType === "groove" || opType === "rabbet") {
    const groover = enabled.find((t) => t.toolShape === "grooving-cutter" && t.diameter <= featureDiameterOrWidth + 0.05) ?? enabled.find((t) => t.toolNumber === 5 && t.diameter <= featureDiameterOrWidth + 0.05) ?? enabled.filter((t) => t.kind === "router" && t.diameter > 0 && t.diameter <= featureDiameterOrWidth + 0.05).sort((a, b) => b.diameter - a.diameter)[0];
    if (groover) return { tool: groover, drillSpindle: null };
  }
  if (opType === "engrave") {
    const vbit = enabled.find((t) => t.toolShape === "v-bit") ?? enabled.find((t) => t.kind === "router" && t.diameter <= 6);
    if (vbit) return { tool: vbit, drillSpindle: null };
  }
  const activeCut = enabled.find((t) => t.toolNumber === profile.activeCutToolNumber && t.kind === "router") ?? enabled.find((t) => t.kind === "router") ?? profile.tools.find((t) => t.toolNumber === profile.activeCutToolNumber) ?? profile.tools[0] ?? null;
  return { tool: activeCut, drillSpindle: null };
}
function recognizePartOperations(part, profile, settings, cncState) {
  const partKey = partCanonicalKey(part);
  const sig = toolpathGeometrySignature(part);
  const savedSig = cncState?.partGeometrySignatures?.[partKey];
  const isOutdated = Boolean(savedSig && savedSig !== sig);
  const overrides = cncState?.operationOverrides ?? {};
  const grooveDefaultDepth = settings.cncSimulation?.grooveDepth ?? 8;
  const ops = [];
  const applyOverride = (op) => {
    const ov = overrides[op.id];
    if (!ov) return op;
    return {
      ...op,
      ...ov,
      outdated: isOutdated
    };
  };
  part.holes.forEach((hole, index) => {
    const isHinge = hole.kind === "hinge" || Math.abs(hole.dia - 35) <= 1;
    const isShelf = hole.kind === "shelf";
    const isFitting = hole.kind === "fitting";
    const isThrough = hole.depth >= part.thickness - 0.1;
    const opType = isHinge ? "drill-hinge" : isShelf ? "drill-shelf" : isThrough ? "drill-through" : "drill-blind";
    const { tool, drillSpindle } = selectToolForOperation(profile, opType, hole.dia, "top");
    const toolNumber = tool?.toolNumber ?? profile.activeDrillToolNumber ?? profile.activeCutToolNumber;
    const dia = drillSpindle ? drillSpindle.diameter : tool?.diameter || hole.dia;
    const stepDown = tool?.maxStepDown && tool.maxStepDown > 0 ? tool.maxStepDown : Math.max(3, profile.maxStepDown || 5);
    const feed = tool?.feedRate && tool.feedRate > 0 ? tool.feedRate : Math.max(600, profile.feedRate || 2400);
    const plunge = drillSpindle ? profile.extensionDrillUnit?.plungeRate ?? 2e3 : tool?.plungeRate && tool.plungeRate > 0 ? tool.plungeRate : Math.max(300, profile.plungeRate || 1200);
    const rpm = drillSpindle ? profile.extensionDrillUnit?.rpm ?? 4500 : tool?.spindleSpeed && tool.spindleSpeed > 0 ? tool.spindleSpeed : Math.max(1e3, profile.spindleSpeed || 15e3);
    const kindLabel = isHinge ? "Hinge Cup \xD835" : isShelf ? `Shelf Pin \xD8${hole.dia}` : isFitting ? `Fitting \xD8${hole.dia}` : hole.kind === "slide" ? `Slide Bore \xD8${hole.dia}` : `Bore \xD8${hole.dia}`;
    const opId = `${partKey}::hole-${index}`;
    ops.push(applyOverride({
      id: opId,
      featureId: `hole-${index}`,
      partKey,
      partName: part.name,
      cabId: part.cabId,
      cabName: part.cabName,
      partGeometrySignature: sig,
      label: `${kindLabel} #${index + 1}`,
      type: opType,
      face: "top",
      toolNumber,
      drillSpindleId: drillSpindle?.id,
      diameter: hole.dia,
      depth: Number.isFinite(hole.depth) && hole.depth > 0 ? hole.depth : Math.min(12, part.thickness),
      stepDown,
      stepOverPercent: tool?.stepOverPercent ?? 40,
      feedRate: feed,
      plungeRate: plunge,
      spindleRpm: rpm,
      entryStrategy: hole.dia > dia + 0.5 ? "helix" : "plunge",
      exitStrategy: "retract",
      cutDirection: "conventional",
      compensation: hole.dia > dia + 0.5 ? "computer-left" : "center",
      enabled: !part.reference,
      locked: false,
      sourceOrigin: "auto",
      outdated: isOutdated,
      center: [hole.x, hole.y]
    }));
  });
  part.grooves.forEach((groove, index) => {
    const isBackGroove = groove.kind === "back-groove";
    const isSlot = groove.kind === "slot";
    const { tool } = selectToolForOperation(profile, "groove", groove.width, "top");
    const toolNumber = tool?.toolNumber ?? profile.activeCutToolNumber;
    const stepDown = tool?.maxStepDown && tool.maxStepDown > 0 ? tool.maxStepDown : Math.max(3, profile.maxStepDown || 5);
    const feed = tool?.feedRate && tool.feedRate > 0 ? tool.feedRate : Math.max(600, profile.feedRate || 3e3);
    const plunge = tool?.plungeRate && tool.plungeRate > 0 ? tool.plungeRate : Math.max(300, profile.plungeRate || 1200);
    const rpm = tool?.spindleSpeed && tool.spindleSpeed > 0 ? tool.spindleSpeed : Math.max(1e3, profile.spindleSpeed || 15e3);
    const opId = `${partKey}::groove-${index}`;
    ops.push(applyOverride({
      id: opId,
      featureId: `groove-${index}`,
      partKey,
      partName: part.name,
      cabId: part.cabId,
      cabName: part.cabName,
      partGeometrySignature: sig,
      label: isBackGroove ? `Back Groove (${groove.width}mm)` : isSlot ? `Linear Slot (${groove.width}mm)` : `Drawer Groove (${groove.width}mm)`,
      type: "groove",
      face: "top",
      toolNumber,
      diameter: groove.width,
      depth: isBackGroove ? Math.min(grooveDefaultDepth, part.thickness * 0.6) : grooveDefaultDepth,
      stepDown,
      stepOverPercent: tool?.stepOverPercent ?? 40,
      feedRate: feed,
      plungeRate: plunge,
      spindleRpm: rpm,
      entryStrategy: "ramp",
      exitStrategy: "retract",
      cutDirection: "conventional",
      compensation: "center",
      enabled: !part.reference,
      locked: false,
      sourceOrigin: "auto",
      outdated: isOutdated,
      points: [[groove.x1, groove.y1], [groove.x2, groove.y2]],
      grooveWidth: groove.width
    }));
  });
  (part.cutouts ?? []).forEach((cutout, index) => {
    const { tool } = selectToolForOperation(profile, "cutout", cutout.diameter ?? Math.min(cutout.width ?? 20, cutout.height ?? 20), "top");
    const toolNumber = tool?.toolNumber ?? profile.activeCutToolNumber;
    const stepDown = tool?.maxStepDown && tool.maxStepDown > 0 ? tool.maxStepDown : Math.max(3, profile.maxStepDown || 5);
    const feed = tool?.feedRate && tool.feedRate > 0 ? tool.feedRate : Math.max(600, profile.feedRate || 3e3);
    const plunge = tool?.plungeRate && tool.plungeRate > 0 ? tool.plungeRate : Math.max(300, profile.plungeRate || 1200);
    const rpm = tool?.spindleSpeed && tool.spindleSpeed > 0 ? tool.spindleSpeed : Math.max(1e3, profile.spindleSpeed || 15e3);
    const opId = `${partKey}::cutout-${cutout.id || index}`;
    ops.push(applyOverride({
      id: opId,
      featureId: `cutout-${cutout.id || index}`,
      partKey,
      partName: part.name,
      cabId: part.cabId,
      cabName: part.cabName,
      partGeometrySignature: sig,
      label: cutout.label?.trim() || `Cutout (${cutout.shape}) #${index + 1}`,
      type: "cutout",
      face: "top",
      toolNumber,
      diameter: cutout.shape === "circle" ? cutout.diameter ?? 20 : cutout.diameter ?? tool?.diameter ?? 4,
      depth: part.thickness,
      stepDown,
      stepOverPercent: tool?.stepOverPercent ?? 40,
      feedRate: feed,
      plungeRate: plunge,
      spindleRpm: rpm,
      entryStrategy: cutout.shape === "circle" ? "helix" : "ramp",
      exitStrategy: "retract",
      cutDirection: "conventional",
      compensation: "computer-left",
      enabled: !part.reference,
      locked: false,
      sourceOrigin: "auto",
      outdated: isOutdated,
      ...cutout.shape === "circle" ? { center: [cutout.x, cutout.y] } : {
        rect: { x: cutout.x, y: cutout.y, width: cutout.width ?? 40, height: cutout.height ?? 30 },
        points: [
          [cutout.x, cutout.y],
          [cutout.x + (cutout.width ?? 40), cutout.y],
          [cutout.x + (cutout.width ?? 40), cutout.y + (cutout.height ?? 30)],
          [cutout.x, cutout.y + (cutout.height ?? 30)]
        ],
        closed: true
      }
    }));
  });
  const outline = part.shape === "poly" && part.outline.length > 2 ? part.outline : [[0, 0], [part.w, 0], [part.w, part.h], [0, part.h]];
  const { tool: cutTool } = selectToolForOperation(profile, "profile", part.w, "top");
  const cutToolNumber = cutTool?.toolNumber ?? profile.activeCutToolNumber;
  const cutStepDown = cutTool?.maxStepDown && cutTool.maxStepDown > 0 ? cutTool.maxStepDown : Math.max(3, profile.maxStepDown || 6);
  const cutFeed = cutTool?.feedRate && cutTool.feedRate > 0 ? cutTool.feedRate : Math.max(600, profile.feedRate || 4500);
  const cutPlunge = cutTool?.plungeRate && cutTool.plungeRate > 0 ? cutTool.plungeRate : Math.max(300, profile.plungeRate || 1800);
  const cutRpm = cutTool?.spindleSpeed && cutTool.spindleSpeed > 0 ? cutTool.spindleSpeed : Math.max(1e3, profile.spindleSpeed || 15e3);
  ops.push(applyOverride({
    id: `${partKey}::profile`,
    featureId: "profile",
    partKey,
    partName: part.name,
    cabId: part.cabId,
    cabName: part.cabName,
    partGeometrySignature: sig,
    label: `Outer Contour (${Math.round(part.w)}\xD7${Math.round(part.h)}mm)`,
    type: "profile",
    face: "top",
    toolNumber: cutToolNumber,
    diameter: cutTool?.diameter || profile.toolDiameter || 4,
    depth: part.thickness,
    stepDown: cutStepDown,
    stepOverPercent: cutTool?.stepOverPercent ?? 40,
    feedRate: cutFeed,
    plungeRate: cutPlunge,
    spindleRpm: cutRpm,
    entryStrategy: "ramp",
    exitStrategy: "lead-out",
    cutDirection: "conventional",
    compensation: "computer-left",
    enabled: !part.reference,
    locked: false,
    sourceOrigin: "auto",
    outdated: isOutdated,
    points: outline,
    closed: true
  }));
  const custom = cncState?.customOperations?.[partKey] ?? [];
  for (const cOp of custom) {
    ops.push(applyOverride({
      ...cOp,
      partKey,
      partName: part.name,
      cabId: part.cabId,
      cabName: part.cabName,
      partGeometrySignature: sig,
      outdated: Boolean(cOp.partGeometrySignature && cOp.partGeometrySignature !== sig)
    }));
  }
  return ops;
}
var FONT_GLYPHS = {
  A: [[[0, 0], [0.5, 1], [1, 0]], [[0.2, 0.38], [0.8, 0.38]]],
  B: [[[0, 0], [0, 1], [0.7, 1], [0.9, 0.8], [0.7, 0.52], [0, 0.52]], [[0.7, 0.52], [0.95, 0.28], [0.7, 0], [0, 0]]],
  C: [[[1, 0.85], [0.7, 1], [0.25, 1], [0, 0.7], [0, 0.3], [0.25, 0], [0.7, 0], [1, 0.15]]],
  D: [[[0, 0], [0, 1], [0.65, 1], [1, 0.7], [1, 0.3], [0.65, 0], [0, 0]]],
  E: [[[1, 1], [0, 1], [0, 0], [1, 0]], [[0, 0.5], [0.75, 0.5]]],
  F: [[[1, 1], [0, 1], [0, 0]], [[0, 0.5], [0.75, 0.5]]],
  G: [[[1, 0.85], [0.7, 1], [0.25, 1], [0, 0.7], [0, 0.3], [0.25, 0], [0.85, 0], [0.85, 0.45], [0.5, 0.45]]],
  H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]],
  I: [[[0.2, 1], [0.8, 1]], [[0.5, 1], [0.5, 0]], [[0.2, 0], [0.8, 0]]],
  L: [[[0, 1], [0, 0], [0.9, 0]]],
  M: [[[0, 0], [0, 1], [0.5, 0.4], [1, 1], [1, 0]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]],
  O: [[[0.25, 0], [0.75, 0], [1, 0.3], [1, 0.7], [0.75, 1], [0.25, 1], [0, 0.7], [0, 0.3], [0.25, 0]]],
  P: [[[0, 0], [0, 1], [0.75, 1], [1, 0.8], [0.75, 0.5], [0, 0.5]]],
  R: [[[0, 0], [0, 1], [0.75, 1], [1, 0.8], [0.75, 0.5], [0, 0.5]], [[0.5, 0.5], [1, 0]]],
  S: [[[0.95, 0.85], [0.6, 1], [0.2, 1], [0, 0.78], [0.2, 0.55], [0.8, 0.45], [1, 0.22], [0.75, 0], [0.2, 0], [0, 0.15]]],
  T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]],
  "0": [[[0.2, 0], [0.8, 0], [1, 0.25], [1, 0.75], [0.8, 1], [0.2, 1], [0, 0.75], [0, 0.25], [0.2, 0]]],
  "1": [[[0.25, 0.8], [0.5, 1], [0.5, 0]], [[0.2, 0], [0.8, 0]]],
  "2": [[[0, 0.8], [0.3, 1], [0.75, 1], [1, 0.75], [0, 0], [1, 0]]],
  "3": [[[0, 0.85], [0.3, 1], [0.75, 1], [1, 0.78], [0.7, 0.52], [0.3, 0.52]], [[0.7, 0.52], [1, 0.25], [0.75, 0], [0.25, 0], [0, 0.15]]],
  "4": [[[0.75, 0], [0.75, 1], [0, 0.35], [1, 0.35]]],
  "5": [[[1, 1], [0.1, 1], [0, 0.55], [0.75, 0.55], [1, 0.3], [0.75, 0], [0.1, 0]]],
  "-": [[[0.2, 0.5], [0.8, 0.5]]]
};
function generateEngravingPolylines(text, originX, originY, heightMm = 14) {
  const strokes = [];
  const charW = heightMm * 0.65;
  const advance = heightMm * 0.92;
  const clean = text.toUpperCase().slice(0, 24);
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === " ") continue;
    const glyph = FONT_GLYPHS[ch] ?? FONT_GLYPHS["-"];
    const gx = originX + i * advance;
    for (const seg of glyph) {
      strokes.push(seg.map(([nx, ny]) => [gx + nx * charW, originY + ny * heightMm]));
    }
  }
  return strokes;
}
function generateOperationToolpaths(op, part, profile) {
  if (!op.enabled) return [];
  const tool = profile.tools.find((t) => t.toolNumber === op.toolNumber);
  const toolDia = Math.max(0.5, tool?.diameter || op.diameter || 4);
  const stepOverMm = Math.max(0.4, toolDia * ((op.stepOverPercent || 40) / 100));
  if (op.type === "drill-through" || op.type === "drill-blind" || op.type === "drill-hinge" || op.type === "drill-shelf") {
    const c = op.center ?? [part.w / 2, part.h / 2];
    const targetDia = Math.max(0.5, op.diameter);
    if (op.drillSpindleId || tool?.kind === "drill" && Math.abs(toolDia - targetDia) <= 0.6 || targetDia <= toolDia + 0.2) {
      return [{
        id: op.id,
        kind: "hole",
        center: c,
        radius: 0,
        closed: false,
        toolNumber: op.toolNumber,
        toolDiameter: op.drillSpindleId ? targetDia : toolDia,
        depth: op.depth
      }];
    }
    const outerRadius = Math.max(0.1, (targetDia - toolDia) / 2);
    const out = [];
    for (let r = outerRadius; r > 0.05; r -= stepOverMm) {
      out.push({
        id: `${op.id}-ring-${out.length + 1}`,
        kind: "hole",
        center: c,
        radius: Number(r.toFixed(3)),
        closed: true,
        toolNumber: op.toolNumber,
        toolDiameter: toolDia,
        depth: op.depth
      });
    }
    out.push({
      id: `${op.id}-center`,
      kind: "hole",
      center: c,
      radius: 0,
      closed: false,
      toolNumber: op.toolNumber,
      toolDiameter: toolDia,
      depth: op.depth
    });
    return out;
  }
  if (op.type === "drill-edge") {
    const pos = op.edgePositionMm ?? part.h / 2;
    const edgePt = op.face === "edge-left" ? [0, pos] : op.face === "edge-right" ? [part.w, pos] : op.face === "edge-back" ? [pos, part.h] : [pos, 0];
    return [{
      id: op.id,
      kind: "hole",
      center: op.center ?? edgePt,
      radius: 0,
      closed: false,
      toolNumber: op.toolNumber,
      toolDiameter: op.diameter,
      depth: op.depth
    }];
  }
  if (op.type === "pocket" && op.rect) {
    const { x, y, width, height } = op.rect;
    const inset = op.compensation === "center" ? 0 : toolDia / 2;
    const x1 = x + inset;
    const y1 = y + inset;
    const x2 = x + width - inset;
    const y2 = y + height - inset;
    if (x2 <= x1 || y2 <= y1) return [];
    const lanes = [];
    let passY = y1;
    let dir = 1;
    while (passY <= y2 + 1e-4) {
      const clampedY = Math.min(passY, y2);
      lanes.push({
        id: `${op.id}-lane-${lanes.length + 1}`,
        kind: "groove",
        points: dir > 0 ? [[x1, clampedY], [x2, clampedY]] : [[x2, clampedY], [x1, clampedY]],
        closed: false,
        toolNumber: op.toolNumber,
        toolDiameter: toolDia,
        depth: op.depth
      });
      if (clampedY >= y2 - 1e-4) break;
      passY += stepOverMm;
      dir *= -1;
    }
    lanes.push({
      id: `${op.id}-finish`,
      kind: "cutout",
      points: [[x1, y1], [x2, y1], [x2, y2], [x1, y2]],
      closed: true,
      toolNumber: op.toolNumber,
      toolDiameter: toolDia,
      depth: op.depth
    });
    return lanes;
  }
  if ((op.type === "groove" || op.type === "rabbet") && op.points && op.points.length >= 2) {
    const [p1, p2] = op.points;
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const len = Math.hypot(dx, dy);
    if (len <= 0.1) return [];
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const w = Math.max(toolDia, op.grooveWidth ?? op.diameter ?? toolDia);
    const radius = toolDia / 2;
    const trimStart = len > toolDia ? radius : 0;
    const sx = p1[0] + ux * trimStart;
    const sy = p1[1] + uy * trimStart;
    const ex = p2[0] - ux * trimStart;
    const ey = p2[1] - uy * trimStart;
    const halfExtra = Math.max(0, (w - toolDia) / 2);
    const laneCount = halfExtra <= 0.05 ? 1 : Math.max(2, Math.ceil(halfExtra * 2 / stepOverMm) + 1);
    return Array.from({ length: laneCount }, (_, idx) => {
      const off = laneCount === 1 ? 0 : -halfExtra + idx / (laneCount - 1) * (halfExtra * 2);
      return {
        id: `${op.id}-pass-${idx + 1}`,
        kind: "groove",
        points: [[sx + nx * off, sy + ny * off], [ex + nx * off, ey + ny * off]],
        closed: false,
        toolNumber: op.toolNumber,
        toolDiameter: toolDia,
        depth: op.depth
      };
    });
  }
  if (op.type === "cutout") {
    if (op.center && !op.rect) {
      const r = Math.max(0.5, (op.diameter ?? 20) / 2 - (op.compensation === "center" ? 0 : toolDia / 2));
      return [{
        id: op.id,
        kind: "cutout",
        center: op.center,
        radius: r,
        closed: true,
        toolNumber: op.toolNumber,
        toolDiameter: toolDia,
        depth: op.depth
      }];
    }
    const pts = op.points ?? (op.rect ? [
      [op.rect.x, op.rect.y],
      [op.rect.x + op.rect.width, op.rect.y],
      [op.rect.x + op.rect.width, op.rect.y + op.rect.height],
      [op.rect.x, op.rect.y + op.rect.height]
    ] : []);
    if (pts.length < 3) return [];
    const compOffset = op.compensation === "center" ? 0 : -(toolDia / 2);
    const finalPts = compOffset === 0 ? pts : offsetPolygon(pts, compOffset) ?? pts;
    return [{
      id: op.id,
      kind: "cutout",
      points: finalPts.length >= 3 ? finalPts : pts,
      closed: true,
      toolNumber: op.toolNumber,
      toolDiameter: toolDia,
      depth: op.depth
    }];
  }
  if (op.type === "engrave") {
    const start = op.center ?? [Math.min(part.w * 0.2, 40), Math.min(part.h * 0.5, 40)];
    const strokes = generateEngravingPolylines(op.engraveText || part.name, start[0], start[1], 14);
    return strokes.map((stroke, idx) => ({
      id: `${op.id}-stroke-${idx + 1}`,
      kind: "groove",
      points: stroke,
      closed: false,
      toolNumber: op.toolNumber,
      toolDiameter: Math.min(toolDia, 2),
      depth: Math.max(0.3, Math.min(2, op.depth))
    }));
  }
  if (op.type === "profile") {
    const pts = op.points && op.points.length >= 3 ? op.points : [[0, 0], [part.w, 0], [part.w, part.h], [0, part.h]];
    const outward = op.compensation === "center" || op.compensation === "controller-g41" || op.compensation === "controller-g42" ? 0 : op.compensation === "computer-right" ? -(toolDia / 2) : toolDia / 2;
    const compensated = outward === 0 ? pts : offsetPolygon(pts, outward) ?? pts;
    const directed = op.cutDirection === "climb" ? [...compensated].reverse() : compensated;
    return [{
      id: op.id,
      kind: "profile",
      points: directed,
      closed: true,
      toolNumber: op.toolNumber,
      toolDiameter: toolDia,
      depth: op.depth
    }];
  }
  return [];
}
function generatePointToPointProgram(part, operations, profile, setup, options = {}) {
  const activeOps = operations.filter((o) => o.enabled);
  const paths = [];
  const pathToOp = /* @__PURE__ */ new Map();
  for (const op of activeOps) {
    const generated = generateOperationToolpaths(op, part, profile);
    for (const p of generated) {
      paths.push(p);
      pathToOp.set(p.id, op);
    }
  }
  if (!paths.length) {
    return {
      program: "",
      moves: [],
      paths: [],
      estimatedSeconds: 0,
      issues: ["No enabled machining operations on this panel."],
      extension: profile.controller === "syntec-atc" || profile.controller === "artcam-atc" ? ".TXT" : ".nc"
    };
  }
  const workOffset = options.workOffset ?? profile.defaultWorkOffset ?? "G54";
  const isSyntec = profile.controller === "syntec-atc" || profile.controller === "artcam-atc";
  const safeZ = Math.max(setup.safeZ, isSyntec ? part.thickness + 10 : 5);
  const homeX = options.machineHomeX ?? profile.homeX ?? 0;
  const homeY = options.machineHomeY ?? profile.homeY ?? (isSyntec ? 3060 : 0);
  const parkZ = Math.max(part.thickness + 10, options.machineParkZ ?? profile.parkZ ?? safeZ);
  const rapidRate = profile.rapidRate > 0 ? profile.rapidRate : 1e4;
  const drillUnit = profile.extensionDrillUnit;
  const lines = [];
  const moves = [];
  let cur = [0, 0, safeZ];
  let totalSeconds = 0;
  const emit = (text) => {
    lines.push(text);
    return lines.length;
  };
  const pushMove = (lineNumber, kind, opKind, opId, toolNumber, toolDiameter, passNumber, totalPasses, to, feedRate) => {
    const dist = Math.hypot(to[0] - cur[0], to[1] - cur[1], to[2] - cur[2]);
    if (dist > 1e-6) {
      const effFeed = kind === "rapid" || kind === "retract" ? rapidRate : Math.max(100, feedRate);
      totalSeconds += dist / effFeed * 60;
      moves.push({
        lineNumber,
        kind,
        operationKind: opKind,
        operationId: opId,
        toolNumber,
        toolDiameter,
        passNumber,
        totalPasses,
        from: [...cur],
        to: [...to],
        feedRate: effFeed,
        distanceMm: dist
      });
    }
    cur = [...to];
  };
  const toMach = (pt) => {
    const mx = setup.origin.includes("right") ? part.w - pt[0] : pt[0];
    const my = setup.origin.includes("top") ? part.h - pt[1] : pt[1];
    return [mx, my];
  };
  const xyFmt = (val) => isSyntec ? val.toFixed(4) : val.toFixed(3);
  const zOut = (topRelZ) => isSyntec ? (part.thickness + topRelZ).toFixed(4) : topRelZ.toFixed(3);
  const cleanComment = (s) => s.replace(/[()]/g, "").trim();
  if (isSyntec) {
    emit(`(${cleanComment(`${part.cabName} - ${part.name}`)})`);
    emit(`(STOCK) (X=${part.w.toFixed(3)}, Y=${part.h.toFixed(3)}, Z=${part.thickness.toFixed(3)})`);
    if (drillUnit?.enabled) {
      emit(`(EXTENSION DRILL UNIT ACTIVE: ${cleanComment(drillUnit.unitName)})`);
    }
    emit(`G90 G80 ${workOffset}`);
  } else {
    emit(`(POINT-TO-POINT CNC PROGRAM \xB7 ${part.cabName} - ${part.name})`);
    emit(`(MACHINE: ${profile.name} \xB7 CONTROLLER: ${profile.controllerModel ?? profile.controller})`);
    emit(`(PANEL) (X=${part.w.toFixed(2)}, Y=${part.h.toFixed(2)}, Z=${part.thickness.toFixed(2)})`);
    if (drillUnit?.enabled) {
      emit(`(EXTENSION DRILL UNIT ACTIVE: ${drillUnit.unitName})`);
    }
    emit(`G21`);
    emit(`G90 G80 ${workOffset}`);
    emit(`G0 Z${zOut(safeZ)}`);
  }
  const orderedPaths = [...paths].sort((a, b) => {
    const opA = pathToOp.get(a.id);
    const opB = pathToOp.get(b.id);
    const isOuterA = a.kind === "profile" ? 1 : 0;
    const isOuterB = b.kind === "profile" ? 1 : 0;
    if (isOuterA !== isOuterB) return isOuterA - isOuterB;
    const toolA = opA?.toolNumber ?? a.toolNumber;
    const toolB = opB?.toolNumber ?? b.toolNumber;
    if (toolA !== toolB) return toolA - toolB;
    const rank = { hole: 0, groove: 1, cutout: 2, profile: 3 };
    return rank[a.kind] - rank[b.kind];
  });
  let activeSelectorKey = "";
  let toolChanges = 0;
  for (const path2 of orderedPaths) {
    const op = pathToOp.get(path2.id);
    if (!op) continue;
    const spindle = op.drillSpindleId && drillUnit?.enabled ? [...drillUnit.verticalSpindles, ...drillUnit.horizontalSpindles].find((s) => s.id === op.drillSpindleId) : void 0;
    const selectorKey = spindle ? spindle.spindleCode : `T${op.toolNumber}`;
    const slotTool = profile.tools.find((t) => t.toolNumber === op.toolNumber);
    const toolDesc = cleanComment(slotTool?.name || `Tool T${op.toolNumber}`);
    if (selectorKey !== activeSelectorKey) {
      const isFirstSelector = activeSelectorKey === "";
      if (!isFirstSelector) {
        if (isSyntec) {
          emit(`G0 Z${parkZ.toFixed(4)}`);
          emit(`M5`);
          emit(`G49`);
        } else {
          emit(`M5`);
        }
        toolChanges += 1;
        totalSeconds += 4.5;
      }
      activeSelectorKey = selectorKey;
      if (spindle) {
        emit(`(EXTENSION DRILL SPINDLE ${spindle.spindleCode}: ${spindle.label})`);
        emit(`${spindle.spindleCode}`);
        emit(`M3 S${Math.round(drillUnit?.rpm ?? op.spindleRpm)}`);
      } else if (isSyntec) {
        emit(`${selectorKey}`);
        if (isFirstSelector) {
          emit(`(TOOL NUMBER:${op.toolNumber}) (${toolDesc})`);
          emit(`G43 H${op.toolNumber}`);
          emit(`G0 X${xyFmt(homeX)} Y${xyFmt(homeY)} M3 S${Math.round(op.spindleRpm)}`);
        } else {
          emit(`G43 H${op.toolNumber}`);
          emit(`G0 X${xyFmt(homeX)} Y${xyFmt(homeY)}`);
          emit(`(TOOL NUMBER:${op.toolNumber}) (${toolDesc})`);
          emit(`M3 S${Math.round(op.spindleRpm)}`);
        }
      } else {
        emit(`${selectorKey}`);
        emit(`G43 H${op.toolNumber}`);
        emit(`M3 S${Math.round(op.spindleRpm)}`);
      }
    }
    const depth = Math.max(0.2, op.depth);
    const stepDown = Math.max(0.5, op.stepDown);
    const passes = Math.max(1, Math.ceil(depth / stepDown));
    if (op.type === "drill-edge" && path2.center) {
      const halfZ = -part.thickness / 2;
      const retractLine = emit(`G0 Z${zOut(safeZ)}`);
      pushMove(retractLine, "retract", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [cur[0], cur[1], safeZ], rapidRate);
      const approachOffset = op.face === "edge-left" ? -15 : op.face === "edge-right" ? 15 : 0;
      const approachYOffset = op.face === "edge-front" ? -15 : op.face === "edge-back" ? 15 : 0;
      const appPt = [path2.center[0] + approachOffset, path2.center[1] + approachYOffset];
      const [ax, ay] = toMach(appPt);
      const lApp = emit(`(EDGE BORE ${op.face.toUpperCase()} D${op.diameter} x ${depth.toFixed(1)}mm)`);
      emit(`G0 X${xyFmt(ax)} Y${xyFmt(ay)} Z${zOut(halfZ)}`);
      pushMove(lApp + 1, "rapid", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [appPt[0], appPt[1], halfZ], rapidRate);
      const boreTargetX = op.face === "edge-left" ? path2.center[0] + depth : op.face === "edge-right" ? path2.center[0] - depth : path2.center[0];
      const boreTargetY = op.face === "edge-front" ? path2.center[1] + depth : op.face === "edge-back" ? path2.center[1] - depth : path2.center[1];
      const [bx, by] = toMach([boreTargetX, boreTargetY]);
      const lCut = emit(`G1 X${xyFmt(bx)} Y${xyFmt(by)} F${Math.round(op.plungeRate)}`);
      pushMove(lCut, "plunge", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [boreTargetX, boreTargetY, halfZ], op.plungeRate);
      const lOut = emit(`G0 X${xyFmt(ax)} Y${xyFmt(ay)}`);
      pushMove(lOut, "retract", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [appPt[0], appPt[1], halfZ], rapidRate);
      const lUp = emit(`G0 Z${zOut(safeZ)}`);
      pushMove(lUp, "retract", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [appPt[0], appPt[1], safeZ], rapidRate);
      continue;
    }
    if (path2.center && path2.radius === 0) {
      const [mx, my] = toMach(path2.center);
      const lClr = emit(`G0 Z${zOut(safeZ)}`);
      pushMove(lClr, "retract", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [cur[0], cur[1], safeZ], rapidRate);
      const lRap = emit(`G0 X${xyFmt(mx)} Y${xyFmt(my)}`);
      pushMove(lRap, "rapid", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [path2.center[0], path2.center[1], safeZ], rapidRate);
      if (options.useCannedDrill !== false && !isSyntec) {
        const peck = depth > stepDown;
        const cmd = peck ? `G83 X${xyFmt(mx)} Y${xyFmt(my)} Z${zOut(-depth)} R${zOut(2)} Q${stepDown.toFixed(2)} F${Math.round(op.plungeRate)}` : `G81 X${xyFmt(mx)} Y${xyFmt(my)} Z${zOut(-depth)} R${zOut(2)} F${Math.round(op.plungeRate)}`;
        const lDrill = emit(cmd);
        pushMove(lDrill, "plunge", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [path2.center[0], path2.center[1], -depth], op.plungeRate);
        emit(`G80`);
      } else {
        const lPlunge = emit(`G1 Z${zOut(-depth)} F${Math.round(op.plungeRate)}`);
        pushMove(lPlunge, "plunge", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [path2.center[0], path2.center[1], -depth], op.plungeRate);
      }
      const lRet = emit(`G0 Z${zOut(safeZ)}`);
      pushMove(lRet, "retract", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [path2.center[0], path2.center[1], safeZ], rapidRate);
      continue;
    }
    const pts = path2.center && path2.radius != null && path2.radius > 0 ? Array.from({ length: 33 }, (_, i) => {
      const a = i / 32 * Math.PI * 2;
      return [path2.center[0] + Math.cos(a) * path2.radius, path2.center[1] + Math.sin(a) * path2.radius];
    }) : path2.closed && (path2.points?.length ?? 0) > 2 ? [...path2.points, path2.points[0]] : path2.points ?? [];
    if (!pts.length) continue;
    if (op.compensation === "controller-g41") emit(`G41 D${op.toolNumber}`);
    else if (op.compensation === "controller-g42") emit(`G42 D${op.toolNumber}`);
    for (let pIdx = 0; pIdx < passes; pIdx++) {
      const passNumber = pIdx + 1;
      const passDepth = Math.min(depth, passNumber / passes * depth);
      const [sx, sy] = toMach(pts[0]);
      const lClr = emit(`G0 Z${zOut(safeZ)}`);
      pushMove(lClr, "retract", path2.kind, op.id, op.toolNumber, path2.toolDiameter, passNumber, passes, [cur[0], cur[1], safeZ], rapidRate);
      const lRap = emit(`G0 X${xyFmt(sx)} Y${xyFmt(sy)}`);
      pushMove(lRap, "rapid", path2.kind, op.id, op.toolNumber, path2.toolDiameter, passNumber, passes, [pts[0][0], pts[0][1], safeZ], rapidRate);
      if (op.entryStrategy === "ramp" && pts.length >= 2) {
        const [rx, ry] = toMach(pts[1]);
        const lDown = emit(`G1 X${xyFmt(rx)} Y${xyFmt(ry)} Z${zOut(-passDepth)} F${Math.round(op.feedRate)}`);
        pushMove(lDown, "ramp", path2.kind, op.id, op.toolNumber, path2.toolDiameter, passNumber, passes, [pts[1][0], pts[1][1], -passDepth], op.feedRate);
        const lBack = emit(`G1 X${xyFmt(sx)} Y${xyFmt(sy)} F${Math.round(op.feedRate)}`);
        pushMove(lBack, "cut", path2.kind, op.id, op.toolNumber, path2.toolDiameter, passNumber, passes, [pts[0][0], pts[0][1], -passDepth], op.feedRate);
      } else {
        const lPlunge = emit(`G1 Z${zOut(-passDepth)} F${Math.round(op.plungeRate)}`);
        pushMove(lPlunge, "plunge", path2.kind, op.id, op.toolNumber, path2.toolDiameter, passNumber, passes, [pts[0][0], pts[0][1], -passDepth], op.plungeRate);
      }
      for (let i = 1; i < pts.length; i++) {
        const [mx, my] = toMach(pts[i]);
        const lCut = emit(
          isSyntec && i > 1 ? `X${xyFmt(mx)} Y${xyFmt(my)} Z${zOut(-passDepth)}` : `G1 X${xyFmt(mx)} Y${xyFmt(my)} Z${zOut(-passDepth)} F${Math.round(op.feedRate)}`
        );
        pushMove(lCut, "cut", path2.kind, op.id, op.toolNumber, path2.toolDiameter, passNumber, passes, [pts[i][0], pts[i][1], -passDepth], op.feedRate);
      }
    }
    if (op.compensation === "controller-g41" || op.compensation === "controller-g42") emit(`G40`);
    const lEndRet = emit(`G0 Z${zOut(safeZ)}`);
    pushMove(lEndRet, "retract", path2.kind, op.id, op.toolNumber, path2.toolDiameter, passes, passes, [cur[0], cur[1], safeZ], rapidRate);
  }
  if (isSyntec) {
    emit(`G0 Z${parkZ.toFixed(4)}`);
    emit(`G0 X${xyFmt(homeX)} Y${xyFmt(homeY)}`);
    emit(`M5`);
    emit(`M30`);
  } else {
    emit(`M5`);
    emit(`G0 X${xyFmt(homeX)} Y${xyFmt(homeY)}`);
    emit(`M30`);
  }
  return {
    program: lines.join("\n"),
    moves,
    paths,
    estimatedSeconds: Math.round(totalSeconds + toolChanges * 2),
    issues: [],
    extension: isSyntec ? ".TXT" : ".nc"
  };
}

// src/lib/cncValidation.ts
function runCncValidation(input) {
  const issues = [];
  const {
    mode,
    profile,
    controller,
    parts,
    selectedPartKeys,
    operationsByPart,
    activeSheet,
    unplacedCount,
    safeZ,
    machineHomeX,
    machineHomeY,
    machineParkZ,
    spindleRpmOverride,
    sheetGcodeIssues = [],
    hasGeneratedToolpaths,
    hasSimulated
  } = input;
  const activeParts = parts.filter((p) => !p.reference && (selectedPartKeys.size === 0 || selectedPartKeys.has(partCanonicalKey(p))));
  if (!activeParts.length) {
    issues.push({
      id: "no-parts-selected",
      code: "PARTS_EMPTY",
      severity: "error",
      title: "No machinable parts selected",
      message: "Select at least one cabinet part in Step 1 before generating toolpaths or exporting CNC code.",
      stepTarget: 1
    });
  }
  if (!profile) {
    issues.push({
      id: "no-machine-profile",
      code: "MACHINE_MISSING",
      severity: "error",
      title: "No CNC machine configured",
      message: "Select or configure a CNC machine profile in Step 2.",
      stepTarget: 2
    });
  } else {
    const workX = profile.workAreaX ?? 2440;
    const workY = profile.workAreaY ?? 1220;
    const workZ = profile.workAreaZ ?? 160;
    const maxRpm = profile.maxSpindleRpm ?? 24e3;
    if (profile.rapidRate <= 0) {
      issues.push({
        id: "machine-rapid-unset",
        code: "MACHINE_RAPID_UNSET",
        severity: "error",
        title: "Machine rapid rate is unset",
        message: `${profile.name} rapid feed rate is 0 mm/min. Open Machine Settings to set a valid rapid rate before exporting.`,
        stepTarget: 2
      });
    }
    const effRpm = spindleRpmOverride ?? profile.spindleSpeed;
    if (!Number.isFinite(effRpm) || effRpm <= 0) {
      issues.push({
        id: "spindle-rpm-invalid",
        code: "SPINDLE_RPM_ZERO",
        severity: "error",
        title: "Spindle RPM must be greater than zero",
        message: "Configure a valid spindle speed in RPM before exporting.",
        stepTarget: 2
      });
    } else if (effRpm > maxRpm) {
      issues.push({
        id: "spindle-rpm-exceeds-max",
        code: "SPINDLE_RPM_LIMIT",
        severity: "error",
        title: "Spindle RPM exceeds machine limit",
        message: `Commanded ${effRpm} RPM exceeds ${profile.name} maximum spindle limit of ${maxRpm} RPM.`,
        stepTarget: 2
      });
    }
    if (controller === "syntec-atc" || controller === "artcam-atc") {
      const homeX = machineHomeX ?? profile.homeX ?? 0;
      const homeY = machineHomeY ?? profile.homeY ?? 3060;
      const parkZ = machineParkZ ?? profile.parkZ ?? 100;
      if (!Number.isFinite(homeX) || !Number.isFinite(homeY)) {
        issues.push({
          id: "syntec-home-invalid",
          code: "SYNTEC_HOME_INVALID",
          severity: "error",
          title: "Invalid Syntec park X/Y coordinates",
          message: "Configure finite Machine Home X and Y coordinates in Machine Setup.",
          stepTarget: 2
        });
      }
      const stockThk = activeSheet?.thickness ?? activeParts[0]?.thickness ?? 18;
      if (!Number.isFinite(parkZ) || parkZ <= stockThk) {
        issues.push({
          id: "syntec-park-z-low",
          code: "SYNTEC_PARK_Z_LOW",
          severity: "error",
          title: "Park Z does not clear stock",
          message: `Bottom-referenced Syntec Park Z (${parkZ}mm) must be higher than material thickness (${stockThk}mm).`,
          stepTarget: 2
        });
      }
    }
    if (mode === "nesting" && activeSheet) {
      if (activeSheet.sheetW > workX + 0.5 || activeSheet.sheetH > workY + 0.5) {
        issues.push({
          id: "sheet-exceeds-bed",
          code: "WORK_AREA_EXCEEDED",
          severity: "error",
          title: "Sheet exceeds machine working envelope",
          message: `Sheet ${activeSheet.sheetW}\xD7${activeSheet.sheetH}mm exceeds ${profile.name} working area (${workX}\xD7${workY}mm).`,
          stepTarget: 2
        });
      }
      if (safeZ <= activeSheet.thickness && (controller === "syntec-atc" || controller === "artcam-atc")) {
        issues.push({
          id: "safe-z-too-low-sheet",
          code: "SAFE_Z_COLLISION",
          severity: "error",
          title: "Safe Z clearance is below top of stock",
          message: `Bottom-referenced controller (${controller}) requires Safe Z (${safeZ}mm) > sheet thickness (${activeSheet.thickness}mm).`,
          stepTarget: 3
        });
      }
      if (safeZ > workZ) {
        issues.push({
          id: "safe-z-exceeds-z-travel",
          code: "Z_TRAVEL_EXCEEDED",
          severity: "error",
          title: "Safe Z exceeds machine Z travel",
          message: `Safe Z (${safeZ}mm) exceeds ${profile.name} maximum Z travel (${workZ}mm).`,
          stepTarget: 2
        });
      }
    }
    if (unplacedCount > 0 && mode === "nesting") {
      issues.push({
        id: "unplaced-nested-parts",
        code: "NESTING_UNPLACED",
        severity: "error",
        title: `${unplacedCount} board${unplacedCount === 1 ? "" : "s"} could not fit on sheets`,
        message: "Increase max sheets, unlock constrained parts, or adjust sheet size so every selected part is nested.",
        stepTarget: 1
      });
    }
    const enabledToolNumbers = /* @__PURE__ */ new Set();
    for (const part of activeParts) {
      const pKey = partCanonicalKey(part);
      const ops = operationsByPart.get(pKey) ?? [];
      if (part.w > workX + 0.5 || part.h > workY + 0.5) {
        const fitsRotated = !part.grain && part.h <= workX + 0.5 && part.w <= workY + 0.5;
        if (!fitsRotated) {
          issues.push({
            id: `part-oversize-${pKey}`,
            code: "PART_EXCEEDS_BED",
            severity: "error",
            title: `${part.name} exceeds machine bed`,
            message: `${part.name} (${part.w}\xD7${part.h}mm) does not fit inside ${workX}\xD7${workY}mm working area.`,
            affectedPartKey: pKey,
            affectedPartName: part.name,
            stepTarget: 2
          });
        }
      }
      if (ops.some((o) => o.outdated)) {
        issues.push({
          id: `part-outdated-${pKey}`,
          code: "GEOMETRY_OUTDATED",
          severity: "warning",
          title: `${part.name} dimensions changed since last setup`,
          message: `Cabinet or panel geometry changed after manual CNC overrides on ${part.name}. Review and regenerate toolpaths in Step 4.`,
          affectedPartKey: pKey,
          affectedPartName: part.name,
          stepTarget: 4
        });
      }
      if (mode === "point-to-point") {
        if (safeZ > workZ) {
          issues.push({
            id: `safe-z-ptp-${pKey}`,
            code: "Z_TRAVEL_EXCEEDED",
            severity: "error",
            title: "Safe Z exceeds machine Z travel",
            message: `Safe Z (${safeZ}mm) exceeds ${profile.name} maximum Z travel (${workZ}mm).`,
            affectedPartKey: pKey,
            affectedPartName: part.name,
            stepTarget: 2
          });
        }
      }
      for (const op of ops) {
        if (!op.enabled) continue;
        enabledToolNumbers.add(op.toolNumber);
        const tool = profile.tools.find((t) => t.toolNumber === op.toolNumber);
        if (op.type === "drill-edge") {
          const drillUnit = profile.extensionDrillUnit;
          if (!drillUnit?.enabled || !drillUnit.horizontalSpindles.some((s) => s.enabled)) {
            issues.push({
              id: `edge-drill-unsupported-${op.id}`,
              code: "EDGE_DRILL_UNSUPPORTED",
              severity: "error",
              title: `Horizontal edge boring unsupported on ${profile.name}`,
              message: `${part.name} \u2192 ${op.label} requires an enabled Extension Drill Set Unit with horizontal spindles. Switch to the 12-Tool ATC + Extension Drill Unit machine or disable edge boring.`,
              affectedPartKey: pKey,
              affectedPartName: part.name,
              affectedOperationId: op.id,
              stepTarget: 2
            });
          }
        }
        if (!op.drillSpindleId) {
          if (!tool || !tool.enabled) {
            issues.push({
              id: `tool-disabled-${op.id}`,
              code: "TOOL_NOT_ENABLED",
              severity: "error",
              title: `Tool T${op.toolNumber} is disabled or missing`,
              message: `${part.name} \u2192 ${op.label} assigns T${op.toolNumber}, which is not enabled in the active Tool Library.`,
              affectedPartKey: pKey,
              affectedPartName: part.name,
              affectedOperationId: op.id,
              stepTarget: 3
            });
          } else {
            if (!Number.isFinite(tool.diameter) || tool.diameter <= 0) {
              issues.push({
                id: `tool-dia-zero-${op.id}`,
                code: "TOOL_DIAMETER_INVALID",
                severity: "error",
                title: `Tool T${op.toolNumber} has invalid diameter`,
                message: `Configure a positive diameter for T${tool.toolNumber} (${tool.name}).`,
                affectedPartKey: pKey,
                affectedPartName: part.name,
                affectedOperationId: op.id,
                stepTarget: 3
              });
            }
            if (!Number.isFinite(op.stepDown) || op.stepDown <= 0) {
              issues.push({
                id: `stepdown-zero-${op.id}`,
                code: "STEPDOWN_INVALID",
                severity: "error",
                title: `Invalid step-down on ${op.label}`,
                message: `Set step-down > 0 mm for T${op.toolNumber} on ${part.name}.`,
                affectedPartKey: pKey,
                affectedPartName: part.name,
                affectedOperationId: op.id,
                stepTarget: 3
              });
            }
            if (tool.cuttingLength && op.depth > tool.cuttingLength + 0.5) {
              issues.push({
                id: `tool-reach-${op.id}`,
                code: "TOOL_CUTTING_LENGTH",
                severity: "error",
                title: `Cut depth exceeds tool flute length`,
                message: `${op.label} depth (${op.depth.toFixed(1)}mm) exceeds T${tool.toolNumber} cutting length (${tool.cuttingLength}mm).`,
                affectedPartKey: pKey,
                affectedPartName: part.name,
                affectedOperationId: op.id,
                stepTarget: 3
              });
            }
            if (op.type === "groove" && tool.diameter > (op.grooveWidth ?? op.diameter) + 0.1) {
              issues.push({
                id: `groove-tool-too-wide-${op.id}`,
                code: "TOOL_TOO_LARGE",
                severity: "error",
                title: `Cutter wider than groove width`,
                message: `T${tool.toolNumber} (\xD8${tool.diameter}mm) is wider than groove width (${op.grooveWidth ?? op.diameter}mm) on ${part.name}.`,
                affectedPartKey: pKey,
                affectedPartName: part.name,
                affectedOperationId: op.id,
                stepTarget: 3
              });
            }
            if (tool.compatibleMaterials?.length && !tool.compatibleMaterials.includes(part.material)) {
              issues.push({
                id: `tool-mat-mismatch-${op.id}`,
                code: "MATERIAL_INCOMPATIBLE",
                severity: "warning",
                title: `Tool material compatibility warning`,
                message: `T${tool.toolNumber} (${tool.name}) is not marked compatible with ${part.material.toUpperCase()} on ${part.name}.`,
                affectedPartKey: pKey,
                affectedPartName: part.name,
                affectedOperationId: op.id,
                stepTarget: 3
              });
            }
          }
        }
        if (op.type !== "drill-edge" && op.depth > part.thickness + 1.5) {
          issues.push({
            id: `depth-excessive-${op.id}`,
            code: "DEPTH_EXCEEDS_STOCK",
            severity: "error",
            title: `Excessive cutting depth on ${part.name}`,
            message: `${op.label} cutting depth (${op.depth.toFixed(1)}mm) exceeds panel thickness (${part.thickness}mm) by more than 1.5mm spoilboard tolerance.`,
            affectedPartKey: pKey,
            affectedPartName: part.name,
            affectedOperationId: op.id,
            stepTarget: 3
          });
        } else if (op.type !== "drill-edge" && op.type !== "profile" && op.type !== "cutout" && op.type !== "drill-through" && op.depth >= part.thickness) {
          issues.push({
            id: `blind-breakthrough-${op.id}`,
            code: "BLIND_OP_BREAKTHROUGH",
            severity: "warning",
            title: `Blind operation reaches full panel thickness`,
            message: `${op.label} depth (${op.depth.toFixed(1)}mm) will cut completely through ${part.thickness}mm ${part.name}.`,
            affectedPartKey: pKey,
            affectedPartName: part.name,
            affectedOperationId: op.id,
            stepTarget: 3
          });
        }
        if (op.type !== "drill-edge" && op.stepDown > op.diameter * 2.5 && op.diameter > 0) {
          issues.push({
            id: `aggressive-stepdown-${op.id}`,
            code: "AGGRESSIVE_STEPDOWN",
            severity: "warning",
            title: `Aggressive step-down ratio`,
            message: `${op.label} step-down (${op.stepDown}mm) exceeds 2.5\xD7 cutter diameter (\xD8${op.diameter}mm). Consider smaller passes.`,
            affectedPartKey: pKey,
            affectedPartName: part.name,
            affectedOperationId: op.id,
            stepTarget: 3
          });
        }
      }
    }
    if (controller === "syntec-atc" || controller === "artcam-atc") {
      if (enabledToolNumbers.size > 1) {
        const list = Array.from(enabledToolNumbers).sort((a, b) => a - b).map((n) => `T${n}`).join(" \u2192 ");
        issues.push({
          id: "syntec-multitool-unverified",
          code: "SYNTEC_MULTITOOL_UNVERIFIED",
          severity: "warning",
          title: `Multi-tool ATC sequence (${list}) is configured but unverified on K4 hardware`,
          message: "Real machine file K4.TXT exercised single-tool T4 only. The TOOLCHANGE block (G0 Z / M5 / G49 / T / G43 H / G0 home / M3) comes from PostP config; dry-run above spoilboard before running unattended.",
          stepTarget: 2
        });
      }
      if (profile.verificationMap) {
        const unverifiedKeys = Object.entries(profile.verificationMap).filter(([, level]) => level === "unverified").map(([key]) => key);
        if (unverifiedKeys.length > 0) {
          issues.push({
            id: "syntec-specs-unverified",
            code: "SYNTEC_SPECS_UNVERIFIED",
            severity: "info",
            title: `${unverifiedKeys.length} physical Syntec E60 spec${unverifiedKeys.length === 1 ? "" : "s"} unverified`,
            message: `Parameters marked unverified (${unverifiedKeys.join(", ")}) should be confirmed against your Syntec E60 controller & table in Machine Setup Wizard.`,
            stepTarget: 2
          });
        }
      }
    }
  }
  sheetGcodeIssues.forEach((msg, i) => {
    issues.push({
      id: `sheet-gcode-issue-${i}`,
      code: "POST_CHECK",
      severity: "error",
      title: "Toolpath / Post-Processor Safety Blocker",
      message: msg,
      stepTarget: 5
    });
  });
  if (!hasGeneratedToolpaths && activeParts.length > 0) {
    issues.push({
      id: "info-generate-pending",
      code: "TOOLPATHS_PENDING",
      severity: "info",
      title: "Toolpath generation pending",
      message: "Proceed to Step 4 to generate and inspect multi-pass toolpaths.",
      stepTarget: 4
    });
  } else if (!hasSimulated && activeParts.length > 0) {
    issues.push({
      id: "info-sim-unrun",
      code: "SIMULATION_PENDING",
      severity: "info",
      title: "Simulation preview not yet played",
      message: "Run Step 5 simulation to visually inspect cut sequence, rapid heights, and boring operations before exporting.",
      stepTarget: 5
    });
  }
  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning");
  const infos = issues.filter((i) => i.severity === "info");
  return {
    issues,
    errors,
    warnings,
    infos,
    canExport: errors.length === 0 && activeParts.length > 0,
    verifiedAtIso: (/* @__PURE__ */ new Date()).toISOString()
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

// src/lib/defaults.ts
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

// src/lib/postProcessors.ts
function mapCoord(x, y, z, stockW, stockH, stockThk, axis) {
  const mx = axis.origin === "bottom_right" ? stockW - x : x;
  const my = axis.invertY || axis.origin === "top_left" ? stockH - y : y;
  let mz = axis.zDatum === "top_of_sheet" ? z - stockThk : z;
  if (!axis.zUpPositive) mz = -mz;
  return { x: mx, y: my, z: mz };
}
var IsoGcodeEmitter = {
  compile(ir2, profile) {
    const opts = profile.gcodeOpts ?? {
      unitCode: "G21",
      useLineNumbers: false,
      lineStep: 10,
      toolChangeTemplate: "T{slot} M6",
      supportsCannedDrill: true,
      headerLines: ["%", "(CNC CABINET PRO)"],
      footerLines: ["M5", "G0 Z50.000", "M30", "%"],
      precisionDigits: 3
    };
    const isSyntecDialect = profile.vendor.toLowerCase().includes("syntec") || profile.axisMap.zDatum === "spoilerboard";
    const fmt = (n) => n.toFixed(opts.precisionDigits);
    const header = ir2.instructions.find((i) => i.op === "header") ?? {
      op: "header",
      programName: "SHEET_01",
      stockW: 2440,
      stockH: 1220,
      stockThk: 18,
      side: "front"
    };
    const lines = isSyntecDialect ? [
      `(${header.programName})`,
      `(STOCK) (X=${header.stockW.toFixed(3)}, Y=${header.stockH.toFixed(3)}, Z=${header.stockThk.toFixed(3)})`,
      "G90 G80 G54"
    ] : [
      ...opts.headerLines,
      `(${profile.vendor} ${profile.model} - ${header.programName} - SIDE:${header.side.toUpperCase()})`,
      opts.unitCode,
      "G90 G17"
    ];
    let lineNo = opts.lineStep;
    const push = (cmd) => {
      lines.push(opts.useLineNumbers && !isSyntecDialect ? `N${lineNo} ${cmd}` : cmd);
      lineNo += opts.lineStep;
    };
    let curX = 0;
    let curY = 0;
    let isFirstTool = true;
    for (const inst of ir2.instructions) {
      switch (inst.op) {
        case "tool_change":
          if (isSyntecDialect) {
            if (!isFirstTool) {
              push("G0 Z100.0000");
              push("M5");
              push("G49");
              push(`T${inst.slot}`);
              push(`G43 H${inst.slot}`);
              push("G0 X0.0000 Y3060.0000");
              push(`(TOOL NUMBER:${inst.slot}) (${inst.toolName})`);
              push(`M3 S${Math.round(inst.rpm)}`);
            } else {
              push(`T${inst.slot}`);
              push(`(TOOL NUMBER:${inst.slot}) (${inst.toolName})`);
              push(`G43 H${inst.slot}`);
              push(`G0 X0.0000 Y3060.0000 M3 S${Math.round(inst.rpm)}`);
              isFirstTool = false;
            }
          } else {
            opts.toolChangeTemplate.replace(/\{slot\}/g, String(inst.slot)).replace(/\{rpm\}/g, String(inst.rpm)).split("\n").forEach(push);
            push(`S${inst.rpm} M3`);
          }
          break;
        case "rapid": {
          const p = mapCoord(inst.x, inst.y, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
          curX = inst.x;
          curY = inst.y;
          push(`G0 X${fmt(p.x)} Y${fmt(p.y)} Z${fmt(p.z)}`);
          break;
        }
        case "plunge": {
          const p = mapCoord(curX, curY, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
          push(`G1 Z${fmt(p.z)} F${Math.round(inst.feedMmMin)}`);
          break;
        }
        case "cut_line": {
          const p = mapCoord(inst.x, inst.y, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
          curX = inst.x;
          curY = inst.y;
          push(`G1 X${fmt(p.x)} Y${fmt(p.y)} Z${fmt(p.z)} F${Math.round(inst.feedMmMin)}`);
          break;
        }
        case "drill_bore": {
          const zStart = mapCoord(inst.x, inst.y, header.stockThk + 5, header.stockW, header.stockH, header.stockThk, profile.axisMap);
          const zBottom = mapCoord(inst.x, inst.y, header.stockThk - inst.depthMm, header.stockW, header.stockH, header.stockThk, profile.axisMap);
          if (opts.supportsCannedDrill && !isSyntecDialect) {
            push(`G81 X${fmt(zBottom.x)} Y${fmt(zBottom.y)} Z${fmt(zBottom.z)} R${fmt(zStart.z)} F${Math.round(inst.feedMmMin)}`);
            push("G80");
          } else {
            push(`G0 X${fmt(zStart.x)} Y${fmt(zStart.y)}`);
            push(`G1 Z${fmt(zBottom.z)} F${Math.round(inst.feedMmMin)}`);
            push(`G0 Z${fmt(zStart.z)}`);
          }
          break;
        }
        case "footer":
          opts.footerLines.forEach(push);
          break;
      }
    }
    return lines.join("\n");
  }
};
var BiesseCixEmitter = {
  compile(ir2, profile) {
    const header = ir2.instructions.find((i) => i.op === "header");
    const out = [
      "BEGIN ID CID3",
      "  REL= 5.0",
      "END ID",
      "BEGIN MAINDATA",
      `  LPX=${header.stockW.toFixed(2)}`,
      `  LPY=${header.stockH.toFixed(2)}`,
      `  LPZ=${header.stockThk.toFixed(2)}`,
      `  SIDE_NOTE="${header.side.toUpperCase()}"`,
      '  ORLST="1"',
      "END MAINDATA"
    ];
    let macroId = 1001;
    let activeTool = "T1";
    let inContour = false;
    let contourDepth = 18;
    const closeContour = () => {
      if (inContour) {
        out.push("BEGIN MACRO", "  NAME=ENDPATH", "END MACRO");
        inContour = false;
      }
    };
    for (const inst of ir2.instructions) {
      if (inst.op === "tool_change") {
        closeContour();
        activeTool = inst.toolName.replace(/[^A-Za-z0-9_]/g, "_").slice(0, 24) || `T${inst.slot}`;
      } else if (inst.op === "drill_bore") {
        closeContour();
        const p = mapCoord(inst.x, inst.y, header.stockThk - inst.depthMm, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        out.push(
          "BEGIN MACRO",
          `  NAME=${profile.macroOpts?.drillMacroName ?? "BG"}`,
          `  PARAM,NAME=ID,VALUE="P${macroId++}"`,
          "  PARAM,NAME=SIDE,VALUE=0",
          `  PARAM,NAME=X,VALUE=${p.x.toFixed(2)}`,
          `  PARAM,NAME=Y,VALUE=${p.y.toFixed(2)}`,
          `  PARAM,NAME=DP,VALUE=${inst.depthMm.toFixed(2)}`,
          `  PARAM,NAME=DIA,VALUE=${inst.diameterMm.toFixed(2)}`,
          `  PARAM,NAME=TNM,VALUE="${activeTool}"`,
          "END MACRO"
        );
      } else if (inst.op === "plunge") {
        contourDepth = Math.max(0.5, header.stockThk - inst.z);
      } else if (inst.op === "cut_line") {
        const p = mapCoord(inst.x, inst.y, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        if (!inContour) {
          out.push(
            "BEGIN MACRO",
            `  NAME=${profile.macroOpts?.routeMacroName ?? "ROUT"}`,
            `  PARAM,NAME=ID,VALUE="G${macroId++}"`,
            `  PARAM,NAME=TNM,VALUE="${activeTool}"`,
            `  PARAM,NAME=DP,VALUE=${contourDepth.toFixed(2)}`,
            "END MACRO",
            "BEGIN MACRO",
            "  NAME=START_POINT",
            `  PARAM,NAME=X,VALUE=${p.x.toFixed(2)}`,
            `  PARAM,NAME=Y,VALUE=${p.y.toFixed(2)}`,
            "END MACRO"
          );
          inContour = true;
        } else {
          out.push(
            "BEGIN MACRO",
            "  NAME=LINE_EP",
            `  PARAM,NAME=XE,VALUE=${p.x.toFixed(2)}`,
            `  PARAM,NAME=YE,VALUE=${p.y.toFixed(2)}`,
            "END MACRO"
          );
        }
      } else if (inst.op === "rapid" || inst.op === "footer") {
        closeContour();
      }
    }
    return out.join("\n");
  }
};
var ScmXxlEmitter = {
  compile(ir2, profile) {
    const header = ir2.instructions.find((i) => i.op === "header");
    const lines = [
      `; ${profile.vendor} ${profile.model} Xilog / XXL`,
      `H DX=${header.stockW.toFixed(2)} DY=${header.stockH.toFixed(2)} DZ=${header.stockThk.toFixed(2)} -A C=0 T=0 R=1`,
      `C ${header.programName}_${header.side.toUpperCase()}`
    ];
    let toolSlot = 1;
    let startedRoute = false;
    for (const inst of ir2.instructions) {
      if (inst.op === "tool_change") {
        toolSlot = inst.slot;
        startedRoute = false;
      } else if (inst.op === "drill_bore") {
        startedRoute = false;
        const p = mapCoord(inst.x, inst.y, inst.depthMm, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        lines.push(
          `${profile.macroOpts?.drillMacroName ?? "XB"} X=${p.x.toFixed(2)} Y=${p.y.toFixed(2)} Z=${inst.depthMm.toFixed(2)} D=${inst.diameterMm.toFixed(2)} T=${toolSlot}`
        );
      } else if (inst.op === "cut_line") {
        const p = mapCoord(inst.x, inst.y, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        const depth = Math.max(0.5, header.stockThk - inst.z);
        if (!startedRoute) {
          lines.push(`XG0 X=${p.x.toFixed(2)} Y=${p.y.toFixed(2)} Z=${depth.toFixed(2)} T=${toolSlot} C=0`);
          startedRoute = true;
        } else {
          lines.push(`XL2P X=${p.x.toFixed(2)} Y=${p.y.toFixed(2)} Z=${depth.toFixed(2)}`);
        }
      } else if (inst.op === "rapid") {
        startedRoute = false;
      }
    }
    lines.push("N X=0 Y=0");
    return lines.join("\n");
  }
};
var HomagMprEmitter = {
  compile(ir2, profile) {
    const header = ir2.instructions.find((i) => i.op === "header");
    const out = [
      "[H",
      'VERSION="4.0 Alpha"',
      `KM="${profile.vendor} ${profile.model} - ${header.programName} (${header.side})"`,
      "[001",
      `l="${header.stockW.toFixed(2)}"`,
      `b="${header.stockH.toFixed(2)}"`,
      `d="${header.stockThk.toFixed(2)}"`,
      "",
      "<100 \\WerkStck\\",
      `LA="${header.stockW.toFixed(2)}"`,
      `BR="${header.stockH.toFixed(2)}"`,
      `DI="${header.stockThk.toFixed(2)}"`,
      ""
    ];
    let toolNo = "101";
    for (const inst of ir2.instructions) {
      if (inst.op === "tool_change") {
        toolNo = String(100 + inst.slot);
      } else if (inst.op === "drill_bore") {
        const p = mapCoord(inst.x, inst.y, inst.depthMm, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        out.push(
          `<102 \\${profile.macroOpts?.drillMacroName ?? "BohrVert"}\\`,
          `XA="${p.x.toFixed(2)}"`,
          `YA="${p.y.toFixed(2)}"`,
          `TI="${inst.depthMm.toFixed(2)}"`,
          `DU="${inst.diameterMm.toFixed(2)}"`,
          `TNO="${toolNo}"`,
          ""
        );
      }
    }
    let kpIdx = 1;
    let hasOpenContour = false;
    for (const inst of ir2.instructions) {
      if (inst.op === "rapid") {
        hasOpenContour = false;
      } else if (inst.op === "cut_line") {
        const p = mapCoord(inst.x, inst.y, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        if (!hasOpenContour) {
          out.push(`]${kpIdx}`, `$E0`, `KP`, `X=${p.x.toFixed(2)}`, `Y=${p.y.toFixed(2)}`, `Z=${(header.stockThk - inst.z).toFixed(2)}`, "");
          kpIdx++;
          hasOpenContour = true;
        } else {
          out.push(`$E1`, `KL`, `X=${p.x.toFixed(2)}`, `Y=${p.y.toFixed(2)}`, `Z=${(header.stockThk - inst.z).toFixed(2)}`, "");
        }
      }
    }
    out.push("!");
    return out.join("\n");
  }
};
var ParametricDxfEmitter = {
  compile(ir2) {
    const header = ir2.instructions.find((i) => i.op === "header");
    const out = [
      "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC",
      "0\nSECTION\n2\nENTITIES",
      `0
LWPOLYLINE
8
SHEET_BOUNDARY
90
4
70
1
10
0
20
0
10
${header.stockW}
20
0
10
${header.stockW}
20
${header.stockH}
10
0
20
${header.stockH}`
    ];
    let prevX = 0;
    let prevY = 0;
    let layer = "CUT_T1";
    for (const inst of ir2.instructions) {
      if (inst.op === "tool_change") {
        layer = `T${inst.slot}_D${inst.diameterMm}`;
      } else if (inst.op === "rapid") {
        prevX = inst.x;
        prevY = inst.y;
      } else if (inst.op === "cut_line") {
        const depth = Math.max(0.5, header.stockThk - inst.z);
        out.push(
          `0
LINE
8
${layer}_Z${depth.toFixed(1)}
10
${prevX.toFixed(3)}
20
${prevY.toFixed(3)}
11
${inst.x.toFixed(3)}
21
${inst.y.toFixed(3)}`
        );
        prevX = inst.x;
        prevY = inst.y;
      } else if (inst.op === "drill_bore") {
        out.push(
          `0
CIRCLE
8
DRILL_D${inst.diameterMm}_Z${inst.depthMm.toFixed(1)}
10
${inst.x.toFixed(3)}
20
${inst.y.toFixed(3)}
40
${(inst.diameterMm / 2).toFixed(3)}`
        );
      }
    }
    out.push("0\nENDSEC\n0\nEOF");
    return out.join("\n");
  }
};
var PostProcessorRegistry = class {
  profiles = /* @__PURE__ */ new Map();
  emitters = /* @__PURE__ */ new Map();
  constructor() {
    this.emitters.set("iso_gcode", IsoGcodeEmitter);
    this.emitters.set("biesse_cix", BiesseCixEmitter);
    this.emitters.set("scm_xxl", ScmXxlEmitter);
    this.emitters.set("homag_mpr", HomagMprEmitter);
    this.emitters.set("parametric_dxf", ParametricDxfEmitter);
    this.seedCatalog();
  }
  seedCatalog() {
    const baseIso = {
      id: "base-iso-mm",
      vendor: "ISO Generic",
      model: "Metric G-Code (mm)",
      family: "iso_gcode",
      fileExtension: ".nc",
      axisMap: { origin: "bottom_left", invertY: false, zUpPositive: true, zDatum: "top_of_sheet" },
      gcodeOpts: {
        unitCode: "G21",
        useLineNumbers: false,
        lineStep: 10,
        toolChangeTemplate: "T{slot} M6\nG43 H{slot}",
        supportsCannedDrill: true,
        headerLines: ["%", "G90 G17 G40 G49 G80"],
        footerLines: ["M5", "G0 Z60.000", "G0 X0.000 Y0.000", "M30", "%"],
        precisionDigits: 3
      }
    };
    const baseBiesse = {
      id: "base-biesse-cix",
      vendor: "Biesse",
      model: "BiesseWorks CIX",
      family: "biesse_cix",
      fileExtension: ".cix",
      axisMap: { origin: "top_left", invertY: true, zUpPositive: false, zDatum: "top_of_sheet" },
      macroOpts: { drillMacroName: "BG", routeMacroName: "ROUT" }
    };
    const baseScm = {
      id: "base-scm-xxl",
      vendor: "SCM",
      model: "Xilog Plus XXL",
      family: "scm_xxl",
      fileExtension: ".xxl",
      axisMap: { origin: "bottom_left", invertY: false, zUpPositive: false, zDatum: "top_of_sheet" },
      macroOpts: { drillMacroName: "XB", routeMacroName: "XG0" }
    };
    const baseHomag = {
      id: "base-homag-mpr",
      vendor: "Homag / Weeke",
      model: "WoodWOP MPR",
      family: "homag_mpr",
      fileExtension: ".mpr",
      axisMap: { origin: "bottom_left", invertY: false, zUpPositive: false, zDatum: "top_of_sheet" },
      macroOpts: { drillMacroName: "BohrVert", routeMacroName: "Kontur" }
    };
    const baseDxf = {
      id: "base-parametric-dxf",
      vendor: "Parametric DXF",
      model: "Layered CAM DXF",
      family: "parametric_dxf",
      fileExtension: ".dxf",
      axisMap: { origin: "bottom_left", invertY: false, zUpPositive: true, zDatum: "top_of_sheet" }
    };
    [baseIso, baseBiesse, baseScm, baseHomag, baseDxf].forEach((p) => this.profiles.set(p.id, p));
    const vendorSpecs = [
      {
        vendor: "Biesse",
        family: "biesse_cix",
        parentId: "base-biesse-cix",
        ext: ".cix",
        models: [
          "Rover A 1224",
          "Rover A 1536",
          "Rover A 1632",
          "Rover A 5-Axis",
          "Rover B 4.40",
          "Rover B 7.40",
          "Rover B FT 1536",
          "Rover B FT 2243",
          "Rover C 6.40",
          "Rover C 9.65",
          "Rover S FT 1224",
          "Rover S FT 1536",
          "Rover K FT 1536",
          "Rover J 1224",
          "Rover Gold 1224",
          "Skill 1224 G FT",
          "Skill 1536 G FT",
          "Skill 1836 G FT",
          "Kleever 1530",
          "Excel 1836",
          "Skipper 100",
          "Skipper 130",
          "Brema Eko 2.1",
          "Brema Eko 2.2",
          "BiesseWorks BPP Legacy (.bpp)"
        ]
      },
      {
        vendor: "SCM / Morbidelli",
        family: "scm_xxl",
        parentId: "base-scm-xxl",
        ext: ".xxl",
        models: [
          "Pratix S 12",
          "Pratix S 15",
          "Pratix Z1",
          "Pratix Z2",
          "Accord 25 FX",
          "Accord 30 FX",
          "Accord 40 FX",
          "Accord 50 FX",
          "Morbidelli M100",
          "Morbidelli M200",
          "Morbidelli M400",
          "Morbidelli N100",
          "Morbidelli N200",
          "Morbidelli P200",
          "Morbidelli Author M100",
          "Morbidelli Author X5",
          "Morbidelli Cyflex F900",
          "Morbidelli Cyflex HP",
          "Morbidelli Cx100",
          "Morbidelli Cx200",
          "SCM Tech Z1",
          "SCM Tech Z2",
          "SCM Tech Z5",
          "SCM Record 132",
          "SCM Xilog PGM"
        ]
      },
      {
        vendor: "Homag / Weeke",
        family: "homag_mpr",
        parentId: "base-homag-mpr",
        ext: ".mpr",
        models: [
          "Weeke BHP 200",
          "Weeke BHP 210",
          "Weeke BHP 220",
          "Weeke BHX 050",
          "Weeke BHX 055",
          "Weeke BHX 200",
          "Weeke Venture 106",
          "Weeke Venture 114",
          "Weeke Venture 230",
          "Weeke Venture 316",
          "Homag Centateq P-110",
          "Homag Centateq P-210",
          "Homag Centateq P-310",
          "Homag Centateq N-210",
          "Homag Centateq N-510",
          "Homag Vantage 100",
          "Homag Vantage 200",
          "Homag BMG 110",
          "Homag BMG 311",
          "Homag BMG 511",
          "Homag BOF 211",
          "Homag BAZ 222",
          "Homag Drillteq V-200",
          "Homag Drillteq V-500",
          "Homag WoodWOP 7.2 MPR"
        ]
      },
      {
        vendor: "Syntec / Industrial ATC",
        family: "iso_gcode",
        parentId: "base-iso-mm",
        ext: ".TXT",
        canned: true,
        lineNums: true,
        models: [
          "Syntec 6MA ATC",
          "Syntec 6MB ATC",
          "Syntec 6MD ATC",
          "Syntec 11MA",
          "Syntec 21MA",
          "Syntec 22MA",
          "Syntec 60WE",
          "Syntec EZ4",
          "Blue Elephant 1325 ATC",
          "Blue Elephant 1530 ATC",
          "QuickCNC K60MT",
          "QuickCNC K1325",
          "EXCITECH E2 Nesting",
          "EXCITECH E4",
          "KDT KN-2310DE",
          "KDT KN-3710D",
          "Nanxing NCB2412",
          "Nanxing NCE2812",
          "Homag China E30",
          "LNC MW2200",
          "LNC M520",
          "Weihong NK260",
          "Weihong NK300",
          "RichAuto A18",
          "RichAuto B58"
        ]
      },
      {
        vendor: "Fanuc / Haas / Siemens",
        family: "iso_gcode",
        parentId: "base-iso-mm",
        ext: ".nc",
        canned: true,
        lineNums: true,
        models: [
          "Fanuc 0i-MF",
          "Fanuc 0i-MD",
          "Fanuc 31i-B5",
          "Fanuc 18i-MB",
          "Fanuc Robodrill",
          "Haas GR-510",
          "Haas GR-712",
          "Haas VF-2TR",
          "Siemens Sinumerik 828D",
          "Siemens Sinumerik 840D",
          "Mitsubishi M70",
          "Mitsubishi M80",
          "Fagor 8055",
          "Fagor 8065",
          "Heidenhain TNC 640",
          "Osai Open 20",
          "Osai Series 10",
          "Num Flexium+",
          "B&R Automation CNC",
          "Beckhoff TwinCAT CNC"
        ]
      },
      {
        vendor: "North American Routers",
        family: "iso_gcode",
        parentId: "base-iso-mm",
        ext: ".tap",
        canned: false,
        lineNums: false,
        models: [
          "Thermwood QCore 45",
          "Thermwood Cut Ready 43",
          "Thermwood C40",
          "Thermwood C67",
          "Anderson Stratos Pro",
          "Anderson Selexx Mate",
          "Anderson Exxact",
          "ShopSabre Pro 408",
          "ShopSabre IS510",
          "ShopSabre RC8",
          "Multicam 3000 Series",
          "Multicam 5000 Series",
          "AXYZ Infinite 4008",
          "AXYZ WoodWorker",
          "CR Onsrud M-Series",
          "CR Onsrud Q-Series",
          "Komodo ATC 4896",
          "Laguna SmartShop II",
          "Laguna SmartShop SUV",
          "Camaster Cobra ATC",
          "Camaster Panther",
          "Avid CNC Pro 4896",
          "ShopBot PRSalpha",
          "Onefinity Elite Masso",
          "Centroid Acorn"
        ]
      },
      {
        vendor: "European & Hobby Controllers",
        family: "iso_gcode",
        parentId: "base-iso-mm",
        ext: ".nc",
        canned: false,
        lineNums: false,
        models: [
          "Felder Format4 Profit H08",
          "Felder Format4 Profit H10",
          "Felder Format4 Profit H200",
          "Felder Format4 Creator 950",
          "Holz-Her Dynestic 7505",
          "Holz-Her Dynestic 7535",
          "Holz-Her Epicon 7235",
          "Busellato Jet Optima",
          "Busellato Easy Jet",
          "Masterwood Project 265",
          "Masterwood Winner 485",
          "Vitap Point K2",
          "Vitap Point Grooving",
          "GRBL 1.1f Metric",
          "grblHAL 32-bit",
          "FluidNC",
          "Mach3 Mill/Router",
          "Mach4 Industrial",
          "LinuxCNC 2.9",
          "UCCNC Stepcraft",
          "EdingCNC",
          "PlanetCNC TNG",
          "Estlcam",
          "OpenBuilds BlackBox",
          "Masso G3 Touch"
        ]
      },
      {
        vendor: "Parametric DXF CAD/CAM",
        family: "parametric_dxf",
        parentId: "base-parametric-dxf",
        ext: ".dxf",
        models: [
          "ArtCAM Layered DXF",
          "VCarve Pro / Aspire DXF",
          "AlphaCAM Parametric DXF",
          "EnRoute Multi-Layer DXF",
          "AutoCAD R12 Polyline DXF",
          "Maestro CNC DXF",
          "WoodWOP DXF-Import Layering",
          "BiesseWorks DXF-Import",
          "TpaCAD DXF",
          "Genio DXF"
        ]
      }
    ];
    for (const group of vendorSpecs) {
      for (const model of group.models) {
        const slug = `${group.vendor}-${model}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        const ext = model.includes("(.bpp)") ? ".bpp" : group.ext;
        const isSyntecGroup = group.vendor.includes("Syntec");
        this.profiles.set(slug, {
          id: slug,
          vendor: group.vendor,
          model,
          family: group.family,
          parentProfileId: group.parentId,
          fileExtension: ext,
          axisMap: {
            origin: group.origin ?? (group.family === "biesse_cix" ? "top_left" : "bottom_left"),
            invertY: group.family === "biesse_cix",
            zUpPositive: group.family === "iso_gcode" || group.family === "parametric_dxf",
            zDatum: isSyntecGroup ? "spoilerboard" : "top_of_sheet"
          },
          ...group.family === "iso_gcode" ? {
            gcodeOpts: isSyntecGroup ? {
              unitCode: "G21",
              useLineNumbers: false,
              lineStep: 10,
              toolChangeTemplate: "T{slot}\nG43 H{slot}",
              supportsCannedDrill: false,
              headerLines: ["G90 G80 G54"],
              footerLines: ["G0 Z100.0000", "G0 X0.0000 Y3060.0000", "M5", "M30"],
              precisionDigits: 4
            } : {
              unitCode: "G21",
              useLineNumbers: !!group.lineNums,
              lineStep: 10,
              toolChangeTemplate: "T{slot} M6\nG43 H{slot}",
              supportsCannedDrill: !!group.canned,
              headerLines: ["%", "G90 G17 G40 G49 G80"],
              footerLines: ["M5", "G0 Z60.000", "M30", "%"],
              precisionDigits: 3
            }
          } : {}
        });
      }
    }
  }
  listProfiles() {
    return Array.from(this.profiles.values()).filter((p) => !p.id.startsWith("base-"));
  }
  resolveProfile(id) {
    const profile = this.profiles.get(id);
    if (!profile) throw new Error(`Unknown post-processor dialect: ${id}`);
    if (!profile.parentProfileId) return profile;
    const parent = this.resolveProfile(profile.parentProfileId);
    return {
      ...parent,
      ...profile,
      axisMap: { ...parent.axisMap, ...profile.axisMap },
      gcodeOpts: profile.gcodeOpts ? { ...parent.gcodeOpts, ...profile.gcodeOpts } : parent.gcodeOpts,
      macroOpts: profile.macroOpts ? { ...parent.macroOpts, ...profile.macroOpts } : parent.macroOpts
    };
  }
  emit(ir2, profileId) {
    const profile = this.resolveProfile(profileId);
    const emitter = this.emitters.get(profile.family);
    if (!emitter) throw new Error(`No emitter for post family: ${profile.family}`);
    const content = emitter.compile(ir2, profile);
    return {
      profile,
      content,
      lineCount: content.split("\n").length
    };
  }
};
var postProcessorRegistry = new PostProcessorRegistry();
function buildSheetMachiningIR(sheet2, settings, side = "front", flipAxis = "X") {
  const activeProfile = settings.machineProfiles.find((m) => m.id === settings.activeMachineProfileId) ?? settings.machineProfiles[0];
  const instructions = [
    {
      op: "header",
      programName: `SHEET_${sheet2.index + 1}`,
      stockW: sheet2.sheetW,
      stockH: sheet2.sheetH,
      stockThk: sheet2.thickness,
      side
    }
  ];
  const mirrorPoint = (x, y) => {
    if (side === "front") return [x, y];
    return flipAxis === "X" ? [sheet2.sheetW - x, y] : [x, sheet2.sheetH - y];
  };
  let totalDistance = 0;
  const bores = [];
  const cuts = [];
  for (const pp of sheet2.placed) {
    const tps = generateToolpaths(pp.part, activeProfile);
    for (const tp of tps) {
      if (tp.kind === "hole" && tp.center && tp.radius != null) {
        const boreDia = tp.toolDiameter || tp.radius * 2;
        const isFlipHole = pp.part.name.toLowerCase().includes("door") && boreDia >= 30;
        const belongsToSide = side === "back" ? isFlipHole : !isFlipHole;
        if (!belongsToSide) continue;
        const [lx, ly] = pp.rotated ? [tp.center[1], pp.part.w - tp.center[0]] : tp.center;
        const [sx, sy] = mirrorPoint(pp.x + lx, pp.y + ly);
        bores.push({ x: sx, y: sy, depth: tp.depth ?? 12.5, dia: boreDia });
      } else if (side === "front" && (tp.kind === "profile" || tp.kind === "groove" || tp.kind === "cutout") && tp.points && tp.points.length >= 2) {
        const mapped = tp.points.map(([px, py]) => {
          const [lx, ly] = pp.rotated ? [py, pp.part.w - px] : [px, py];
          return mirrorPoint(pp.x + lx, pp.y + ly);
        });
        cuts.push({ pts: mapped, depth: tp.depth ?? sheet2.thickness });
      }
    }
  }
  if (bores.length > 0) {
    instructions.push({
      op: "tool_change",
      slot: 2,
      diameterMm: bores[0].dia,
      rpm: 6e3,
      spindle: "vertical_drill_bank",
      toolName: `DRILL_${bores[0].dia}MM`
    });
    for (const b of bores) {
      instructions.push({
        op: "drill_bore",
        x: b.x,
        y: b.y,
        depthMm: b.depth,
        diameterMm: b.dia,
        feedMmMin: 1200
      });
      totalDistance += 80;
    }
  }
  if (cuts.length > 0) {
    const routerDia = settings.bitDiameter || 8;
    instructions.push({
      op: "tool_change",
      slot: 1,
      diameterMm: routerDia,
      rpm: 18e3,
      spindle: "main_router",
      toolName: `COMP_${routerDia}MM`
    });
    for (const cut of cuts) {
      const [sx, sy] = cut.pts[0];
      instructions.push({ op: "rapid", x: sx, y: sy, z: sheet2.thickness + 12 });
      instructions.push({ op: "plunge", z: sheet2.thickness - cut.depth, feedMmMin: 900 });
      for (let i = 1; i < cut.pts.length; i++) {
        const [nx, ny] = cut.pts[i];
        const [px, py] = cut.pts[i - 1];
        totalDistance += Math.hypot(nx - px, ny - py);
        instructions.push({ op: "cut_line", x: nx, y: ny, z: sheet2.thickness - cut.depth, feedMmMin: 4200 });
      }
      instructions.push({ op: "rapid", x: cut.pts[cut.pts.length - 1][0], y: cut.pts[cut.pts.length - 1][1], z: sheet2.thickness + 12 });
    }
  }
  instructions.push({ op: "footer" });
  return {
    sheetIndex: sheet2.index,
    side,
    instructions,
    estimatedCycleSec: Math.max(8, Math.round(totalDistance / 65 + bores.length * 1.4))
  };
}

// tests/syntecPost.regression.test.ts
var k4Path = path.resolve(process.cwd(), "public/assets/aistudio/K4_0c078492.TXT");
var realK4Text = readFileSync(k4Path, "utf8");
var compiledK4 = compileSyntecPostProgram(buildK4GoldenIntermediateProgram(), {
  lineEnding: "\r\n",
  trailingNewline: true,
  preserveModalSlotSpacing: true
});
assert.equal(realK4Text.includes("\r\n"), true, "reference K4.TXT uses CRLF line endings");
assert.equal(compiledK4, realK4Text, "compiled Syntec K4 output matches public/assets/aistudio/K4_0c078492.TXT byte-for-byte");
assert.equal(K4_GOLDEN_REFERENCE, realK4Text, "exported K4_GOLDEN_REFERENCE matches real K4.TXT verbatim");
assert.equal(compiledK4.split("\r\n").length, 35, "golden K4 program contains exact 35 CRLF split lines");
assert.equal(
  SYNTEC_CAPABILITY_MATRIX.find((c) => c.id === "multitool-atc-sequence")?.status,
  "configured",
  "multi-tool ATC TOOLCHANGE sequence is honestly classified as configured (untested in K4.TXT)"
);
assert.equal(
  SYNTEC_CAPABILITY_MATRIX.find((c) => c.id === "machine-travel-and-magazine")?.status,
  "unverified",
  "physical machine travel & ATC magazine size are marked unverified until measured"
);
var multiToolProgram = compileSyntecPostProgram(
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
        spindleRpm: 15e3,
        motions: [
          { kind: "rapid", x: 100, y: 100, z: 100, forceFirst: true },
          { kind: "line", z: 9, f: 2400, forceFirst: true },
          { kind: "ccw_arc", x: 120, y: 120, i: 0, j: 20, f: 3600 }
        ]
      },
      {
        toolNumber: 5,
        toolDescription: "T5 - 35 mm Hinge Boring Tool",
        spindleRpm: 4500,
        motions: [
          { kind: "rapid", x: 250, y: 250, z: 100, forceFirst: true },
          { kind: "line", z: 5, f: 1500, forceFirst: true }
        ]
      }
    ]
  },
  { lineEnding: "\n", trailingNewline: false, preserveModalSlotSpacing: false }
);
assert.ok(multiToolProgram.startsWith("(SYNTEC_MULTI_TEST)\n(STOCK) (X=2440.000, Y=1220.000, Z=18.000)\nG90 G80 G55\n"), "supports G55 WCS and Syntec stock header");
assert.ok(multiToolProgram.includes("G3 X120.0000 Y120.0000 I0.0000 J20.0000 F3600"), "formats G3 CCW arc with 4-decimal incremental I/J");
assert.ok(
  multiToolProgram.includes("G0 Z100.0000\nM5\nG49\nT5\nG43 H5\nG0 X0.0000 Y3060.0000\n(TOOL NUMBER:5) (T5 - 35 mm Hinge Boring Tool)\nM3 S4500"),
  "emits configured multi-tool ATC sequence without M6"
);
assert.equal(multiToolProgram.includes("M6"), false, "Syntec ATC output never emits M6");
assert.equal(multiToolProgram.includes("G21"), false, "Syntec output omits G21");
assert.equal(multiToolProgram.includes("%"), false, "Syntec output omits % wrapper");
assert.ok(
  toSyntecCrlf("G90 G80 G54\nM30").endsWith("\r\n") && toSyntecCrlf("G90 G80 G54\nM30") === "G90 G80 G54\r\nM30\r\n",
  "toSyntecCrlf normalizes exports to CRLF with trailing newline"
);
var verifiedPreset = createSyntecE60VerifiedPreset();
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
var sampleOps = [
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
    spindleRpm: 15e3,
    entryStrategy: "plunge",
    exitStrategy: "retract",
    cutDirection: "conventional",
    compensation: "outside",
    enabled: true,
    locked: false,
    sourceOrigin: "auto"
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
    spindleRpm: 6e3,
    entryStrategy: "plunge",
    exitStrategy: "retract",
    cutDirection: "conventional",
    compensation: "center",
    enabled: true,
    locked: false,
    sourceOrigin: "auto"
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
    spindleRpm: 15e3,
    entryStrategy: "ramp",
    exitStrategy: "retract",
    cutDirection: "conventional",
    compensation: "center",
    enabled: true,
    locked: false,
    sourceOrigin: "auto"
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
    spindleRpm: 6e3,
    entryStrategy: "plunge",
    exitStrategy: "retract",
    cutDirection: "conventional",
    compensation: "center",
    enabled: true,
    locked: false,
    sourceOrigin: "auto"
  }
];
var plan = optimizeAtcOperationSequence(sampleOps, verifiedPreset);
assert.equal(plan.orderedOperations.at(-1)?.type, "profile", "outer perimeter profile always runs last after bores and grooves");
assert.deepEqual(
  plan.orderedOperations.map((o) => o.id),
  ["op-drill-1", "op-drill-2", "op-groove", "op-profile"],
  "same-tool shelf bores are grouped together to save ATC cycles"
);
assert.equal(plan.unoptimizedToolChangeCount, 3);
assert.equal(plan.toolChangeCount, 2);
assert.equal(plan.savedToolChanges, 1);
var testPart = {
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
    { x: 37, y: 160, dia: 35, depth: 12.5, kind: "hinge" }
  ],
  grooves: [{ x1: 18, y1: 10, x2: 18, y2: 710, width: 6, kind: "back-groove" }],
  cutouts: [],
  shape: "rect",
  outline: [],
  grain: false,
  note: ""
};
var recognizedOps = recognizePartOperations(testPart, verifiedPreset, DEFAULT_SETTINGS);
var ptp = generatePointToPointProgram(
  testPart,
  recognizedOps,
  verifiedPreset,
  { safeZ: 100, origin: "bottom-left" },
  { workOffset: "G54", machineHomeX: 0, machineHomeY: 3060, machineParkZ: 100 }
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
var sheet = {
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
  strategy: "test"
};
var ir = buildSheetMachiningIR(sheet, {
  ...DEFAULT_SETTINGS,
  machineProfiles: [verifiedPreset],
  activeMachineProfileId: verifiedPreset.id
});
var emitted = postProcessorRegistry.emit(ir, "syntec-industrial-atc-syntec-6ma-atc");
assert.equal(emitted.profile.fileExtension, ".TXT");
assert.equal(emitted.profile.axisMap.zDatum, "spoilerboard");
assert.ok(emitted.content.includes("G90 G80 G54"), "registry Syntec emitter outputs G90 G80 G54");
assert.ok(emitted.content.includes("Z0.0000"), "registry Syntec emitter outputs bottom-referenced 4-decimal Z0.0000");
assert.equal(emitted.content.includes("%"), false, "registry Syntec emitter omits %");
assert.equal(emitted.content.includes("G21"), false, "registry Syntec emitter omits G21");
assert.equal(emitted.content.includes("M6"), false, "registry Syntec emitter omits M6");
var opsMap = /* @__PURE__ */ new Map([[partCanonicalKey(testPart), recognizedOps]]);
var validationReport = runCncValidation({
  mode: "point-to-point",
  profile: verifiedPreset,
  controller: "syntec-atc",
  parts: [testPart],
  selectedPartKeys: /* @__PURE__ */ new Set([partCanonicalKey(testPart)]),
  operationsByPart: opsMap,
  activeSheet: null,
  unplacedCount: 0,
  safeZ: 100,
  machineHomeX: 0,
  machineHomeY: 3060,
  machineParkZ: 100,
  hasGeneratedToolpaths: true,
  hasSimulated: true
});
assert.equal(validationReport.canExport, true, "valid multi-tool Syntec setup allows export with honest warnings");
assert.ok(
  validationReport.warnings.some((w) => w.code === "SYNTEC_MULTITOOL_UNVERIFIED"),
  "validation emits SYNTEC_MULTITOOL_UNVERIFIED warning when >1 ATC tool is active"
);
assert.ok(
  validationReport.infos.some((i) => i.code === "SYNTEC_SPECS_UNVERIFIED"),
  "validation emits SYNTEC_SPECS_UNVERIFIED info when hardware specs remain unverified"
);
console.log("syntecPost.regression.test.ts: ALL PASSED");
