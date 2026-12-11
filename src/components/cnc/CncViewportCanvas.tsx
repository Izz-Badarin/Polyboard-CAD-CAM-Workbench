import { useEffect, useMemo, useRef, useState, type PointerEvent as PointerEventType } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  FileCode2,
  Lock,
  Maximize2,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Unlock,
  X,
  ZoomIn,
} from "lucide-react";
import type {
  CncLockedPlacement,
  CncOperationSpec,
  CncOperationType,
  CncPanelFace,
  CncWorkflowMode,
  MachineToolProfile,
  Part,
} from "../../types";
import { placedOutline, type Sheet } from "../../lib/nesting";
import { cncProfileStartNodePoints, cncRestoreProfileStartNodePoints, type CncSimMove } from "../../lib/gcode";
import type { Toolpath, WorkOrigin } from "../../lib/toolpath";
import { generateOperationToolpaths, partCanonicalKey } from "../../lib/camEngine";
import { CncCut3DCanvas } from "../CncCut3DCanvas";
import { Btn } from "../ui";
import {
  CUT_SWEEP_COLOR,
  PATH_COLORS,
  RAPID_COLOR,
  pathLength,
  pointAtDistance,
  toolpathPoints,
  type BackplotState,
  type CncSelectionTarget,
} from "./cncTypes";

export type PtpPlacementTool = "select" | "drill-blind" | "drill-edge" | "pocket";

export function CncViewportCanvas({
  mode,
  viewMode,
  onChangeViewMode,
  isDark,
  profile,
  // Sheet / Nesting data
  placedSheet,
  allSheets,
  activeSheetIndex,
  onSheetIndexChange,
  margin,
  origin,
  focusBoard,
  onFocusBoard,
  partOrder: _partOrder,
  cutSequenceByPart,
  startNodesByPart,
  onSetPartStartNode,
  onSetPartPlacement,
  lockedPlacements,
  onToggleLockPart,
  onReNestUnlocked,
  screwHoles,
  // Point-to-Point data
  activePart,
  activePartKey,
  partOps,
  ptpFace,
  onChangePtpFace,
  onStepActivePart,
  ptpIndex,
  ptpTotal,
  onAddOperationAtPoint,
  onUpdateOperation: _onUpdateOperation,
  // Selection
  selection,
  onSelectTarget,
  // Toolpath & simulation state
  paths,
  visiblePaths,
  simulationPaths,
  toolNumbers,
  toolFilter,
  onChangeToolFilter,
  visibleKinds,
  onToggleKind,
  showToolEnvelope,
  onToggleToolEnvelope,
  showTabMarkers,
  onToggleTabMarkers,
  tabCount,
  simMoves,
  threeDMoves,
  simTimeline,
  activeSimState,
  backplot,
  useSimBackplot,
  progress,
  onChangeProgress,
  playing,
  onTogglePlay,
  onStopSimulation,
  playbackSpeed,
  onChangePlaybackSpeed,
  onStepLine,
  onJumpOperation,
  onJumpToCodeLine,
  program,
  estimatedCutSeconds,
  estimateUnavailableReason,
  activeOperation,
  activeOperationIdx,
  activeLineNumber,
  activeTool,
  activeToolZ,
  toolPosition,
  activePassNumber,
  activePassCount,
  totalCutLength,
  totalPasses,
  placementMessage,
}: {
  mode: CncWorkflowMode;
  viewMode: "2d" | "3d" | "gcode";
  onChangeViewMode: (v: "2d" | "3d" | "gcode") => void;
  isDark: boolean;
  profile: MachineToolProfile | undefined;
  placedSheet: Sheet | null;
  allSheets: Sheet[];
  activeSheetIndex: number;
  onSheetIndexChange: (idx: number) => void;
  margin: number;
  origin: WorkOrigin;
  focusBoard: number | null;
  onFocusBoard: (idx: number | null) => void;
  partOrder: number[];
  cutSequenceByPart: Map<number, number>;
  startNodesByPart: Record<number, number>;
  onSetPartStartNode: (partIndex: number, nodeIndex: number) => void;
  onSetPartPlacement: (partIndex: number, x: number, y: number) => boolean;
  lockedPlacements: Record<string, CncLockedPlacement>;
  onToggleLockPart: (partKey: string) => void;
  onReNestUnlocked: () => void;
  screwHoles: { x: number; y: number; diameter: number; depth: number; toolNumber: number }[];
  activePart: Part | null;
  activePartKey: string | null;
  partOps: CncOperationSpec[];
  ptpFace: CncPanelFace;
  onChangePtpFace: (f: CncPanelFace) => void;
  onStepActivePart: (delta: -1 | 1) => void;
  ptpIndex: number;
  ptpTotal: number;
  onAddOperationAtPoint: (partKey: string, type: CncOperationType, x: number, y: number) => void;
  onUpdateOperation: (opId: string, patch: Partial<CncOperationSpec>) => void;
  selection: CncSelectionTarget;
  onSelectTarget: (target: CncSelectionTarget) => void;
  paths: Toolpath[];
  visiblePaths: Toolpath[];
  simulationPaths: Toolpath[];
  toolNumbers: number[];
  toolFilter: number | "all";
  onChangeToolFilter: (v: number | "all") => void;
  visibleKinds: Record<Toolpath["kind"], boolean>;
  onToggleKind: (kind: Toolpath["kind"]) => void;
  showToolEnvelope: boolean;
  onToggleToolEnvelope: () => void;
  showTabMarkers: boolean;
  onToggleTabMarkers: () => void;
  tabCount: number;
  simMoves: CncSimMove[];
  threeDMoves: CncSimMove[];
  simTimeline: {
    startPct: number[];
    endPct: number[];
    lineStartPct: Map<number, number>;
    lineStops: { lineNumber: number; pct: number }[];
  };
  activeSimState: { moveIndex: number; frac: number; activeMove: CncSimMove; pos3d: [number, number, number] } | null;
  backplot: BackplotState;
  useSimBackplot: boolean;
  progress: number;
  onChangeProgress: (pct: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  onStopSimulation: () => void;
  playbackSpeed: number;
  onChangePlaybackSpeed: (s: number) => void;
  onStepLine: (dir: -1 | 1) => void;
  onJumpOperation: (idx: number) => void;
  onJumpToCodeLine: (ln: number) => void;
  program: string;
  estimatedCutSeconds: number | null;
  estimateUnavailableReason: string;
  activeOperation: Toolpath | null;
  activeOperationIdx: number;
  activeLineNumber: number | null;
  activeTool: MachineToolProfile["tools"][number] | undefined;
  activeToolZ: number | null;
  toolPosition: [number, number] | null;
  activePassNumber: number;
  activePassCount: number;
  totalCutLength: number;
  totalPasses: number;
  placementMessage: string;
}) {
  const [zoom, setZoom] = useState(1);
  const [ptpTool, setPtpTool] = useState<PtpPlacementTool>("select");
  const [showPods, setShowPods] = useState(true);
  const [fullSheetOpen, setFullSheetOpen] = useState(false);
  const [full3DOpen, setFull3DOpen] = useState(false);
  const [fullSheetZoom, setFullSheetZoom] = useState(1);
  const [codeSearch, setCodeSearch] = useState("");
  const [showLineNumbers, setShowLineNumbers] = useState(true);

  const sheetSvgRef = useRef<SVGSVGElement>(null);
  const fullSheetRef = useRef<HTMLDivElement>(null);
  const codePreRef = useRef<HTMLPreElement>(null);
  const activeLineElRef = useRef<HTMLSpanElement | null>(null);
  const dragState = useRef<{ index: number; pointerId: number; clientX: number; clientY: number; x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    const el = sheetSvgRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setZoom((v) => Math.min(4, Math.max(0.4, Number((v * (event.deltaY < 0 ? 1.1 : 1 / 1.1)).toFixed(2)))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [viewMode, mode]);

  useEffect(() => {
    if (!playing || !activeLineElRef.current || !codePreRef.current) return;
    activeLineElRef.current.scrollIntoView({ block: "nearest" });
  }, [playing, activeLineNumber]);

  useEffect(() => {
    if (!fullSheetOpen || !sheetSvgRef.current || !fullSheetRef.current) return;
    const zoomedSvg = sheetSvgRef.current.cloneNode(true) as SVGSVGElement;
    const { width: viewWidth, height: viewHeight } = zoomedSvg.viewBox.baseVal;
    const fitSheet = () => {
      const scroller = fullSheetRef.current?.parentElement;
      if (!scroller || !viewWidth || !viewHeight) return;
      const availableWidth = Math.max(1, scroller.clientWidth - 16);
      const availableHeight = Math.max(1, scroller.clientHeight - 16);
      const fitWidth = Math.min(availableWidth / viewWidth, availableHeight / viewHeight) * viewWidth;
      zoomedSvg.style.width = `${fitWidth * fullSheetZoom}px`;
    };
    fitSheet();
    zoomedSvg.style.height = "auto";
    zoomedSvg.style.maxWidth = "none";
    fullSheetRef.current.replaceChildren(zoomedSvg);
    window.addEventListener("resize", fitSheet);
    return () => window.removeEventListener("resize", fitSheet);
  }, [fullSheetOpen, fullSheetZoom]);

  useEffect(() => {
    if (!fullSheetOpen) return;
    const sourceOverlay = sheetSvgRef.current?.querySelector("[data-simulation-overlay]");
    const previewOverlay = fullSheetRef.current?.querySelector("[data-simulation-overlay]");
    if (sourceOverlay && previewOverlay) previewOverlay.replaceWith(sourceOverlay.cloneNode(true));
  }, [fullSheetOpen, fullSheetZoom, progress]);

  useEffect(() => {
    if (!fullSheetOpen && !full3DOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFullSheetOpen(false);
        setFull3DOpen(false);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [fullSheetOpen, full3DOpen]);

  // Virtual single-panel Sheet for Point-to-Point 3D Cut Preview
  const virtualPtpSheet: Sheet | null = useMemo(() => {
    if (!activePart) return null;
    return {
      key: `ptp-${activePart.cabId}-${activePart.name}`,
      index: 0,
      sheetW: activePart.w,
      sheetH: activePart.h,
      thickness: activePart.thickness,
      material: activePart.material,
      matId: activePart.matId ?? null,
      util: 1,
      usedArea: activePart.w * activePart.h,
      offcuts: [],
      strategy: "Point-to-Point",
      placed: [{ part: activePart, x: 0, y: 0, w: activePart.w, h: activePart.h, rotated: false }],
    };
  }, [activePart]);

  const effective3DSheet = mode === "point-to-point" ? virtualPtpSheet : placedSheet;
  const effective3DMargin = mode === "point-to-point" ? 0 : margin;

  // Nesting 2D SVG coordinate mapping
  const sheetW = placedSheet?.sheetW ?? 2440;
  const sheetH = placedSheet?.sheetH ?? 1220;
  const displayWidthScale = 2.5;
  const scale = Math.min(560 / sheetH, 900 / sheetW);
  const sheetX = (1400 - sheetH * scale * displayWidthScale) / 2;
  const sheetY = (1000 - sheetW * scale) / 2;
  const sx = (y: number) => sheetX + y * scale * displayWidthScale;
  const sy = (x: number) => sheetY + (sheetW - x) * scale;
  const originX = sx(origin.includes("top") ? sheetH : 0);
  const originY = sy(origin.includes("right") ? sheetW : 0);
  const zoomTransform = `translate(${700 * (1 - zoom)} ${500 * (1 - zoom)}) scale(${zoom})`;

  const beginPartDrag = (event: PointerEventType<SVGGElement>, partIndex: number) => {
    if (!placedSheet) return;
    const placed = placedSheet.placed[partIndex];
    if (!placed) return;
    const pKey = partCanonicalKey(placed.part);
    const locked = Boolean(lockedPlacements[pKey]);
    dragState.current = { index: partIndex, pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, x: placed.x, y: placed.y, moved: false };
    if (!locked) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };
  const updatePartDrag = (event: PointerEventType<SVGGElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== event.pointerId || !placedSheet) return;
    const placed = placedSheet.placed[drag.index];
    if (!placed || lockedPlacements[partCanonicalKey(placed.part)]) return;
    const svg = event.currentTarget.ownerSVGElement;
    const bounds = svg?.getBoundingClientRect();
    if (!bounds || !scale) return;
    const dx = -(event.clientY - drag.clientY) * (1000 / bounds.height) / (scale * zoom);
    const dy = (event.clientX - drag.clientX) * (1400 / bounds.width) / (scale * displayWidthScale * zoom);
    if (!drag.moved && Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) >= 8) {
      drag.moved = true;
      onFocusBoard(drag.index);
    }
    if (!drag.moved) return;
    onSetPartPlacement(drag.index, drag.x + dx, drag.y - dy);
  };
  const endPartDrag = (event: PointerEventType<SVGGElement>) => {
    const drag = dragState.current;
    if (drag?.pointerId !== event.pointerId || !placedSheet) return;
    dragState.current = null;
    const placed = placedSheet.placed[drag.index];
    if (!drag.moved && placed) {
      const nextFocus = focusBoard === drag.index ? null : drag.index;
      onFocusBoard(nextFocus);
      onSelectTarget({ kind: "part", partKey: partCanonicalKey(placed.part), placedIndex: drag.index });
    }
  };

  const tabMarkers = showTabMarkers && tabCount > 0
    ? visiblePaths.filter((path) => path.closed && path.kind !== "hole").flatMap((path) => {
        const points = toolpathPoints(path);
        const length = pathLength(path);
        const markerCount = Math.min(24, Math.max(0, Math.floor(tabCount)));
        return Array.from({ length: markerCount }, (_, index) => ({
          id: `${path.id}-tab-${index + 1}`,
          point: pointAtDistance(points, ((index + 0.5) * length) / markerCount),
        }));
      })
    : [];

  const codeLines = program.split(/\r?\n/);
  const matchingCodeLines = codeLines
    .map((text, index) => ({ text, index }))
    .filter(({ text }) => !codeSearch.trim() || text.toLowerCase().includes(codeSearch.trim().toLowerCase()));

  // Point-to-Point 1:1 SVG Coordinate projection
  const ptpW = Math.max(40, activePart?.w ?? 600);
  const ptpH = Math.max(40, activePart?.h ?? 400);
  const ptpScale = Math.min(1080 / ptpW, 740 / ptpH);
  const ptpPadX = (1300 - ptpW * ptpScale) / 2;
  const ptpPadY = (900 - ptpH * ptpScale) / 2;
  const px = (xMm: number) => ptpPadX + xMm * ptpScale;
  const py = (yMm: number) => ptpPadY + (ptpH - yMm) * ptpScale;

  const totalOperations = simulationPaths.length;

  return (
    <div className="flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden bg-slate-100 dark:bg-[#060a10]">
      {/* Viewport Toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0b121e] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* View Mode Tabs */}
          <div className="inline-flex rounded-[4px] border border-slate-300 dark:border-white/[0.12] bg-slate-50 dark:bg-black/25 p-0.5 text-[10.5px]">
            {(["2d", "3d", "gcode"] as const).map((vm) => (
              <button
                key={vm}
                type="button"
                onClick={() => onChangeViewMode(vm)}
                className={`rounded-[3px] px-2 py-0.5 font-semibold transition-colors ${
                  viewMode === vm ? "bg-sky-600 text-white" : "text-ink-300 hover:text-ink-100"
                }`}
              >
                {vm === "2d" ? "2D View" : vm === "3d" ? "3D Preview" : "NC Code"}
              </button>
            ))}
          </div>

          {viewMode !== "gcode" && (
            <>
              {(["profile", "cutout", "hole", "groove"] as const).map((kind) => {
                const count = paths.filter((p) => p.kind === kind).length;
                if (!count && mode === "nesting") return null;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => onToggleKind(kind)}
                    className={`rounded-[3px] border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                      visibleKinds[kind]
                        ? "border-sky-500/40 bg-sky-500/10 text-ink-100"
                        : "border-slate-200 dark:border-white/[0.08] text-ink-400 opacity-60"
                    }`}
                  >
                    <span className="mr-1 inline-block h-1.5 w-1.5 rounded-[1px]" style={{ backgroundColor: PATH_COLORS[kind] }} />
                    {kind} ({count})
                  </button>
                );
              })}

              <select
                className="inp !w-auto !py-0.5 !px-1.5 text-[10px]"
                value={toolFilter}
                onChange={(e) => onChangeToolFilter(e.target.value === "all" ? "all" : Number(e.target.value))}
                aria-label="Filter toolpaths by ATC tool"
              >
                <option value="all">All Tools</option>
                {toolNumbers.map((tn) => <option key={tn} value={tn}>T{tn}</option>)}
              </select>

              <button
                type="button"
                onClick={onToggleToolEnvelope}
                className={`rounded-[3px] border px-1.5 py-0.5 text-[10px] ${
                  showToolEnvelope ? "border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300" : "border-slate-200 dark:border-white/[0.08] text-ink-400"
                }`}
              >
                Kerf
              </button>
              {mode === "nesting" && (
                <button
                  type="button"
                  onClick={onToggleTabMarkers}
                  className={`rounded-[3px] border px-1.5 py-0.5 text-[10px] ${
                    showTabMarkers ? "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300" : "border-slate-200 dark:border-white/[0.08] text-ink-400"
                  }`}
                >
                  Tabs
                </button>
              )}
            </>
          )}
        </div>

        {/* Right contextual viewport controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {mode === "nesting" && placedSheet && (
            <>
              <Btn size="sm" variant="default" className="!py-0.5 !px-2 text-[10px]" onClick={onReNestUnlocked} title="Keep locked parts fixed and re-pack remaining parts">
                <RefreshCw size={11} /> Re-nest Unlocked
              </Btn>
              <div className="flex items-center gap-0.5 rounded-[4px] border border-slate-200 dark:border-white/[0.08] px-1 py-0.5">
                <Btn size="sm" variant="ghost" className="!p-0.5" disabled={activeSheetIndex <= 0} onClick={() => onSheetIndexChange(activeSheetIndex - 1)}><ChevronLeft size={12} /></Btn>
                <span className="px-1 font-mono text-[10px] text-ink-200 tabular-nums">Sheet {activeSheetIndex + 1}/{allSheets.length}</span>
                <Btn size="sm" variant="ghost" className="!p-0.5" disabled={activeSheetIndex >= allSheets.length - 1} onClick={() => onSheetIndexChange(activeSheetIndex + 1)}><ChevronRight size={12} /></Btn>
              </div>
            </>
          )}

          {mode === "point-to-point" && activePart && (
            <>
              <div className="flex items-center gap-0.5 rounded-[4px] border border-slate-200 dark:border-white/[0.08] px-1 py-0.5">
                <Btn size="sm" variant="ghost" className="!p-0.5" disabled={ptpIndex <= 0} onClick={() => onStepActivePart(-1)}><ChevronLeft size={12} /></Btn>
                <span className="px-1 font-mono text-[10px] text-ink-200 tabular-nums">Panel {ptpIndex + 1}/{ptpTotal}</span>
                <Btn size="sm" variant="ghost" className="!p-0.5" disabled={ptpIndex >= ptpTotal - 1} onClick={() => onStepActivePart(1)}><ChevronRight size={12} /></Btn>
              </div>
              <select
                className="inp !w-auto !py-0.5 !px-1.5 text-[10px]"
                value={ptpFace}
                onChange={(e) => onChangePtpFace(e.target.value as CncPanelFace)}
                aria-label="Active machining panel face"
              >
                <option value="top">Top Face</option>
                <option value="edge-front">Edge Front</option>
                <option value="edge-back">Edge Back</option>
                <option value="edge-left">Edge Left</option>
                <option value="edge-right">Edge Right</option>
              </select>
              <div className="inline-flex rounded-[4px] border border-slate-200 dark:border-white/[0.1] overflow-hidden text-[10px]">
                {([
                  { id: "select", label: "Select" },
                  { id: "drill-blind", label: "+ Bore" },
                  { id: "drill-edge", label: "+ Edge" },
                  { id: "pocket", label: "+ Pocket" },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPtpTool(t.id)}
                    className={`px-1.5 py-0.5 font-medium ${ptpTool === t.id ? "bg-sky-600 text-white" : "text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.05]"}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowPods((v) => !v)}
                className={`rounded-[3px] border px-1.5 py-0.5 text-[10px] ${showPods ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-slate-200 dark:border-white/[0.08] text-ink-400"}`}
              >
                Pods
              </button>
            </>
          )}

          {viewMode === "2d" && (
            <div className="flex items-center gap-0.5">
              <Btn size="sm" variant="ghost" className="!p-1" disabled={zoom <= 0.4} onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}><Minus size={12} /></Btn>
              <span className="min-w-[34px] text-center font-mono text-[10px] text-ink-300 tabular-nums">{Math.round(zoom * 100)}%</span>
              <Btn size="sm" variant="ghost" className="!p-1" disabled={zoom >= 4} onClick={() => setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))}><ZoomIn size={12} /></Btn>
              <Btn size="sm" variant="ghost" className="!p-1" title="Reset zoom" onClick={() => setZoom(1)}><Maximize2 size={12} /></Btn>
              {mode === "nesting" && (
                <Btn size="sm" variant="default" className="!py-0.5 !px-1.5 text-[10px]" onClick={() => { setFullSheetZoom(1); setFullSheetOpen(true); }}>
                  <Eye size={11} /> Full
                </Btn>
              )}
            </div>
          )}

          {viewMode === "3d" && (
            <Btn size="sm" variant="default" className="!py-0.5 !px-1.5 text-[10px]" onClick={() => setFull3DOpen(true)}>
              <Maximize2 size={11} /> Full 3D
            </Btn>
          )}
        </div>
      </div>

      {/* Interactive Main Canvas Area */}
      <div className="relative flex-1 min-h-0 overflow-auto blueprint-grid p-2 flex flex-col items-center justify-center">
        {placementMessage && mode === "nesting" && viewMode === "2d" && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-[4px] border border-sky-500/40 bg-white/95 dark:bg-[#09101a]/95 px-2.5 py-1 text-[10.5px] text-sky-700 dark:text-sky-200 shadow-sm">
            {placementMessage}
          </div>
        )}

        {viewMode === "gcode" ? (
          <div className="flex h-full w-full flex-col rounded-[4px] border border-slate-300 dark:border-white/[0.1] bg-slate-900 dark:bg-[#05080f] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-slate-800/80 dark:bg-[#09101a] px-3 py-1.5 text-[10.5px] text-slate-300">
              <div className="flex items-center gap-2 font-mono">
                <FileCode2 size={13} className="text-sky-400" />
                <span>{codeLines.length} lines</span>
                <span className="text-slate-500">· Click any move line to jump simulation</span>
              </div>
              <div className="flex items-center gap-2">
                <label className="relative flex items-center">
                  <Search size={11} className="pointer-events-none absolute left-2 text-slate-400" />
                  <input
                    type="search"
                    value={codeSearch}
                    onChange={(e) => setCodeSearch(e.target.value)}
                    placeholder="Find in G-code…"
                    className="rounded-[3px] border border-white/[0.12] bg-black/40 pl-6 pr-2 py-0.5 text-[10.5px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </label>
                <Btn size="sm" variant="ghost" className="!py-0.5 text-[10px] text-slate-300" onClick={() => setShowLineNumbers((v) => !v)}>
                  {showLineNumbers ? "Hide #" : "Show #"}
                </Btn>
              </div>
            </div>
            <pre ref={codePreRef} className="flex-1 overflow-auto p-3 font-mono text-[10.5px] leading-relaxed text-emerald-100">
              {program ? (
                matchingCodeLines.map(({ text, index }) => {
                  const ln = index + 1;
                  const isCur = activeLineNumber != null && ln === activeLineNumber;
                  const isJumpable = simTimeline.lineStartPct.has(ln) || simTimeline.lineStops.some((s) => s.lineNumber >= ln);
                  return (
                    <span
                      key={index}
                      ref={isCur ? (el) => { activeLineElRef.current = el; } : undefined}
                      onClick={() => isJumpable && onJumpToCodeLine(ln)}
                      className={`block rounded-[2px] px-1 ${isJumpable ? "cursor-pointer hover:bg-white/[0.08]" : ""} ${
                        isCur ? "bg-amber-400/25 text-amber-100 font-semibold ring-1 ring-amber-400/60" : ""
                      }`}
                    >
                      {showLineNumbers && <span className="mr-3 inline-block w-9 select-none text-right text-slate-500">{ln}</span>}
                      {text}
                    </span>
                  );
                })
              ) : (
                <span className="text-slate-400">Resolve validation errors to generate valid NC G-code.</span>
              )}
            </pre>
          </div>
        ) : viewMode === "3d" ? (
          effective3DSheet && !full3DOpen ? (
            <CncCut3DCanvas
              sheet={effective3DSheet}
              margin={effective3DMargin}
              moves={threeDMoves}
              progress={progress}
              playing={playing}
              theme={isDark ? "dark" : "light"}
              screwHoles={mode === "nesting" ? screwHoles : []}
              activeToolDiameter={activeTool?.diameter ?? 6}
              originCorner={origin}
            />
          ) : (
            <div className="flex min-h-[300px] w-full flex-1 items-center justify-center rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-white/70 dark:bg-[#09101a]/70 text-xs text-ink-400">
              {full3DOpen ? "3D Cut Preview open in full-screen modal." : "Select a panel or sheet to preview 3D cut simulation."}
            </div>
          )
        ) : mode === "point-to-point" && activePart && activePartKey ? (
          /* POINT-TO-POINT 1:1 INTERACTIVE PANEL MACHINING EDITOR */
          <svg
            ref={sheetSvgRef}
            viewBox="0 0 1300 900"
            className={`mx-auto block h-full max-h-full w-auto max-w-full rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#060a10] shadow-sm ${
              ptpTool !== "select" ? "cursor-crosshair" : ""
            }`}
            onClick={(e) => {
              if (ptpTool === "select") return;
              const svg = e.currentTarget;
              const pt = svg.createSVGPoint();
              pt.x = e.clientX;
              pt.y = e.clientY;
              const ctm = svg.getScreenCTM();
              if (!ctm) return;
              const inv = pt.matrixTransform(ctm.inverse());
              // Invert zoomTransform (centered at 650, 450)
              const ux = (inv.x - 650) / zoom + 650;
              const uy = (inv.y - 450) / zoom + 450;
              const mmX = Math.max(0, Math.min(ptpW, (ux - ptpPadX) / ptpScale));
              const mmY = Math.max(0, Math.min(ptpH, ptpH - (uy - ptpPadY) / ptpScale));
              onAddOperationAtPoint(activePartKey, ptpTool, Number(mmX.toFixed(1)), Number(mmY.toFixed(1)));
              setPtpTool("select");
            }}
          >
            <g transform={`translate(${650 * (1 - zoom)} ${450 * (1 - zoom)}) scale(${zoom})`}>
              {/* Vacuum Pods / Clamps */}
              {showPods && [0.22, 0.78].map((rx) => [0.25, 0.75].map((ry) => (
                <g key={`pod-${rx}-${ry}`} opacity={0.42} pointerEvents="none">
                  <rect
                    x={px(ptpW * rx) - 24}
                    y={py(ptpH * ry) - 24}
                    width={48}
                    height={48}
                    rx={6}
                    fill={isDark ? "#1e293b" : "#cbd5e1"}
                    stroke="#f59e0b"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                  />
                  <circle cx={px(ptpW * rx)} cy={py(ptpH * ry)} r={7} fill="#f59e0b" fillOpacity={0.35} />
                </g>
              )))}

              {/* Panel Stock Outline */}
              {activePart.shape === "poly" && activePart.outline.length > 2 ? (
                <polygon
                  points={activePart.outline.map(([ox, oy]) => `${px(ox)},${py(oy)}`).join(" ")}
                  fill={isDark ? "#17212e" : "#ffffff"}
                  stroke={isDark ? "#e2e8f0" : "#0f172a"}
                  strokeWidth="2"
                />
              ) : (
                <rect
                  x={px(0)}
                  y={py(ptpH)}
                  width={ptpW * ptpScale}
                  height={ptpH * ptpScale}
                  fill={isDark ? "#17212e" : "#ffffff"}
                  stroke={isDark ? "#e2e8f0" : "#0f172a"}
                  strokeWidth="2"
                />
              )}

              {/* Active Edge Highlight when an Edge Face is selected */}
              {ptpFace === "edge-front" && <line x1={px(0)} y1={py(0)} x2={px(ptpW)} y2={py(0)} stroke="#14b8a6" strokeWidth="5" />}
              {ptpFace === "edge-back" && <line x1={px(0)} y1={py(ptpH)} x2={px(ptpW)} y2={py(ptpH)} stroke="#14b8a6" strokeWidth="5" />}
              {ptpFace === "edge-left" && <line x1={px(0)} y1={py(0)} x2={px(0)} y2={py(ptpH)} stroke="#14b8a6" strokeWidth="5" />}
              {ptpFace === "edge-right" && <line x1={px(ptpW)} y1={py(0)} x2={px(ptpW)} y2={py(ptpH)} stroke="#14b8a6" strokeWidth="5" />}

              {/* Dimensions Label */}
              <text x={px(0)} y={py(ptpH) - 10} fill={isDark ? "#94a3b8" : "#475569"} fontSize="13" fontFamily="monospace">
                {activePart.cabName} · {activePart.name} · {ptpW.toFixed(1)} × {ptpH.toFixed(1)} × {activePart.thickness} mm · Face: {ptpFace.toUpperCase()}
              </text>

              {/* Operations + Toolpaths Overlay */}
              {partOps.map((op) => {
                const isSel = selection?.kind === "operation" && selection.operationId === op.id;
                const opPaths = profile ? generateOperationToolpaths(op, activePart, profile) : [];
                const col = !op.enabled
                  ? "#64748b"
                  : op.type === "drill-edge"
                    ? "#14b8a6"
                    : op.type === "pocket" || op.type === "cutout"
                      ? "#c084fc"
                      : op.type.startsWith("drill")
                        ? "#ef4444"
                        : op.type === "profile"
                          ? "#fb923c"
                          : "#38bdf8";

                return (
                  <g
                    key={op.id}
                    opacity={op.enabled ? 1 : 0.35}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTarget({ kind: "operation", partKey: op.partKey, operationId: op.id });
                    }}
                  >
                    {/* Preview paths */}
                    {opPaths.map((p) => {
                      if (p.center && p.radius === 0) {
                        const rPx = Math.max(4, (op.diameter / 2) * ptpScale);
                        return (
                          <g key={p.id}>
                            <circle
                              cx={px(p.center[0])}
                              cy={py(p.center[1])}
                              r={rPx}
                              fill={col}
                              fillOpacity={isSel ? 0.5 : 0.25}
                              stroke={isSel ? "#facc15" : col}
                              strokeWidth={isSel ? 3 : 1.5}
                            />
                            {op.type === "drill-edge" && (
                              <circle cx={px(p.center[0])} cy={py(p.center[1])} r={rPx + 4} fill="none" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="3 2" />
                            )}
                          </g>
                        );
                      }
                      const pts = toolpathPoints(p);
                      return (
                        <polyline
                          key={p.id}
                          points={pts.map(([x, y]) => `${px(x)},${py(y)}`).join(" ")}
                          fill="none"
                          stroke={isSel ? "#facc15" : col}
                          strokeWidth={isSel ? 3 : Math.max(1.5, showToolEnvelope ? p.toolDiameter * ptpScale * 0.25 : 2)}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                      );
                    })}
                    {op.type === "drill-blind" || op.type === "drill-hinge" || op.type === "drill-shelf" || op.type === "drill-through" ? (
                      op.center && (
                        <title>{`${op.label} · Ø${op.diameter}mm × Z-${op.depth}mm (${op.drillSpindleId ? op.drillSpindleId.toUpperCase() : `T${op.toolNumber}`})`}</title>
                      )
                    ) : null}
                  </g>
                );
              })}

              {/* Point-to-Point Live Simulation Backplot */}
              <g data-simulation-overlay>
                {simMoves.slice(0, activeSimState?.moveIndex ?? 0).map((m, idx) => {
                  if (Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]) < 1e-4) return null;
                  const isRap = m.kind === "rapid" || m.kind === "retract";
                  return (
                    <line
                      key={`ptp-done-${idx}`}
                      x1={px(m.from[0])}
                      y1={py(m.from[1])}
                      x2={px(m.to[0])}
                      y2={py(m.to[1])}
                      stroke={isRap ? RAPID_COLOR : "#facc15"}
                      strokeWidth={isRap ? 1.5 : 2.8}
                      strokeDasharray={isRap ? "4 4" : undefined}
                      opacity={0.9}
                    />
                  );
                })}
                {toolPosition && (
                  <circle
                    cx={px(toolPosition[0])}
                    cy={py(toolPosition[1])}
                    r={Math.max(5, ((activeTool?.diameter ?? 5) * ptpScale) / 2)}
                    fill="#fbbf24"
                    stroke="#0f172a"
                    strokeWidth="2"
                  />
                )}
              </g>

              {/* Origin Marker */}
              <circle cx={px(0)} cy={py(0)} r="5" fill="#ef4444" />
              <text x={px(0) + 8} y={py(0) + 15} fill="#ef4444" fontSize="11" fontWeight="700" fontFamily="monospace">
                X0 Y0
              </text>
            </g>
          </svg>
        ) : placedSheet ? (
          /* NESTING 2D INTERACTIVE SHEET CANVAS */
          <svg
            ref={sheetSvgRef}
            viewBox="0 0 1400 1000"
            className="mx-auto block h-full max-h-full w-auto max-w-full rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#060a10] shadow-sm"
            role="img"
            aria-label={`Portrait CNC toolpath sheet ${placedSheet.index + 1}`}
          >
            <defs>
              <marker id="start-arrow" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
                <path d="M0,0 L5,2.5 L0,5 Z" fill={PATH_COLORS.profile} />
              </marker>
            </defs>
            <g transform={zoomTransform}>
              <rect x={sheetX} y={sheetY} width={sheetH * scale * displayWidthScale} height={sheetW * scale} fill={isDark ? "#162233" : "#e2e8f0"} stroke={isDark ? "#94a3b8" : "#475569"} strokeWidth="1.5" />
              <text x={sheetX + 6} y={sheetY - 6} fill={isDark ? "#94a3b8" : "#475569"} fontSize="8">
                {sheetH} × {sheetW} mm · Sheet {placedSheet.index + 1} ({(placedSheet.util * 100).toFixed(1)}% util)
              </text>

              {placedSheet.placed.map((placed, index) => {
                const outline = placedOutline(placed).map(([x, y]) => [x + placed.x + margin, y + placed.y + margin] as [number, number]);
                const polygon = outline.map(([x, y]) => `${sx(y)},${sy(x)}`).join(" ");
                const isFocused = focusBoard === null || focusBoard === index;
                const pKey = partCanonicalKey(placed.part);
                const isLocked = Boolean(lockedPlacements[pKey]);
                const cutSequence = cutSequenceByPart.get(index) ?? index + 1;
                const centerX = sx(placed.y + margin + placed.h / 2);
                const centerY = sy(placed.x + margin + placed.w / 2);
                const badgeWidth = Math.max(19, String(cutSequence).length * 7 + 7);
                const visualBoardWidth = placed.h * scale * displayWidthScale;
                const visualBoardHeight = placed.w * scale;
                return (
                  <g
                    key={`${placed.part.name}-${index}`}
                    role="button"
                    tabIndex={0}
                    onPointerDown={(e) => beginPartDrag(e, index)}
                    onPointerMove={updatePartDrag}
                    onPointerUp={endPartDrag}
                    onPointerCancel={endPartDrag}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onFocusBoard(focusBoard === index ? null : index);
                        onSelectTarget({ kind: "part", partKey: pKey, placedIndex: index });
                      }
                    }}
                    style={{ cursor: isLocked ? "pointer" : "grab", touchAction: "none" }}
                  >
                    <polygon
                      points={polygon}
                      fill={focusBoard === index ? (isDark ? "#334155" : "#cbd5e1") : (isDark ? "#17212e" : "#ffffff")}
                      fillOpacity={focusBoard === index ? 0.5 : isDark ? 0.28 : 0.85}
                      stroke={isLocked ? "#f59e0b" : isDark ? "#f8fafc" : "#0f172a"}
                      strokeWidth={isLocked || focusBoard === index ? "2.4" : "1.6"}
                      strokeDasharray={isLocked ? "5 3" : undefined}
                      opacity={isFocused ? 1 : 0.35}
                    />
                    <title>{`Cut ${cutSequence} · ${placed.part.name} · ${placed.w}×${placed.h}mm${isLocked ? " (LOCKED)" : ""}`}</title>
                    <g pointerEvents="none" opacity={isFocused ? 1 : 0.35}>
                      <rect x={centerX - badgeWidth / 2} y={centerY - 17} width={badgeWidth} height="16" rx="3" fill={isDark ? "#111827" : "#fef3c7"} stroke={isLocked ? "#f59e0b" : isDark ? "#fbbf24" : "#b45309"} strokeWidth="1" />
                      <text x={centerX} y={centerY - 6} fill={isDark ? "#fcd34d" : "#92400e"} fontSize="9" fontWeight="700" textAnchor="middle">
                        {isLocked ? "🔒" : ""}{String(cutSequence).padStart(2, "0")}
                      </text>
                    </g>
                    {visualBoardWidth >= 70 && visualBoardHeight >= 24 && (
                      <text x={centerX} y={centerY + 10} fill={isFocused ? (isDark ? "#f8fafc" : "#0f172a") : "#64748b"} fontSize="9" fontWeight="600" textAnchor="middle" pointerEvents="none">
                        {placed.part.name.slice(0, Math.max(4, Math.floor(visualBoardWidth / 6)))}
                      </text>
                    )}
                  </g>
                );
              })}

              {visiblePaths.map((path) => {
                const isSheetClampHole = path.id.startsWith("sheet-screw-hole-");
                const color = isSheetClampHole ? "#ef4444" : PATH_COLORS[path.kind];
                const ownerIndex = Number(path.id.match(/^part-(\d+)-/)?.[1] ?? 0) - 1;
                const dimmed = !isSheetClampHole && focusBoard !== null && focusBoard !== ownerIndex;
                const pathTransform = `matrix(${scale * displayWidthScale} 0 0 ${-scale} ${sheetX} ${sheetY + sheetW * scale})`;
                if (path.center && path.radius === 0) {
                  return (
                    <g key={path.id} transform={pathTransform} opacity={dimmed ? 0.12 : 0.95}>
                      {showToolEnvelope && <circle cx={path.center[1]} cy={path.center[0]} r={path.toolDiameter / 2 + 0.8} fill={CUT_SWEEP_COLOR} fillOpacity="0.22" stroke="#86efac" strokeWidth="0.35" />}
                      <circle cx={path.center[1]} cy={path.center[0]} r={showToolEnvelope ? path.toolDiameter / 2 : 1.2 / scale} fill={color} fillOpacity="0.92" stroke={color} strokeWidth={showToolEnvelope ? 0.45 : 1.2} />
                    </g>
                  );
                }
                if (path.center && path.radius != null && path.radius > 0) {
                  return (
                    <g key={path.id} transform={pathTransform} opacity={dimmed ? 0.12 : 0.9}>
                      {showToolEnvelope && <circle cx={path.center[1]} cy={path.center[0]} r={path.radius + path.toolDiameter / 2} fill="none" stroke={CUT_SWEEP_COLOR} strokeOpacity="0.3" strokeWidth={path.toolDiameter} />}
                      <circle cx={path.center[1]} cy={path.center[0]} r={path.radius} fill="none" stroke={color} strokeWidth={showToolEnvelope ? "0.7" : 1.2 / scale} />
                    </g>
                  );
                }
                const points = toolpathPoints(path);
                if (showToolEnvelope && points.length > 1) {
                  return (
                    <g key={path.id} transform={pathTransform} opacity={dimmed ? 0.12 : 0.9}>
                      <polyline points={points.map(([x, y]) => `${y},${x}`).join(" ")} fill="none" stroke={CUT_SWEEP_COLOR} strokeOpacity="0.2" strokeWidth={path.toolDiameter} strokeLinejoin="round" strokeLinecap="round" />
                      <polyline points={points.map(([x, y]) => `${y},${x}`).join(" ")} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
                    </g>
                  );
                }
                return <polyline key={path.id} points={points.map(([x, y]) => `${sx(y)},${sy(x)}`).join(" ")} fill="none" stroke={color} strokeWidth="1.5" opacity={dimmed ? 0.12 : 0.9} strokeLinejoin="round" strokeLinecap="round" />;
              })}

              {/* Profile Start Nodes */}
              {paths.filter((p) => visibleKinds.profile && p.kind === "profile" && p.points?.length && (toolFilter === "all" || p.toolNumber === toolFilter)).map((path) => {
                const ownerIndex = Number(path.id.match(/^part-(\d+)-/)?.[1] ?? 0) - 1;
                const requestedNode = startNodesByPart[ownerIndex] ?? 0;
                const points = path.closed ? cncProfileStartNodePoints(cncRestoreProfileStartNodePoints(path.points!, requestedNode)) : path.points!;
                const selectedNode = ((Math.trunc(requestedNode) % points.length) + points.length) % points.length;
                const start = points[selectedNode];
                const next = points[(selectedNode + 1) % points.length] ?? start;
                const showNodes = focusBoard === ownerIndex;
                const showStart = focusBoard === null || focusBoard === ownerIndex;
                return (
                  <g key={`start-${path.id}`}>
                    {showStart && (
                      <>
                        <line x1={sx(start[1])} y1={sy(start[0])} x2={sx(start[1] + (next[1] - start[1]) * 0.35)} y2={sy(start[0] + (next[0] - start[0]) * 0.35)} stroke={PATH_COLORS.profile} strokeWidth="2" markerEnd="url(#start-arrow)" pointerEvents="none" />
                        <circle cx={sx(start[1])} cy={sy(start[0])} r="5" fill={PATH_COLORS.profile} stroke={isDark ? "#fff7ed" : "#0f172a"} strokeWidth="1.5" pointerEvents="none" />
                      </>
                    )}
                    {showNodes && points.map((pt, nodeIdx) => (
                      <circle
                        key={`node-${nodeIdx}`}
                        cx={sx(pt[1])}
                        cy={sy(pt[0])}
                        r={nodeIdx === selectedNode ? 4.5 : 3.2}
                        fill={nodeIdx === selectedNode ? PATH_COLORS.profile : isDark ? "#0f172a" : "#ffffff"}
                        stroke={nodeIdx === selectedNode ? "#fff7ed" : "#fbbf24"}
                        strokeWidth="1.3"
                        className="cursor-pointer"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => { e.stopPropagation(); onSetPartStartNode(ownerIndex, nodeIdx); }}
                      />
                    ))}
                  </g>
                );
              })}

              {tabMarkers.map(({ id, point }) => (
                <circle key={id} cx={sx(point[1])} cy={sy(point[0])} r="3" fill={isDark ? "#060a10" : "#ffffff"} stroke="#0284c7" strokeWidth="1.5" />
              ))}

              {/* Simulation overlay */}
              <g data-simulation-overlay>
                {useSimBackplot && activeSimState ? (
                  <>
                    {simMoves.slice(0, activeSimState.moveIndex).map((m, idx) => {
                      if (Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]) < 1e-4) return null;
                      const isRap = m.kind === "rapid" || m.kind === "retract";
                      const stroke = isRap ? RAPID_COLOR : m.kind === "ramp" ? "#38bdf8" : m.operationKind === "system" ? RAPID_COLOR : PATH_COLORS[m.operationKind];
                      return <line key={`sim-${idx}`} x1={sx(m.from[1])} y1={sy(m.from[0])} x2={sx(m.to[1])} y2={sy(m.to[0])} stroke={stroke} strokeWidth={isRap ? 1.6 : 2.5} strokeDasharray={isRap ? "4 4" : undefined} strokeLinecap="round" opacity={isRap ? 0.78 : 0.95} />;
                    })}
                    {(() => {
                      const m = activeSimState.activeMove;
                      const [tx, ty] = activeSimState.pos3d;
                      if (Math.hypot(tx - m.from[0], ty - m.from[1]) < 1e-4) return null;
                      const isRap = m.kind === "rapid" || m.kind === "retract";
                      const stroke = isRap ? RAPID_COLOR : m.kind === "ramp" ? "#38bdf8" : m.operationKind === "system" ? RAPID_COLOR : PATH_COLORS[m.operationKind];
                      return <line x1={sx(m.from[1])} y1={sy(m.from[0])} x2={sx(ty)} y2={sy(tx)} stroke={stroke} strokeWidth={isRap ? 2 : 3.2} strokeDasharray={isRap ? "4 4" : undefined} strokeLinecap="round" />;
                    })()}
                  </>
                ) : (
                  <>
                    {backplot.completed.map((move, idx) => move.points.length > 1 && (
                      <polyline key={`done-${idx}`} points={move.points.map(([x, y]) => `${sx(y)},${sy(x)}`).join(" ")} fill="none" stroke={move.kind === "rapid" ? RAPID_COLOR : PATH_COLORS[simulationPaths[move.operationIndex]?.kind ?? "profile"]} strokeWidth={move.kind === "cut" ? 2.5 : 1.8} strokeDasharray={move.kind === "rapid" ? "4 4" : undefined} opacity={0.9} />
                    ))}
                    {backplot.activeMove && backplot.activePoints.length > 1 && (
                      <polyline points={backplot.activePoints.map(([x, y]) => `${sx(y)},${sy(x)}`).join(" ")} fill="none" stroke={backplot.activeMove.kind === "rapid" ? RAPID_COLOR : PATH_COLORS[simulationPaths[backplot.activeMove.operationIndex]?.kind ?? "profile"]} strokeWidth={3} strokeDasharray={backplot.activeMove.kind === "rapid" ? "4 4" : undefined} />
                    )}
                  </>
                )}
                {toolPosition && (
                  <circle cx={sx(toolPosition[1])} cy={sy(toolPosition[0])} r={Math.max(3, ((activeTool?.diameter ?? 4) * scale) / 2)} fill="#fbbf24" stroke="#111827" strokeWidth="1.5" />
                )}
              </g>

              <path d={`M ${originX} ${originY} l 0 ${origin.includes("right") ? 14 : -14} M ${originX} ${originY} l ${origin.includes("top") ? -14 : 14} 0`} stroke="#ef4444" strokeWidth="3" strokeLinecap="square" />
              <circle cx={originX} cy={originY} r="2" fill="#ef4444" />
              <text x={originX + (origin.includes("top") ? -18 : 18)} y={originY + (origin.includes("right") ? 11 : -8)} fill="#ef4444" fontSize="7" fontWeight="700" textAnchor={origin.includes("top") ? "end" : "start"}>
                MACHINE ZERO (X0 Y0)
              </text>
            </g>
          </svg>
        ) : (
          <div className="text-xs text-ink-400">Select parts or sheets to inspect toolpaths.</div>
        )}

        {/* Quick floating lock button when a board is focused in Nesting Mode */}
        {mode === "nesting" && viewMode === "2d" && placedSheet && focusBoard != null && placedSheet.placed[focusBoard] && (
          <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 rounded-[4px] border border-slate-300 dark:border-white/[0.15] bg-white/95 dark:bg-[#09101a]/95 px-2.5 py-1 shadow-md text-[10.5px]">
            <span className="font-semibold text-ink-100">{placedSheet.placed[focusBoard].part.name}</span>
            <Btn
              size="sm"
              variant={lockedPlacements[partCanonicalKey(placedSheet.placed[focusBoard].part)] ? "warn" : "default"}
              className="!py-0.5 !px-1.5 text-[10px]"
              onClick={() => onToggleLockPart(partCanonicalKey(placedSheet.placed[focusBoard].part))}
            >
              {lockedPlacements[partCanonicalKey(placedSheet.placed[focusBoard].part)]
                ? <><Lock size={10} /> Locked</>
                : <><Unlock size={10} /> Lock Part</>}
            </Btn>
            <Btn size="sm" variant="ghost" className="!py-0.5 !px-1 text-[10px]" onClick={() => onFocusBoard(null)}>Show Sheet</Btn>
          </div>
        )}

        {mode === "point-to-point" && ptpTool !== "select" && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-[4px] border border-sky-500/40 bg-white/95 dark:bg-[#09101a]/95 px-2.5 py-1 text-[10.5px] text-sky-700 dark:text-sky-200 shadow-sm">
            <Crosshair size={12} /> Click anywhere on the panel to place a {ptpTool === "drill-edge" ? "horizontal edge bore" : ptpTool === "pocket" ? "rectangular pocket" : "vertical bore"}
          </div>
        )}
      </div>

      {/* Simulation Transport & Telemetry Bar */}
      <div className="shrink-0 border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0b121e] px-2.5 py-1.5 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Btn size="sm" variant="primary" onClick={onTogglePlay}>
            {playing ? <Pause size={11} /> : <Play size={11} />} {playing ? "Pause" : "Simulate"}
          </Btn>
          <Btn size="sm" variant="ghost" onClick={onStopSimulation} title="Stop and reset simulation">
            <Square size={11} /> Reset
          </Btn>
          <Btn size="sm" variant="ghost" disabled={useSimBackplot ? activeLineNumber == null || activeLineNumber <= (simTimeline.lineStops[0]?.lineNumber ?? 0) : backplot.completedLineCount <= 0} onClick={() => onStepLine(-1)}>
            <SkipBack size={11} /> Step-
          </Btn>
          <Btn size="sm" variant="ghost" disabled={useSimBackplot ? progress >= 100 : backplot.completedLineCount >= backplot.lineProgress.length} onClick={() => onStepLine(1)}>
            <SkipForward size={11} /> Step+
          </Btn>
          <Btn size="sm" variant="ghost" disabled={activeOperationIdx <= 0} onClick={() => onJumpOperation(Math.max(0, activeOperationIdx - 1))}>
            Prev Op
          </Btn>
          <Btn size="sm" variant="ghost" disabled={activeOperationIdx >= totalOperations - 1} onClick={() => onJumpOperation(Math.min(totalOperations - 1, activeOperationIdx + 1))}>
            Next Op
          </Btn>
          <select className="inp !w-auto !py-0.5 !px-1.5 text-[10px]" value={playbackSpeed} onChange={(e) => onChangePlaybackSpeed(Number(e.target.value))} aria-label="Simulation speed">
            <option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option>
          </select>
          <label className="flex min-w-[120px] flex-1 items-center gap-2 font-mono text-[10px] text-ink-300 tabular-nums">
            <input className="w-full accent-sky-600 dark:accent-sky-400" type="range" min="0" max="100" step="0.1" value={progress}
              onChange={(e) => onChangeProgress(Number(e.target.value))} aria-label="Simulation progress scrubber" />
            {Math.round(progress)}%
          </label>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-[9.5px] tabular-nums">
          <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-black/20 px-2 py-0.5 text-ink-400 truncate">
            Op: <b className="text-ink-100">{activeOperation ? `${activeOperationIdx + 1}/${totalOperations} ${activeOperation.kind}` : "Idle"}</b>
            {activePassCount > 0 && <span className="ml-1">p{activePassNumber}/{activePassCount}</span>}
          </div>
          <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-black/20 px-2 py-0.5 text-ink-400 truncate">
            Tool: <b className="text-sky-700 dark:text-sky-300">{activeOperation ? `T${activeOperation.toolNumber} Ø${activeOperation.toolDiameter}` : `T${toolNumbers.join(",") || "—"}`}</b>
            {activeSimState?.activeMove.feedRate ? <span className="ml-1">F{Math.round(activeSimState.activeMove.feedRate)}</span> : null}
          </div>
          <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-black/20 px-2 py-0.5 text-ink-400 truncate">
            {toolPosition ? `X${toolPosition[0].toFixed(1)} Y${toolPosition[1].toFixed(1)}${activeToolZ != null ? ` Z${activeToolZ.toFixed(1)}` : ""}` : "Pos —"}
          </div>
          <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-black/20 px-2 py-0.5 text-ink-400 truncate">
            Cycle: <b className="text-ink-100">{estimatedCutSeconds == null ? estimateUnavailableReason : `${Math.floor(estimatedCutSeconds / 60)}m${Math.round(estimatedCutSeconds % 60)}s`}</b> · {(totalCutLength / 1000).toFixed(1)}m ({totalPasses}p)
          </div>
        </div>
      </div>

      {/* Full-Screen Sheet Modal */}
      {fullSheetOpen && placedSheet && createPortal(
        <div className="fixed inset-0 z-[130] flex flex-col bg-slate-900/85 dark:bg-[#05080f]/95 p-3 sm:p-5" role="dialog" aria-modal="true" aria-label="Full Screen 2D Sheet Simulation">
          <div className="mb-2 flex items-center justify-between gap-2 rounded-[5px] border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0a0f18] p-2">
            <span className="font-mono text-xs font-semibold text-ink-100">
              {placedSheet.material.toUpperCase()} · {placedSheet.thickness}mm · Sheet {placedSheet.index + 1} · {placedSheet.sheetW}×{placedSheet.sheetH}mm
            </span>
            <div className="flex items-center gap-1.5">
              <Btn size="sm" variant="primary" onClick={onTogglePlay}>{playing ? <Pause size={12} /> : <Play size={12} />} {playing ? "Pause" : "Simulate"}</Btn>
              <Btn size="sm" variant="ghost" onClick={onStopSimulation}><RotateCcw size={12} /></Btn>
              <Btn size="sm" variant="ghost" onClick={() => setFullSheetZoom((z) => Math.max(1, z - 0.25))}><Minus size={12} /></Btn>
              <span className="font-mono text-xs text-ink-300">{Math.round(fullSheetZoom * 100)}%</span>
              <Btn size="sm" variant="ghost" onClick={() => setFullSheetZoom((z) => Math.min(4, z + 0.25))}><Plus size={12} /></Btn>
              <Btn size="sm" variant="ghost" onClick={() => setFullSheetOpen(false)}><X size={14} /></Btn>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-auto rounded-[5px] border border-slate-300 dark:border-white/10 blueprint-grid p-2">
            <div ref={fullSheetRef} className="min-h-full min-w-full" />
          </div>
        </div>,
        document.body,
      )}

      {/* Full-Screen 3D Modal */}
      {full3DOpen && effective3DSheet && createPortal(
        <div className="fixed inset-0 z-[135] flex flex-col bg-slate-900/90 dark:bg-[#05080f]/[0.98] p-3 sm:p-5" role="dialog" aria-modal="true" aria-label="Full Screen 3D CNC Cut Preview">
          <div className="mb-2 flex items-center justify-between gap-2 rounded-[5px] border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0a0f18] p-2">
            <span className="font-mono text-xs font-semibold text-ink-100">
              3D Cut Preview · {effective3DSheet.sheetW}×{effective3DSheet.sheetH}×{effective3DSheet.thickness}mm
            </span>
            <div className="flex items-center gap-1.5">
              <Btn size="sm" variant="primary" onClick={onTogglePlay}>{playing ? <Pause size={12} /> : <Play size={12} />}</Btn>
              <Btn size="sm" variant="ghost" onClick={onStopSimulation}><RotateCcw size={12} /></Btn>
              <Btn size="sm" variant="ghost" onClick={() => setFull3DOpen(false)}><X size={14} /></Btn>
            </div>
          </div>
          <div className="flex-1 min-h-0">
            <CncCut3DCanvas
              sheet={effective3DSheet}
              margin={effective3DMargin}
              moves={threeDMoves}
              progress={progress}
              playing={playing}
              theme={isDark ? "dark" : "light"}
              screwHoles={mode === "nesting" ? screwHoles : []}
              activeToolDiameter={activeTool?.diameter ?? 6}
              originCorner={origin}
            />
          </div>
          <input
            type="range"
            min="0"
            max="100"
            step="0.1"
            value={progress}
            onChange={(e) => onChangeProgress(Number(e.target.value))}
            className="mt-2 w-full accent-sky-600 dark:accent-sky-400"
          />
        </div>,
        document.body,
      )}
    </div>
  );
}
