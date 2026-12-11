import type {
  CncOperationSpec,
  CncOperationType,
  CncPanelFace,
  CncProjectState,
  CncWorkOffset,
  ExtensionDrillSpindle,
  MachineToolProfile,
  MachineToolSlot,
  Part,
  Settings,
} from "../types";
import type { PlacedPart, Sheet } from "./nesting";
import { offsetPolygon, toolpathGeometrySignature, type Toolpath, type ToolpathSetup, type WorkOrigin } from "./toolpath";
import type { CncSimMove } from "./gcode";

export function partCanonicalKey(part: Part): string {
  const role = part.panelKey ? `${part.panelKey}:${part.name}` : part.name;
  return `${part.cabId}::${role}::${part.material}`;
}

/**
 * Pick the best tool slot on the machine for a given operation type and feature diameter/width.
 */
export function selectToolForOperation(
  profile: MachineToolProfile,
  opType: CncOperationType,
  featureDiameterOrWidth: number,
  face: CncPanelFace = "top",
): { tool: MachineToolSlot | null; drillSpindle: ExtensionDrillSpindle | null } {
  const drillUnit = profile.extensionDrillUnit;

  // 1. Extension Drill Unit spindle matching (when enabled on Machine 2 or any drill-block machine)
  if (drillUnit?.enabled) {
    if (face.startsWith("edge-") || opType === "drill-edge") {
      const axisTag =
        face === "edge-left" ? "horizontal-x+" :
        face === "edge-right" ? "horizontal-x-" :
        face === "edge-front" ? "horizontal-y+" : "horizontal-y-";
      const match =
        drillUnit.horizontalSpindles.find((s) => s.enabled && s.orientation === axisTag && Math.abs(s.diameter - featureDiameterOrWidth) <= 0.6) ??
        drillUnit.horizontalSpindles.find((s) => s.enabled && Math.abs(s.diameter - featureDiameterOrWidth) <= 0.6) ??
        drillUnit.horizontalSpindles.find((s) => s.enabled) ?? null;
      if (match) {
        const refDrill = profile.tools.find((t) => t.enabled && t.kind === "drill") ?? profile.tools[0] ?? null;
        return { tool: refDrill, drillSpindle: match };
      }
    }
    if (opType === "drill-hinge" || opType === "drill-shelf" || opType === "drill-blind" || opType === "drill-through") {
      const vMatch = drillUnit.verticalSpindles.find(
        (s) => s.enabled && Math.abs(s.diameter - featureDiameterOrWidth) <= 0.5,
      );
      if (vMatch) {
        const refDrill =
          profile.tools.find((t) => t.enabled && t.kind === "drill" && Math.abs(t.diameter - vMatch.diameter) <= 0.5) ??
          profile.tools.find((t) => t.enabled && t.kind === "drill") ??
          profile.tools[0] ?? null;
        return { tool: refDrill, drillSpindle: vMatch };
      }
    }
  }

  const enabled = profile.tools.filter((t) => t.enabled);

  if (opType === "drill-hinge") {
    const hingeTool =
      enabled.find((t) => t.toolShape === "hinge-boring" && Math.abs(t.diameter - featureDiameterOrWidth) <= 1) ??
      enabled.find((t) => t.kind === "drill" && Math.abs(t.diameter - 35) <= 1);
    if (hingeTool) return { tool: hingeTool, drillSpindle: null };
  }

  if (opType === "drill-shelf" || opType === "drill-blind" || opType === "drill-through") {
    const exactDrill = enabled.find((t) => t.kind === "drill" && Math.abs(t.diameter - featureDiameterOrWidth) <= 0.35);
    if (exactDrill) return { tool: exactDrill, drillSpindle: null };
    const smallerRouter = enabled
      .filter((t) => t.kind === "router" && t.diameter > 0 && t.diameter <= featureDiameterOrWidth + 0.05)
      .sort((a, b) => b.diameter - a.diameter)[0];
    if (smallerRouter) return { tool: smallerRouter, drillSpindle: null };
  }

  if (opType === "groove" || opType === "rabbet") {
    const groover =
      enabled.find((t) => t.toolShape === "grooving-cutter" && t.diameter <= featureDiameterOrWidth + 0.05) ??
      enabled.find((t) => t.toolNumber === 5 && t.diameter <= featureDiameterOrWidth + 0.05) ??
      enabled
        .filter((t) => t.kind === "router" && t.diameter > 0 && t.diameter <= featureDiameterOrWidth + 0.05)
        .sort((a, b) => b.diameter - a.diameter)[0];
    if (groover) return { tool: groover, drillSpindle: null };
  }

  if (opType === "engrave") {
    const vbit = enabled.find((t) => t.toolShape === "v-bit") ?? enabled.find((t) => t.kind === "router" && t.diameter <= 6);
    if (vbit) return { tool: vbit, drillSpindle: null };
  }

  const activeCut =
    enabled.find((t) => t.toolNumber === profile.activeCutToolNumber && t.kind === "router") ??
    enabled.find((t) => t.kind === "router") ??
    profile.tools.find((t) => t.toolNumber === profile.activeCutToolNumber) ??
    profile.tools[0] ??
    null;
  return { tool: activeCut, drillSpindle: null };
}

/**
 * Automatically extract canonical MachiningOperation specs from real Part geometry.
 * Applies user overrides and attaches manual operations while detecting geometry changes.
 */
export function recognizePartOperations(
  part: Part,
  profile: MachineToolProfile,
  settings: Settings,
  cncState?: CncProjectState,
): CncOperationSpec[] {
  const partKey = partCanonicalKey(part);
  const sig = toolpathGeometrySignature(part);
  const savedSig = cncState?.partGeometrySignatures?.[partKey];
  const isOutdated = Boolean(savedSig && savedSig !== sig);
  const overrides = cncState?.operationOverrides ?? {};
  const grooveDefaultDepth = settings.cncSimulation?.grooveDepth ?? 8;

  const ops: CncOperationSpec[] = [];

  const applyOverride = (op: CncOperationSpec): CncOperationSpec => {
    const ov = overrides[op.id];
    if (!ov) return op;
    return {
      ...op,
      ...ov,
      outdated: isOutdated,
    };
  };

  // 1. Holes: Hinge cups, shelf pins, drawer slide bores, fitting bores, through/blind
  part.holes.forEach((hole, index) => {
    const isHinge = hole.kind === "hinge" || Math.abs(hole.dia - 35) <= 1;
    const isShelf = hole.kind === "shelf";
    const isFitting = hole.kind === "fitting";
    const isThrough = hole.depth >= part.thickness - 0.1;

    // Detect edge-fitting candidate only when explicitly near edge & machine has horizontal spindles
    const opType: CncOperationType = isHinge
      ? "drill-hinge"
      : isShelf
        ? "drill-shelf"
        : isThrough
          ? "drill-through"
          : "drill-blind";

    const { tool, drillSpindle } = selectToolForOperation(profile, opType, hole.dia, "top");
    const toolNumber = tool?.toolNumber ?? profile.activeDrillToolNumber ?? profile.activeCutToolNumber;
    const dia = drillSpindle ? drillSpindle.diameter : (tool?.diameter || hole.dia);
    const stepDown = (tool?.maxStepDown && tool.maxStepDown > 0) ? tool.maxStepDown : Math.max(3, profile.maxStepDown || 5);
    const feed = tool?.feedRate && tool.feedRate > 0 ? tool.feedRate : Math.max(600, profile.feedRate || 2400);
    const plunge = drillSpindle
      ? profile.extensionDrillUnit?.plungeRate ?? 2000
      : tool?.plungeRate && tool.plungeRate > 0 ? tool.plungeRate : Math.max(300, profile.plungeRate || 1200);
    const rpm = drillSpindle
      ? profile.extensionDrillUnit?.rpm ?? 4500
      : tool?.spindleSpeed && tool.spindleSpeed > 0 ? tool.spindleSpeed : Math.max(1000, profile.spindleSpeed || 15000);

    const kindLabel = isHinge
      ? "Hinge Cup Ø35"
      : isShelf
        ? `Shelf Pin Ø${hole.dia}`
        : isFitting
          ? `Fitting Ø${hole.dia}`
          : hole.kind === "slide"
            ? `Slide Bore Ø${hole.dia}`
            : `Bore Ø${hole.dia}`;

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
      center: [hole.x, hole.y],
    }));
  });

  // 2. Grooves / Back dados / Linear slots
  part.grooves.forEach((groove, index) => {
    const isBackGroove = groove.kind === "back-groove";
    const isSlot = groove.kind === "slot";
    const { tool } = selectToolForOperation(profile, "groove", groove.width, "top");
    const toolNumber = tool?.toolNumber ?? profile.activeCutToolNumber;
    const stepDown = (tool?.maxStepDown && tool.maxStepDown > 0) ? tool.maxStepDown : Math.max(3, profile.maxStepDown || 5);
    const feed = tool?.feedRate && tool.feedRate > 0 ? tool.feedRate : Math.max(600, profile.feedRate || 3000);
    const plunge = tool?.plungeRate && tool.plungeRate > 0 ? tool.plungeRate : Math.max(300, profile.plungeRate || 1200);
    const rpm = tool?.spindleSpeed && tool.spindleSpeed > 0 ? tool.spindleSpeed : Math.max(1000, profile.spindleSpeed || 15000);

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
      grooveWidth: groove.width,
    }));
  });

  // 3. Internal Cutouts
  (part.cutouts ?? []).forEach((cutout, index) => {
    const { tool } = selectToolForOperation(profile, "cutout", cutout.diameter ?? Math.min(cutout.width ?? 20, cutout.height ?? 20), "top");
    const toolNumber = tool?.toolNumber ?? profile.activeCutToolNumber;
    const stepDown = (tool?.maxStepDown && tool.maxStepDown > 0) ? tool.maxStepDown : Math.max(3, profile.maxStepDown || 5);
    const feed = tool?.feedRate && tool.feedRate > 0 ? tool.feedRate : Math.max(600, profile.feedRate || 3000);
    const plunge = tool?.plungeRate && tool.plungeRate > 0 ? tool.plungeRate : Math.max(300, profile.plungeRate || 1200);
    const rpm = tool?.spindleSpeed && tool.spindleSpeed > 0 ? tool.spindleSpeed : Math.max(1000, profile.spindleSpeed || 15000);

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
      diameter: cutout.shape === "circle" ? (cutout.diameter ?? 20) : (cutout.diameter ?? tool?.diameter ?? 4),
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
      ...(cutout.shape === "circle"
        ? { center: [cutout.x, cutout.y] }
        : {
            rect: { x: cutout.x, y: cutout.y, width: cutout.width ?? 40, height: cutout.height ?? 30 },
            points: [
              [cutout.x, cutout.y],
              [cutout.x + (cutout.width ?? 40), cutout.y],
              [cutout.x + (cutout.width ?? 40), cutout.y + (cutout.height ?? 30)],
              [cutout.x, cutout.y + (cutout.height ?? 30)],
            ],
            closed: true,
          }),
    }));
  });

  // 4. Outer Contour Profile
  const outline: [number, number][] =
    part.shape === "poly" && part.outline.length > 2
      ? part.outline
      : [[0, 0], [part.w, 0], [part.w, part.h], [0, part.h]];
  const { tool: cutTool } = selectToolForOperation(profile, "profile", part.w, "top");
  const cutToolNumber = cutTool?.toolNumber ?? profile.activeCutToolNumber;
  const cutStepDown = (cutTool?.maxStepDown && cutTool.maxStepDown > 0) ? cutTool.maxStepDown : Math.max(3, profile.maxStepDown || 6);
  const cutFeed = cutTool?.feedRate && cutTool.feedRate > 0 ? cutTool.feedRate : Math.max(600, profile.feedRate || 4500);
  const cutPlunge = cutTool?.plungeRate && cutTool.plungeRate > 0 ? cutTool.plungeRate : Math.max(300, profile.plungeRate || 1800);
  const cutRpm = cutTool?.spindleSpeed && cutTool.spindleSpeed > 0 ? cutTool.spindleSpeed : Math.max(1000, profile.spindleSpeed || 15000);

  ops.push(applyOverride({
    id: `${partKey}::profile`,
    featureId: "profile",
    partKey,
    partName: part.name,
    cabId: part.cabId,
    cabName: part.cabName,
    partGeometrySignature: sig,
    label: `Outer Contour (${Math.round(part.w)}×${Math.round(part.h)}mm)`,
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
    closed: true,
  }));

  // 5. Append user custom operations for this part
  const custom = cncState?.customOperations?.[partKey] ?? [];
  for (const cOp of custom) {
    ops.push(applyOverride({
      ...cOp,
      partKey,
      partName: part.name,
      cabId: part.cabId,
      cabName: part.cabName,
      partGeometrySignature: sig,
      outdated: Boolean(cOp.partGeometrySignature && cOp.partGeometrySignature !== sig),
    }));
  }

  return ops;
}

const FONT_GLYPHS: Record<string, [number, number][][]> = {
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
  "-": [[[0.2, 0.5], [0.8, 0.5]]],
};

function generateEngravingPolylines(text: string, originX: number, originY: number, heightMm = 14): [number, number][][] {
  const strokes: [number, number][][] = [];
  const charW = heightMm * 0.65;
  const advance = heightMm * 0.92;
  const clean = text.toUpperCase().slice(0, 24);
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === " ") continue;
    const glyph = FONT_GLYPHS[ch] ?? FONT_GLYPHS["-"];
    const gx = originX + i * advance;
    for (const seg of glyph) {
      strokes.push(seg.map(([nx, ny]) => [gx + nx * charW, originY + ny * heightMm] as [number, number]));
    }
  }
  return strokes;
}

/**
 * Generate real Toolpath[] geometry for any single CncOperationSpec (Point-to-Point & editor mode).
 */
export function generateOperationToolpaths(
  op: CncOperationSpec,
  part: Part,
  profile: MachineToolProfile,
): Toolpath[] {
  if (!op.enabled) return [];
  const tool = profile.tools.find((t) => t.toolNumber === op.toolNumber);
  const toolDia = Math.max(0.5, tool?.diameter || op.diameter || 4);
  const stepOverMm = Math.max(0.4, toolDia * ((op.stepOverPercent || 40) / 100));

  if (op.type === "drill-through" || op.type === "drill-blind" || op.type === "drill-hinge" || op.type === "drill-shelf") {
    const c = op.center ?? [part.w / 2, part.h / 2];
    const targetDia = Math.max(0.5, op.diameter);
    if (op.drillSpindleId || (tool?.kind === "drill" && Math.abs(toolDia - targetDia) <= 0.6) || targetDia <= toolDia + 0.2) {
      return [{
        id: op.id,
        kind: "hole",
        center: c,
        radius: 0,
        closed: false,
        toolNumber: op.toolNumber,
        toolDiameter: op.drillSpindleId ? targetDia : toolDia,
        depth: op.depth,
      }];
    }
    // Pocket clear larger hole with smaller router bit
    const outerRadius = Math.max(0.1, (targetDia - toolDia) / 2);
    const out: Toolpath[] = [];
    for (let r = outerRadius; r > 0.05; r -= stepOverMm) {
      out.push({
        id: `${op.id}-ring-${out.length + 1}`,
        kind: "hole",
        center: c,
        radius: Number(r.toFixed(3)),
        closed: true,
        toolNumber: op.toolNumber,
        toolDiameter: toolDia,
        depth: op.depth,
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
      depth: op.depth,
    });
    return out;
  }

  if (op.type === "drill-edge") {
    const pos = op.edgePositionMm ?? part.h / 2;
    const edgePt: [number, number] =
      op.face === "edge-left" ? [0, pos] :
      op.face === "edge-right" ? [part.w, pos] :
      op.face === "edge-back" ? [pos, part.h] : [pos, 0];
    return [{
      id: op.id,
      kind: "hole",
      center: op.center ?? edgePt,
      radius: 0,
      closed: false,
      toolNumber: op.toolNumber,
      toolDiameter: op.diameter,
      depth: op.depth,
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
    const lanes: Toolpath[] = [];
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
        depth: op.depth,
      });
      if (clampedY >= y2 - 1e-4) break;
      passY += stepOverMm;
      dir *= -1;
    }
    // Finish perimeter of pocket
    lanes.push({
      id: `${op.id}-finish`,
      kind: "cutout",
      points: [[x1, y1], [x2, y1], [x2, y2], [x1, y2]],
      closed: true,
      toolNumber: op.toolNumber,
      toolDiameter: toolDia,
      depth: op.depth,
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
    const laneCount = halfExtra <= 0.05 ? 1 : Math.max(2, Math.ceil((halfExtra * 2) / stepOverMm) + 1);
    return Array.from({ length: laneCount }, (_, idx) => {
      const off = laneCount === 1 ? 0 : -halfExtra + (idx / (laneCount - 1)) * (halfExtra * 2);
      return {
        id: `${op.id}-pass-${idx + 1}`,
        kind: "groove" as const,
        points: [[sx + nx * off, sy + ny * off], [ex + nx * off, ey + ny * off]],
        closed: false,
        toolNumber: op.toolNumber,
        toolDiameter: toolDia,
        depth: op.depth,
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
        depth: op.depth,
      }];
    }
    const pts = op.points ?? (op.rect ? [
      [op.rect.x, op.rect.y],
      [op.rect.x + op.rect.width, op.rect.y],
      [op.rect.x + op.rect.width, op.rect.y + op.rect.height],
      [op.rect.x, op.rect.y + op.rect.height],
    ] : []);
    if (pts.length < 3) return [];
    const compOffset = op.compensation === "center" ? 0 : -(toolDia / 2);
    const finalPts = compOffset === 0 ? pts : (offsetPolygon(pts, compOffset) ?? pts);
    return [{
      id: op.id,
      kind: "cutout",
      points: finalPts.length >= 3 ? finalPts : pts,
      closed: true,
      toolNumber: op.toolNumber,
      toolDiameter: toolDia,
      depth: op.depth,
    }];
  }

  if (op.type === "engrave") {
    const start = op.center ?? [Math.min(part.w * 0.2, 40), Math.min(part.h * 0.5, 40)];
    const strokes = generateEngravingPolylines(op.engraveText || part.name, start[0], start[1], 14);
    return strokes.map((stroke, idx) => ({
      id: `${op.id}-stroke-${idx + 1}`,
      kind: "groove" as const,
      points: stroke,
      closed: false,
      toolNumber: op.toolNumber,
      toolDiameter: Math.min(toolDia, 2),
      depth: Math.max(0.3, Math.min(2, op.depth)),
    }));
  }

  if (op.type === "profile") {
    const pts = op.points && op.points.length >= 3
      ? op.points
      : [[0, 0], [part.w, 0], [part.w, part.h], [0, part.h]] as [number, number][];
    const outward =
      op.compensation === "center" || op.compensation === "controller-g41" || op.compensation === "controller-g42"
        ? 0
        : op.compensation === "computer-right"
          ? -(toolDia / 2)
          : toolDia / 2;
    const compensated = outward === 0 ? pts : (offsetPolygon(pts, outward) ?? pts);
    const directed = op.cutDirection === "climb" ? [...compensated].reverse() : compensated;
    return [{
      id: op.id,
      kind: "profile",
      points: directed,
      closed: true,
      toolNumber: op.toolNumber,
      toolDiameter: toolDia,
      depth: op.depth,
    }];
  }

  return [];
}

/**
 * Re-nest unlocked parts on a sheet around locked parts in place without overlap.
 */
export function reNestUnlockedPartsOnSheet(
  sheet: Sheet,
  lockedPartIndices: Set<number>,
  partClearance: number,
  margin: number,
  origin: WorkOrigin = "bottom-left",
  clampAxis: "X" | "Y" = "X",
): { sheet: Sheet; unplacedIndices: number[] } {
  const locked = sheet.placed.map((p, idx) => ({ p, idx })).filter(({ idx }) => lockedPartIndices.has(idx));
  const unlocked = sheet.placed.map((p, idx) => ({ p, idx })).filter(({ idx }) => !lockedPartIndices.has(idx));

  const minX = (origin.includes("left") && clampAxis === "X") ? Math.max(0, 25 - margin) : 0;
  const minY = (origin.includes("bottom") && clampAxis === "Y") ? Math.max(0, 25 - margin) : 0;
  const maxX = Math.max(minX + 10, sheet.sheetW - margin * 2);
  const maxY = Math.max(minY + 10, sheet.sheetH - margin * 2);
  const clr = Math.max(2, partClearance);

  const placedOut: PlacedPart[] = new Array(sheet.placed.length);
  for (const { p, idx } of locked) {
    placedOut[idx] = { ...p };
  }

  const occupied: { x: number; y: number; w: number; h: number }[] = locked.map(({ p }) => ({
    x: p.x,
    y: p.y,
    w: p.w,
    h: p.h,
  }));

  const unplacedIndices: number[] = [];
  // Sort unlocked largest area first
  unlocked.sort((a, b) => (b.p.w * b.p.h) - (a.p.w * a.p.h));

  const hitsAny = (x: number, y: number, w: number, h: number) =>
    occupied.some(
      (o) =>
        x < o.x + o.w + clr - 1e-4 &&
        x + w + clr - 1e-4 > o.x &&
        y < o.y + o.h + clr - 1e-4 &&
        y + h + clr - 1e-4 > o.y,
    );

  for (const { p, idx } of unlocked) {
    const orientations: { w: number; h: number; rotated: boolean }[] = [
      { w: p.w, h: p.h, rotated: p.rotated },
    ];
    if (!p.part.grain && p.w !== p.h) {
      orientations.push({ w: p.h, h: p.w, rotated: !p.rotated });
    }
    // Candidate coordinates from bottom-left & occupied boundaries
    const xs = Array.from(new Set([minX, ...occupied.map((o) => o.x + o.w + clr)])).sort((a, b) => a - b);
    const ys = Array.from(new Set([minY, ...occupied.map((o) => o.y + o.h + clr)])).sort((a, b) => a - b);

    let chosen: { x: number; y: number; w: number; h: number; rotated: boolean } | null = null;
    for (const cy of ys) {
      for (const cx of xs) {
        for (const o of orientations) {
          if (cx + o.w > maxX + 1e-4 || cy + o.h > maxY + 1e-4) continue;
          if (!hitsAny(cx, cy, o.w, o.h)) {
            chosen = { x: Number(cx.toFixed(2)), y: Number(cy.toFixed(2)), w: o.w, h: o.h, rotated: o.rotated };
            break;
          }
        }
        if (chosen) break;
      }
      if (chosen) break;
    }

    if (chosen) {
      placedOut[idx] = { ...p, ...chosen };
      occupied.push({ x: chosen.x, y: chosen.y, w: chosen.w, h: chosen.h });
    } else {
      // Preserve prior position if couldn't pack tighter without collision, and flag unplaced
      placedOut[idx] = { ...p };
      unplacedIndices.push(idx);
    }
  }

  return {
    sheet: {
      ...sheet,
      placed: placedOut,
      strategy: `${sheet.strategy.replace(/\+locked$/, "")}+locked`,
    },
    unplacedIndices,
  };
}

export interface PointToPointProgramOutput {
  program: string;
  moves: CncSimMove[];
  paths: Toolpath[];
  estimatedSeconds: number;
  issues: string[];
  extension: string;
}

/**
 * Generate a complete NC G-code program & synchronized simulation moves for a single panel
 * in Point-to-Point CNC mode (including Extension Drill Set Unit & horizontal edge boring).
 */
export function generatePointToPointProgram(
  part: Part,
  operations: CncOperationSpec[],
  profile: MachineToolProfile,
  setup: Pick<ToolpathSetup, "safeZ" | "origin">,
  options: {
    workOffset?: CncWorkOffset;
    useCannedDrill?: boolean;
    machineHomeX?: number;
    machineHomeY?: number;
    machineParkZ?: number;
  } = {},
): PointToPointProgramOutput {
  const activeOps = operations.filter((o) => o.enabled);
  const paths: Toolpath[] = [];
  const pathToOp = new Map<string, CncOperationSpec>();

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
      extension: profile.controller === "syntec-atc" || profile.controller === "artcam-atc" ? ".TXT" : ".nc",
    };
  }

  const workOffset = options.workOffset ?? profile.defaultWorkOffset ?? "G54";
  const isSyntec = profile.controller === "syntec-atc" || profile.controller === "artcam-atc";
  const safeZ = Math.max(setup.safeZ, isSyntec ? part.thickness + 10 : 5);
  const homeX = options.machineHomeX ?? profile.homeX ?? 0;
  const homeY = options.machineHomeY ?? profile.homeY ?? (isSyntec ? 3060 : 0);
  const parkZ = Math.max(part.thickness + 10, options.machineParkZ ?? profile.parkZ ?? safeZ);
  const rapidRate = profile.rapidRate > 0 ? profile.rapidRate : 10000;
  const drillUnit = profile.extensionDrillUnit;

  const lines: string[] = [];
  const moves: CncSimMove[] = [];
  let cur: [number, number, number] = [0, 0, safeZ];
  let totalSeconds = 0;

  const emit = (text: string) => {
    lines.push(text);
    return lines.length;
  };
  const pushMove = (
    lineNumber: number,
    kind: CncSimMove["kind"],
    opKind: CncSimMove["operationKind"],
    opId: string,
    toolNumber: number,
    toolDiameter: number,
    passNumber: number,
    totalPasses: number,
    to: [number, number, number],
    feedRate: number,
  ) => {
    const dist = Math.hypot(to[0] - cur[0], to[1] - cur[1], to[2] - cur[2]);
    if (dist > 1e-6) {
      const effFeed = kind === "rapid" || kind === "retract" ? rapidRate : Math.max(100, feedRate);
      totalSeconds += (dist / effFeed) * 60;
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
        distanceMm: dist,
      });
    }
    cur = [...to];
  };

  const toMach = (pt: [number, number]): [number, number] => {
    const mx = setup.origin.includes("right") ? part.w - pt[0] : pt[0];
    const my = setup.origin.includes("top") ? part.h - pt[1] : pt[1];
    return [mx, my];
  };
  const xyFmt = (val: number) => (isSyntec ? val.toFixed(4) : val.toFixed(3));
  const zOut = (topRelZ: number) =>
    isSyntec ? (part.thickness + topRelZ).toFixed(4) : topRelZ.toFixed(3);
  const cleanComment = (s: string) => s.replace(/[()]/g, "").trim();

  if (isSyntec) {
    emit(`(${cleanComment(`${part.cabName} - ${part.name}`)})`);
    emit(`(STOCK) (X=${part.w.toFixed(3)}, Y=${part.h.toFixed(3)}, Z=${part.thickness.toFixed(3)})`);
    if (drillUnit?.enabled) {
      emit(`(EXTENSION DRILL UNIT ACTIVE: ${cleanComment(drillUnit.unitName)})`);
    }
    emit(`G90 G80 ${workOffset}`);
  } else {
    emit(`(POINT-TO-POINT CNC PROGRAM · ${part.cabName} - ${part.name})`);
    emit(`(MACHINE: ${profile.name} · CONTROLLER: ${profile.controllerModel ?? profile.controller})`);
    emit(`(PANEL) (X=${part.w.toFixed(2)}, Y=${part.h.toFixed(2)}, Z=${part.thickness.toFixed(2)})`);
    if (drillUnit?.enabled) {
      emit(`(EXTENSION DRILL UNIT ACTIVE: ${drillUnit.unitName})`);
    }
    emit(`G21`);
    emit(`G90 G80 ${workOffset}`);
    emit(`G0 Z${zOut(safeZ)}`);
  }

  // Group by tool / drill-spindle selector while keeping inside features before outside contour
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

  for (const path of orderedPaths) {
    const op = pathToOp.get(path.id);
    if (!op) continue;
    const spindle = op.drillSpindleId && drillUnit?.enabled
      ? [...drillUnit.verticalSpindles, ...drillUnit.horizontalSpindles].find((s) => s.id === op.drillSpindleId)
      : undefined;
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

    // Edge drilling move
    if (op.type === "drill-edge" && path.center) {
      const halfZ = -part.thickness / 2;
      const retractLine = emit(`G0 Z${zOut(safeZ)}`);
      pushMove(retractLine, "retract", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [cur[0], cur[1], safeZ], rapidRate);
      const approachOffset = op.face === "edge-left" ? -15 : op.face === "edge-right" ? 15 : 0;
      const approachYOffset = op.face === "edge-front" ? -15 : op.face === "edge-back" ? 15 : 0;
      const appPt: [number, number] = [path.center[0] + approachOffset, path.center[1] + approachYOffset];
      const [ax, ay] = toMach(appPt);
      const lApp = emit(`(EDGE BORE ${op.face.toUpperCase()} D${op.diameter} x ${depth.toFixed(1)}mm)`);
      emit(`G0 X${xyFmt(ax)} Y${xyFmt(ay)} Z${zOut(halfZ)}`);
      pushMove(lApp + 1, "rapid", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [appPt[0], appPt[1], halfZ], rapidRate);
      const boreTargetX = op.face === "edge-left" ? path.center[0] + depth : op.face === "edge-right" ? path.center[0] - depth : path.center[0];
      const boreTargetY = op.face === "edge-front" ? path.center[1] + depth : op.face === "edge-back" ? path.center[1] - depth : path.center[1];
      const [bx, by] = toMach([boreTargetX, boreTargetY]);
      const lCut = emit(`G1 X${xyFmt(bx)} Y${xyFmt(by)} F${Math.round(op.plungeRate)}`);
      pushMove(lCut, "plunge", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [boreTargetX, boreTargetY, halfZ], op.plungeRate);
      const lOut = emit(`G0 X${xyFmt(ax)} Y${xyFmt(ay)}`);
      pushMove(lOut, "retract", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [appPt[0], appPt[1], halfZ], rapidRate);
      const lUp = emit(`G0 Z${zOut(safeZ)}`);
      pushMove(lUp, "retract", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [appPt[0], appPt[1], safeZ], rapidRate);
      continue;
    }

    // Direct vertical drill
    if (path.center && path.radius === 0) {
      const [mx, my] = toMach(path.center);
      const lClr = emit(`G0 Z${zOut(safeZ)}`);
      pushMove(lClr, "retract", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [cur[0], cur[1], safeZ], rapidRate);
      const lRap = emit(`G0 X${xyFmt(mx)} Y${xyFmt(my)}`);
      pushMove(lRap, "rapid", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [path.center[0], path.center[1], safeZ], rapidRate);
      if (options.useCannedDrill !== false && !isSyntec) {
        const peck = depth > stepDown;
        const cmd = peck
          ? `G83 X${xyFmt(mx)} Y${xyFmt(my)} Z${zOut(-depth)} R${zOut(2)} Q${stepDown.toFixed(2)} F${Math.round(op.plungeRate)}`
          : `G81 X${xyFmt(mx)} Y${xyFmt(my)} Z${zOut(-depth)} R${zOut(2)} F${Math.round(op.plungeRate)}`;
        const lDrill = emit(cmd);
        pushMove(lDrill, "plunge", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [path.center[0], path.center[1], -depth], op.plungeRate);
        emit(`G80`);
      } else {
        const lPlunge = emit(`G1 Z${zOut(-depth)} F${Math.round(op.plungeRate)}`);
        pushMove(lPlunge, "plunge", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [path.center[0], path.center[1], -depth], op.plungeRate);
      }
      const lRet = emit(`G0 Z${zOut(safeZ)}`);
      pushMove(lRet, "retract", "hole", op.id, op.toolNumber, op.diameter, 1, 1, [path.center[0], path.center[1], safeZ], rapidRate);
      continue;
    }

    // Circle or polyline contour / groove / pocket
    const pts: [number, number][] = path.center && path.radius != null && path.radius > 0
      ? Array.from({ length: 33 }, (_, i) => {
          const a = (i / 32) * Math.PI * 2;
          return [path.center![0] + Math.cos(a) * path.radius!, path.center![1] + Math.sin(a) * path.radius!] as [number, number];
        })
      : (path.closed && (path.points?.length ?? 0) > 2 ? [...path.points!, path.points![0]] : path.points ?? []);
    if (!pts.length) continue;

    if (op.compensation === "controller-g41") emit(`G41 D${op.toolNumber}`);
    else if (op.compensation === "controller-g42") emit(`G42 D${op.toolNumber}`);

    for (let pIdx = 0; pIdx < passes; pIdx++) {
      const passNumber = pIdx + 1;
      const passDepth = Math.min(depth, (passNumber / passes) * depth);
      const [sx, sy] = toMach(pts[0]);
      const lClr = emit(`G0 Z${zOut(safeZ)}`);
      pushMove(lClr, "retract", path.kind, op.id, op.toolNumber, path.toolDiameter, passNumber, passes, [cur[0], cur[1], safeZ], rapidRate);
      const lRap = emit(`G0 X${xyFmt(sx)} Y${xyFmt(sy)}`);
      pushMove(lRap, "rapid", path.kind, op.id, op.toolNumber, path.toolDiameter, passNumber, passes, [pts[0][0], pts[0][1], safeZ], rapidRate);

      if (op.entryStrategy === "ramp" && pts.length >= 2) {
        const [rx, ry] = toMach(pts[1]);
        const lDown = emit(`G1 X${xyFmt(rx)} Y${xyFmt(ry)} Z${zOut(-passDepth)} F${Math.round(op.feedRate)}`);
        pushMove(lDown, "ramp", path.kind, op.id, op.toolNumber, path.toolDiameter, passNumber, passes, [pts[1][0], pts[1][1], -passDepth], op.feedRate);
        const lBack = emit(`G1 X${xyFmt(sx)} Y${xyFmt(sy)} F${Math.round(op.feedRate)}`);
        pushMove(lBack, "cut", path.kind, op.id, op.toolNumber, path.toolDiameter, passNumber, passes, [pts[0][0], pts[0][1], -passDepth], op.feedRate);
      } else {
        const lPlunge = emit(`G1 Z${zOut(-passDepth)} F${Math.round(op.plungeRate)}`);
        pushMove(lPlunge, "plunge", path.kind, op.id, op.toolNumber, path.toolDiameter, passNumber, passes, [pts[0][0], pts[0][1], -passDepth], op.plungeRate);
      }

      for (let i = 1; i < pts.length; i++) {
        const [mx, my] = toMach(pts[i]);
        const lCut = emit(
          isSyntec && i > 1
            ? `X${xyFmt(mx)} Y${xyFmt(my)} Z${zOut(-passDepth)}`
            : `G1 X${xyFmt(mx)} Y${xyFmt(my)} Z${zOut(-passDepth)} F${Math.round(op.feedRate)}`,
        );
        pushMove(lCut, "cut", path.kind, op.id, op.toolNumber, path.toolDiameter, passNumber, passes, [pts[i][0], pts[i][1], -passDepth], op.feedRate);
      }
    }

    if (op.compensation === "controller-g41" || op.compensation === "controller-g42") emit(`G40`);
    const lEndRet = emit(`G0 Z${zOut(safeZ)}`);
    pushMove(lEndRet, "retract", path.kind, op.id, op.toolNumber, path.toolDiameter, passes, passes, [cur[0], cur[1], safeZ], rapidRate);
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
    extension: isSyntec ? ".TXT" : ".nc",
  };
}
