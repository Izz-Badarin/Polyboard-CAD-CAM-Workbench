import { useMemo, useRef, useState } from "react";
import { Columns3, ArrowDownUp, Rows3, Layers, ScanEye, PanelTop } from "lucide-react";
import type { Cabinet, ColumnSpec, RowSpec, Settings } from "../types";
import { backThkOf, boxHeight, carcassDepth, columnLayout, doorDims, drawerBank, effectiveCarcassDepth, frontThk, kickH, stackOn } from "../lib/model";
import { resolveCabinetMethod, solveCarcassJoints } from "../lib/polyboard";
import { mkColumn, mkDrawer, slideDepthForCabinet, uid } from "../lib/defaults";
import { manualShelfPositions, splitColumnIntoRows } from "../lib/editCabinet";
import { useUiTheme } from "../lib/theme";

function shelfYsInZone(col: ColumnSpec, rowH: number): number[] {
  if (col.shelves <= 0 || col.drawers.length > 0) return [];
  if (col.shelfMode === "manual" && (col.shelfPositions?.length ?? 0) > 0) {
    return manualShelfPositions(rowH, col.shelves, col.shelfPositions ?? []);
  }
  return Array.from({ length: col.shelves }, (_, si) => (rowH * (si + 1)) / (col.shelves + 1));
}

function resolveRailHeight(col: ColumnSpec, S: Settings): number | null {
  const rail = col.rail ?? "off";
  if (rail === "off") return null;
  return col.railHeight ?? (rail === "suits" ? S.railSuitsH : rail === "dresses" ? S.railDressesH : S.railDouble1);
}

type DragState =
  | { kind: "row"; rowIdx: number; startY: number; origH1: number; origH2: number; deltaMm: number }
  | { kind: "col"; rowId: string; colIdx: number; startX: number; origW1: number; origW2: number; availW: number; deltaMm: number };

const HUMAN_PANEL_LABEL = (key: string): string => {
  if (key === "side-L") return "Left Side";
  if (key === "side-R") return "Right Side";
  if (key === "top") return "Top Panel";
  if (key === "bottom") return "Bottom Panel";
  if (key === "back") return "Back Panel";
  if (key.startsWith("row:")) return "Fixed Division Shelf";
  if (key.startsWith("upright:")) return "Vertical Upright";
  if (key.startsWith("shelf:")) return "Adjustable Shelf";
  if (key.startsWith("door:")) return "Door Leaf";
  return key;
};

export function CadSplit2DCanvas({
  cabinet,
  settings,
  selectedRowId,
  selectedColId,
  selectedPanelKey,
  onSelectZone,
  onSelectPanel,
  onUpdateCabinet,
}: {
  cabinet: Cabinet;
  settings: Settings;
  selectedRowId?: string;
  selectedColId?: string;
  selectedPanelKey?: string | null;
  onSelectZone?: (zone: { cabinetId: string; boxIdx?: number; rowId?: string; colId?: string }) => void;
  onSelectPanel?: (panelKey: string | null, zone?: { boxIdx?: number; rowId?: string; colId?: string }) => void;
  onUpdateCabinet?: (mutator: (c: Cabinet) => Cabinet) => void;
}) {
  const isDark = useUiTheme() === "dark";
  const [viewMode, setViewMode] = useState<"front" | "section">("front");
  const [drag, setDrag] = useState<DragState | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const method = useMemo(() => resolveCabinetMethod(cabinet, settings), [cabinet, settings]);
  const kh = kickH(cabinet, settings);
  const BH = boxHeight(cabinet, settings);
  const T = settings.bodyThk;
  const fThk = frontThk(cabinet, settings);
  const bThk = backThkOf(cabinet, settings);
  const joints = useMemo(() => solveCarcassJoints(cabinet, settings, method, BH, fThk, bThk), [cabinet, settings, method, BH, fThk, bThk]);
  const W = Math.max(120, cabinet.width);
  const H = Math.max(120, cabinet.height);
  const D = Math.max(80, cabinet.depth);
  const carcD = Math.round(effectiveCarcassDepth(cabinet, settings));
  const rawCarcD = Math.round(carcassDepth(cabinet, settings));

  // Color tokens aligned to Architectural Blueprint Cobalt & Drafting Steel
  const palette = useMemo(
    () => ({
      panelFill: isDark ? "#132237" : "#dbeafe",
      panelStroke: isDark ? "#38bdf8" : "#0369a1",
      doorFill: isDark ? "rgba(15, 118, 110, 0.14)" : "rgba(255, 255, 255, 0.72)",
      doorStroke: isDark ? "#2dd4bf" : "#0f766e",
      drawerFill: isDark ? "rgba(56, 189, 248, 0.10)" : "rgba(14, 165, 233, 0.10)",
      zoneActiveFill: isDark ? "rgba(56, 189, 248, 0.14)" : "rgba(2, 132, 199, 0.10)",
      zoneActiveStroke: isDark ? "#38bdf8" : "#0284c7",
      panelSelFill: isDark ? "rgba(251, 146, 60, 0.28)" : "rgba(194, 89, 11, 0.22)",
      panelSelStroke: isDark ? "#fb923c" : "#c2590b",
      dimStroke: isDark ? "#64748b" : "#475569",
      dimText: isDark ? "#cbd5e1" : "#1e293b",
      accentText: isDark ? "#7dd3fc" : "#0369a1",
      mutedFill: isDark ? "#0f172a" : "#e2e8f0",
      backFill: isDark ? "#1e293b" : "#cbd5e1",
    }),
    [isDark],
  );

  // Build effective rows with live drag preview (if dragging a horizontal row seam)
  const effectiveRows: RowSpec[] = useMemo(() => {
    if (!drag || drag.kind !== "row") return cabinet.rows;
    return cabinet.rows.map((r, idx) => {
      if (idx === drag.rowIdx) return { ...r, h: drag.origH1 + drag.deltaMm };
      if (idx === drag.rowIdx + 1) return { ...r, h: drag.origH2 - drag.deltaMm };
      return r;
    });
  }, [cabinet.rows, drag]);

  // Helper to get column pixel-widths after optional live column drag preview
  const getColsForRow = (row: RowSpec): ColumnSpec[] => {
    if (!drag || drag.kind !== "col" || drag.rowId !== row.id) return row.columns;
    return row.columns.map((c, idx) => {
      if (idx === drag.colIdx) return { ...c, width: drag.origW1 + drag.deltaMm };
      if (idx === drag.colIdx + 1) return { ...c, width: drag.origW2 - drag.deltaMm };
      return c;
    });
  };

  // Padding around drawing inside viewBox (in mm)
  const padL = 78;
  const padR = 54;
  const padT = 44;
  const padB = 56;
  const geomW = viewMode === "front" ? W : D;
  const vbW = geomW + padL + padR;
  const vbH = H + padT + padB;

  const clientDeltaToMm = (dxPx: number, dyPx: number) => {
    const svg = svgRef.current;
    if (!svg) return { dxMm: 0, dyMm: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = vbW / Math.max(1, rect.width);
    const scaleY = vbH / Math.max(1, rect.height);
    return { dxMm: dxPx * scaleX, dyMm: dyPx * scaleY };
  };

  const snapMm = (val: number, shift: boolean) => {
    const step = shift ? 5 : 1;
    return Math.round(val / step) * step;
  };

  const startRowDrag = (rowIdx: number, e: React.PointerEvent) => {
    if (!onUpdateCabinet || stackOn(cabinet)) return;
    const r1 = cabinet.rows[rowIdx];
    const r2 = cabinet.rows[rowIdx + 1];
    if (!r1 || !r2) return;
    e.preventDefault();
    e.stopPropagation();
    const sy = e.clientY;
    const origH1 = r1.h;
    const origH2 = r2.h;
    let latestDelta = 0;
    const minRow = 60;
    const clampDelta = (raw: number) => Math.max(-(origH1 - minRow), Math.min(origH2 - minRow, raw));
    setDrag({ kind: "row", rowIdx, startY: sy, origH1, origH2, deltaMm: 0 });

    const onMove = (ev: PointerEvent) => {
      const { dyMm } = clientDeltaToMm(0, ev.clientY - sy);
      // Note: moving pointer DOWN decreases lower row height? Rows draw from bottom-to-top in cabinet coordinates (y0 rises upward, SVG Y goes downward)
      // Wait: SVG draws top-to-bottom, row 0 at bottom (max Y), so moving pointer UP (dyMm < 0) INCREASES bottom row (r1)!
      latestDelta = clampDelta(snapMm(-dyMm, ev.shiftKey));
      setDrag({ kind: "row", rowIdx, startY: sy, origH1, origH2, deltaMm: latestDelta });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDrag(null);
      if (latestDelta !== 0) {
        onUpdateCabinet((c) => ({
          ...c,
          rows: c.rows.map((r, i) =>
            i === rowIdx
              ? { ...r, h: origH1 + latestDelta }
              : i === rowIdx + 1
                ? { ...r, h: origH2 - latestDelta }
                : r,
          ),
        }));
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const startColDrag = (row: RowSpec, colIdx: number, lays: ReturnType<typeof columnLayout>, e: React.PointerEvent) => {
    if (!onUpdateCabinet) return;
    const l1 = lays[colIdx];
    const l2 = lays[colIdx + 1];
    if (!l1 || !l2) return;
    e.preventDefault();
    e.stopPropagation();
    const sx = e.clientX;
    const origW1 = Math.round(l1.w);
    const origW2 = Math.round(l2.w);
    const availW = origW1 + origW2;
    let latestDelta = 0;
    const minCol = 80;
    const clampDelta = (raw: number) => Math.max(-(origW1 - minCol), Math.min(origW2 - minCol, raw));
    setDrag({ kind: "col", rowId: row.id, colIdx, startX: sx, origW1, origW2, availW, deltaMm: 0 });

    const onMove = (ev: PointerEvent) => {
      const { dxMm } = clientDeltaToMm(ev.clientX - sx, 0);
      latestDelta = clampDelta(snapMm(dxMm, ev.shiftKey));
      setDrag({ kind: "col", rowId: row.id, colIdx, startX: sx, origW1, origW2, availW, deltaMm: latestDelta });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDrag(null);
      if (latestDelta !== 0) {
        onUpdateCabinet((c) => ({
          ...c,
          rows: c.rows.map((r) =>
            r.id === row.id
              ? {
                  ...r,
                  columns: r.columns.map((col, idx) =>
                    idx === colIdx
                      ? { ...col, width: origW1 + latestDelta }
                      : idx === colIdx + 1
                        ? { ...col, width: origW2 - latestDelta }
                        : col,
                  ),
                }
              : r,
          ),
        }));
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  // SVG Y helper: cabinet y (from floor=0 upward to H) -> SVG y
  const sy = (cabY: number) => padT + (H - cabY);
  const isPanelSel = (key: string) => selectedPanelKey === key;

  const activeRowObj = effectiveRows.find((r) => r.id === selectedRowId) ?? effectiveRows[0];
  const activeColObj = activeRowObj?.columns.find((c) => c.id === selectedColId) ?? activeRowObj?.columns[0];

  const handleQuickSplitH = () => {
    if (!onUpdateCabinet || !activeRowObj) return;
    if (activeColObj) {
      onUpdateCabinet((c) => ({
        ...c,
        rows: c.rows.map((r) =>
          r.id === activeRowObj.id
            ? {
                ...r,
                columns: r.columns.map((col) =>
                  col.id === activeColObj.id
                    ? { ...col, ...splitColumnIntoRows(col, uid) }
                    : col,
                ),
              }
            : r,
        ),
      }));
    } else if (activeRowObj.h >= 120) {
      const h1 = Math.floor(activeRowObj.h / 2);
      const h2 = activeRowObj.h - h1;
      onUpdateCabinet((c) => {
        const idx = c.rows.findIndex((r) => r.id === activeRowObj.id);
        if (idx < 0) return c;
        const r1 = { ...c.rows[idx], h: h1 };
        const r2 = { id: uid(), h: h2, box: c.rows[idx].box, columns: [mkColumn({ shelves: 1 })] };
        return { ...c, rows: [...c.rows.slice(0, idx), r1, r2, ...c.rows.slice(idx + 1)] };
      });
    }
  };

  const handleQuickSplitV = () => {
    if (!onUpdateCabinet || !activeRowObj) return;
    onUpdateCabinet((c) => ({
      ...c,
      rows: c.rows.map((r) => {
        if (r.id !== activeRowObj.id) return r;
        const idx = selectedColId ? r.columns.findIndex((col) => col.id === selectedColId) : 0;
        const targetIdx = idx >= 0 ? idx : 0;
        const nextCols = [...r.columns];
        const autoSlide = slideDepthForCabinet(rawCarcD, c.isKitchen);
        const cloneCol = nextCols[targetIdx]?.drawers.length
          ? mkColumn({ drawers: [mkDrawer(Math.round(r.h / 2), { slideDepthCm: autoSlide })] })
          : mkColumn({ shelves: nextCols[targetIdx]?.shelves ?? 1 });
        nextCols.splice(targetIdx + 1, 0, cloneCol);
        return { ...r, columns: nextCols.map((col) => ({ ...col, width: 0 })) };
      }),
    }));
  };

  const handleEqualizeRows = () => {
    if (!onUpdateCabinet || cabinet.rows.length < 2) return;
    onUpdateCabinet((c) => {
      const n = c.rows.length;
      const base = Math.floor(BH / n);
      return {
        ...c,
        rows: c.rows.map((r, i) => ({ ...r, h: i === n - 1 ? BH - base * (n - 1) : base })),
      };
    });
  };

  // Compute row bottom elevations (cabinet coordinates from floor 0)
  let runY = kh;
  const rowGeoms = effectiveRows.map((row, ri) => {
    const yBottom = runY;
    const yTop = runY + row.h;
    runY = yTop;
    const colsForRow = getColsForRow(row);
    const rowWithPreview = colsForRow === row.columns ? row : { ...row, columns: colsForRow };
    const lays = columnLayout(cabinet, rowWithPreview, settings);
    return { row, ri, yBottom, yTop, lays };
  });

  // Top & Bottom exact rectangles based on Polyboard joint priorities!
  const topY = H - T;
  const botY = kh;
  const leftSideH = joints.sideH;
  const leftSideBottomY = kh + joints.sideYOffset;
  const rightSideH = joints.sideH;

  const topOverpassesLeft = method.structure.topPriority === "overpass";
  const topOverpassesRight = method.structure.topPriority === "overpass";
  const botOverpassesLeft = method.structure.bottomPriority === "overpass";
  const botOverpassesRight = method.structure.bottomPriority === "overpass";

  const topX0 = topOverpassesLeft ? 0 : T;
  const topW = W - (topOverpassesLeft ? 0 : T) - (topOverpassesRight ? 0 : T);
  const botX0 = botOverpassesLeft ? 0 : T;
  const botW = W - (botOverpassesLeft ? 0 : T) - (botOverpassesRight ? 0 : T);

  const selectedLabel = selectedPanelKey
    ? `Panel: ${HUMAN_PANEL_LABEL(selectedPanelKey)}`
    : activeColObj
      ? `Zone: R${effectiveRows.findIndex((r) => r.id === activeRowObj?.id) + 1} · C${(activeRowObj?.columns.findIndex((c) => c.id === activeColObj.id) ?? 0) + 1}`
      : "Cabinet Box";

  return (
    <div className="flex h-full min-h-[380px] flex-col bg-[#f3f6fa] dark:bg-[#08101c] blueprint-grid select-none">
      {/* Top 2D Drafting Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#0d1526] px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-md border border-slate-300 dark:border-white/[0.1] bg-slate-100 dark:bg-ink-900 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode("front")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors ${
                viewMode === "front"
                  ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 font-semibold"
                  : "text-ink-300 hover:text-ink-100"
              }`}
            >
              <PanelTop size={11} /> Front
            </button>
            <button
              type="button"
              onClick={() => setViewMode("section")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors ${
                viewMode === "section"
                  ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 font-semibold"
                  : "text-ink-300 hover:text-ink-100"
              }`}
            >
              <ScanEye size={11} /> Section
            </button>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-ink-900/70 px-2 py-0.5 text-[10.5px] font-medium text-sky-700 dark:text-sky-300">
            <Layers size={11} /> {method.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={`font-mono text-[10.5px] px-2 py-0.5 rounded border ${
              selectedPanelKey
                ? "border-orange-500/40 bg-orange-50 text-orange-800 dark:border-orange-400/40 dark:bg-orange-400/10 dark:text-orange-200"
                : "border-sky-500/30 bg-sky-50 text-sky-800 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-200"
            }`}
          >
            {selectedLabel}
          </span>

          {onUpdateCabinet && viewMode === "front" && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleQuickSplitH}
                title="Split selected section into stacked rows"
                className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-ink-900 px-2 py-0.5 text-[10.5px] font-medium text-ink-200 hover:border-sky-500/50 hover:text-sky-700 dark:hover:text-sky-300"
              >
                <Rows3 size={11} /> Split H
              </button>
              <button
                type="button"
                onClick={handleQuickSplitV}
                title="Split selected row into side-by-side columns"
                className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-ink-900 px-2 py-0.5 text-[10.5px] font-medium text-ink-200 hover:border-sky-500/50 hover:text-sky-700 dark:hover:text-sky-300"
              >
                <Columns3 size={11} /> Split V
              </button>
              {cabinet.rows.length > 1 && (
                <button
                  type="button"
                  onClick={handleEqualizeRows}
                  title="Equalize row heights"
                  className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-ink-900 px-2 py-0.5 text-[10.5px] font-medium text-ink-200 hover:border-sky-500/50 hover:text-sky-700 dark:hover:text-sky-300"
                >
                  <ArrowDownUp size={11} /> Equal
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Drafting SVG */}
      <div className="relative flex-1 min-h-[300px] p-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${vbW} ${vbH}`}
          className="h-full w-full"
          preserveAspectRatio="xMidYMid meet"
          onClick={() => {
            onSelectPanel?.(null);
            onSelectZone?.({ cabinetId: cabinet.id });
          }}
        >
          {viewMode === "front" ? (
            <g>
              {/* Plinth / Toe Kick / Legs */}
              {kh > 0 && (
                method.structure.plinthMode === "legs" ? (
                  <g>
                    {[48, W - 48].map((lx, idx) => (
                      <g key={idx}>
                        <rect
                          x={padL + lx - 18}
                          y={sy(kh)}
                          width={36}
                          height={kh}
                          fill={palette.mutedFill}
                          stroke={palette.dimStroke}
                          strokeWidth={1.5}
                        />
                        <rect
                          x={padL + lx - 24}
                          y={sy(12)}
                          width={48}
                          height={12}
                          fill={palette.dimStroke}
                        />
                      </g>
                    ))}
                  </g>
                ) : (
                  <g>
                    <rect
                      x={padL + (method.structure.plinthMode === "integrated-sides" ? T : 18)}
                      y={sy(kh)}
                      width={Math.max(20, W - (method.structure.plinthMode === "integrated-sides" ? 2 * T : 36))}
                      height={kh}
                      fill={palette.mutedFill}
                      stroke={palette.dimStroke}
                      strokeWidth={1.3}
                      strokeDasharray={method.structure.plinthMode === "separate-box" ? "6 4" : undefined}
                    />
                    <text
                      x={padL + W / 2}
                      y={sy(kh / 2) + 5}
                      textAnchor="middle"
                      fontSize={18}
                      fontFamily="monospace"
                      fill={palette.dimStroke}
                    >
                      {method.structure.plinthMode === "integrated-sides" ? `Integrated Kick ${kh}mm` : `Plinth ${kh}mm`}
                    </text>
                  </g>
                )
              )}

              {/* Back Panel fill hint inside carcass */}
              {cabinet.hasBack !== false && (
                <rect
                  x={padL + T}
                  y={sy(H - T)}
                  width={Math.max(10, W - 2 * T)}
                  height={Math.max(10, H - kh - 2 * T)}
                  fill={isPanelSel("back") ? palette.panelSelFill : (isDark ? "rgba(15, 23, 42, 0.45)" : "rgba(226, 232, 240, 0.45)")}
                  stroke={isPanelSel("back") ? palette.panelSelStroke : "transparent"}
                  strokeWidth={isPanelSel("back") ? 3 : 0}
                  style={{ cursor: "pointer" }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectPanel?.("back");
                  }}
                />
              )}

              {/* Carcass Zones, Shelves, Drawers & Doors */}
              {rowGeoms.map(({ row, ri, yBottom, lays }) => (
                <g key={row.id}>
                  {lays.map((lay) => {
                    const col = lay.col;
                    const cellX = padL + T + lay.x;
                    const cellW = lay.w;
                    const cellTopY = sy(yBottom + row.h);
                    const cellH = row.h;
                    const isZoneActive = selectedRowId === row.id && (!selectedColId || selectedColId === col.id) && !selectedPanelKey;

                    const bank = drawerBank(col, row.h, settings);
                    const shelvesYs = col.shelves > 0 ? shelfYsInZone(col, row.h) : [];
                    const railY = col.rail && col.rail !== "off" ? resolveRailHeight(col, settings) : null;
                    const doorInfo = col.door ? doorDims(cellW, col.door.full ? BH : row.h, col.door, settings) : null;

                    return (
                      <g
                        key={col.id}
                        style={{ cursor: "pointer" }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectPanel?.(null, { boxIdx: row.box ?? 0, rowId: row.id, colId: col.id });
                          onSelectZone?.({ cabinetId: cabinet.id, boxIdx: row.box ?? 0, rowId: row.id, colId: col.id });
                        }}
                      >
                        {/* Clickable internal zone backdrop */}
                        <rect
                          x={cellX}
                          y={cellTopY}
                          width={Math.max(4, cellW)}
                          height={Math.max(4, cellH)}
                          fill={isZoneActive ? palette.zoneActiveFill : "transparent"}
                          stroke={isZoneActive ? palette.zoneActiveStroke : (isDark ? "rgba(148,163,184,0.16)" : "rgba(100,116,139,0.20)")}
                          strokeWidth={isZoneActive ? 2.5 : 1}
                          strokeDasharray={isZoneActive ? "8 4" : undefined}
                        />

                        {/* Shelves (clickable panelKey: shelf:${col.id}:${si}) */}
                        {shelvesYs.map((shY, si) => {
                          const pKey = `shelf:${col.id}:${si}`;
                          const sel = isPanelSel(pKey);
                          return (
                            <rect
                              key={pKey}
                              x={cellX + 2}
                              y={sy(yBottom + shY + T / 2)}
                              width={Math.max(4, cellW - 4)}
                              height={T}
                              fill={sel ? palette.panelSelFill : palette.panelFill}
                              stroke={sel ? palette.panelSelStroke : palette.panelStroke}
                              strokeWidth={sel ? 3 : 1.5}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectPanel?.(pKey, { boxIdx: row.box ?? 0, rowId: row.id, colId: col.id });
                              }}
                            />
                          );
                        })}

                        {/* Hanging Rail */}
                        {railY !== null && (
                          <g>
                            <line
                              x1={cellX + 8}
                              y1={sy(yBottom + railY)}
                              x2={cellX + cellW - 8}
                              y2={sy(yBottom + railY)}
                              stroke={palette.dimStroke}
                              strokeWidth={5}
                              strokeLinecap="round"
                            />
                          </g>
                        )}

                        {/* Drawers */}
                        {col.drawers.length > 0 && (() => {
                          let dy = bank.y;
                          return col.drawers.map((dr) => {
                            const fTop = sy(yBottom + dy + dr.frontHeight - 2);
                            const fH = Math.max(12, dr.frontHeight - 4);
                            dy += dr.frontHeight;
                            return (
                              <g key={dr.id}>
                                <rect
                                  x={cellX + 3}
                                  y={fTop}
                                  width={Math.max(8, cellW - 6)}
                                  height={fH}
                                  fill={palette.drawerFill}
                                  stroke={palette.panelStroke}
                                  strokeWidth={1.6}
                                  strokeDasharray={dr.hidden ? "5 3" : undefined}
                                />
                                {dr.frontMdf && (
                                  <line
                                    x1={cellX + cellW / 2 - Math.min(40, cellW * 0.2)}
                                    y1={fTop + 26}
                                    x2={cellX + cellW / 2 + Math.min(40, cellW * 0.2)}
                                    y2={fTop + 26}
                                    stroke={palette.dimStroke}
                                    strokeWidth={3}
                                    strokeLinecap="round"
                                  />
                                )}
                              </g>
                            );
                          });
                        })()}

                        {/* Door Leaf Schematic Overlay (diagonal swing lines + clickable) */}
                        {col.door && doorInfo && !col.door.full && (
                          <g>
                            {Array.from({ length: doorInfo.count }).map((_, dj) => {
                              const leafW = cellW / doorInfo.count;
                              const lx = cellX + dj * leafW;
                              const pKey = `door:${col.id}:${dj}`;
                              const sel = isPanelSel(pKey);
                              const hingeLeft = doorInfo.count === 1 ? col.door!.swing === "left" : dj === 0;
                              const hx = hingeLeft ? lx : lx + leafW;
                              const mx = hingeLeft ? lx + leafW : lx;
                              return (
                                <g
                                  key={pKey}
                                  style={{ cursor: "pointer" }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectPanel?.(pKey, { boxIdx: row.box ?? 0, rowId: row.id, colId: col.id });
                                  }}
                                >
                                  <rect
                                    x={lx + 2}
                                    y={cellTopY + 2}
                                    width={Math.max(6, leafW - 4)}
                                    height={Math.max(6, cellH - 4)}
                                    fill={sel ? palette.panelSelFill : palette.doorFill}
                                    stroke={sel ? palette.panelSelStroke : palette.doorStroke}
                                    strokeWidth={sel ? 3 : 1.5}
                                  />
                                  {col.door!.type !== "sliding" && (
                                    <path
                                      d={`M${hx},${cellTopY + 2} L${mx},${cellTopY + cellH / 2} L${hx},${cellTopY + cellH - 2}`}
                                      fill="none"
                                      stroke={sel ? palette.panelSelStroke : palette.doorStroke}
                                      strokeWidth={1.3}
                                      strokeDasharray="6 4"
                                      opacity={0.75}
                                    />
                                  )}
                                </g>
                              );
                            })}
                          </g>
                        )}

                        {/* Internal Clear Dimension Label inside Cell */}
                        <text
                          x={cellX + cellW / 2}
                          y={cellTopY + cellH / 2 + 6}
                          textAnchor="middle"
                          fontSize={Math.min(20, Math.max(12, Math.min(cellW, cellH) * 0.14))}
                          fontFamily="monospace"
                          fontWeight={600}
                          fill={isZoneActive ? palette.zoneActiveStroke : palette.dimText}
                          style={{ pointerEvents: "none" }}
                        >
                          {Math.round(cellW)}×{Math.round(row.h)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Vertical Column Uprights (clickable + draggable!) */}
                  {lays.slice(1).map((lay, ui) => {
                    const ux = padL + T + lay.x - T;
                    const pKey = `upright:${row.id}:${lay.col.id}`;
                    const sel = isPanelSel(pKey);
                    return (
                      <g key={pKey}>
                        <rect
                          x={ux}
                          y={sy(yBottom + row.h)}
                          width={T}
                          height={row.h}
                          fill={sel ? palette.panelSelFill : palette.panelFill}
                          stroke={sel ? palette.panelSelStroke : palette.panelStroke}
                          strokeWidth={sel ? 3 : 1.5}
                          style={{ cursor: onUpdateCabinet ? "ew-resize" : "pointer" }}
                          onPointerDown={(e) => startColDrag(row, ui, lays, e)}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPanel?.(pKey, { boxIdx: row.box ?? 0, rowId: row.id });
                          }}
                        />
                        {onUpdateCabinet && (
                          <circle
                            cx={ux + T / 2}
                            cy={sy(yBottom + row.h / 2)}
                            r={6}
                            fill={palette.panelStroke}
                            style={{ pointerEvents: "none" }}
                          />
                        )}
                      </g>
                    );
                  })}

                  {/* Horizontal Row Divider Shelf above this row (except top-most row) */}
                  {ri < effectiveRows.length - 1 && (() => {
                    const nextRow = effectiveRows[ri + 1]!;
                    const pKey = `row:${nextRow.id}`;
                    const sel = isPanelSel(pKey);
                    const ry = sy(yBottom + row.h + T / 2);
                    return (
                      <g key={pKey}>
                        <rect
                          x={padL + T}
                          y={ry}
                          width={Math.max(10, W - 2 * T)}
                          height={T}
                          fill={sel ? palette.panelSelFill : palette.panelFill}
                          stroke={sel ? palette.panelSelStroke : palette.panelStroke}
                          strokeWidth={sel ? 3 : 1.5}
                          style={{ cursor: onUpdateCabinet && !stackOn(cabinet) ? "ns-resize" : "pointer" }}
                          onPointerDown={(e) => startRowDrag(ri, e)}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPanel?.(pKey, { boxIdx: nextRow.box ?? 0, rowId: nextRow.id });
                          }}
                        />
                        {onUpdateCabinet && !stackOn(cabinet) && (
                          <rect
                            x={padL + W / 2 - 14}
                            y={ry + T / 2 - 4}
                            width={28}
                            height={8}
                            rx={3}
                            fill={palette.panelStroke}
                            style={{ pointerEvents: "none" }}
                          />
                        )}
                      </g>
                    );
                  })()}
                </g>
              ))}

              {/* Structural Outer Carcass Panels (Overpass vs Underpass accurate) */}
              {/* Left Side */}
              <rect
                x={padL}
                y={sy(leftSideBottomY + leftSideH)}
                width={T}
                height={leftSideH}
                fill={isPanelSel("side-L") ? palette.panelSelFill : palette.panelFill}
                stroke={isPanelSel("side-L") ? palette.panelSelStroke : palette.panelStroke}
                strokeWidth={isPanelSel("side-L") ? 3.5 : 1.8}
                style={{ cursor: "pointer" }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPanel?.("side-L");
                }}
              />
              {/* Right Side */}
              <rect
                x={padL + W - T}
                y={sy(leftSideBottomY + rightSideH)}
                width={T}
                height={rightSideH}
                fill={isPanelSel("side-R") ? palette.panelSelFill : palette.panelFill}
                stroke={isPanelSel("side-R") ? palette.panelSelStroke : palette.panelStroke}
                strokeWidth={isPanelSel("side-R") ? 3.5 : 1.8}
                style={{ cursor: "pointer" }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPanel?.("side-R");
                }}
              />
              {/* Top Panel */}
              <rect
                x={padL + topX0}
                y={sy(topY + T)}
                width={Math.max(10, topW)}
                height={T}
                fill={isPanelSel("top") ? palette.panelSelFill : palette.panelFill}
                stroke={isPanelSel("top") ? palette.panelSelStroke : palette.panelStroke}
                strokeWidth={isPanelSel("top") ? 3.5 : 1.8}
                style={{ cursor: "pointer" }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPanel?.("top");
                }}
              />
              {/* Bottom Panel */}
              <rect
                x={padL + botX0}
                y={sy(botY + T)}
                width={Math.max(10, botW)}
                height={T}
                fill={isPanelSel("bottom") ? palette.panelSelFill : palette.panelFill}
                stroke={isPanelSel("bottom") ? palette.panelSelStroke : palette.panelStroke}
                strokeWidth={isPanelSel("bottom") ? 3.5 : 1.8}
                style={{ cursor: "pointer" }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPanel?.("bottom");
                }}
              />

              {/* Overall Technical Dimension Lines */}
              {/* Top Width Dimension */}
              <g stroke={palette.dimStroke} strokeWidth={1.3}>
                <line x1={padL} y1={padT - 18} x2={padL + W} y2={padT - 18} />
                <line x1={padL} y1={padT - 26} x2={padL} y2={padT - 6} />
                <line x1={padL + W} y1={padT - 26} x2={padL + W} y2={padT - 6} />
              </g>
              <text x={padL + W / 2} y={padT - 24} textAnchor="middle" fontSize={20} fontFamily="monospace" fontWeight={700} fill={palette.dimText}>
                {Math.round(W)} mm
              </text>

              {/* Left Height Dimension */}
              <g stroke={palette.dimStroke} strokeWidth={1.3}>
                <line x1={padL - 22} y1={padT} x2={padL - 22} y2={padT + H} />
                <line x1={padL - 30} y1={padT} x2={padL - 8} y2={padT} />
                <line x1={padL - 30} y1={padT + H} x2={padL - 8} y2={padT + H} />
              </g>
              <text
                x={padL - 32}
                y={padT + H / 2}
                textAnchor="middle"
                fontSize={20}
                fontFamily="monospace"
                fontWeight={700}
                fill={palette.dimText}
                transform={`rotate(-90 ${padL - 32} ${padT + H / 2})`}
              >
                {Math.round(H)} mm
              </text>

              {/* Joint Priority Annotation */}
              <text x={padL + W / 2} y={padT + H + 30} textAnchor="middle" fontSize={16} fontFamily="monospace" fill={palette.accentText}>
                Top: {method.structure.topPriority.toUpperCase()} · Bottom: {method.structure.bottomPriority.toUpperCase()} · Back: {method.structure.backMode.toUpperCase()}
              </text>
            </g>
          ) : (
            /* SIDE CROSS-SECTION VIEW (Rear Z=0 -> Front Z=D) */
            <g>
              {(() => {
                const backThk = cabinet.hasBack === false ? 0 : cabinet.backMaterial === "plywood" ? T : settings.backThk;
                const backInset = joints.backInsetFromRear;
                const doorThk = cabinet.hasFronts !== false ? settings.mdfThk : 0;
                const xRear = padL;
                const xCarcFront = padL + carcD;
                const xFrontDoor = padL + D;

                return (
                  <g>
                    {/* Top Panel Section */}
                    <rect
                      x={xRear + (method.structure.backMode === "applied" ? backThk : 0)}
                      y={sy(H)}
                      width={Math.max(20, carcD - (method.structure.backMode === "applied" ? backThk : 0))}
                      height={T}
                      fill={isPanelSel("top") ? palette.panelSelFill : palette.panelFill}
                      stroke={isPanelSel("top") ? palette.panelSelStroke : palette.panelStroke}
                      strokeWidth={isPanelSel("top") ? 3.5 : 1.8}
                      style={{ cursor: "pointer" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectPanel?.("top");
                      }}
                    />

                    {/* Bottom Panel Section */}
                    <rect
                      x={xRear + (method.structure.backMode === "applied" ? backThk : 0)}
                      y={sy(kh + T)}
                      width={Math.max(20, carcD - (method.structure.backMode === "applied" ? backThk : 0))}
                      height={T}
                      fill={isPanelSel("bottom") ? palette.panelSelFill : palette.panelFill}
                      stroke={isPanelSel("bottom") ? palette.panelSelStroke : palette.panelStroke}
                      strokeWidth={isPanelSel("bottom") ? 3.5 : 1.8}
                      style={{ cursor: "pointer" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectPanel?.("bottom");
                      }}
                    />

                    {/* Side Panel Ghost Profile */}
                    <rect
                      x={xRear}
                      y={sy(leftSideBottomY + leftSideH)}
                      width={carcD}
                      height={leftSideH}
                      fill={isPanelSel("side-L") ? palette.panelSelFill : "transparent"}
                      stroke={isPanelSel("side-L") ? palette.panelSelStroke : palette.panelStroke}
                      strokeWidth={isPanelSel("side-L") ? 3.5 : 1.5}
                      strokeDasharray={isPanelSel("side-L") ? undefined : "6 4"}
                      style={{ cursor: "pointer" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectPanel?.("side-L");
                      }}
                    />

                    {/* Back Panel & Dado Groove Zone */}
                    {cabinet.hasBack !== false && backThk > 0 && (
                      <rect
                        x={xRear + backInset}
                        y={sy(H - (method.structure.backMode === "grooved" ? T - method.structure.backGrooveDepthMm : 0))}
                        width={Math.max(4, backThk)}
                        height={Math.max(20, H - kh - (method.structure.backMode === "grooved" ? 2 * (T - method.structure.backGrooveDepthMm) : 0))}
                        fill={isPanelSel("back") ? palette.panelSelFill : palette.backFill}
                        stroke={isPanelSel("back") ? palette.panelSelStroke : palette.panelStroke}
                        strokeWidth={isPanelSel("back") ? 3.5 : 1.8}
                        style={{ cursor: "pointer" }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectPanel?.("back");
                        }}
                      />
                    )}

                    {/* Toe Kick Section */}
                    {kh > 0 && (
                      <rect
                        x={padL + Math.max(0, carcD - 30 - T)}
                        y={sy(kh)}
                        width={T}
                        height={kh}
                        fill={palette.mutedFill}
                        stroke={palette.dimStroke}
                        strokeWidth={1.5}
                      />
                    )}

                    {/* Internal Shelves & Row Dividers in Cross-Section */}
                    {rowGeoms.map(({ row, ri, yBottom }) => (
                      <g key={row.id}>
                        {ri < rowGeoms.length - 1 && (
                          <rect
                            x={xRear + backInset + backThk + 2}
                            y={sy(yBottom + row.h + T / 2)}
                            width={Math.max(20, carcD - backInset - backThk - 4)}
                            height={T}
                            fill={palette.panelFill}
                            stroke={palette.panelStroke}
                            strokeWidth={1.5}
                          />
                        )}
                        {(row.columns[0]?.shelves ?? 0) > 0 &&
                          shelfYsInZone(row.columns[0]!, row.h).map((shY, si) => (
                            <rect
                              key={si}
                              x={xRear + backInset + backThk + 4}
                              y={sy(yBottom + shY + T / 2)}
                              width={Math.max(20, carcD - backInset - backThk - 14)}
                              height={T}
                              fill={palette.panelFill}
                              stroke={palette.panelStroke}
                              strokeWidth={1.4}
                            />
                          ))}
                      </g>
                    ))}

                    {/* Front Door / Drawer Overlay */}
                    {doorThk > 0 && (
                      <rect
                        x={xFrontDoor - doorThk}
                        y={sy(H - 2)}
                        width={doorThk}
                        height={Math.max(20, H - kh - 4)}
                        fill={palette.doorFill}
                        stroke={palette.doorStroke}
                        strokeWidth={1.8}
                      />
                    )}

                    {/* Depth Dimension Arrows */}
                    <g stroke={palette.dimStroke} strokeWidth={1.3}>
                      <line x1={xRear} y1={padT - 18} x2={xFrontDoor} y2={padT - 18} />
                      <line x1={xRear} y1={padT - 26} x2={xRear} y2={padT - 6} />
                      <line x1={xFrontDoor} y1={padT - 26} x2={xFrontDoor} y2={padT - 6} />
                    </g>
                    <text x={(xRear + xFrontDoor) / 2} y={padT - 24} textAnchor="middle" fontSize={19} fontFamily="monospace" fontWeight={700} fill={palette.dimText}>
                      D {Math.round(D)} · Carcass {carcD} mm
                    </text>

                    {/* Rear / Front labels */}
                    <text x={xRear + 4} y={padT + H + 28} fontSize={15} fontFamily="monospace" fill={palette.dimStroke}>
                      REAR WALL (Back: {method.structure.backMode})
                    </text>
                    <text x={xCarcFront} y={padT + H + 28} textAnchor="end" fontSize={15} fontFamily="monospace" fill={palette.accentText}>
                      FRONT →
                    </text>
                  </g>
                );
              })()}
            </g>
          )}
        </svg>

        {/* Live Dragging Readout Chip */}
        {drag && (
          <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-md border border-sky-500/50 bg-white dark:bg-[#0d1526] px-3 py-1 font-mono text-[11.5px] font-semibold text-sky-700 dark:text-sky-300 shadow-lg">
            {drag.kind === "row"
              ? `R${drag.rowIdx + 1}: ${Math.round(drag.origH1 + drag.deltaMm)}mm · R${drag.rowIdx + 2}: ${Math.round(drag.origH2 - drag.deltaMm)}mm`
              : `C${drag.colIdx + 1}: ${Math.round(drag.origW1 + drag.deltaMm)}mm · C${drag.colIdx + 2}: ${Math.round(drag.origW2 - drag.deltaMm)}mm`}
          </div>
        )}
      </div>
    </div>
  );
}
