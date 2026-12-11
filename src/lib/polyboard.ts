import type {
  Banding,
  Cabinet,
  CabinetType,
  CountertopCutout,
  FittingLinkRule,
  FittingType,
  Hole,
  ManufacturingMethod,
  MethodWorkshopSnapshot,
  PanelOverride,
  Part,
  PlinthMode,
  ProjectInfo,
  RoomConfig,
  RoomLayoutPreset,
  RoomOpening,
  RoomOpeningKind,
  Settings,
  WallSegment,
} from "../types";

export const DEFAULT_METHOD_ID = "method-standard-flush";
export const WORKSHOP_METHOD_ID = "method-workshop-white";

const NO_FITTING: FittingLinkRule = { type: "none", edgeInsetMm: 37, countRule: "auto" };

export const WORKSHOP_165_SNAPSHOT: MethodWorkshopSnapshot = {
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
  plySolid: true,
};

export function defaultManufacturingMethods(): ManufacturingMethod[] {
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
        shortDividerThresholdMm: 330,
      },
      edgeRules: "carcassFrontOnly",
      edgeThicknessMm: 1,
      fittings: {
        topSide: { ...NO_FITTING },
        bottomSide: { ...NO_FITTING },
        divisionJoin: { ...NO_FITTING },
        fixedShelfJoin: { ...NO_FITTING },
        backJoin: { ...NO_FITTING },
      },
    },
    {
      id: WORKSHOP_METHOD_ID,
      name: "Workshop 16.5mm White (JSON Spec)",
      description:
        "Imported shop profile: 16.5mm Polyboard WHITE carcass, 19mm MDF, 5mm back, 33mm divider deduct, 39/32×3 shelf boring, mirrored Side L dividers.",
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
        shortDividerThresholdMm: 330,
      },
      edgeRules: "carcassFrontOnly",
      edgeThicknessMm: 1,
      fittings: {
        topSide: { ...NO_FITTING },
        bottomSide: { ...NO_FITTING },
        divisionJoin: { ...NO_FITTING },
        fixedShelfJoin: { ...NO_FITTING },
        backJoin: { ...NO_FITTING },
      },
      workshopSettings: { ...WORKSHOP_165_SNAPSHOT },
    },
    {
      id: "method-euro-minifix",
      name: "Euro Cam-Lock (Minifix + Dowel)",
      description: "Sides overpass top & bottom, 8mm grooved recessed back, Ø15 Minifix cam pockets + Ø8 dowels, levelling legs.",
      builtin: true,
      structure: {
        topPriority: "underpass",
        bottomPriority: "underpass",
        backMode: "grooved",
        backGrooveDepthMm: 8,
        backRearClearanceMm: 12,
        plinthMode: "legs",
      },
      edgeRules: "visibleSidesAndFront",
      edgeThicknessMm: 1,
      fittings: {
        topSide: { type: "minifix", edgeInsetMm: 37, countRule: "auto" },
        bottomSide: { type: "minifix", edgeInsetMm: 37, countRule: "auto" },
        divisionJoin: { type: "dowel", edgeInsetMm: 37, countRule: "2" },
        fixedShelfJoin: { type: "minifix", edgeInsetMm: 37, countRule: "2" },
        backJoin: { ...NO_FITTING },
      },
    },
    {
      id: "method-grooved-kitchen",
      name: "Heavy Overpass Kitchen",
      description: "Top & bottom overpass sides for load bearing, grooved 9mm back, Confirmat 7×50 joints, 2mm PVC edges.",
      builtin: true,
      structure: {
        topPriority: "overpass",
        bottomPriority: "overpass",
        backMode: "grooved",
        backGrooveDepthMm: 9,
        backRearClearanceMm: 14,
        plinthMode: "separate-box",
      },
      edgeRules: "allSides",
      edgeThicknessMm: 2,
      fittings: {
        topSide: { type: "confirmat", edgeInsetMm: 37, countRule: "auto" },
        bottomSide: { type: "confirmat", edgeInsetMm: 37, countRule: "auto" },
        divisionJoin: { type: "dowel", edgeInsetMm: 37, countRule: "2" },
        fixedShelfJoin: { type: "cabineo", edgeInsetMm: 37, countRule: "2" },
        backJoin: { ...NO_FITTING },
      },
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
        plinthMode: "integrated-sides",
      },
      edgeRules: "carcassFrontOnly",
      edgeThicknessMm: 0.4,
      fittings: {
        topSide: { type: "confirmat", edgeInsetMm: 37, countRule: "auto" },
        bottomSide: { type: "confirmat", edgeInsetMm: 37, countRule: "auto" },
        divisionJoin: { type: "confirmat", edgeInsetMm: 37, countRule: "2" },
        fixedShelfJoin: { type: "dowel", edgeInsetMm: 37, countRule: "2" },
        backJoin: { ...NO_FITTING },
      },
    },
  ];
}

function cleanRule(raw?: Partial<FittingLinkRule> | null, fb: FittingLinkRule = NO_FITTING): FittingLinkRule {
  const validTypes: FittingType[] = ["none", "minifix", "dowel", "confirmat", "cabineo"];
  const validRules = ["auto", "2", "3", "pitch32"] as const;
  return {
    type: validTypes.includes(raw?.type as FittingType) ? (raw!.type as FittingType) : fb.type,
    edgeInsetMm: Number.isFinite(raw?.edgeInsetMm) && (raw!.edgeInsetMm ?? 0) >= 12 ? Math.min(120, raw!.edgeInsetMm!) : fb.edgeInsetMm,
    countRule: validRules.includes(raw?.countRule as (typeof validRules)[number])
      ? (raw!.countRule as FittingLinkRule["countRule"])
      : fb.countRule,
    ...(Number.isFinite(raw?.pitchMm) && (raw!.pitchMm ?? 0) >= 32 ? { pitchMm: Math.round(raw!.pitchMm!) } : {}),
  };
}

export function migrateManufacturingMethods(raw?: Partial<ManufacturingMethod>[] | null): ManufacturingMethod[] {
  const builtins = defaultManufacturingMethods();
  const list = Array.isArray(raw) && raw.length ? raw : builtins;
  const out: ManufacturingMethod[] = [];
  const seen = new Set<string>();
  const std = builtins[0]!;
  for (const item of list) {
    if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id.trim() || seen.has(item.id)) continue;
    seen.add(item.id);
    const matchingBuiltin = builtins.find((b) => b.id === item.id) ?? std;
    const thk = item.edgeThicknessMm === 0.4 || item.edgeThicknessMm === 1 || item.edgeThicknessMm === 2
      ? item.edgeThicknessMm
      : matchingBuiltin.edgeThicknessMm;
    out.push({
      id: item.id,
      name: String(item.name ?? matchingBuiltin.name).trim() || matchingBuiltin.name,
      description: item.description ? String(item.description) : matchingBuiltin.description,
      builtin: item.builtin ?? matchingBuiltin.builtin,
      structure: {
        topPriority: item.structure?.topPriority === "overpass" ? "overpass" : "underpass",
        bottomPriority: item.structure?.bottomPriority === "overpass" ? "overpass" : "underpass",
        backMode:
          item.structure?.backMode === "grooved" ||
          item.structure?.backMode === "rabbeted" ||
          item.structure?.backMode === "inset"
            ? item.structure.backMode
            : "applied",
        backGrooveDepthMm: Number.isFinite(item.structure?.backGrooveDepthMm)
          ? Math.max(4, Math.min(14, Number(item.structure!.backGrooveDepthMm)))
          : matchingBuiltin.structure.backGrooveDepthMm,
        backRearClearanceMm: Number.isFinite(item.structure?.backRearClearanceMm)
          ? Math.max(0, Math.min(40, Number(item.structure!.backRearClearanceMm)))
          : matchingBuiltin.structure.backRearClearanceMm,
        plinthMode:
          item.structure?.plinthMode === "integrated-sides" || item.structure?.plinthMode === "legs"
            ? item.structure.plinthMode
            : "separate-box",
        dividerOppositeSideL: item.structure?.dividerOppositeSideL ?? true,
        dividerCenterY: item.structure?.dividerCenterY ?? true,
        shortDividerThresholdMm: Number.isFinite(item.structure?.shortDividerThresholdMm)
          ? Math.max(80, Math.min(1000, Number(item.structure!.shortDividerThresholdMm)))
          : 330,
      },
      edgeRules:
        item.edgeRules === "visibleSidesAndFront" || item.edgeRules === "allSides"
          ? item.edgeRules
          : "carcassFrontOnly",
      edgeThicknessMm: thk,
      fittings: {
        topSide: cleanRule(item.fittings?.topSide, matchingBuiltin.fittings.topSide),
        bottomSide: cleanRule(item.fittings?.bottomSide, matchingBuiltin.fittings.bottomSide),
        divisionJoin: cleanRule(item.fittings?.divisionJoin, matchingBuiltin.fittings.divisionJoin),
        fixedShelfJoin: cleanRule(item.fittings?.fixedShelfJoin, matchingBuiltin.fittings.fixedShelfJoin),
        backJoin: cleanRule(item.fittings?.backJoin, matchingBuiltin.fittings.backJoin),
      },
      ...(item.workshopSettings
        ? { workshopSettings: { ...item.workshopSettings } }
        : matchingBuiltin.workshopSettings
          ? { workshopSettings: { ...matchingBuiltin.workshopSettings } }
          : {}),
    });
  }
  if (!out.some((m) => m.id === DEFAULT_METHOD_ID)) out.unshift(std);
  const wsPreset = builtins.find((b) => b.id === WORKSHOP_METHOD_ID);
  if (wsPreset && !out.some((m) => m.id === WORKSHOP_METHOD_ID)) out.splice(1, 0, wsPreset);
  return out;
}

/** Snapshot current Settings + active Cabinet construction into a reusable Manufacturing Method. */
export function extractMethodFromCabinet(
  cab: Cabinet | null | undefined,
  S: Settings,
  customName?: string,
  customId?: string,
): ManufacturingMethod {
  const base = cab ? resolveCabinetMethod(cab, S) : (S.manufacturingMethods?.[0] ?? defaultManufacturingMethods()[0]!);
  const plyLib = S.plyMaterials ?? [];
  const ply = (cab?.matId ? plyLib.find((p) => p.id === cab.matId) : null) ?? plyLib.find((p) => p.id === S.defaultPlyId) ?? plyLib[0];
  const label = customName?.trim() || (cab ? `${cab.name} Method` : `Workshop ${S.bodyThk}mm Method`);
  const id = customId?.trim() || `method-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    name: label,
    description: `Captured from ${cab ? cab.name : "settings"} · ${S.bodyThk}mm body · ${S.dividerDeduct}mm div deduct · ${S.shelfHoleCenter}/${S.shelfHoleSpacing}×${S.shelfHolesPerSide} boring`,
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
      shortDividerThresholdMm: base.structure.shortDividerThresholdMm ?? 330,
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
      plySolid: ply?.solid,
    },
  };
}

export interface ImportedJsonMethodResult {
  method: ManufacturingMethod | null;
  cabinetNames: string[];
  summary: string;
  error?: string;
}

/** Extract a reusable ManufacturingMethod (with workshop settings snapshot) from an uploaded project or cabinet JSON string. */
export function extractMethodFromProjectJson(
  rawText: string,
  customName?: string,
  cabinetIndex = 0,
): ImportedJsonMethodResult {
  try {
    const clean = rawText.replace(/^\uFEFF/, "").trim();
    const parsed = JSON.parse(clean) as {
      settings?: Partial<Settings>;
      cabinets?: Cabinet[];
      name?: string;
      width?: number;
      rows?: Cabinet["rows"];
    };
    const isSingleCab = !parsed.cabinets && typeof parsed.width === "number" && Array.isArray(parsed.rows);
    const cabs: Cabinet[] = isSingleCab
      ? [parsed as unknown as Cabinet]
      : Array.isArray(parsed.cabinets)
        ? parsed.cabinets
        : [];
    const chosenCab = cabs[Math.max(0, Math.min(cabinetIndex, Math.max(0, cabs.length - 1)))] ?? cabs[0] ?? null;
    const rs = parsed.settings ?? {};
    const plyArr = Array.isArray(rs.plyMaterials) ? rs.plyMaterials : [];
    const ply = (chosenCab?.matId ? plyArr.find((p) => p.id === chosenCab.matId) : null)
      ?? plyArr.find((p) => p.id === rs.defaultPlyId)
      ?? plyArr[0];
    const bodyThk = Number.isFinite(rs.bodyThk) ? rs.bodyThk! : 16.5;
    const mdfThk = Number.isFinite(rs.mdfThk) ? rs.mdfThk! : 19;
    const backThk = Number.isFinite(rs.backThk) ? rs.backThk! : 5;
    const dividerDeduct = Number.isFinite(rs.dividerDeduct) ? rs.dividerDeduct! : bodyThk * 2;
    const shelfHoleCenter = Number.isFinite(rs.shelfHoleCenter) ? rs.shelfHoleCenter! : 39;
    const shelfHoleSpacing = Number.isFinite(rs.shelfHoleSpacing) ? rs.shelfHoleSpacing! : 32;
    const shelfHolesPerSide = Number.isFinite(rs.shelfHolesPerSide) ? rs.shelfHolesPerSide! : 3;

    const existingMethods = migrateManufacturingMethods(rs.manufacturingMethods as Partial<ManufacturingMethod>[] | undefined);
    const baseMethod =
      (chosenCab?.methodId ? existingMethods.find((m) => m.id === chosenCab.methodId) : null)
      ?? existingMethods.find((m) => m.id === rs.activeMethodId)
      ?? existingMethods[0]!;

    const autoName = customName?.trim()
      || (ply?.name ? `${ply.name} ${bodyThk}mm (JSON)` : chosenCab ? `${chosenCab.name} Method` : `Imported ${bodyThk}mm Method`);

    const method: ManufacturingMethod = {
      ...JSON.parse(JSON.stringify(baseMethod)),
      id: `method-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: autoName,
      description: `Extracted from JSON${chosenCab ? ` (${chosenCab.name})` : ""} · ${bodyThk}mm body · ${dividerDeduct}mm div deduct · ${shelfHoleCenter}/${shelfHoleSpacing}×${shelfHolesPerSide}`,
      builtin: false,
      structure: {
        ...baseMethod.structure,
        ...(chosenCab?.structureOverride ?? {}),
        dividerOppositeSideL: true,
        dividerCenterY: true,
        shortDividerThresholdMm: 330,
      },
      workshopSettings: {
        bodyThk,
        mdfThk,
        backThk,
        dividerDeduct,
        shelfHoleCenter,
        shelfHoleSpacing,
        shelfHolesPerSide,
        shelfFrontSetback: Number.isFinite(rs.shelfFrontSetback) ? rs.shelfFrontSetback! : 5,
        shelfIncrease: Number.isFinite(rs.shelfIncrease) ? rs.shelfIncrease! : 0.5,
        slotWidth: Number.isFinite(rs.slotWidth) ? rs.slotWidth! : 18.5,
        slotFromFront: Number.isFinite(rs.slotFromFront) ? rs.slotFromFront! : 80,
        kickInNesting: rs.kickInNesting ?? false,
        clampHoles: rs.clampHoles ?? false,
        bandMarkers: rs.bandMarkers ?? false,
        mdfSheet: rs.mdfSheet ?? "3050x1220",
        plyName: ply?.name ?? "Polyboard WHITE",
        plyColor: ply?.color ?? "#ffffff",
        plySolid: ply?.solid ?? true,
      },
    };
    return {
      method,
      cabinetNames: cabs.map((c, idx) => `#${idx + 1} ${c.name} (${c.width}×${c.height})`),
      summary: `${bodyThk}mm body · ${mdfThk}mm MDF · ${backThk}mm back · divDeduct ${dividerDeduct}mm · boring ${shelfHoleCenter}/${shelfHoleSpacing}×${shelfHolesPerSide}${ply?.name ? ` · ${ply.name}` : ""}`,
    };
  } catch (err) {
    return {
      method: null,
      cabinetNames: [],
      summary: "",
      error: err instanceof Error ? err.message : "Could not parse JSON file",
    };
  }
}

/** Apply a Method's workshopSettings snapshot onto active project Settings (optionally when switching into Workshop mode). */
export function applyMethodWorkshopSettings(S: Settings, method: ManufacturingMethod): Settings {
  const ws = method.workshopSettings;
  if (!ws) return S;
  let nextPlyMaterials = [...(S.plyMaterials ?? [])];
  let nextDefaultPlyId = S.defaultPlyId;
  if (ws.plyName) {
    const existing = nextPlyMaterials.find((p) => p.name.toLowerCase() === ws.plyName!.toLowerCase());
    if (existing) {
      nextDefaultPlyId = existing.id;
    } else {
      const created = {
        id: `ply-ws-${Date.now().toString(36)}`,
        name: ws.plyName,
        color: ws.plyColor || "#ffffff",
        opacity: 1,
        solid: ws.plySolid ?? true,
        grainRot: 0 as const,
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
    mdfSheet: (ws.mdfSheet as Settings["mdfSheet"]) ?? S.mdfSheet,
    plyMaterials: nextPlyMaterials,
    defaultPlyId: nextDefaultPlyId,
  };
}

export function resolveCabinetMethod(cab: Cabinet, S: Settings): ManufacturingMethod {
  const list = S.manufacturingMethods?.length ? S.manufacturingMethods : defaultManufacturingMethods();
  const base =
    list.find((m) => m.id === cab.methodId) ??
    list.find((m) => m.id === S.activeMethodId) ??
    list[0]!;
  const ov = cab.panelOverrides;
  const topPriority = ov?.["top"]?.priority ?? cab.structureOverride?.topPriority ?? base.structure.topPriority;
  const bottomPriority = ov?.["bottom"]?.priority ?? cab.structureOverride?.bottomPriority ?? base.structure.bottomPriority;
  return {
    ...base,
    structure: {
      ...base.structure,
      ...(cab.structureOverride ?? {}),
      topPriority,
      bottomPriority,
    },
  };
}

export function methodUsesCustomGeometry(method: ManufacturingMethod): boolean {
  const s = method.structure;
  return (
    s.topPriority !== "underpass" ||
    s.bottomPriority !== "underpass" ||
    s.backMode !== "applied" ||
    s.plinthMode !== "separate-box"
  );
}

export interface CarcassJointSolution {
  topOver: boolean;
  bottomOver: boolean;
  sideH: number;
  sideYOffset: number; // relative to carcass bottom (0 when underpass, T when bottom overpasses)
  topW: number;
  bottomW: number;
  insideW: number;
  depthMm: number; // usable side/top/bottom depth (from front face of carcass to rear of carcass)
  backMode: ManufacturingMethod["structure"]["backMode"];
  plinthMode: PlinthMode;
  backW: number;
  backH: number;
  backInsetFromRear: number; // 0 for applied at rear, rearClearance for grooved
  grooveDepthMm: number;
  grooveWidthMm: number;
}

export function solveCarcassJoints(
  cab: Cabinet,
  S: Settings,
  method: ManufacturingMethod,
  boxH: number,
  frontThkVal: number,
  backThkVal: number,
): CarcassJointSolution {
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
    grooveWidthMm,
  };
}

/** Deterministic edge-banding defaults governed by method.edgeRules (keeps "carcassFrontOnly" legacy identical). */
export function methodDefaultBand(
  role: "side-L" | "side-R" | "top" | "bottom" | "shelf" | "divider" | "splitter" | "sub-divider",
  method: ManufacturingMethod,
  legacyBand: Banding,
): Banding {
  if (method.edgeRules === "allSides") {
    return { top: true, bottom: true, left: true, right: true };
  }
  if (method.edgeRules === "visibleSidesAndFront") {
    if (role === "side-L" || role === "side-R") return { top: true, bottom: true, left: true, right: true };
    if (role === "top" || role === "bottom") return { top: true, bottom: false, left: true, right: true };
  }
  return { ...legacyBand };
}

/** Apply a per-panel override (banding, gauge, material, grain, front/rear insets) to a generated Part. */
export function applyPanelOverrideToPart(
  part: Part,
  cab: Cabinet,
  method: ManufacturingMethod,
  axis: "depth-w" | "depth-h" | "none" = "none",
): Part {
  const key = part.panelKey;
  const ov: PanelOverride | undefined = key ? cab.panelOverrides?.[key] : undefined;
  let next: Part = {
    ...part,
    edgeThicknessMm: ov?.edgeThicknessMm ?? part.edgeThicknessMm ?? method.edgeThicknessMm,
  };
  if (!ov) return next;
  if (ov.band) next = { ...next, band: { ...ov.band } };
  if (ov.matId !== undefined && next.material === "plywood") {
    next = { ...next, matId: ov.matId ?? undefined };
  }
  if (ov.grainLock !== undefined && ov.grainLock !== null) {
    next = { ...next, grain: ov.grainLock };
  }
  const frontIn = Number.isFinite(ov.frontInsetMm) ? Math.max(0, Math.min(200, ov.frontInsetMm!)) : 0;
  const rearIn = Number.isFinite(ov.rearInsetMm) ? Math.max(0, Math.min(200, ov.rearInsetMm!)) : 0;
  if ((frontIn > 0 || rearIn > 0) && axis !== "none") {
    if (axis === "depth-w") next = { ...next, w: Math.max(40, Math.round((next.w - frontIn - rearIn) * 10) / 10) };
    else if (axis === "depth-h") next = { ...next, h: Math.max(40, Math.round((next.h - frontIn - rearIn) * 10) / 10) };
  }
  const tags: string[] = [];
  if (ov.band) tags.push("custom banding");
  if (frontIn > 0) tags.push(`front -${frontIn}mm`);
  if (rearIn > 0) tags.push(`rear -${rearIn}mm`);
  if (tags.length) next = { ...next, note: next.note ? `${next.note} · ${tags.join(" · ")}` : tags.join(" · ") };
  return next;
}

/* ================= hardware fitting link hole generation ================= */

export function fittingPositions(spanMm: number, rule: FittingLinkRule): number[] {
  if (rule.type === "none" || spanMm < 90) return [];
  const inset = Math.max(24, Math.min(rule.edgeInsetMm || 37, spanMm / 3));
  if (rule.countRule === "2") return [inset, spanMm - inset];
  if (rule.countRule === "3") return [inset, spanMm / 2, spanMm - inset];
  if (rule.countRule === "pitch32") {
    const pitch = Math.max(32, rule.pitchMm ?? 128);
    const out: number[] = [];
    for (let x = inset; x <= spanMm - inset + 0.5; x += pitch) out.push(Math.round(x * 10) / 10);
    if (out.length < 2) return [inset, spanMm - inset];
    return out;
  }
  return spanMm >= 450 ? [inset, spanMm / 2, spanMm - inset] : [inset, spanMm - inset];
}

function pushSafeFittingHole(part: Part, x: number, y: number, dia: number, depth: number): boolean {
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
  const hole: Hole = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, dia, depth: maxDepth, kind: "fitting" };
  part.holes.push(hole);
  return true;
}

export function applyJointFittings(
  receivingSpan: Part, // e.g., Top or Bottom (before 90° rotation: w = width, h = depth)
  sidePart: Part,      // sideL or sideR (w = depth, h = height)
  edgeSide: "left" | "right",
  joinPos: "top" | "bottom",
  overpassingSpan: boolean,
  rule: FittingLinkRule,
  bodyThk: number,
  sideInvertedX: boolean, // sideR is mirrored horizontally relative to depth
) {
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
        // Top/Bottom overpasses sides: cam pocket sits on Side near top/bottom edge, screw pilot on Top/Bottom face
        const yCam = joinPos === "top" ? sidePart.h - 34 : 34;
        pushSafeFittingHole(sidePart, sx, yCam, 15, Math.min(13, bodyThk - 2));
        pushSafeFittingHole(receivingSpan, xSpanJointCenter, depthPos, 5, Math.min(11, bodyThk - 2));
      } else {
        // Sides overpass Top/Bottom: cam pocket sits inside Top/Bottom 34mm from edge, bolt pilot on Side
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

export interface FittingHardwareSummaryRow {
  item: string;
  spec: string;
  unit: string;
  qty: number;
}

export function fittingHardwareBom(cabs: Cabinet[], S: Settings): FittingHardwareSummaryRow[] {
  let minifixCount = 0;
  let dowelCount = 0;
  let confirmatCount = 0;
  let cabineoCount = 0;
  let plinthLegs = 0;

  for (const cab of cabs) {
    const qty = Math.max(1, cab.qty || 1);
    const method = resolveCabinetMethod(cab, S);
    const D = Math.max(100, cab.depth - (cab.hasFronts !== false ? S.mdfThk : 0));

    const addRule = (rule: FittingLinkRule, joints: number) => {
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
    for (const r of cab.rows) colDividers += Math.max(0, (r.columns?.length ?? 1) - 1);
    addRule(method.fittings.divisionJoin, colDividers * 2);

    if (method.structure.plinthMode === "legs" && cab.hasToeKick) {
      plinthLegs += (cab.width >= 850 ? 6 : 4) * qty;
    }
  }

  const rows: FittingHardwareSummaryRow[] = [];
  if (minifixCount > 0) rows.push({ item: "Minifix Cam-Lock + Bolt", spec: "Ø15mm cam housing + M6 bolt", unit: "pcs", qty: minifixCount });
  if (dowelCount > 0) rows.push({ item: "Wood Dowel", spec: "Ø8 × 35mm fluted beech", unit: "pcs", qty: dowelCount });
  if (confirmatCount > 0) rows.push({ item: "Confirmat Screw", spec: "7 × 50mm carcass screw", unit: "pcs", qty: confirmatCount });
  if (cabineoCount > 0) rows.push({ item: "Lamello Cabineo 12", spec: "One-piece CNC housing + M6 screw", unit: "pcs", qty: cabineoCount });
  if (plinthLegs > 0) rows.push({ item: "Adjustable Plinth Leg", spec: "100mm heavy-duty levelling foot", unit: "pcs", qty: plinthLegs });
  return rows;
}

/* ================= Room Mode presets, snapping & generated parts ================= */

export function defaultRoomConfig(preset: RoomLayoutPreset = "straight"): RoomConfig {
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
      cutouts: [],
    },
    continuousPlinth: true,
    snapToWall: true,
    snapToNeighbor: true,
    snapToGrid: true,
    snapGridMm: 25,
    cabinetClearanceMm: 0,
    showWallsIn3D: true,
    showCountertopIn3D: true,
    showDimensions: true,
  });
}

export function applyRoomPreset(preset: RoomLayoutPreset, prev?: RoomConfig): RoomConfig {
  const base = prev ?? defaultRoomConfig("straight");
  let walls: WallSegment[];
  if (preset === "l-shape") {
    walls = [
      { id: "wall-back", label: "North Wall", x1: 0, y1: 0, x2: 3600, y2: 0, height: 2400, thickness: 120 },
      { id: "wall-right", label: "East Wall", x1: 3600, y1: 0, x2: 3600, y2: 2600, height: 2400, thickness: 120 },
    ];
  } else if (preset === "u-shape") {
    walls = [
      { id: "wall-left", label: "West Wall", x1: 0, y1: 2400, x2: 0, y2: 0, height: 2400, thickness: 120 },
      { id: "wall-back", label: "North Wall", x1: 0, y1: 0, x2: 3600, y2: 0, height: 2400, thickness: 120 },
      { id: "wall-right", label: "East Wall", x1: 3600, y1: 0, x2: 3600, y2: 2400, height: 2400, thickness: 120 },
    ];
  } else if (preset === "galley") {
    walls = [
      { id: "wall-north", label: "North Wall", x1: 0, y1: 0, x2: 3600, y2: 0, height: 2400, thickness: 120 },
      { id: "wall-south", label: "South Wall", x1: 0, y1: 2200, x2: 3600, y2: 2200, height: 2400, thickness: 120 },
    ];
  } else {
    walls = [
      { id: "wall-back", label: "Back Wall", x1: 0, y1: 0, x2: 3600, y2: 0, height: 2400, thickness: 120 },
    ];
  }
  const wallIds = new Set(walls.map((w) => w.id));
  return {
    ...base,
    preset,
    walls,
    openings: (base.openings ?? []).filter((op) => wallIds.has(op.wallId)),
  };
}

export function migrateRoomConfig(raw?: Partial<RoomConfig> | null): RoomConfig {
  const def = defaultRoomConfig(raw?.preset ?? "straight");
  if (!raw || typeof raw !== "object") return def;
  const walls: WallSegment[] = Array.isArray(raw.walls) && raw.walls.length
    ? raw.walls.filter((w) => w && Number.isFinite(w.x1) && Number.isFinite(w.y1) && Number.isFinite(w.x2) && Number.isFinite(w.y2)).map((w, i) => ({
        id: w.id || `wall-${i + 1}`,
        label: w.label || `Wall ${i + 1}`,
        x1: w.x1,
        y1: w.y1,
        x2: w.x2,
        y2: w.y2,
        height: Number.isFinite(w.height) && w.height > 200 ? w.height : 2400,
        thickness: Number.isFinite(w.thickness) && w.thickness >= 20 ? w.thickness : 120,
      }))
    : def.walls;
  const wallMap = new Map(walls.map((w) => [w.id, w]));
  const openings: RoomOpening[] = Array.isArray(raw.openings)
    ? raw.openings
        .filter((op) => op && typeof op.wallId === "string" && wallMap.has(op.wallId))
        .map((op, i) => {
          const wall = wallMap.get(op.wallId)!;
          const wallLen = Math.max(100, Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1));
          const kind: RoomOpeningKind = op.kind === "window" || op.kind === "archway" ? op.kind : "door";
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
            label: op.label,
          };
        })
    : [];
  const fillers = Array.isArray(raw.fillers)
    ? raw.fillers.filter((f) => f && Number.isFinite(f.width) && f.width > 0 && Number.isFinite(f.height) && f.height > 0)
    : [];
  const ct = raw.countertop;
  return {
    preset: raw.preset ?? def.preset,
    walls,
    openings,
    fillers,
    countertop: {
      enabled: ct?.enabled ?? def.countertop.enabled,
      autoFromBase: ct?.autoFromBase ?? def.countertop.autoFromBase,
      thickness: Number.isFinite(ct?.thickness) && (ct!.thickness ?? 0) >= 10 ? ct!.thickness! : def.countertop.thickness,
      frontOverhang: Number.isFinite(ct?.frontOverhang) && (ct!.frontOverhang ?? 0) >= 0 ? ct!.frontOverhang! : def.countertop.frontOverhang,
      sideOverhang: Number.isFinite(ct?.sideOverhang) && (ct!.sideOverhang ?? 0) >= 0 ? ct!.sideOverhang! : def.countertop.sideOverhang,
      backsplashH: Number.isFinite(ct?.backsplashH) && (ct!.backsplashH ?? 0) >= 0 ? ct!.backsplashH! : def.countertop.backsplashH,
      materialName: ct?.materialName?.trim() || def.countertop.materialName,
      color: ct?.color || def.countertop.color,
      cutouts: Array.isArray(ct?.cutouts) ? ct!.cutouts : [],
    },
    continuousPlinth: raw.continuousPlinth ?? def.continuousPlinth,
    snapToWall: raw.snapToWall ?? def.snapToWall,
    snapToNeighbor: raw.snapToNeighbor ?? def.snapToNeighbor,
    snapToGrid: raw.snapToGrid ?? def.snapToGrid,
    snapGridMm: Number.isFinite(raw.snapGridMm) && (raw.snapGridMm ?? 0) >= 1 ? raw.snapGridMm : def.snapGridMm,
    cabinetClearanceMm: Number.isFinite(raw.cabinetClearanceMm) && (raw.cabinetClearanceMm ?? 0) >= 0 ? raw.cabinetClearanceMm : def.cabinetClearanceMm,
    showWallsIn3D: raw.showWallsIn3D ?? def.showWallsIn3D,
    showCountertopIn3D: raw.showCountertopIn3D ?? def.showCountertopIn3D,
    showDimensions: raw.showDimensions ?? def.showDimensions,
  };
}

export interface CountertopSlab {
  id: string;
  x: number;
  y: number; // underside elevation above floor
  z: number; // rear edge Z
  width: number;
  depth: number;
  thickness: number;
  backsplashH: number;
  cutouts: CountertopCutout[];
}

const BASE_TYPES = new Set<CabinetType>(["base", "doorBase", "sinkBase", "cooktopBase", "cornerBase", "baseDoorFixed", "L", "C", "custom"]);

/** Compute continuous countertop slabs across adjacent base cabinets aligned near y/z runs. */
export function computeAutoCountertopRuns(
  cabs: Cabinet[],
  room: RoomConfig,
): CountertopSlab[] {
  if (!room.countertop.enabled || !room.countertop.autoFromBase) return [];
  const placedBase: { x: number; z: number; w: number; h: number; d: number; cab: Cabinet }[] = [];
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

  // Group runs that sit along approximately the same Z plane (within 80mm) and within <=160mm gap horizontally
  const sorted = [...placedBase].sort((a, b) => a.x - b.x);
  const runs: (typeof placedBase)[] = [];
  for (const item of sorted) {
    const match = runs.find((run) => {
      const last = run[run.length - 1]!;
      return Math.abs(last.z - item.z) <= 80 && item.x <= last.x + last.w + 160;
    });
    if (match) match.push(item);
    else runs.push([item]);
  }

  return runs.map((run, idx) => {
    const minX = Math.min(...run.map((r) => r.x)) - room.countertop.sideOverhang;
    const maxX = Math.max(...run.map((r) => r.x + r.w)) + room.countertop.sideOverhang;
    const minZ = Math.min(...run.map((r) => r.z));
    const maxD = Math.max(...run.map((r) => r.d)) + room.countertop.frontOverhang;
    const topY = Math.max(...run.map((r) => r.h));

    const cutouts: CountertopCutout[] = [...(room.countertop.cutouts ?? [])];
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
            cabinetId: item.cab.id,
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
            cabinetId: item.cab.id,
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
      cutouts,
    };
  });
}

/** Generate cuttable Parts for Room Fillers & Countertop slabs / Backsplashes. */
export function generateRoomParts(project: ProjectInfo | undefined | null, cabs: Cabinet[], S: Settings): Part[] {
  const room = project?.room;
  if (!room) return [];
  const parts: Part[] = [];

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
      matId: mat === "plywood" ? (f.matId ?? S.defaultPlyId) : undefined,
      band: mat === "plywood" || isOak ? { top: true, bottom: true, left: true, right: true } : {},
      holes: [],
      grooves: [],
      shape: "rect",
      outline: [],
      grain: mat === "plywood" || isOak,
      note: `Room filler strip · ${Math.round(f.width)}×${Math.round(f.height)}×${thk}mm`,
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
        label: c.label,
      })),
      shape: "rect",
      outline: [],
      grain: false,
      skipNest: true,
      note: `${room.countertop.materialName} · ${slab.thickness}mm${cutList ? ` · Cutouts: ${cutList}` : ""}`,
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
        note: `${room.countertop.materialName} backsplash · ${slab.backsplashH}mm`,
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
          note: `Continuous room toe-kick strip · ${S.kickHeight}mm`,
        });
      }
    }
  }

  return parts;
}
