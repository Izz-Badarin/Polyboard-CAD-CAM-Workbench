import type {
  ExtensionDrillUnitConfig,
  MachineToolProfile,
  MachineToolSlot,
  PartMaterial,
} from "../types";

export const ATC_TDB_GROUP_NOTES = "No notes";
export const ATC_TDB_TOOL_LIBRARY_ID = "atc-tools-tdb-v2";
export const CUSTOM_CNC_TOOL_LIBRARY_ID = "custom-cnc-v1";
export const ATC_OPERATION_TOOLING_RULES_ID = "atc-t5-clear-t4-cut-configurable-clamp-v5";
export const ATC_T5_LINEAR_CLEAR_TOOL_NUMBER = 5;
export const ATC_T5_LINEAR_CLEAR_DEPTH = 8;
export const ATC_T4_CUT_TOOL_NUMBER = 4;
export const ATC_T5_TOOL_NUMBER = 5;
export const ATC_CLAMP_HOLE_DIAMETER = 10;
export const ATC_CLAMP_HOLE_DEFAULT_DEPTH = 6;
export const ATC_SHELF_DRAWER_HOLE_DEPTH = 12;
export const ATC_DRAWER_SLOT_DEPTH = 10;
export const ATC_DEFAULT_STEPOVER_PERCENT = 40;
export const ATC_MM_PER_SECOND_TO_MM_PER_MINUTE = 60;

/** Tool setup values read from the supplied ATC TOOLS.tdb records (rates are mm/sec). */
export const ATC_TOOL_LIBRARY: ReadonlyArray<Pick<MachineToolSlot,
  "toolNumber" | "name" | "diameter" | "toolShape" | "sourceDescription" |
  "sourceStepOverMm" | "sourceSpindleSpeedRpm" | "sourceFeedRateMmPerSec" | "sourcePlungeRateMmPerSec"
>> = [
  { toolNumber: 3, name: "T3 End Mill 12.7 mm", diameter: 12.7, toolShape: "end-mill", sourceStepOverMm: 3.175, sourceSpindleSpeedRpm: 15000, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 75, sourceDescription: "End mill can be used for Roughing, Area Clearance, Cutouts, Inlays and Profiling" },
  { toolNumber: 4, name: "T4 End Mill 4mm", diameter: 4, toolShape: "end-mill", sourceStepOverMm: 1.6, sourceSpindleSpeedRpm: 15000, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 75, sourceDescription: "End mill can be used for Roughing, Area Clearance, Cutouts, Inlays and Profiling" },
  { toolNumber: 5, name: "T5 End Mill 5 mm", diameter: 5, toolShape: "end-mill", sourceStepOverMm: 2, sourceSpindleSpeedRpm: 15000, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 75, sourceDescription: "End mill can be used for Roughing, Area Clearance, Cutouts, Inlays and Profiling" },
  { toolNumber: 6, name: "T6 Ball Nose 6 mm", diameter: 6, toolShape: "ball-nose", sourceStepOverMm: 0.72, sourceSpindleSpeedRpm: 15000, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 75, sourceDescription: "Ball nosed tools are generally used for 3D finish machining." },
  { toolNumber: 9, name: "T9 Roundover 9.525mm", diameter: 9.525, toolShape: "roundover", sourceStepOverMm: 0.667, sourceSpindleSpeedRpm: 15000, sourceFeedRateMmPerSec: 150, sourcePlungeRateMmPerSec: 70, sourceDescription: "An example Roundover tool. Edit the parameters to suit the tool you are using." },
  { toolNumber: 10, name: "T10 End Mill 19.05 mm", diameter: 19.05, toolShape: "end-mill", sourceStepOverMm: 6.668, sourceSpindleSpeedRpm: 15000, sourceFeedRateMmPerSec: 200, sourcePlungeRateMmPerSec: 100, sourceDescription: "End mill can be used for Roughing, Area Clearance, Cutouts, Inlays and Profiling" },
  { toolNumber: 11, name: "T11 V-Bit 32 mm 90 degree", diameter: 32, toolShape: "v-bit", sourceStepOverMm: 7.5, sourceSpindleSpeedRpm: 15000, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 50, sourceDescription: "V-Bit tools are generally used for engraving V-style letters." },
  { toolNumber: 12, name: "T12 HAND 38", diameter: 38, toolShape: "hand", sourceStepOverMm: 13.3, sourceSpindleSpeedRpm: 15000, sourceFeedRateMmPerSec: 100, sourcePlungeRateMmPerSec: 50 },
];

export function createSyntecAtcProfile(id: string): MachineToolProfile {
  const tools: MachineToolSlot[] = Array.from({ length: 12 }, (_, index) => {
    const toolNumber = index + 1;
    const source = ATC_TOOL_LIBRARY.find((tool) => tool.toolNumber === toolNumber);
    if (!source) return {
      toolNumber, name: "", kind: "router", toolShape: "unknown", enabled: false,
      diameter: 0, maxStepDown: 0, stepOverPercent: ATC_DEFAULT_STEPOVER_PERCENT,
      spindleSpeed: 0, feedRate: 0, plungeRate: 0,
    };
    return {
      ...source,
      kind: "router",
      enabled: toolNumber === ATC_T4_CUT_TOOL_NUMBER || toolNumber === ATC_T5_TOOL_NUMBER,
      maxStepDown: 0,
      stepOverPercent: source.sourceStepOverMm != null ? source.sourceStepOverMm / source.diameter * 100 : ATC_DEFAULT_STEPOVER_PERCENT,
      spindleSpeed: source.sourceSpindleSpeedRpm ?? 0,
      feedRate: (source.sourceFeedRateMmPerSec ?? 0) * ATC_MM_PER_SECOND_TO_MM_PER_MINUTE,
      plungeRate: (source.sourcePlungeRateMmPerSec ?? 0) * ATC_MM_PER_SECOND_TO_MM_PER_MINUTE,
    };
  });
  const firstTool = tools.find((tool) => tool.toolNumber === ATC_T4_CUT_TOOL_NUMBER)!;
  return {
    id,
    name: "Syntec ATC · ATC CNC.tdb",
    manufacturer: "Syntec",
    controllerModel: "Syntec E60",
    machineCategory: "nesting",
    axisConfig: "3-Axis XYZ · 12-Tool Linear ATC",
    workAreaX: 2440,
    workAreaY: 1220,
    workAreaZ: 160,
    maxSpindleRpm: 24000,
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
    activeDrillToolNumber: 0,
  };
}

export function createDefaultExtensionDrillUnit(): ExtensionDrillUnitConfig {
  return {
    enabled: true,
    unitName: "Extension Drill Set Unit (9V + 6H Boring Block)",
    rpm: 4500,
    plungeRate: 2500,
    safeRetractMm: 45,
    verticalSpindles: [
      { id: "v1", label: "V1 Ø5mm System-32 X0", orientation: "vertical", diameter: 5, offsetX: 0, offsetY: 0, maxDepth: 45, spindleCode: "T101", enabled: true },
      { id: "v2", label: "V2 Ø5mm System-32 X32", orientation: "vertical", diameter: 5, offsetX: 32, offsetY: 0, maxDepth: 45, spindleCode: "T102", enabled: true },
      { id: "v3", label: "V3 Ø5mm System-32 X64", orientation: "vertical", diameter: 5, offsetX: 64, offsetY: 0, maxDepth: 45, spindleCode: "T103", enabled: true },
      { id: "v4", label: "V4 Ø5mm System-32 X96", orientation: "vertical", diameter: 5, offsetX: 96, offsetY: 0, maxDepth: 45, spindleCode: "T104", enabled: true },
      { id: "v5", label: "V5 Ø5mm System-32 X128", orientation: "vertical", diameter: 5, offsetX: 128, offsetY: 0, maxDepth: 45, spindleCode: "T105", enabled: true },
      { id: "v6", label: "V6 Ø8mm Dowel Y0", orientation: "vertical", diameter: 8, offsetX: 0, offsetY: 32, maxDepth: 45, spindleCode: "T106", enabled: true },
      { id: "v7", label: "V7 Ø8mm Dowel Y32", orientation: "vertical", diameter: 8, offsetX: 0, offsetY: 64, maxDepth: 45, spindleCode: "T107", enabled: true },
      { id: "v8", label: "V8 Ø15mm Cam Housing", orientation: "vertical", diameter: 15, offsetX: 32, offsetY: 64, maxDepth: 35, spindleCode: "T108", enabled: true },
      { id: "v9", label: "V9 Ø35mm Hinge Cup", orientation: "vertical", diameter: 35, offsetX: 64, offsetY: 64, maxDepth: 25, spindleCode: "T109", enabled: true },
    ],
    horizontalSpindles: [
      { id: "h1", label: "H1 Edge X+ Ø8mm Dowel", orientation: "horizontal-x+", diameter: 8, offsetX: 0, offsetY: 96, maxDepth: 40, spindleCode: "T110", enabled: true },
      { id: "h2", label: "H2 Edge X- Ø8mm Dowel", orientation: "horizontal-x-", diameter: 8, offsetX: 0, offsetY: 96, maxDepth: 40, spindleCode: "T111", enabled: true },
      { id: "h3", label: "H3 Edge Y+ Ø8mm Dowel", orientation: "horizontal-y+", diameter: 8, offsetX: 32, offsetY: 96, maxDepth: 40, spindleCode: "T112", enabled: true },
      { id: "h4", label: "H4 Edge Y- Ø8mm Dowel", orientation: "horizontal-y-", diameter: 8, offsetX: 32, offsetY: 96, maxDepth: 40, spindleCode: "T113", enabled: true },
      { id: "h5", label: "H5 Edge X+ Ø5mm Pilot", orientation: "horizontal-x+", diameter: 5, offsetX: 64, offsetY: 96, maxDepth: 35, spindleCode: "T114", enabled: true },
      { id: "h6", label: "H6 Edge X- Ø5mm Pilot", orientation: "horizontal-x-", diameter: 5, offsetX: 64, offsetY: 96, maxDepth: 35, spindleCode: "T115", enabled: true },
    ],
  };
}

export const SYNTEC_E60_ATC_MACHINE_ID = "syntec-e60-atc-12";
export const ATC_DRILL_UNIT_MACHINE_ID = "atc-12-extension-drill-unit";

function buildFullCabinet12ToolRack(): MachineToolSlot[] {
  const allMat: PartMaterial[] = ["plywood", "mdf", "back"];
  return [
    { toolNumber: 1, toolId: "TL-01-COMP6", name: "T1 Compression Ø6mm", kind: "router", toolShape: "compression", enabled: true, diameter: 6, cuttingLength: 24, overallLength: 70, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 9, stepOverPercent: 45, spindleSpeed: 18000, feedRate: 7200, plungeRate: 3000 },
    { toolNumber: 2, toolId: "TL-02-COMP8", name: "T2 Compression Ø8mm", kind: "router", toolShape: "compression", enabled: true, diameter: 8, cuttingLength: 32, overallLength: 80, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 10, stepOverPercent: 45, spindleSpeed: 18000, feedRate: 8500, plungeRate: 3500 },
    { toolNumber: 3, toolId: "TL-03-EM12", name: "T3 End Mill Ø12.7mm", kind: "router", toolShape: "end-mill", enabled: true, diameter: 12.7, cuttingLength: 35, overallLength: 85, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 12, stepOverPercent: 40, spindleSpeed: 16000, feedRate: 6000, plungeRate: 3000 },
    { toolNumber: 4, toolId: "TL-04-DOWN4", name: "T4 Downcut End Mill Ø4mm", kind: "router", toolShape: "downcut", enabled: true, diameter: 4, cuttingLength: 18, overallLength: 60, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 6, stepOverPercent: 40, spindleSpeed: 18000, feedRate: 6000, plungeRate: 2800 },
    { toolNumber: 5, toolId: "TL-05-UP5", name: "T5 Upcut Groove Ø5mm", kind: "router", toolShape: "upcut", enabled: true, diameter: 5, cuttingLength: 22, overallLength: 65, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 6, stepOverPercent: 40, spindleSpeed: 18000, feedRate: 6000, plungeRate: 3000 },
    { toolNumber: 6, toolId: "TL-06-BALL6", name: "T6 Ball Nose Ø6mm", kind: "router", toolShape: "ball-nose", enabled: true, diameter: 6, cuttingLength: 22, overallLength: 70, rotationDir: "CW", compatibleMaterials: ["mdf", "plywood"], maxStepDown: 4, stepOverPercent: 20, spindleSpeed: 18000, feedRate: 5000, plungeRate: 2200 },
    { toolNumber: 7, toolId: "TL-07-HINGE35", name: "T7 Hinge Boring Ø35mm", kind: "drill", toolShape: "hinge-boring", enabled: true, diameter: 35, cuttingLength: 20, overallLength: 70, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 15, stepOverPercent: 100, spindleSpeed: 4500, feedRate: 1800, plungeRate: 1500 },
    { toolNumber: 8, toolId: "TL-08-DRILL5", name: "T8 Brad-Point Drill Ø5mm", kind: "drill", toolShape: "drill", enabled: true, diameter: 5, cuttingLength: 35, overallLength: 70, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 15, stepOverPercent: 100, spindleSpeed: 6000, feedRate: 2000, plungeRate: 2400 },
    { toolNumber: 9, toolId: "TL-09-GROOVE8", name: "T9 Grooving Cutter Ø8mm", kind: "router", toolShape: "grooving-cutter", enabled: true, diameter: 8, cuttingLength: 25, overallLength: 70, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 8, stepOverPercent: 45, spindleSpeed: 18000, feedRate: 6500, plungeRate: 2800 },
    { toolNumber: 10, toolId: "TL-10-DRILL10", name: "T10 Dowel/Clamp Drill Ø10mm", kind: "drill", toolShape: "drill", enabled: true, diameter: 10, cuttingLength: 40, overallLength: 75, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 18, stepOverPercent: 100, spindleSpeed: 5000, feedRate: 2000, plungeRate: 2000 },
    { toolNumber: 11, toolId: "TL-11-VBIT32", name: "T11 V-Bit 90° Ø32mm", kind: "router", toolShape: "v-bit", enabled: true, diameter: 32, cuttingLength: 16, overallLength: 65, rotationDir: "CW", compatibleMaterials: ["mdf", "plywood"], maxStepDown: 4, stepOverPercent: 25, spindleSpeed: 16000, feedRate: 4800, plungeRate: 2000 },
    { toolNumber: 12, toolId: "TL-12-SHAKER19", name: "T12 Pocket Clear Ø19.05mm", kind: "router", toolShape: "end-mill", enabled: true, diameter: 19.05, cuttingLength: 30, overallLength: 75, rotationDir: "CW", compatibleMaterials: allMat, maxStepDown: 8, stepOverPercent: 55, spindleSpeed: 16000, feedRate: 8000, plungeRate: 3000 },
  ];
}

/**
 * Machine 1 (Ready-to-run preset): Syntec E60 ATC with 12-Tool Automatic Tool Changer.
 */
export function createSyntecE60AtcPreset(id = SYNTEC_E60_ATC_MACHINE_ID): MachineToolProfile {
  const tools = buildFullCabinet12ToolRack();
  const primaryCut = tools.find((t) => t.toolNumber === 4)!;
  return {
    id,
    name: "Syntec E60 ATC (12-Tool)",
    manufacturer: "Syntec",
    controllerModel: "Syntec E60",
    machineCategory: "nesting",
    axisConfig: "3-Axis XYZ · 12-Slot Linear ATC",
    workAreaX: 2440,
    workAreaY: 1220,
    workAreaZ: 160,
    maxSpindleRpm: 24000,
    toolChangerSlots: 12,
    postDialectId: "syntec-e60-atc",
    customConfigured: true,
    controller: "syntec-atc",
    toolLibraryId: CUSTOM_CNC_TOOL_LIBRARY_ID,
    operationToolingId: ATC_OPERATION_TOOLING_RULES_ID,
    spindleSpeed: primaryCut.spindleSpeed,
    spindleSpeedConfigured: true,
    toolDiameter: primaryCut.diameter,
    maxStepDown: primaryCut.maxStepDown,
    feedRate: primaryCut.feedRate,
    plungeRate: primaryCut.plungeRate,
    rapidRate: 15000,
    tools,
    activeCutToolNumber: 4,
    activeDrillToolNumber: 8,
    supportedOperations: [
      "profile", "pocket", "drill-through", "drill-blind", "drill-hinge",
      "drill-shelf", "groove", "rabbet", "cutout", "engrave",
    ],
  };
}

/**
 * Machine 2 (Ready-to-run preset): 12-Tool ATC CNC + Extension Drill Set Unit (Boring Block).
 */
export function createAtcWithDrillUnitPreset(id = ATC_DRILL_UNIT_MACHINE_ID): MachineToolProfile {
  const tools = buildFullCabinet12ToolRack();
  const primaryCut = tools.find((t) => t.toolNumber === 2)!;
  return {
    id,
    name: "12-Tool ATC + Extension Drill Unit",
    manufacturer: "Syntec / Point-to-Point",
    controllerModel: "Syntec E60 + Boring Block",
    machineCategory: "point-to-point",
    axisConfig: "3-Axis XYZ + 12-Tool ATC + 15-Spindle Boring Block (9V/6H)",
    workAreaX: 2440,
    workAreaY: 1220,
    workAreaZ: 160,
    maxSpindleRpm: 24000,
    toolChangerSlots: 12,
    extensionDrillUnit: createDefaultExtensionDrillUnit(),
    postDialectId: "syntec-e60-atc",
    customConfigured: true,
    controller: "syntec-atc",
    toolLibraryId: CUSTOM_CNC_TOOL_LIBRARY_ID,
    operationToolingId: ATC_OPERATION_TOOLING_RULES_ID,
    spindleSpeed: primaryCut.spindleSpeed,
    spindleSpeedConfigured: true,
    toolDiameter: primaryCut.diameter,
    maxStepDown: primaryCut.maxStepDown,
    feedRate: primaryCut.feedRate,
    plungeRate: primaryCut.plungeRate,
    rapidRate: 18000,
    tools,
    activeCutToolNumber: 4,
    activeDrillToolNumber: 8,
    supportedOperations: [
      "profile", "pocket", "drill-through", "drill-blind", "drill-hinge",
      "drill-shelf", "drill-edge", "groove", "rabbet", "cutout", "engrave",
    ],
  };
}

export const BUILTIN_MACHINE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  subtitle: string;
  factory: () => MachineToolProfile;
}> = [
  {
    id: SYNTEC_E60_ATC_MACHINE_ID,
    label: "Syntec E60 ATC (12-Tool)",
    subtitle: "2440×1220mm Nesting & Routing · Syntec E60 · 12-Slot ATC",
    factory: () => createSyntecE60AtcPreset(SYNTEC_E60_ATC_MACHINE_ID),
  },
  {
    id: ATC_DRILL_UNIT_MACHINE_ID,
    label: "12-Tool ATC + Extension Drill Unit",
    subtitle: "Point-to-Point & Nesting · 12-Slot ATC + 9V/6H Multi-Spindle Boring Block",
    factory: () => createAtcWithDrillUnitPreset(ATC_DRILL_UNIT_MACHINE_ID),
  },
];

export function exportToolLibraryJson(tools: MachineToolSlot[], machineName = "CNC Tool Library"): string {
  return JSON.stringify({
    schema: "cnc-tool-library-v1",
    exportedAt: new Date().toISOString(),
    machineName,
    tools,
  }, null, 2);
}

export function importToolLibraryJson(jsonText: string): { tools: MachineToolSlot[]; error?: string } {
  try {
    const parsed = JSON.parse(jsonText);
    const rawList: unknown[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.tools)
        ? parsed.tools
        : [];
    if (!rawList.length) return { tools: [], error: "No tools array found in JSON." };
    const byNum = new Map<number, MachineToolSlot>();
    rawList.forEach((raw, idx) => {
      if (!raw || typeof raw !== "object") return;
      const r = raw as Partial<MachineToolSlot>;
      const num = Number.isInteger(r.toolNumber) && (r.toolNumber ?? 0) >= 1 && (r.toolNumber ?? 0) <= 12
        ? Number(r.toolNumber)
        : idx + 1;
      if (num < 1 || num > 12) return;
      byNum.set(num, {
        toolNumber: num,
        toolId: r.toolId ?? `TL-${String(num).padStart(2, "0")}`,
        name: String(r.name ?? `Tool ${num}`),
        kind: r.kind === "drill" ? "drill" : "router",
        toolShape: r.toolShape ?? (r.kind === "drill" ? "drill" : "end-mill"),
        enabled: r.enabled !== false,
        diameter: Number.isFinite(r.diameter) && Number(r.diameter) > 0 ? Number(r.diameter) : 6,
        cuttingLength: Number.isFinite(r.cuttingLength) ? Number(r.cuttingLength) : 25,
        overallLength: Number.isFinite(r.overallLength) ? Number(r.overallLength) : 70,
        rotationDir: r.rotationDir === "CCW" ? "CCW" : "CW",
        compatibleMaterials: Array.isArray(r.compatibleMaterials) ? r.compatibleMaterials : ["plywood", "mdf", "back"],
        maxStepDown: Number.isFinite(r.maxStepDown) && Number(r.maxStepDown) > 0 ? Number(r.maxStepDown) : 5,
        stepOverPercent: Number.isFinite(r.stepOverPercent) && Number(r.stepOverPercent) > 0 ? Number(r.stepOverPercent) : 40,
        spindleSpeed: Number.isFinite(r.spindleSpeed) && Number(r.spindleSpeed) >= 0 ? Number(r.spindleSpeed) : 15000,
        feedRate: Number.isFinite(r.feedRate) && Number(r.feedRate) > 0 ? Number(r.feedRate) : 4500,
        plungeRate: Number.isFinite(r.plungeRate) && Number(r.plungeRate) > 0 ? Number(r.plungeRate) : 1800,
      });
    });
    const normalized: MachineToolSlot[] = Array.from({ length: 12 }, (_, idx) => {
      const toolNumber = idx + 1;
      return byNum.get(toolNumber) ?? {
        toolNumber,
        toolId: `TL-${String(toolNumber).padStart(2, "0")}`,
        name: "",
        kind: "router",
        toolShape: "unknown",
        enabled: false,
        diameter: 0,
        maxStepDown: 0,
        stepOverPercent: 40,
        spindleSpeed: 0,
        feedRate: 0,
        plungeRate: 0,
      };
    });
    return { tools: normalized };
  } catch (err) {
    return { tools: [], error: err instanceof Error ? err.message : String(err) };
  }
}
