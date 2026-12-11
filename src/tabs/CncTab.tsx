import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  Wand2,
  Wrench,
} from "lucide-react";
import type {
  Cabinet,
  CncController,
  CncHoldDownMode,
  CncOperationSpec,
  CncOperationType,
  CncPanelFace,
  CncParkMode,
  CncProjectState,
  CncWorkOffset,
  CncWorkflowMode,
  PanelItem,
  ProjectInfo,
  Settings,
} from "../types";
import {
  allPartsMerged,
  type CutListOverrides,
  type GrainOverrides,
  type RotationOverrides,
  type SizeOverrides,
  type SkipNestOverrides,
} from "../lib/model";
import { runNesting, type NestRunProgress, type Sheet } from "../lib/nesting";
import {
  canMoveCncPart,
  cncProgramExtension,
  cncSheetClampHoleLocations,
  cncSheetDefaultStartNodes,
  cncSheetPartOrder,
  generateCncSheetProgram,
  generateCncSheetToolpaths,
  type CncSimMove,
} from "../lib/gcode";
import {
  ATC_CLAMP_HOLE_DEFAULT_DEPTH,
  ATC_CLAMP_HOLE_DIAMETER,
  BUILTIN_MACHINE_PRESETS,
  optimizeAtcOperationSequence,
  recommendAtcToolForOperation,
} from "../lib/atcTools";
import { toSyntecCrlf } from "../lib/syntecPostProcessor";
import { toolpathGeometrySignature, type Toolpath, type ToolpathSetup, type WorkOrigin } from "../lib/toolpath";
import {
  generatePointToPointProgram,
  partCanonicalKey,
  recognizePartOperations,
  reNestUnlockedPartsOnSheet,
  selectToolForOperation,
} from "../lib/camEngine";
import { runCncValidation, type CncValidationIssue } from "../lib/cncValidation";
import { downloadBlob, downloadRaw } from "../lib/export";
import { useUiTheme } from "../lib/theme";
import { Btn, Empty } from "../components/ui";
import {
  CNC_WORKFLOW_STEPS,
  buildBackplot,
  buildGeometryPreviewMoves,
  hasRenderableToolpath,
  partStartPreferenceKey,
  partStartSimilarityPreferenceKey,
  pathLength,
  toolpathPassCount,
  type CncHistorySnapshot,
  type CncSelectionTarget,
  type CncStepId,
} from "../components/cnc/cncTypes";
import { CncLeftTreePanel } from "../components/cnc/CncLeftTreePanel";
import { CncRightInspector } from "../components/cnc/CncRightInspector";
import { CncViewportCanvas } from "../components/cnc/CncViewportCanvas";
import { CncMachineModal } from "../components/cnc/CncMachineModal";
import { CncToolLibraryModal } from "../components/cnc/CncToolLibraryModal";
import { CncBottomPanel } from "../components/cnc/CncBottomPanel";

const EMPTY_NEST_PROGRESS: NestRunProgress = { running: false, phase: "Waiting to nest", done: 0, total: 0, groups: [] };
const EMPTY_PART_LAYOUT: Record<number, { x: number; y: number }> = {};

function createEmptyCncState(): CncProjectState {
  return {
    workflowMode: "nesting",
    basicMode: true,
    selectedPartKeys: [],
    operationOverrides: {},
    customOperations: {},
    partGeometrySignatures: {},
    lockedPlacements: {},
  };
}

export function CncTab({
  cabinets,
  settings,
  setSettings,
  grain = {},
  panels = [],
  rotation = {},
  skipNest = {},
  sizeOverride = {},
  cutListOverrides = {},
  project,
  setProject,
}: {
  cabinets: Cabinet[];
  settings: Settings;
  setSettings: (settings: Settings) => void;
  grain?: GrainOverrides;
  panels?: PanelItem[];
  rotation?: RotationOverrides;
  skipNest?: SkipNestOverrides;
  sizeOverride?: SizeOverrides;
  cutListOverrides?: CutListOverrides;
  project?: ProjectInfo;
  setProject?: (project: ProjectInfo) => void;
}) {
  const isDark = useUiTheme() === "dark";

  const parts = useMemo(
    () =>
      allPartsMerged(cabinets, settings, grain, panels, rotation, skipNest, sizeOverride, cutListOverrides).map(
        (part, index) => (Number.isFinite(part.partNumber) ? part : { ...part, partNumber: index + 1 }),
      ),
    [cabinets, settings, grain, panels, rotation, skipNest, sizeOverride, cutListOverrides],
  );
  const machinableParts = useMemo(() => parts.filter((p) => !p.reference), [parts]);

  // Persistent Project CNC State (backed by project.cncState when available)
  const [localCncState, setLocalCncState] = useState<CncProjectState>(() => project?.cncState ?? createEmptyCncState());
  const cncState = project?.cncState ?? localCncState;
  const projectRef = useRef(project);
  projectRef.current = project;

  const updateCncState = useCallback(
    (updater: (prev: CncProjectState) => CncProjectState) => {
      const base = projectRef.current?.cncState ?? localCncState;
      const next = updater(base);
      setLocalCncState(next);
      if (projectRef.current && setProject) {
        setProject({ ...projectRef.current, cncState: next });
      }
    },
    [localCncState, setProject],
  );

  // Sync when project changes externally (e.g. open project JSON)
  useEffect(() => {
    if (project?.cncState) {
      setLocalCncState(project.cncState);
    }
  }, [project?.cncState]);

  // Active Machine Profile
  const profile =
    settings.machineProfiles?.find((item) => item.id === settings.activeMachineProfileId) ??
    settings.machineProfiles?.[0];

  // Step & Workspace Layout State
  const [step, setStep] = useState<CncStepId>(1);
  const [viewMode, setViewMode] = useState<"2d" | "3d" | "gcode">(() => settings.cncSimulation.viewMode ?? "2d");
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(280);
  const [rightWidth, setRightWidth] = useState(340);
  const [machineModalOpen, setMachineModalOpen] = useState(false);
  const [toolModalOpen, setToolModalOpen] = useState(false);
  const [bottomCollapsed, setBottomCollapsed] = useState(false);
  const [bottomHeight, setBottomHeight] = useState(156);
  const [compareK4Requested, setCompareK4Requested] = useState(false);

  const workflowMode: CncWorkflowMode = cncState.workflowMode ?? "nesting";
  const basicMode = cncState.basicMode ?? true;

  // Selected Parts (Step 1)
  const selectedPartKeys = useMemo(() => {
    const keys = cncState.selectedPartKeys ?? [];
    if (!keys.length) return new Set<string>(machinableParts.map(partCanonicalKey));
    const valid = new Set(machinableParts.map(partCanonicalKey));
    return new Set(keys.filter((k) => valid.has(k)));
  }, [cncState.selectedPartKeys, machinableParts]);

  const partsForNesting = useMemo(() => {
    const filtered = machinableParts.filter((p) => selectedPartKeys.has(partCanonicalKey(p)));
    return filtered.length ? filtered : [];
  }, [machinableParts, selectedPartKeys]);

  // Selection Target & Active Part for Point-to-Point
  const [selection, setSelection] = useState<CncSelectionTarget>(null);
  const [ptpPartKey, setPtpPartKey] = useState<string>("");
  const [ptpFace, setPtpFace] = useState<CncPanelFace>("top");

  const activePtpPart = useMemo(() => {
    const candidates = partsForNesting.length ? partsForNesting : machinableParts;
    return candidates.find((p) => partCanonicalKey(p) === ptpPartKey) ?? candidates[0] ?? null;
  }, [partsForNesting, machinableParts, ptpPartKey]);

  // Nesting State
  const [nestProgress, setNestProgress] = useState<NestRunProgress>(EMPTY_NEST_PROGRESS);
  const [nestError, setNestError] = useState<string | null>(null);
  const [groupKey, setGroupKey] = useState("");
  const [sheetIndex, setSheetIndex] = useState(0);
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!partsForNesting.length) {
      setNestProgress({ running: false, phase: "No parts selected", done: 0, total: 0, groups: [] });
      return;
    }
    setNestError(null);
    setNestProgress((c) => ({ ...c, running: true, phase: "Preparing nested sheets…", done: 0 }));
    void runNesting(
      partsForNesting,
      settings,
      (p) => {
        if (!cancelled) setNestProgress((c) => ({ ...p, groups: c.groups }));
      },
      () => cancelled,
    )
      .then((groups) => {
        if (!cancelled) {
          setNestProgress({ running: false, phase: "Nesting complete", done: groups.length, total: groups.length, groups });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setNestError(`Nesting error: ${error instanceof Error ? error.message : String(error)}`);
          setNestProgress({ ...EMPTY_NEST_PROGRESS, phase: "Nesting failed" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [partsForNesting, settings, runId]);

  const groups = nestProgress.groups;
  const activeGroup = groups.find((g) => g.key === groupKey) ?? groups[0] ?? null;
  const activeSheet = activeGroup?.sheets[sheetIndex] ?? activeGroup?.sheets[0] ?? null;
  const activeSheetIndex = activeGroup?.sheets[sheetIndex] ? sheetIndex : 0;

  useEffect(() => {
    if (groups.some((g) => g.key === groupKey)) return;
    if (groups[0]) {
      setGroupKey(groups[0].key);
      setSheetIndex(0);
    } else {
      setGroupKey("");
      setSheetIndex(0);
    }
  }, [groups, groupKey]);

  // Sheet Layout, Cut Order & Start Node Preferences
  const [partOrderBySheet, setPartOrderBySheet] = useState<Record<number, number[]>>({});
  const [layoutBySheet, setLayoutBySheet] = useState<Record<number, Record<number, { x: number; y: number }>>>({});
  const [startNodePreferences, setStartNodePreferences] = useState<Record<string, number>>({});
  const [applyStartNodeToSimilar, setApplyStartNodeToSimilar] = useState(false);
  const [focusBoard, setFocusBoard] = useState<number | null>(null);
  const [placementMessage, setPlacementMessage] = useState("");

  // Undo / Redo Stacks
  const [undoStack, setUndoStack] = useState<CncHistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<CncHistorySnapshot[]>([]);

  const takeSnapshot = useCallback((): CncHistorySnapshot => ({
    selectedPartKeys: [...selectedPartKeys],
    operationOverrides: JSON.parse(JSON.stringify(cncState.operationOverrides ?? {})),
    customOperations: JSON.parse(JSON.stringify(cncState.customOperations ?? {})),
    lockedPlacements: JSON.parse(JSON.stringify(cncState.lockedPlacements ?? {})),
    partOrderBySheet: JSON.parse(JSON.stringify(partOrderBySheet)),
    layoutBySheet: JSON.parse(JSON.stringify(layoutBySheet)),
  }), [selectedPartKeys, cncState, partOrderBySheet, layoutBySheet]);

  const pushUndo = useCallback(() => {
    const snap = takeSnapshot();
    setUndoStack((s) => [...s.slice(-24), snap]);
    setRedoStack([]);
  }, [takeSnapshot]);

  const restoreSnapshot = useCallback((snap: CncHistorySnapshot) => {
    updateCncState((prev) => ({
      ...prev,
      selectedPartKeys: snap.selectedPartKeys,
      operationOverrides: snap.operationOverrides,
      customOperations: snap.customOperations,
      lockedPlacements: snap.lockedPlacements,
    }));
    setPartOrderBySheet(snap.partOrderBySheet);
    setLayoutBySheet(snap.layoutBySheet);
  }, [updateCncState]);

  const handleUndo = useCallback(() => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, takeSnapshot()]);
    setUndoStack((u) => u.slice(0, -1));
    restoreSnapshot(prev);
  }, [undoStack, takeSnapshot, restoreSnapshot]);

  const handleRedo = useCallback(() => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, takeSnapshot()]);
    setRedoStack((r) => r.slice(0, -1));
    restoreSnapshot(next);
  }, [redoStack, takeSnapshot, restoreSnapshot]);

  // Setup & Post-Processor Parameters
  const simCfg = settings.cncSimulation;
  const [postController, setPostController] = useState<CncController>(() => simCfg.controller ?? profile?.controller ?? "syntec-atc");
  const [workOffset, setWorkOffset] = useState<CncWorkOffset>(() => simCfg.workOffset ?? "G54");
  const [rampEnabled, setRampEnabled] = useState<boolean>(() => simCfg.rampEnabled ?? true);
  const [rampLengthMm, setRampLengthMm] = useState<number>(() => simCfg.rampLengthMm ?? 20);
  const [holdDownMode, setHoldDownMode] = useState<CncHoldDownMode>(() => simCfg.holdDownMode ?? "tabs");
  const [onionSkinMm, setOnionSkinMm] = useState<number>(() => simCfg.onionSkinMm ?? 0.5);
  const [useCannedDrill, setUseCannedDrill] = useState<boolean>(() => simCfg.useCannedDrill ?? false);
  const [vacuumControl, setVacuumControl] = useState<boolean>(() => simCfg.vacuumControl ?? false);
  const [parkMode, setParkMode] = useState<CncParkMode>(() => simCfg.parkMode ?? "safe-z");
  const [optimizeRapids, setOptimizeRapids] = useState<boolean>(() => simCfg.optimizeRapids ?? true);
  const [machineHomeX, setMachineHomeX] = useState<number>(() => simCfg.machineHomeX ?? 0);
  const [machineHomeY, setMachineHomeY] = useState<number>(() => simCfg.machineHomeY ?? 3000);
  const [machineParkZ, setMachineParkZ] = useState<number>(() => simCfg.machineParkZ ?? 100);
  const [safeZ, setSafeZ] = useState<number>(() => simCfg.safeZ ?? 50);
  const [origin, setOrigin] = useState<WorkOrigin>(() => simCfg.origin ?? "bottom-left");
  const [grooveDepth, setGrooveDepth] = useState<number>(() => simCfg.grooveDepth ?? 8);
  const [tabCount, setTabCount] = useState<number>(() => simCfg.tabCount ?? 4);
  const [tabWidth, setTabWidth] = useState<number>(() => simCfg.tabWidth ?? 8);
  const [tabThickness, setTabThickness] = useState<number>(() => simCfg.tabThickness ?? 2);
  const [spindleRpm, setSpindleRpm] = useState<number>(() => profile?.spindleSpeed ?? 15000);
  const [rpmVerified, setRpmVerified] = useState<boolean>(() => Boolean(profile?.customConfigured));

  const [screwHolesEnabled, setScrewHolesEnabled] = useState(false);
  const clampDrillTools = useMemo(
    () => (profile?.tools ?? []).filter((t) => t.enabled && t.kind === "drill" && Math.abs(t.diameter - ATC_CLAMP_HOLE_DIAMETER) <= 0.1),
    [profile?.tools],
  );
  const [screwHoleToolNumber, setScrewHoleToolNumber] = useState<number>(() => clampDrillTools[0]?.toolNumber ?? 0);
  const [screwHoleDepth, setScrewHoleDepth] = useState<number>(ATC_CLAMP_HOLE_DEFAULT_DEPTH);
  const [screwDrillVerified, setScrewDrillVerified] = useState(false);

  const [acknowledged, setAcknowledged] = useState(false);
  const [batchAcknowledged, setBatchAcknowledged] = useState(false);
  const [batchExportMessage, setBatchExportMessage] = useState("");
  const [hasSimulated, setHasSimulated] = useState(false);

  // Sync SafeZ, Home/Park & RPM when machine profile changes
  const profileId = profile?.id ?? "";
  useEffect(() => {
    if (!profile) return;
    setPostController(profile.controller);
    setSpindleRpm(profile.spindleSpeed);
    setRpmVerified(Boolean(profile.customConfigured));
    setAcknowledged(false);
    setBatchAcknowledged(false);
    if (profile.homeX !== undefined) setMachineHomeX(profile.homeX);
    if (profile.homeY !== undefined) setMachineHomeY(profile.homeY);
    if (profile.parkZ !== undefined) setMachineParkZ(profile.parkZ);
    if (profile.defaultWorkOffset) setWorkOffset(profile.defaultWorkOffset);
    const thk = activeSheet?.thickness ?? 18;
    if (profile.defaultSafeZ != null) {
      setSafeZ(Math.max(profile.defaultSafeZ, thk + 10));
    } else if ((profile.controller === "syntec-atc" || profile.controller === "artcam-atc") && safeZ <= thk) {
      setSafeZ(Math.max(50, thk + 10));
    }
  }, [profileId]);

  useEffect(() => {
    if (clampDrillTools.length && !clampDrillTools.some((t) => t.toolNumber === screwHoleToolNumber)) {
      setScrewHoleToolNumber(clampDrillTools[0].toolNumber);
    }
  }, [clampDrillTools, screwHoleToolNumber]);

  // Canonical Operations Recognition Across All Parts
  const operationsByPart = useMemo(() => {
    const map = new Map<string, CncOperationSpec[]>();
    if (!profile) return map;
    for (const part of machinableParts) {
      map.set(partCanonicalKey(part), recognizePartOperations(part, profile, settings, cncState));
    }
    return map;
  }, [machinableParts, profile, settings, cncState]);

  // Active Sheet Derived Data
  const margin = settings.sheetMargin;
  const clampAxis = activeGroup?.clampAxis ?? (settings.nestDirection === "Y" ? "Y" : "X");
  const partLayout = activeSheet ? (layoutBySheet[activeSheet.index] ?? EMPTY_PART_LAYOUT) : EMPTY_PART_LAYOUT;
  const placedSheet: Sheet | null = useMemo(() => {
    if (!activeSheet) return null;
    return {
      ...activeSheet,
      placed: activeSheet.placed.map((placed, index) => {
        const pKey = partCanonicalKey(placed.part);
        const lock = cncState.lockedPlacements?.[pKey];
        if (lock && lock.sheetIndex === activeSheet.index) {
          return { ...placed, x: lock.x, y: lock.y };
        }
        return partLayout[index] ? { ...placed, ...partLayout[index] } : placed;
      }),
    };
  }, [activeSheet, partLayout, cncState.lockedPlacements]);

  const screwHoles = useMemo(
    () =>
      placedSheet && screwHolesEnabled && screwHoleToolNumber > 0
        ? cncSheetClampHoleLocations(placedSheet, margin, ATC_CLAMP_HOLE_DIAMETER, Math.max(5, settings.partClearance), origin, clampAxis).map(([x, y]) => ({
            x,
            y,
            diameter: ATC_CLAMP_HOLE_DIAMETER,
            depth: screwHoleDepth,
            toolNumber: screwHoleToolNumber,
          }))
        : [],
    [placedSheet, screwHolesEnabled, screwHoleToolNumber, margin, settings.partClearance, origin, clampAxis, screwHoleDepth],
  );

  const defaultPartOrder = useMemo(
    () => (placedSheet ? cncSheetPartOrder(placedSheet, screwHoles.map((h) => [h.x, h.y]), margin) : []),
    [placedSheet, screwHoles, margin],
  );
  const partOrder = placedSheet
    ? postController === "syntec-atc"
      ? defaultPartOrder
      : partOrderBySheet[placedSheet.index] ?? defaultPartOrder
    : [];
  const cutSequenceByPart = useMemo(() => new Map(partOrder.map((idx, order) => [idx, order + 1])), [partOrder]);

  const defaultStartNodes = useMemo(
    () => (placedSheet && profile ? cncSheetDefaultStartNodes(placedSheet, profile, margin, partOrder) : {}),
    [placedSheet, profile, margin, partOrder],
  );
  const startNodesByPart = useMemo(
    () =>
      placedSheet
        ? Object.fromEntries(
            placedSheet.placed.map((placed, idx) => [
              idx,
              startNodePreferences[`${groupKey}:${partStartPreferenceKey(placed.part)}`] ??
                startNodePreferences[`${groupKey}:similar:${partStartSimilarityPreferenceKey(placed.part)}`] ??
                defaultStartNodes[idx] ??
                0,
            ]),
          )
        : {},
    [placedSheet, groupKey, startNodePreferences, defaultStartNodes],
  );

  // Active Part Resolution for Tree / Inspector
  const focusedPlacedPart = placedSheet && focusBoard != null ? placedSheet.placed[focusBoard]?.part ?? null : null;
  const activePart = useMemo(() => {
    if (selection?.kind === "part") {
      return machinableParts.find((p) => partCanonicalKey(p) === selection.partKey) ?? activePtpPart;
    }
    if (selection?.kind === "operation") {
      return machinableParts.find((p) => partCanonicalKey(p) === selection.partKey) ?? activePtpPart;
    }
    if (workflowMode === "point-to-point") return activePtpPart;
    return focusedPlacedPart ?? activePtpPart;
  }, [selection, machinableParts, workflowMode, activePtpPart, focusedPlacedPart]);

  const activePartKey = activePart ? partCanonicalKey(activePart) : null;
  const activePartOps = activePartKey ? (operationsByPart.get(activePartKey) ?? []) : [];
  const selectedOperation =
    selection?.kind === "operation"
      ? (operationsByPart.get(selection.partKey) ?? []).find((o) => o.id === selection.operationId) ?? null
      : null;

  // Toolpath Visibility & Filtering
  const [toolFilter, setToolFilter] = useState<number | "all">("all");
  const [visibleKinds, setVisibleKinds] = useState<Record<Toolpath["kind"], boolean>>({
    profile: true,
    cutout: true,
    hole: true,
    groove: true,
  });
  const [showToolEnvelope, setShowToolEnvelope] = useState(simCfg.showToolEnvelope);
  const [showTabMarkers, setShowTabMarkers] = useState(simCfg.showTabMarkers);

  // Build Toolpaths & NC Program for Active Mode
  const configuredProfile = useMemo(
    () =>
      profile
        ? {
            ...profile,
            controller: postController,
            spindleSpeed: spindleRpm,
            tools: profile.tools.map((t) => ({ ...t, spindleSpeed: spindleRpm > 0 ? spindleRpm : t.spindleSpeed })),
          }
        : undefined,
    [profile, postController, spindleRpm],
  );

  const nestingPaths = useMemo(
    () =>
      placedSheet && profile
        ? generateCncSheetToolpaths(placedSheet, profile, margin, grooveDepth, partOrder, startNodesByPart, screwHoles)
        : [],
    [placedSheet, profile, margin, grooveDepth, partOrder, startNodesByPart, screwHoles],
  );

  const ptpProgramOut = useMemo(() => {
    if (workflowMode !== "point-to-point" || !activePart || !configuredProfile) return null;
    const key = partCanonicalKey(activePart);
    const ops = operationsByPart.get(key) ?? [];
    return generatePointToPointProgram(
      activePart,
      ops,
      configuredProfile,
      { safeZ, origin },
      { workOffset, useCannedDrill, machineHomeX, machineHomeY, machineParkZ },
    );
  }, [workflowMode, activePart, configuredProfile, operationsByPart, safeZ, origin, workOffset, useCannedDrill, machineHomeX, machineHomeY, machineParkZ]);

  const sheetSetup: ToolpathSetup = {
    stockWidth: placedSheet?.sheetW ?? 2440,
    stockHeight: placedSheet?.sheetH ?? 1220,
    stockThickness: placedSheet?.thickness ?? 18,
    safeZ,
    origin,
    clamps: [],
  };

  const sheetOptions = {
    grooveDepth,
    tabCount,
    tabWidth,
    tabThickness,
    sheetMargin: margin,
    partOrder,
    startNodesByPart,
    screwHoles,
    requireClampHoles: screwHolesEnabled,
    screwHolePartClearance: Math.max(5, settings.partClearance),
    toolNumber: postController === "artcam-atc" ? (profile?.activeCutToolNumber || 4) : undefined,
    emitMetricG21: true,
    workOffset,
    rampEnabled,
    rampLengthMm,
    holdDownMode,
    onionSkinMm,
    useCannedDrill,
    vacuumControl,
    parkMode,
    optimizeRapids: postController === "syntec-atc" ? false : optimizeRapids,
    machineHomeX,
    machineHomeY,
    machineParkZ,
  };

  const generatedSheetCnc = useMemo(() => {
    if (!placedSheet || !configuredProfile || workflowMode !== "nesting") {
      return { program: "", issues: [] as string[], moves: [] as CncSimMove[] };
    }
    return generateCncSheetProgram(placedSheet, configuredProfile, sheetSetup, sheetOptions, activeGroup?.unplaced ?? 0);
  }, [placedSheet, configuredProfile, workflowMode, sheetSetup, sheetOptions, activeGroup?.unplaced]);

  const paths = workflowMode === "point-to-point" ? (ptpProgramOut?.paths ?? []) : nestingPaths;
  const toolNumbers = useMemo(() => [...new Set(paths.map((p) => p.toolNumber))].sort((a, b) => a - b), [paths]);
  const visiblePaths = useMemo(
    () =>
      paths
        .filter((p) => hasRenderableToolpath(p))
        .filter((p) => {
          const ownerIndex = Number(p.id.match(/^part-(\d+)-/)?.[1] ?? 0) - 1;
          return (
            visibleKinds[p.kind] &&
            (workflowMode === "point-to-point" || p.id.startsWith("sheet-screw-hole-") || focusBoard === null || ownerIndex === focusBoard) &&
            (toolFilter === "all" || p.toolNumber === toolFilter)
          );
        }),
    [paths, visibleKinds, workflowMode, focusBoard, toolFilter],
  );

  // Validation Engine
  const screwToolIssues = useMemo(() => {
    if (!screwHolesEnabled) return [];
    if (!clampDrillTools.some((t) => t.toolNumber === screwHoleToolNumber)) {
      return [`Choose an enabled Ø${ATC_CLAMP_HOLE_DIAMETER}mm drill before adding clamp holes.`];
    }
    if (!Number.isFinite(screwHoleDepth) || screwHoleDepth <= 0 || (placedSheet && screwHoleDepth >= placedSheet.thickness)) {
      return ["Clamp-hole depth must be > 0 and less than stock thickness."];
    }
    if (!screwDrillVerified) {
      return ["Confirm the selected Ø10mm clamp drill and shallow depth."];
    }
    return [];
  }, [screwHolesEnabled, clampDrillTools, screwHoleToolNumber, screwHoleDepth, placedSheet, screwDrillVerified]);

  const rawSheetIssues = useMemo(() => {
    if (workflowMode !== "nesting") return ptpProgramOut?.issues ?? [];
    const list = [...generatedSheetCnc.issues, ...screwToolIssues];
    if (nestProgress.running) list.push("Nesting calculation in progress…");
    if (!rpmVerified) list.push("Verify spindle RPM against physical machine before exporting.");
    return [...new Set(list)];
  }, [workflowMode, ptpProgramOut?.issues, generatedSheetCnc.issues, screwToolIssues, nestProgress.running, rpmVerified]);

  const validationReport = useMemo(
    () =>
      runCncValidation({
        mode: workflowMode,
        profile: configuredProfile,
        controller: postController,
        parts: machinableParts,
        selectedPartKeys,
        operationsByPart,
        activeSheet: placedSheet,
        unplacedCount: activeGroup?.unplaced ?? 0,
        safeZ,
        machineHomeX,
        machineHomeY,
        machineParkZ,
        spindleRpmOverride: spindleRpm,
        sheetGcodeIssues: rawSheetIssues,
        hasGeneratedToolpaths: paths.length > 0,
        hasSimulated,
      }),
    [workflowMode, configuredProfile, postController, machinableParts, selectedPartKeys, operationsByPart, placedSheet, activeGroup?.unplaced, safeZ, machineHomeX, machineHomeY, machineParkZ, spindleRpm, rawSheetIssues, paths.length, hasSimulated],
  );

  const activeOperationsForAtc = useMemo(() => {
    if (workflowMode === "point-to-point") return activePartOps;
    if (!placedSheet) return [];
    return placedSheet.placed.flatMap((p) => operationsByPart.get(partCanonicalKey(p.part)) ?? []);
  }, [workflowMode, activePartOps, placedSheet, operationsByPart]);

  const atcPlan = useMemo(
    () => optimizeAtcOperationSequence(activeOperationsForAtc, configuredProfile),
    [activeOperationsForAtc, configuredProfile],
  );

  const activeProgram = workflowMode === "point-to-point" ? (ptpProgramOut?.program ?? "") : generatedSheetCnc.program;
  const activeProgramExt = workflowMode === "point-to-point" ? (ptpProgramOut?.extension ?? ".TXT") : cncProgramExtension(postController);
  const rawMoves = workflowMode === "point-to-point" ? (ptpProgramOut?.moves ?? []) : (generatedSheetCnc.moves ?? []);

  // Simulation Playback State
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(() => simCfg.playbackSpeed ?? 1);

  useEffect(() => {
    if (!playing) return;
    setHasSimulated(true);
    if (progress >= 100) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setProgress((v) => Math.min(100, v + 0.5 * playbackSpeed)), 35);
    return () => window.clearTimeout(timer);
  }, [playing, progress, playbackSpeed]);

  const simMoves = useMemo(
    () =>
      rawMoves.filter(
        (m) =>
          m.operationKind === "system" ||
          (visibleKinds[m.operationKind] &&
            (toolFilter === "all" || m.toolNumber === toolFilter) &&
            (workflowMode === "point-to-point" || focusBoard === null || m.operationId.startsWith("sheet-screw-hole-") || m.operationId.startsWith(`part-${focusBoard + 1}-`))),
      ),
    [rawMoves, visibleKinds, toolFilter, workflowMode, focusBoard],
  );

  const simTimeline = useMemo(() => {
    const weights = simMoves.map((m) => Math.max(0.25, m.distanceMm));
    const totalW = weights.reduce((a, b) => a + b, 0);
    const startPct: number[] = [];
    const endPct: number[] = [];
    const lineStartPct = new Map<number, number>();
    const lineStops: { lineNumber: number; pct: number }[] = [];
    let acc = 0;
    for (let i = 0; i < simMoves.length; i++) {
      const s = totalW > 0 ? (acc / totalW) * 100 : 0;
      acc += weights[i];
      const e = totalW > 0 ? (acc / totalW) * 100 : 100;
      startPct.push(s);
      endPct.push(e);
      const ln = simMoves[i].lineNumber;
      if (!lineStartPct.has(ln)) {
        lineStartPct.set(ln, s);
        lineStops.push({ lineNumber: ln, pct: e });
      } else {
        lineStops[lineStops.length - 1].pct = e;
      }
    }
    return { startPct, endPct, lineStartPct, lineStops };
  }, [simMoves]);

  const activeSimState = useMemo(() => {
    if (!simMoves.length) return null;
    const clamped = Math.max(0, Math.min(100, progress));
    let idx = simMoves.length - 1;
    for (let i = 0; i < simMoves.length; i++) {
      if (clamped <= simTimeline.endPct[i] + 1e-6 || i === simMoves.length - 1) {
        idx = i;
        break;
      }
    }
    const s = simTimeline.startPct[idx];
    const e = simTimeline.endPct[idx];
    const f = e > s ? Math.max(0, Math.min(1, (clamped - s) / (e - s))) : 1;
    const m = simMoves[idx];
    return {
      moveIndex: idx,
      frac: f,
      activeMove: m,
      pos3d: [
        m.from[0] + (m.to[0] - m.from[0]) * f,
        m.from[1] + (m.to[1] - m.from[1]) * f,
        m.from[2] + (m.to[2] - m.from[2]) * f,
      ] as [number, number, number],
    };
  }, [simMoves, simTimeline, progress]);

  const simThk = workflowMode === "point-to-point" ? (activePart?.thickness ?? 18) : (placedSheet?.thickness ?? 18);
  const simW = workflowMode === "point-to-point" ? (activePart?.w ?? 600) : (placedSheet?.sheetW ?? 2440);
  const simH = workflowMode === "point-to-point" ? (activePart?.h ?? 400) : (placedSheet?.sheetH ?? 1220);
  const startPt: [number, number] = [origin.includes("right") ? simW : 0, origin.includes("top") ? simH : 0];
  const passCounts = useMemo(
    () => (profile ? visiblePaths.map((p) => toolpathPassCount(p, simThk, grooveDepth, profile)) : []),
    [visiblePaths, simThk, grooveDepth, profile],
  );
  const backplot = buildBackplot(visiblePaths, progress, startPt, passCounts, origin);
  const geometryPreviewMoves = useMemo(
    () =>
      profile
        ? buildGeometryPreviewMoves(
            buildBackplot(visiblePaths, 0, startPt, passCounts, origin).moves,
            visiblePaths,
            simThk,
            profile,
            grooveDepth,
            passCounts,
            startPt,
          )
        : [],
    [visiblePaths, simThk, profile, grooveDepth, passCounts, startPt[0], startPt[1], origin],
  );
  const threeDMoves = activeProgram ? simMoves : geometryPreviewMoves;
  const useSimBackplot = simMoves.length > 0 && activeSimState !== null;
  const toolPosition: [number, number] | null = useSimBackplot ? [activeSimState.pos3d[0], activeSimState.pos3d[1]] : backplot.position;
  const activeToolZ: number | null = useSimBackplot ? activeSimState.pos3d[2] : null;
  const activeOperation =
    useSimBackplot && activeSimState.activeMove.operationKind !== "system"
      ? visiblePaths.find((p) => p.id === activeSimState.activeMove.operationId) ?? visiblePaths[backplot.activeOperationIndex] ?? null
      : visiblePaths[backplot.activeOperationIndex] ?? null;
  const activeOperationIdx = activeOperation ? Math.max(0, visiblePaths.indexOf(activeOperation)) : backplot.activeOperationIndex;
  const activeLineNumber = activeSimState?.activeMove.lineNumber ?? null;
  const activeTool = activeOperation
    ? profile?.tools.find((t) => t.toolNumber === activeOperation.toolNumber)
    : profile?.tools.find((t) => t.toolNumber === profile.activeCutToolNumber);
  const activePassCount = useSimBackplot ? activeSimState?.activeMove.totalPasses ?? 0 : passCounts[backplot.activeOperationIndex] ?? 0;
  const activePassNumber = useSimBackplot ? activeSimState?.activeMove.passNumber ?? 0 : backplot.activePassNumber;
  const totalCutLength = visiblePaths.reduce((s, p) => s + pathLength(p), 0);
  const totalPasses = passCounts.reduce((s, c) => s + c, 0);
  const totalRapidLengthMm = simMoves
    .filter((m) => m.kind === "rapid" || m.kind === "retract")
    .reduce((s, m) => s + m.distanceMm, 0);

  const estimatedCutSeconds = useMemo(() => {
    if (workflowMode === "point-to-point" && ptpProgramOut) return ptpProgramOut.estimatedSeconds;
    if (!profile || !visiblePaths.length) return null;
    const valid = visiblePaths.every((p, idx) => {
      const t = profile.tools.find((c) => c.toolNumber === p.toolNumber);
      return t && t.feedRate > 0 && passCounts[idx] > 0;
    });
    if (!valid) return null;
    return visiblePaths.reduce((sum, p, idx) => {
      const t = profile.tools.find((c) => c.toolNumber === p.toolNumber)!;
      return sum + (pathLength(p) * passCounts[idx] / t.feedRate) * 60;
    }, 0);
  }, [workflowMode, ptpProgramOut, profile, visiblePaths, passCounts]);

  const estimateUnavailableReason = !visiblePaths.length
    ? "No paths"
    : passCounts.some((c) => c <= 0)
      ? "Set step-down"
      : "Set feeds";

  // Simulation stepping helpers
  const stepLine = useCallback(
    (dir: -1 | 1) => {
      setPlaying(false);
      setHasSimulated(true);
      if (useSimBackplot && simTimeline.lineStops.length) {
        const curLn = activeLineNumber ?? simTimeline.lineStops[0].lineNumber;
        const curIdx = simTimeline.lineStops.findIndex((s) => s.lineNumber === curLn);
        const nextIdx = Math.max(0, Math.min(simTimeline.lineStops.length - 1, (curIdx < 0 ? 0 : curIdx) + dir));
        const targetLn = simTimeline.lineStops[nextIdx].lineNumber;
        const pct = dir > 0 && curIdx === simTimeline.lineStops.length - 1 ? 100 : (simTimeline.lineStartPct.get(targetLn) ?? 0) + 0.001;
        setProgress(Math.min(100, pct));
        return;
      }
      const targetLine = dir > 0 ? backplot.completedLineCount : backplot.completedLineCount - 2;
      setProgress(targetLine >= 0 ? backplot.lineProgress[targetLine] ?? 100 : 0);
    },
    [useSimBackplot, simTimeline, activeLineNumber, backplot],
  );

  const jumpToOperation = (index: number) => {
    const op = visiblePaths[index];
    setPlaying(false);
    setHasSimulated(true);
    if (op && useSimBackplot) {
      const mIdx = simMoves.findIndex((m) => m.operationId === op.id);
      if (mIdx >= 0) {
        setProgress(simTimeline.startPct[mIdx]);
        return;
      }
    }
    const pct = backplot.operationProgress[index];
    if (pct != null) setProgress(pct);
  };

  const jumpToCodeLine = (lineNum: number) => {
    setPlaying(false);
    setHasSimulated(true);
    const pct = simTimeline.lineStartPct.get(lineNum);
    if (pct != null) {
      setProgress(Math.min(100, pct + 0.001));
      return;
    }
    const next = simTimeline.lineStops.find((s) => s.lineNumber >= lineNum);
    if (next) setProgress(Math.min(100, (simTimeline.lineStartPct.get(next.lineNumber) ?? 0) + 0.001));
  };

  // Actions: Part Selection, Operations, Locking, Re-nesting, Presets
  const handleTogglePartSelected = (partKey: string) => {
    pushUndo();
    const next = new Set(selectedPartKeys);
    if (next.has(partKey)) next.delete(partKey);
    else next.add(partKey);
    updateCncState((prev) => ({ ...prev, selectedPartKeys: [...next] }));
  };

  const handleSetAllPartsSelected = (selectAll: boolean) => {
    pushUndo();
    updateCncState((prev) => ({
      ...prev,
      selectedPartKeys: selectAll ? machinableParts.map(partCanonicalKey) : [],
    }));
  };

  const handleToggleCabinetParts = (cabId: string, select: boolean) => {
    pushUndo();
    const cabKeys = machinableParts.filter((p) => p.cabId === cabId).map(partCanonicalKey);
    const next = new Set(selectedPartKeys);
    cabKeys.forEach((k) => (select ? next.add(k) : next.delete(k)));
    updateCncState((prev) => ({ ...prev, selectedPartKeys: [...next] }));
  };

  const handleUpdateOperation = (opId: string, patch: Partial<CncOperationSpec>) => {
    pushUndo();
    setAcknowledged(false);
    const op = [...operationsByPart.values()].flat().find((o) => o.id === opId);
    const part = op ? machinableParts.find((p) => partCanonicalKey(p) === op.partKey) : undefined;
    updateCncState((prev) => {
      const sigMap = { ...(prev.partGeometrySignatures ?? {}) };
      if (part) sigMap[partCanonicalKey(part)] = toolpathGeometrySignature(part);

      if (op?.sourceOrigin === "manual") {
        const list = prev.customOperations?.[op.partKey] ?? [];
        return {
          ...prev,
          partGeometrySignatures: sigMap,
          customOperations: {
            ...(prev.customOperations ?? {}),
            [op.partKey]: list.map((c) => (c.id === opId ? { ...c, ...patch } : c)),
          },
        };
      }
      return {
        ...prev,
        partGeometrySignatures: sigMap,
        operationOverrides: {
          ...(prev.operationOverrides ?? {}),
          [opId]: { ...(prev.operationOverrides?.[opId] ?? {}), ...patch },
        },
      };
    });
  };

  const createCustomOperation = (partKey: string, type: CncOperationType, x?: number, y?: number) => {
    const part = machinableParts.find((p) => partCanonicalKey(p) === partKey);
    if (!part || !profile) return;
    pushUndo();
    const face: CncPanelFace = type === "drill-edge" ? (ptpFace.startsWith("edge-") ? ptpFace : "edge-left") : "top";
    const dia = type === "drill-hinge" ? 35 : type === "drill-edge" ? 8 : type === "drill-shelf" || type === "drill-blind" ? 5 : type === "pocket" ? 6 : 5;
    const { tool, drillSpindle } = selectToolForOperation(profile, type, dia, face);
    const cx = x ?? Number((part.w / 2).toFixed(1));
    const cy = y ?? Number((part.h / 2).toFixed(1));
    const newId = `custom-${Date.now().toString(36)}`;
    const newOp: CncOperationSpec = {
      id: newId,
      featureId: newId,
      partKey,
      partName: part.name,
      cabId: part.cabId,
      cabName: part.cabName,
      partGeometrySignature: toolpathGeometrySignature(part),
      label:
        type === "drill-edge"
          ? `Custom Edge Bore Ø${dia}`
          : type === "pocket"
            ? `Custom Pocket`
            : type === "groove"
              ? `Custom Groove`
              : type === "engrave"
                ? `Engrave "${part.name}"`
                : `Custom Bore Ø${dia}`,
      type,
      face,
      toolNumber: tool?.toolNumber ?? profile.activeCutToolNumber,
      drillSpindleId: drillSpindle?.id,
      diameter: dia,
      depth: type === "drill-through" ? part.thickness : type === "drill-edge" ? 24 : type === "engrave" ? 1 : 12,
      stepDown: tool?.maxStepDown || 5,
      stepOverPercent: tool?.stepOverPercent || 40,
      feedRate: tool?.feedRate || 2400,
      plungeRate: tool?.plungeRate || 1200,
      spindleRpm: tool?.spindleSpeed || 15000,
      entryStrategy: type === "pocket" ? "ramp" : "plunge",
      exitStrategy: "retract",
      cutDirection: "conventional",
      compensation: type === "pocket" ? "computer-right" : "center",
      enabled: true,
      locked: false,
      sourceOrigin: "manual",
      ...(type.startsWith("drill") || type === "engrave"
        ? { center: [face === "edge-left" ? 0 : face === "edge-right" ? part.w : cx, face === "edge-front" ? 0 : face === "edge-back" ? part.h : cy] as [number, number] }
        : {}),
      ...(type === "drill-edge" ? { edgePositionMm: cy } : {}),
      ...(type === "pocket" ? { rect: { x: Math.max(10, cx - 35), y: Math.max(10, cy - 25), width: 70, height: 50 } } : {}),
      ...(type === "groove" ? { points: [[15, cy], [Math.max(30, part.w - 15), cy]] as [number, number][], grooveWidth: 5 } : {}),
      ...(type === "engrave" ? { engraveText: part.name.toUpperCase().slice(0, 12) } : {}),
    };
    updateCncState((prev) => ({
      ...prev,
      partGeometrySignatures: { ...(prev.partGeometrySignatures ?? {}), [partKey]: toolpathGeometrySignature(part) },
      customOperations: {
        ...(prev.customOperations ?? {}),
        [partKey]: [...(prev.customOperations?.[partKey] ?? []), newOp],
      },
    }));
    setSelection({ kind: "operation", partKey, operationId: newId });
  };

  const handleDeleteCustomOperation = (partKey: string, opId: string) => {
    pushUndo();
    updateCncState((prev) => ({
      ...prev,
      customOperations: {
        ...(prev.customOperations ?? {}),
        [partKey]: (prev.customOperations?.[partKey] ?? []).filter((o) => o.id !== opId),
      },
    }));
    setSelection({ kind: "part", partKey });
  };

  const handleRegenerateOutdatedForPart = (partKey: string) => {
    const part = machinableParts.find((p) => partCanonicalKey(p) === partKey);
    if (!part) return;
    pushUndo();
    const newSig = toolpathGeometrySignature(part);
    updateCncState((prev) => {
      const nextOverrides = { ...(prev.operationOverrides ?? {}) };
      Object.keys(nextOverrides).forEach((k) => {
        if (k.startsWith(`${partKey}::`)) delete nextOverrides[k];
      });
      const nextCustom = (prev.customOperations?.[partKey] ?? []).map((c) => ({ ...c, partGeometrySignature: newSig, outdated: false }));
      return {
        ...prev,
        operationOverrides: nextOverrides,
        partGeometrySignatures: { ...(prev.partGeometrySignatures ?? {}), [partKey]: newSig },
        customOperations: { ...(prev.customOperations ?? {}), [partKey]: nextCustom },
      };
    });
  };

  const handleToggleLockPart = (partKey: string) => {
    if (!placedSheet) return;
    const idx = placedSheet.placed.findIndex((p) => partCanonicalKey(p.part) === partKey);
    const placed = idx >= 0 ? placedSheet.placed[idx] : null;
    pushUndo();
    updateCncState((prev) => {
      const nextLocks = { ...(prev.lockedPlacements ?? {}) };
      if (nextLocks[partKey]) {
        delete nextLocks[partKey];
      } else if (placed) {
        nextLocks[partKey] = { partKey, sheetIndex: placedSheet.index, x: placed.x, y: placed.y };
      }
      return { ...prev, lockedPlacements: nextLocks };
    });
  };

  const handleReNestUnlocked = () => {
    if (!placedSheet) return;
    pushUndo();
    const lockedSet = new Set<number>();
    placedSheet.placed.forEach((p, idx) => {
      if (cncState.lockedPlacements?.[partCanonicalKey(p.part)]) lockedSet.add(idx);
    });
    const res = reNestUnlockedPartsOnSheet(placedSheet, lockedSet, settings.partClearance, margin, origin, clampAxis);
    const nextLayout: Record<number, { x: number; y: number }> = {};
    res.sheet.placed.forEach((p, idx) => {
      nextLayout[idx] = { x: p.x, y: p.y };
    });
    setLayoutBySheet((c) => ({ ...c, [placedSheet.index]: nextLayout }));
    setPlacementMessage(
      res.unplacedIndices.length
        ? `Re-nested unlocked parts; ${res.unplacedIndices.length} part(s) could not relocate tighter around locked placements.`
        : `Re-nested unlocked parts around ${lockedSet.size} locked part(s).`,
    );
  };

  const handleSelectPresetMachine = (presetId: string) => {
    const existing = (settings.machineProfiles ?? []).find((m) => m.id === presetId);
    if (existing) {
      setSettings({ ...settings, activeMachineProfileId: existing.id });
      return;
    }
    const factory = BUILTIN_MACHINE_PRESETS.find((b) => b.id === presetId)?.factory;
    if (!factory) return;
    const created = factory();
    setSettings({
      ...settings,
      activeMachineProfileId: created.id,
      machineProfiles: [...(settings.machineProfiles ?? []), created],
    });
  };

  const handleAutoSelectToolsForPart = (targetPartKey?: string) => {
    if (!profile) return;
    const keys = targetPartKey ? [targetPartKey] : [...selectedPartKeys];
    if (!keys.length) return;
    pushUndo();
    setAcknowledged(false);
    updateCncState((prev) => {
      const nextOverrides = { ...(prev.operationOverrides ?? {}) };
      const nextCustom = { ...(prev.customOperations ?? {}) };
      for (const pk of keys) {
        const ops = operationsByPart.get(pk) ?? [];
        for (const op of ops) {
          const recTool = recommendAtcToolForOperation(op.type, op.diameter, profile);
          if (!recTool) continue;
          const patch: Partial<CncOperationSpec> = {
            toolNumber: recTool.toolNumber,
            ...(recTool.feedRate > 0 ? { feedRate: recTool.feedRate } : {}),
            ...(recTool.plungeRate > 0 ? { plungeRate: recTool.plungeRate } : {}),
            ...(recTool.spindleSpeed > 0 ? { spindleRpm: recTool.spindleSpeed } : {}),
            ...(recTool.maxStepDown > 0 ? { stepDown: recTool.maxStepDown } : {}),
          };
          if (op.sourceOrigin === "manual") {
            nextCustom[pk] = (nextCustom[pk] ?? []).map((c) => (c.id === op.id ? { ...c, ...patch } : c));
          } else {
            nextOverrides[op.id] = { ...(nextOverrides[op.id] ?? {}), ...patch };
          }
        }
      }
      return { ...prev, operationOverrides: nextOverrides, customOperations: nextCustom };
    });
    setPlacementMessage(`Auto-selected ATC tools for ${targetPartKey ? "selected part" : `${keys.length} part(s)`}.`);
  };

  const isSyntecOutput = postController === "syntec-atc" || postController === "artcam-atc";

  const handleDownloadCurrent = () => {
    if (!validationReport.canExport || !activeProgram) return;
    const baseName =
      workflowMode === "point-to-point" && activePart
        ? `${activePart.cabName}-${activePart.name}-${postController}`
        : `${placedSheet?.material ?? "sheet"}-${placedSheet?.thickness ?? 18}mm-sheet-${(placedSheet?.index ?? 0) + 1}-${postController}`;
    const payload = isSyntecOutput ? toSyntecCrlf(activeProgram) : activeProgram;
    downloadRaw(`${baseName.replace(/[^\w.-]+/g, "_")}${activeProgramExt}`, payload, "text/plain");
  };

  const handleDownloadAllSheets = () => {
    if (!validationReport.canExport || !activeGroup || !configuredProfile) return;
    const files: { name: string; content: string }[] = [];
    for (const s of activeGroup.sheets) {
      const lay = layoutBySheet[s.index] ?? {};
      const cand: Sheet = {
        ...s,
        placed: s.placed.map((p, idx) => (lay[idx] ? { ...p, ...lay[idx] } : p)),
      };
      const res = generateCncSheetProgram(cand, configuredProfile, { ...sheetSetup, stockWidth: s.sheetW, stockHeight: s.sheetH, stockThickness: s.thickness }, sheetOptions, activeGroup.unplaced);
      if (res.issues.length) {
        setBatchExportMessage(`Export blocked on Sheet ${s.index + 1}: ${res.issues[0]}`);
        return;
      }
      files.push({
        name: `${s.material}-${s.thickness}mm-sheet-${s.index + 1}-${postController}${cncProgramExtension(postController)}`.replace(/[^\w.-]+/g, "_"),
        content: isSyntecOutput ? toSyntecCrlf(res.program) : res.program,
      });
    }
    files.forEach(({ name, content }) => downloadBlob(name, new Blob([content], { type: "text/plain;charset=utf-8" })));
    setBatchExportMessage(`Started ${files.length} NC file download(s).`);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if (e.key === " ") {
        e.preventDefault();
        setPlaying((v) => !v);
      } else if (e.key === "[") {
        e.preventDefault();
        stepLine(-1);
      } else if (e.key === "]") {
        e.preventDefault();
        stepLine(1);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedOperation?.sourceOrigin === "manual") {
        e.preventDefault();
        handleDeleteCustomOperation(selectedOperation.partKey, selectedOperation.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo, stepLine, selectedOperation]);

  // Drag resize handlers for Left & Right Sidebars
  const startResize = (side: "left" | "right", startX: number) => {
    const initial = side === "left" ? leftWidth : rightWidth;
    const onMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      if (side === "left") setLeftWidth(Math.max(220, Math.min(440, initial + delta)));
      else setRightWidth(Math.max(260, Math.min(480, initial - delta)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleJumpToIssue = (issue: CncValidationIssue) => {
    setStep(issue.stepTarget);
    if (issue.affectedOperationId && issue.affectedPartKey) {
      setSelection({ kind: "operation", partKey: issue.affectedPartKey, operationId: issue.affectedOperationId });
      setPtpPartKey(issue.affectedPartKey);
    } else if (issue.affectedPartKey) {
      setSelection({ kind: "part", partKey: issue.affectedPartKey });
      setPtpPartKey(issue.affectedPartKey);
    }
    if (issue.stepTarget === 5) setViewMode("2d");
  };

  if (!machinableParts.length) {
    return (
      <div className="cad-pane flex flex-1 min-h-0 items-center justify-center p-6">
        <Empty
          title="No project parts to machine"
          sub="Create cabinets or add panels in Design / Room before configuring CNC operations and toolpaths."
          icon={<Cpu size={28} />}
        />
      </div>
    );
  }

  const stepErrors = (s: CncStepId) => validationReport.errors.some((e) => e.stepTarget === s);
  const stepWarnings = (s: CncStepId) => validationReport.warnings.some((w) => w.stepTarget === s);
  const ptpCandidates = partsForNesting.length ? partsForNesting : machinableParts;
  const ptpIdx = activePtpPart ? Math.max(0, ptpCandidates.findIndex((p) => partCanonicalKey(p) === partCanonicalKey(activePtpPart))) : 0;

  return (
    <div className="cad-pane flex flex-1 min-h-0 flex-col overflow-hidden bg-ink-900 dark:bg-[#0b121e] anim-rise">
      {/* TOP BAR: 6-STEP GUIDED WORKFLOW + GLOBAL MODE CONTROLS */}
      <div className="shrink-0 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#09101a] px-2.5 py-1.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Workflow Mode Toggle & Undo/Redo */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-[4px] border border-slate-300 dark:border-white/[0.12] bg-slate-100 dark:bg-black/30 p-0.5 text-[10.5px]">
              {(["nesting", "point-to-point"] as const).map((wm) => (
                <button
                  key={wm}
                  type="button"
                  onClick={() => updateCncState((p) => ({ ...p, workflowMode: wm }))}
                  className={`rounded-[3px] px-2.5 py-0.5 font-semibold transition-colors ${
                    workflowMode === wm ? "bg-sky-600 text-white" : "text-ink-300 hover:text-ink-100"
                  }`}
                >
                  {wm === "nesting" ? "Nesting CNC" : "Point-to-Point CNC"}
                </button>
              ))}
            </div>

            <Btn size="sm" variant="ghost" onClick={handleUndo} disabled={!undoStack.length} title="Undo (Ctrl+Z)"><Undo2 size={12} /></Btn>
            <Btn size="sm" variant="ghost" onClick={handleRedo} disabled={!redoStack.length} title="Redo (Ctrl+Y)"><Redo2 size={12} /></Btn>

            <button
              type="button"
              onClick={() => updateCncState((p) => ({ ...p, basicMode: !(p.basicMode ?? true) }))}
              className="inline-flex items-center gap-1 rounded-[4px] border border-slate-300 dark:border-white/[0.12] px-2 py-0.5 text-[10.5px] font-medium text-ink-200 hover:border-sky-500/50"
            >
              <SlidersHorizontal size={11} />
              {basicMode ? "Basic Mode" : "Advanced Mode"}
            </button>
          </div>

          {/* Right Quick Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            {placedSheet && (
              <span className="hidden xl:inline font-mono text-[10px] text-ink-400 mr-1">
                {placedSheet.material.toUpperCase()} {placedSheet.thickness}mm
              </span>
            )}
            <Btn size="sm" onClick={() => setMachineModalOpen(true)}>
              <Cpu size={12} /> {profile?.name ?? "Machine Setup"}
            </Btn>
            <Btn size="sm" onClick={() => setToolModalOpen(true)}>
              <Wrench size={12} /> Tools ({profile?.tools.filter((t) => t.enabled).length ?? 0})
            </Btn>
            <Btn size="sm" variant="default" onClick={() => handleAutoSelectToolsForPart()} title="Auto-select recommended ATC cutters & drills">
              <Wand2 size={12} /> Auto-Tools
            </Btn>
            {workflowMode === "nesting" && (
              <Btn size="sm" onClick={() => setRunId((r) => r + 1)} disabled={nestProgress.running}>
                <RotateCcw size={12} className={nestProgress.running ? "animate-spin" : ""} /> Re-nest
              </Btn>
            )}
            <Btn
              size="sm"
              variant="default"
              onClick={() => {
                setStep(5);
                setViewMode("2d");
                setHasSimulated(true);
                setPlaying((v) => !v);
              }}
            >
              <Play size={12} /> {playing ? "Pause" : "Simulate"}
            </Btn>
            <Btn
              size="sm"
              variant={validationReport.errors.length > 0 ? "warn" : "default"}
              onClick={() => setBottomCollapsed(false)}
              title="Run & inspect safety diagnostics"
            >
              <CheckCircle2 size={12} /> Validate ({validationReport.errors.length}E)
            </Btn>
            <Btn
              size="sm"
              variant="ok"
              disabled={!validationReport.canExport || !acknowledged || !rpmVerified || !activeProgram}
              onClick={handleDownloadCurrent}
              title={validationReport.canExport ? "Export NC Program" : "Complete validation & Step 6 sign-off first"}
            >
              <Download size={12} /> Export {activeProgramExt}
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => setLeftOpen((v) => !v)} title="Toggle Project Tree">
              {leftOpen ? <PanelLeftClose size={13} /> : <PanelLeftOpen size={13} />}
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => setRightOpen((v) => !v)} title="Toggle Context Inspector">
              {rightOpen ? <PanelRightClose size={13} /> : <PanelRightOpen size={13} />}
            </Btn>
          </div>
        </div>

        {/* 6-Step Guided Stepper Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <div className="flex flex-1 items-center gap-1 min-w-0">
            {CNC_WORKFLOW_STEPS.map((s) => {
              const active = step === s.id;
              const hasErr = stepErrors(s.id);
              const hasWarn = !hasErr && stepWarnings(s.id);
              const completed = s.id < step && !hasErr;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setStep(s.id);
                    if (s.id === 5) setViewMode("2d");
                  }}
                  className={`flex min-w-[110px] flex-1 items-center justify-between gap-1.5 rounded-[4px] border px-2 py-1 text-left transition-colors ${
                    active
                      ? "border-sky-500 bg-sky-500/[0.12] dark:border-sky-400/70 dark:bg-sky-400/[0.14] text-ink-100"
                      : hasErr
                        ? "border-red-500/40 bg-red-50/50 dark:bg-red-500/[0.06] text-ink-200 hover:border-red-500/70"
                        : "border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-black/20 text-ink-300 hover:text-ink-100"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-[10.5px] font-semibold">{s.shortLabel}</div>
                    <div className="hidden xl:block truncate text-[9px] text-ink-400">{s.description}</div>
                  </div>
                  <span className="shrink-0">
                    {hasErr ? (
                      <AlertCircle size={12} className="text-red-500" />
                    ) : hasWarn ? (
                      <AlertTriangle size={12} className="text-amber-500" />
                    ) : completed ? (
                      <Check size={12} className="text-teal-500" />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Btn size="sm" variant="default" disabled={step <= 1} onClick={() => setStep((s) => Math.max(1, s - 1) as CncStepId)}>
              <ArrowLeft size={11} /> Back
            </Btn>
            <Btn size="sm" variant="primary" disabled={step >= 6} onClick={() => setStep((s) => Math.min(6, s + 1) as CncStepId)}>
              Next <ArrowRight size={11} />
            </Btn>
          </div>
        </div>
      </div>

      {/* Nesting Status / Error Banner */}
      {(nestError || nestProgress.running) && workflowMode === "nesting" && (
        <div className={`shrink-0 border-b px-3 py-1 text-[11px] ${nestError ? "border-red-500/35 bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-200" : "border-sky-500/30 bg-sky-50 text-sky-800 dark:bg-sky-500/10 dark:text-sky-200"}`}>
          {nestError ?? `${nestProgress.phase} · ${nestProgress.done}/${nestProgress.total || "…"} material groups`}
        </div>
      )}

      {/* MAIN 3-COLUMN WORKSPACE: LEFT TREE | CENTER VIEWPORT | RIGHT INSPECTOR */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {leftOpen && (
          <>
            <div style={{ width: leftWidth }} className="shrink-0 hidden md:flex flex-col min-h-0 border-r border-slate-200 dark:border-white/[0.08]">
              <CncLeftTreePanel
                mode={workflowMode}
                parts={parts}
                selectedPartKeys={selectedPartKeys}
                onTogglePartSelected={handleTogglePartSelected}
                onSetAllPartsSelected={handleSetAllPartsSelected}
                onToggleCabinetParts={handleToggleCabinetParts}
                groups={groups}
                activeGroup={activeGroup}
                activeSheetIndex={activeSheetIndex}
                onSelectSheet={(gk, idx) => {
                  setGroupKey(gk);
                  setSheetIndex(idx);
                }}
                operationsByPart={operationsByPart}
                activePartKey={activePartKey}
                selection={selection}
                onSelectTarget={(tgt) => {
                  setSelection(tgt);
                  if (tgt?.kind === "part" || tgt?.kind === "operation") {
                    setPtpPartKey(tgt.partKey);
                    if (placedSheet && workflowMode === "nesting") {
                      const foundIdx = placedSheet.placed.findIndex((p) => partCanonicalKey(p.part) === tgt.partKey);
                      if (foundIdx >= 0) setFocusBoard(foundIdx);
                    }
                  }
                }}
                onToggleOperationEnabled={(_partKey, opId, enabled) => handleUpdateOperation(opId, { enabled })}
                onAddCustomOperation={(pk, type) => createCustomOperation(pk, type)}
                visiblePaths={visiblePaths}
                lockedPlacements={cncState.lockedPlacements ?? {}}
                onJumpToToolpath={(tpId) => {
                  const idx = visiblePaths.findIndex((p) => p.id === tpId);
                  if (idx >= 0) jumpToOperation(idx);
                }}
                onRecalculateNest={() => setRunId((r) => r + 1)}
                nestingRunning={nestProgress.running}
                settings={settings}
                programName={
                  workflowMode === "point-to-point" && activePart
                    ? `${activePart.cabName}-${activePart.name}`
                    : `${placedSheet?.material ?? "sheet"}-S${(placedSheet?.index ?? 0) + 1}`
                }
                programLineCount={activeProgram ? activeProgram.split("\n").length : 0}
                programExtension={activeProgramExt}
                atcPlan={atcPlan}
                onOpenNcView={() => {
                  setCompareK4Requested(true);
                  setViewMode("gcode");
                }}
              />
            </div>
            <div
              className="hidden md:block w-1 shrink-0 cursor-col-resize bg-transparent hover:bg-sky-500/40 transition-colors"
              onMouseDown={(e) => startResize("left", e.clientX)}
              title="Drag to resize project tree"
            />
          </>
        )}

        {/* CENTER VIEWPORT */}
        <CncViewportCanvas
          mode={workflowMode}
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          isDark={isDark}
          profile={profile}
          placedSheet={placedSheet}
          allSheets={activeGroup?.sheets ?? []}
          activeSheetIndex={activeSheetIndex}
          onSheetIndexChange={setSheetIndex}
          margin={margin}
          origin={origin}
          focusBoard={focusBoard}
          onFocusBoard={setFocusBoard}
          partOrder={partOrder}
          cutSequenceByPart={cutSequenceByPart}
          startNodesByPart={startNodesByPart}
          onSetPartStartNode={(pIdx, nIdx) => {
            if (!placedSheet) return;
            const placed = placedSheet.placed[pIdx];
            if (!placed) return;
            const updates: Record<string, number> = { [`${groupKey}:${partStartPreferenceKey(placed.part)}`]: nIdx };
            if (applyStartNodeToSimilar && activeGroup) {
              const simKey = partStartSimilarityPreferenceKey(placed.part);
              updates[`${groupKey}:similar:${simKey}`] = nIdx;
              for (const cs of activeGroup.sheets) {
                for (const c of cs.placed) {
                  if (partStartSimilarityPreferenceKey(c.part) === simKey) {
                    updates[`${groupKey}:${partStartPreferenceKey(c.part)}`] = nIdx;
                  }
                }
              }
            }
            setStartNodePreferences((cur) => ({ ...cur, ...updates }));
          }}
          onSetPartPlacement={(pIdx, x, y) => {
            if (!placedSheet) return false;
            if (!canMoveCncPart(placedSheet, pIdx, x, y, margin, settings.partClearance, origin, clampAxis)) {
              setPlacementMessage("Out of sheet bounds or collides with another part.");
              return false;
            }
            setLayoutBySheet((c) => ({ ...c, [placedSheet.index]: { ...(c[placedSheet.index] ?? {}), [pIdx]: { x, y } } }));
            setPlacementMessage("");
            return true;
          }}
          lockedPlacements={cncState.lockedPlacements ?? {}}
          onToggleLockPart={handleToggleLockPart}
          onReNestUnlocked={handleReNestUnlocked}
          screwHoles={screwHoles}
          activePart={activePtpPart}
          activePartKey={activePtpPart ? partCanonicalKey(activePtpPart) : null}
          partOps={activePtpPart ? (operationsByPart.get(partCanonicalKey(activePtpPart)) ?? []) : []}
          ptpFace={ptpFace}
          onChangePtpFace={setPtpFace}
          onStepActivePart={(delta) => {
            const next = ptpCandidates[Math.max(0, Math.min(ptpCandidates.length - 1, ptpIdx + delta))];
            if (next) {
              const k = partCanonicalKey(next);
              setPtpPartKey(k);
              setSelection({ kind: "part", partKey: k });
            }
          }}
          ptpIndex={ptpIdx}
          ptpTotal={ptpCandidates.length}
          onAddOperationAtPoint={(pk, type, x, y) => createCustomOperation(pk, type, x, y)}
          onUpdateOperation={handleUpdateOperation}
          selection={selection}
          onSelectTarget={setSelection}
          paths={paths}
          visiblePaths={visiblePaths}
          simulationPaths={visiblePaths}
          toolNumbers={toolNumbers}
          toolFilter={toolFilter}
          onChangeToolFilter={setToolFilter}
          visibleKinds={visibleKinds}
          onToggleKind={(k) => setVisibleKinds((v) => ({ ...v, [k]: !v[k] }))}
          showToolEnvelope={showToolEnvelope}
          onToggleToolEnvelope={() => setShowToolEnvelope((v) => !v)}
          showTabMarkers={showTabMarkers}
          onToggleTabMarkers={() => setShowTabMarkers((v) => !v)}
          tabCount={tabCount}
          simMoves={simMoves}
          threeDMoves={threeDMoves}
          simTimeline={simTimeline}
          activeSimState={activeSimState}
          backplot={backplot}
          useSimBackplot={useSimBackplot}
          progress={progress}
          onChangeProgress={(pct) => {
            setPlaying(false);
            setHasSimulated(true);
            setProgress(pct);
          }}
          playing={playing}
          onTogglePlay={() => {
            if (progress >= 100) setProgress(0);
            setHasSimulated(true);
            setPlaying((v) => !v);
          }}
          onStopSimulation={() => {
            setPlaying(false);
            setProgress(0);
          }}
          playbackSpeed={playbackSpeed}
          onChangePlaybackSpeed={setPlaybackSpeed}
          onStepLine={stepLine}
          onJumpOperation={jumpToOperation}
          onJumpToCodeLine={jumpToCodeLine}
          program={activeProgram}
          programExtension={activeProgramExt}
          postController={postController}
          workOffset={workOffset}
          validationReport={validationReport}
          compareK4Default={compareK4Requested}
          estimatedCutSeconds={estimatedCutSeconds}
          estimateUnavailableReason={estimateUnavailableReason}
          activeOperation={activeOperation}
          activeOperationIdx={activeOperationIdx}
          activeLineNumber={activeLineNumber}
          activeTool={activeTool}
          activeToolZ={activeToolZ}
          toolPosition={toolPosition}
          activePassNumber={activePassNumber}
          activePassCount={activePassCount}
          totalCutLength={totalCutLength}
          totalPasses={totalPasses}
          placementMessage={placementMessage}
        />

        {rightOpen && (
          <>
            <div
              className="hidden md:block w-1 shrink-0 cursor-col-resize bg-transparent hover:bg-sky-500/40 transition-colors"
              onMouseDown={(e) => startResize("right", e.clientX)}
              title="Drag to resize inspector"
            />
            <div style={{ width: rightWidth }} className="shrink-0 hidden lg:flex flex-col min-h-0 border-l border-slate-200 dark:border-white/[0.08]">
              <CncRightInspector
                step={step}
                mode={workflowMode}
                basicMode={basicMode}
                onToggleBasicMode={() => updateCncState((p) => ({ ...p, basicMode: !(p.basicMode ?? true) }))}
                selection={selection}
                profile={profile}
                settings={settings}
                onSelectPresetMachine={handleSelectPresetMachine}
                onOpenMachineModal={() => setMachineModalOpen(true)}
                onOpenToolLibrary={() => setToolModalOpen(true)}
                activePart={activePart}
                activePartKey={activePartKey}
                partOps={activePartOps}
                selectedOperation={selectedOperation}
                onUpdateOperation={handleUpdateOperation}
                onDeleteCustomOperation={handleDeleteCustomOperation}
                onAddCustomOperation={(pk, type) => createCustomOperation(pk, type)}
                onAutoSelectToolsForPart={(pk) => handleAutoSelectToolsForPart(pk)}
                onRegenerateOutdatedForPart={handleRegenerateOutdatedForPart}
                isPartLocked={Boolean(activePartKey && cncState.lockedPlacements?.[activePartKey])}
                onToggleLockPart={handleToggleLockPart}
                placedSheet={placedSheet}
                allSheets={activeGroup?.sheets ?? []}
                paths={paths}
                partOrder={partOrder}
                startNodesByPart={startNodesByPart}
                focusBoard={focusBoard}
                onFocusBoard={setFocusBoard}
                onMovePartOrder={(idx, delta) => {
                  if (!placedSheet) return;
                  setPartOrderBySheet((all) => {
                    const cur = all[placedSheet.index] ?? defaultPartOrder;
                    const pos = cur.indexOf(idx);
                    const tgt = pos + delta;
                    if (pos < 0 || tgt < 0 || tgt >= cur.length) return all;
                    const next = [...cur];
                    [next[pos], next[tgt]] = [next[tgt], next[pos]];
                    return { ...all, [placedSheet.index]: next };
                  });
                }}
                onRestoreNestOrder={() => {
                  if (!placedSheet) return;
                  setPartOrderBySheet((c) => {
                    const n = { ...c };
                    delete n[placedSheet.index];
                    return n;
                  });
                }}
                onRestoreNestLayout={() => {
                  if (!placedSheet) return;
                  setLayoutBySheet((c) => {
                    const n = { ...c };
                    delete n[placedSheet.index];
                    return n;
                  });
                }}
                onReNestUnlocked={handleReNestUnlocked}
                onSetPartPlacement={(idx, x, y) => {
                  if (!placedSheet) return;
                  setLayoutBySheet((c) => ({ ...c, [placedSheet.index]: { ...(c[placedSheet.index] ?? {}), [idx]: { x, y } } }));
                }}
                applyStartNodeToSimilar={applyStartNodeToSimilar}
                onToggleApplyStartNodeSimilar={setApplyStartNodeToSimilar}
                postController={postController}
                onChangePostController={setPostController}
                safeZ={safeZ}
                onChangeSafeZ={setSafeZ}
                spindleRpm={spindleRpm}
                onChangeSpindleRpm={setSpindleRpm}
                rpmVerified={rpmVerified}
                onChangeRpmVerified={setRpmVerified}
                grooveDepth={grooveDepth}
                onChangeGrooveDepth={setGrooveDepth}
                holdDownMode={holdDownMode}
                onChangeHoldDownMode={setHoldDownMode}
                onionSkinMm={onionSkinMm}
                onChangeOnionSkinMm={setOnionSkinMm}
                tabCount={tabCount}
                onChangeTabCount={setTabCount}
                tabWidth={tabWidth}
                onChangeTabWidth={setTabWidth}
                tabThickness={tabThickness}
                onChangeTabThickness={setTabThickness}
                origin={origin}
                onChangeOrigin={setOrigin}
                workOffset={workOffset}
                onChangeWorkOffset={setWorkOffset}
                parkMode={parkMode}
                onChangeParkMode={setParkMode}
                machineHomeX={machineHomeX}
                onChangeMachineHomeX={setMachineHomeX}
                machineHomeY={machineHomeY}
                onChangeMachineHomeY={setMachineHomeY}
                machineParkZ={machineParkZ}
                onChangeMachineParkZ={setMachineParkZ}
                rampEnabled={rampEnabled}
                onChangeRampEnabled={setRampEnabled}
                rampLengthMm={rampLengthMm}
                onChangeRampLengthMm={setRampLengthMm}
                useCannedDrill={useCannedDrill}
                onChangeUseCannedDrill={setUseCannedDrill}
                vacuumControl={vacuumControl}
                onChangeVacuumControl={setVacuumControl}
                optimizeRapids={optimizeRapids}
                onChangeOptimizeRapids={setOptimizeRapids}
                screwHolesEnabled={screwHolesEnabled}
                onChangeScrewHolesEnabled={setScrewHolesEnabled}
                clampDrillTools={clampDrillTools}
                screwHoleToolNumber={screwHoleToolNumber}
                onChangeScrewHoleToolNumber={setScrewHoleToolNumber}
                screwHoleDepth={screwHoleDepth}
                onChangeScrewHoleDepth={setScrewHoleDepth}
                screwDrillVerified={screwDrillVerified}
                onChangeScrewDrillVerified={setScrewDrillVerified}
                onSaveTabSettings={() => {
                  setSettings({
                    ...settings,
                    cncSimulation: {
                      safeZ,
                      origin,
                      grooveDepth,
                      tabCount,
                      tabWidth,
                      tabThickness,
                      playbackSpeed,
                      showToolEnvelope,
                      showTabMarkers,
                      controller: postController,
                      emitMetricG21: true,
                      workOffset,
                      rampEnabled,
                      rampLengthMm,
                      holdDownMode,
                      onionSkinMm,
                      useCannedDrill,
                      vacuumControl,
                      parkMode,
                      optimizeRapids,
                      viewMode: viewMode === "gcode" ? "2d" : viewMode,
                      machineHomeX,
                      machineHomeY,
                      machineParkZ,
                    },
                  });
                  setBatchExportMessage("Saved CNC defaults.");
                }}
                clampAxis={clampAxis}
                program={activeProgram}
                programExtension={activeProgramExt}
                validationReport={validationReport}
                acknowledged={acknowledged}
                setAcknowledged={setAcknowledged}
                batchAcknowledged={batchAcknowledged}
                setBatchAcknowledged={setBatchAcknowledged}
                onDownloadCurrent={handleDownloadCurrent}
                onDownloadAllSheets={handleDownloadAllSheets}
                batchExportMessage={batchExportMessage}
                estimatedSeconds={estimatedCutSeconds}
              />
            </div>
          </>
        )}
      </div>

      {/* RESIZABLE & COLLAPSIBLE BOTTOM DIAGNOSTICS / STATS / NC PANEL */}
      <CncBottomPanel
        report={validationReport}
        collapsed={bottomCollapsed}
        onToggleCollapsed={() => setBottomCollapsed((v) => !v)}
        heightPx={bottomHeight}
        onChangeHeightPx={setBottomHeight}
        onJumpToStep={(s) => setStep(s)}
        onJumpToIssue={handleJumpToIssue}
        mode={workflowMode}
        controller={postController}
        profile={profile}
        program={activeProgram}
        programExtension={activeProgramExt}
        activeLineNumber={activeLineNumber}
        estimatedSeconds={estimatedCutSeconds}
        totalCutLengthMm={totalCutLength}
        totalRapidLengthMm={totalRapidLengthMm}
        atcPlan={atcPlan}
        canExport={validationReport.canExport && acknowledged && rpmVerified}
        exportLabel={`Export ${activeProgramExt}`}
        onDownloadCurrent={handleDownloadCurrent}
        onOpenNcCompare={() => {
          setCompareK4Requested(true);
          setViewMode("gcode");
        }}
      />

      {/* MACHINE MANAGER & TOOL LIBRARY MODALS */}
      <CncMachineModal
        open={machineModalOpen}
        onClose={() => setMachineModalOpen(false)}
        settings={settings}
        onUpdateSettings={setSettings}
        onOpenToolLibrary={() => {
          setMachineModalOpen(false);
          setToolModalOpen(true);
        }}
      />
      <CncToolLibraryModal
        open={toolModalOpen}
        onClose={() => setToolModalOpen(false)}
        profile={profile}
        settings={settings}
        onUpdateSettings={setSettings}
      />
    </div>
  );
}
