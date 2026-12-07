import { memo } from "react";
import { Columns3, Equal, Plus, Rows3, Trash2 } from "lucide-react";
import { useUiTheme } from "../lib/theme";
import type { Cabinet, ColumnSpec, DoorSpec, DrawerSpec, RowSpec, Settings } from "../types";
import {
  AVAILABLE_DRAWER_DEPTHS,
  mkColumn,
  mkDoor,
  mkDrawer,
  recommendedShelves,
  shelfGap,
  slideDepthForCabinet,
  uid,
} from "../lib/defaults";
import {
  boxHeight,
  carcassDepth,
  columnLayout,
  drawerBank,
  hasKick,
  kickH,
  railShelfYs,
  stackOn,
  stackedHeights,
} from "../lib/model";
import { evenDrawerHeights } from "../lib/catalog";
import { manualShelfPositions } from "../lib/editCabinet";

export type FaceZoneSelection = {
  cabinetId: string;
  boxIdx?: number;
  rowId?: string;
  colId?: string;
};

type QuickFrontPreset =
  | "open"
  | "mdf-left"
  | "mdf-right"
  | "mdf-double"
  | "glass-double"
  | "sliding"
  | "drawers-2"
  | "drawers-3"
  | "drawers-4"
  | "hidden-3"
  | "rail"
  | "fixed";

function quickFrontValue(col: ColumnSpec): QuickFrontPreset | "" {
  if (col.rows?.length) return "";
  if (col.fixed) return "fixed";
  if (col.drawers.length > 0 && col.drawers.some((d) => d.hidden)) return "hidden-3";
  if (col.drawers.length === 2) return "drawers-2";
  if (col.drawers.length === 3) return "drawers-3";
  if (col.drawers.length === 4) return "drawers-4";
  if (col.rail && col.rail !== "off" && !col.door) return "rail";
  if (col.door) {
    if (col.door.type === "sliding") return "sliding";
    if (col.door.material === "glass" && col.door.type === "double") return "glass-double";
    if (col.door.type === "double") return "mdf-double";
    return col.door.swing === "right" ? "mdf-right" : "mdf-left";
  }
  return "open";
}

function shelfYsForCol(col: ColumnSpec, rowH: number, settings: Settings): number[] {
  if (col.rail && col.rail !== "off") {
    return col.railShelf ? railShelfYs(col, settings, rowH) : [];
  }
  if (col.shelves <= 0) return [];
  const bank = drawerBank(col, rowH, settings);
  const above = col.drawerAlign !== "top";
  const zoneStart = above ? bank.y + bank.h : 0;
  const zoneH = Math.max(0, above ? rowH - zoneStart : bank.y);
  if (col.shelfMode === "manual") {
    return manualShelfPositions(zoneH, col.shelves, col.shelfPositions ?? []).map((y) => zoneStart + y);
  }
  const gap = shelfGap(zoneH, col.shelves, settings);
  return Array.from({ length: col.shelves }, (_, i) => zoneStart + (i + 1) * gap + i * settings.bodyThk);
}

export const CabinetFaceSchematic = memo(function CabinetFaceSchematic({
  cabinet,
  settings,
  selectedRowId,
  selectedColId,
  onSelectZone,
  onUpdateCabinet,
  compact = false,
}: {
  cabinet: Cabinet;
  settings: Settings;
  selectedRowId?: string;
  selectedColId?: string;
  onSelectZone?: (zone: FaceZoneSelection) => void;
  onUpdateCabinet?: (mutator: (c: Cabinet) => Cabinet) => void;
  compact?: boolean;
}) {
  const isDark = useUiTheme() === "dark";
  const dimStroke = isDark ? "#38bdf8" : "#0284c7";
  const dimText = isDark ? "#7dd3fc" : "#0369a1";
  const accentAmber = isDark ? "#f5b33c" : "#d97706";
  const rowActiveText = isDark ? "#fcd34d" : "#b45309";
  const mutedText = isDark ? "#64748b" : "#475569";
  const subLabelText = isDark ? "#94a3b8" : "#475569";
  const carcassFill = isDark ? "#0b111c" : "#ffffff";
  const carcassStroke = isDark ? "#475569" : "#64748b";
  const kickFill = isDark ? "#182232" : "#e2e8f0";
  const kickStroke = isDark ? "#334155" : "#94a3b8";
  const cellFillBase = isDark ? "#0f172a" : "#ffffff";
  const cellFillFixed = isDark ? "#1e293b" : "#e2e8f0";
  const cellStrokeBase = isDark ? "#334155" : "#94a3b8";
  const drawerStroke = isDark ? "#cbd5e1" : "#475569";
  const doorLineStroke = isDark ? "#94a3b8" : "#475569";
  const hangerStroke = isDark ? "#cbd5e1" : "#475569";

  const W = Math.max(120, cabinet.width);
  const H = Math.max(120, cabinet.height);
  const kick = hasKick(cabinet) ? kickH(cabinet, settings) : 0;
  const BH = boxHeight(cabinet, settings);
  const stacked = stackOn(cabinet);
  const boxHeights = stackedHeights(cabinet);

  // SVG layout coordinates (cabinet mapped into [padX..padX+cabW, padTop..padTop+cabH])
  const maxDrawW = 280;
  const maxDrawH = compact ? 155 : 195;
  const scale = Math.min(maxDrawW / W, maxDrawH / H);
  const drawW = W * scale;
  const drawH = H * scale;
  const padX = 44;
  const padTop = 18;
  const svgW = Math.round(drawW + padX * 2);
  const svgH = Math.round(drawH + padTop + 26);

  const floorY = padTop + drawH;
  const xStart = padX;

  // Map rows bottom -> top
  let curYBottomMm = kick;
  const rowRects = cabinet.rows.map((row, ri) => {
    const rowY0Mm = curYBottomMm;
    const rowH = Math.max(1, row.h);
    curYBottomMm += rowH;
    const svgTop = floorY - (rowY0Mm + rowH) * scale;
    const svgHeight = rowH * scale;
    const lays = columnLayout(cabinet, row, settings);
    return { row, ri, rowY0Mm, svgTop, svgHeight, lays };
  });

  // Active row & column fallback to first row/col for direct Polyboard quick edits
  const targetRow =
    cabinet.rows.find((r) => r.id === selectedRowId) ??
    cabinet.rows[0] ??
    null;
  const targetCol =
    targetRow?.columns.find((c) => c.id === selectedColId) ??
    targetRow?.columns[0] ??
    null;
  const targetRowIdx = targetRow ? cabinet.rows.findIndex((r) => r.id === targetRow.id) : -1;
  const targetColIdx =
    targetRow && targetCol ? targetRow.columns.findIndex((c) => c.id === targetCol.id) : -1;

  const autoSlideCm = slideDepthForCabinet(carcassDepth(cabinet, settings), cabinet.isKitchen);
  const validSlide = AVAILABLE_DRAWER_DEPTHS.includes(autoSlideCm) ? autoSlideCm : 45;

  const applyQuickFront = (preset: QuickFrontPreset) => {
    if (!onUpdateCabinet || !targetRow || !targetCol) return;
    const finish = settings.mdfFinish ?? "white";
    const mkFrontDoor = (type: DoorSpec["type"], mat: DoorSpec["material"], swing: DoorSpec["swing"] = "left") =>
      mkDoor(type, { material: mat, finish, mdfThk: settings.mdfThk, swing });

    onUpdateCabinet((c) => {
      const nextRows: RowSpec[] = c.rows.map((r): RowSpec => {
        if (r.id !== targetRow.id) return r;
        const rowH = Math.max(80, r.h);
        return {
          ...r,
          columns: r.columns.map((col): ColumnSpec => {
            if (col.id !== targetCol.id) return col;
            if (preset === "open") {
              return { ...col, fixed: false, door: null, drawers: [], rail: "off", rows: undefined };
            }
            if (preset === "fixed") {
              return { ...col, fixed: true, door: null, drawers: [], shelves: 0, rail: "off", rows: undefined };
            }
            if (preset === "rail") {
              return {
                ...col,
                fixed: false,
                drawers: [],
                shelves: 0,
                rail: "suits",
                railShelf: true,
                railShelfMode: "auto",
                rows: undefined,
              };
            }
            if (preset === "mdf-left" || preset === "mdf-right" || preset === "mdf-double" || preset === "glass-double" || preset === "sliding") {
              const door =
                preset === "mdf-left"
                  ? mkFrontDoor("single", "mdf", "left")
                  : preset === "mdf-right"
                    ? mkFrontDoor("single", "mdf", "right")
                    : preset === "mdf-double"
                      ? mkFrontDoor("double", "mdf")
                      : preset === "glass-double"
                        ? mkFrontDoor("double", "glass")
                        : mkFrontDoor("sliding", "mdf");
              return {
                ...col,
                fixed: false,
                drawers: [],
                door,
                shelves: col.shelves > 0 ? col.shelves : recommendedShelves(rowH, settings),
                rows: undefined,
              };
            }
            if (preset === "hidden-3") {
              const bankH = Math.min(520, Math.round(rowH * 0.55));
              const hs = evenDrawerHeights(bankH, 3);
              const drawers: DrawerSpec[] = hs.map((fh) =>
                mkDrawer(fh, { slideDepthCm: validSlide, hidden: true, frontMdf: true }),
              );
              return {
                ...col,
                fixed: false,
                drawers,
                splitter: true,
                splitterShelves: Math.max(1, recommendedShelves(Math.max(150, rowH - bankH), settings)),
                shelves: Math.max(1, recommendedShelves(Math.max(150, rowH - bankH), settings)),
                door: mkFrontDoor(c.width >= 550 ? "double" : "single", "mdf"),
                rows: undefined,
              };
            }
            const count = preset === "drawers-2" ? 2 : preset === "drawers-3" ? 3 : 4;
            const hs = evenDrawerHeights(rowH, count);
            const drawers: DrawerSpec[] = hs.map((fh) =>
              mkDrawer(fh, { slideDepthCm: validSlide, hidden: false, frontMdf: true }),
            );
            return {
              ...col,
              fixed: false,
              door: null,
              shelves: 0,
              rail: "off",
              drawers,
              rows: undefined,
            };
          }),
        };
      });
      const enablesFronts = preset !== "open" && preset !== "rail";
      return {
        ...c,
        hasFronts: enablesFronts ? true : c.hasFronts,
        rows: nextRows,
      };
    });
  };

  const splitRowHorizontally = () => {
    if (!onUpdateCabinet || !targetRow) return;
    onUpdateCabinet((c) => {
      const idx = c.rows.findIndex((r) => r.id === targetRow.id);
      if (idx < 0 || targetRow.h < 60) return c;
      const bottomH = Math.floor(targetRow.h / 2);
      const topH = targetRow.h - bottomH;
      const bottomRow: RowSpec = { ...targetRow, h: bottomH };
      const topRow: RowSpec = {
        id: uid(),
        h: topH,
        box: targetRow.box,
        columns: [mkColumn({ shelves: recommendedShelves(topH, settings) })],
      };
      const rows = [...c.rows.slice(0, idx), bottomRow, topRow, ...c.rows.slice(idx + 1)];
      return { ...c, rows };
    });
  };

  const splitRowVertically = () => {
    if (!onUpdateCabinet || !targetRow) return;
    onUpdateCabinet((c) => ({
      ...c,
      rows: c.rows.map((r) => (r.id === targetRow.id ? { ...r, columns: [...r.columns, mkColumn({ shelves: recommendedShelves(r.h, settings) })] } : r)),
    }));
  };

  const equalizeStructure = () => {
    if (!onUpdateCabinet) return;
    onUpdateCabinet((c) => {
      // Equalize row heights inside each box (or overall BH) AND reset flex columns in active row
      const boxTotals = stacked
        ? boxHeights.map((bh, bi) => Math.max(0, bh - (bi === 0 ? kick : 0)))
        : [BH];
      const nextRows = [...c.rows];
      boxTotals.forEach((tgt, bi) => {
        const idxs = nextRows.map((r, i) => ((!stacked || (r.box ?? 0) === bi) ? i : -1)).filter((i) => i >= 0);
        if (!idxs.length) return;
        const base = Math.floor(tgt / idxs.length);
        idxs.forEach((ri, k) => {
          const newH = k === idxs.length - 1 ? tgt - base * (idxs.length - 1) : base;
          const row = nextRows[ri];
          nextRows[ri] = {
            ...row,
            h: newH,
            columns:
              targetRow && row.id === targetRow.id
                ? row.columns.map((col) => ({ ...col, width: 0 }))
                : row.columns,
          };
        });
      });
      return { ...c, rows: nextRows };
    });
  };

  const deleteFocusedZone = () => {
    if (!onUpdateCabinet || !targetRow) return;
    onUpdateCabinet((c) => {
      const row = c.rows.find((r) => r.id === targetRow.id);
      if (!row) return c;
      if (row.columns.length > 1 && targetCol) {
        return {
          ...c,
          rows: c.rows.map((r) =>
            r.id === row.id ? { ...r, columns: r.columns.filter((col) => col.id !== targetCol.id) } : r,
          ),
        };
      }
      if (c.rows.length > 1) {
        const idx = c.rows.findIndex((r) => r.id === row.id);
        const remaining = c.rows.filter((r) => r.id !== row.id);
        // Absorb height into neighbor row in same box
        const neighborIdx = Math.max(0, idx - 1);
        const sameBoxIdx = remaining.findIndex((r, ri) => ri === neighborIdx && (r.box ?? 0) === (row.box ?? 0));
        const absorbIdx = sameBoxIdx >= 0 ? sameBoxIdx : remaining.findIndex((r) => (r.box ?? 0) === (row.box ?? 0));
        if (absorbIdx >= 0) {
          remaining[absorbIdx] = { ...remaining[absorbIdx], h: remaining[absorbIdx].h + row.h };
        }
        return { ...c, rows: remaining };
      }
      return c;
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/90 dark:bg-ink-950/70 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-semibold text-ink-100 dark:text-ink-200">2D Face Schematic</span>
          {onSelectZone && (
            <span className="text-ink-400 hidden sm:inline">Click any compartment to edit</span>
          )}
        </div>
        <span className="font-mono text-[10.5px] tabular-nums text-sky-700 dark:text-cyan-300">
          {Math.round(W)} × {Math.round(H)} mm
        </span>
      </div>

      {/* Interactive SVG Elevation */}
      <div className="flex justify-center rounded-lg border border-slate-200 dark:border-white/[0.05] bg-white dark:bg-[#060910] p-1.5 overflow-hidden">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className={`w-full ${compact ? "max-h-[168px]" : "max-h-[212px]"} select-none`}
          role="img"
          aria-label={`${cabinet.name} 2D front schematic`}
        >
          {/* Top width dimension */}
          <line x1={xStart} y1={padTop - 9} x2={xStart + drawW} y2={padTop - 9} stroke={dimStroke} strokeWidth="0.8" opacity="0.8" />
          <line x1={xStart} y1={padTop - 12} x2={xStart} y2={padTop - 6} stroke={dimStroke} strokeWidth="0.8" opacity="0.8" />
          <line x1={xStart + drawW} y1={padTop - 12} x2={xStart + drawW} y2={padTop - 6} stroke={dimStroke} strokeWidth="0.8" opacity="0.8" />
          <text
            x={xStart + drawW / 2}
            y={padTop - 11.5}
            textAnchor="middle"
            fill={dimText}
            fontSize="8.5"
            fontFamily="monospace"
          >
            {Math.round(W)}
          </text>

          {/* Left height dimension */}
          <line x1={xStart - 11} y1={padTop} x2={xStart - 11} y2={floorY} stroke={dimStroke} strokeWidth="0.8" opacity="0.8" />
          <line x1={xStart - 14} y1={padTop} x2={xStart - 8} y2={padTop} stroke={dimStroke} strokeWidth="0.8" opacity="0.8" />
          <line x1={xStart - 14} y1={floorY} x2={xStart - 8} y2={floorY} stroke={dimStroke} strokeWidth="0.8" opacity="0.8" />
          <text
            x={xStart - 15}
            y={padTop + drawH / 2}
            textAnchor="end"
            dominantBaseline="middle"
            fill={dimText}
            fontSize="8.5"
            fontFamily="monospace"
          >
            {Math.round(H)}
          </text>

          {/* Outer carcass box */}
          <rect
            x={xStart}
            y={padTop}
            width={drawW}
            height={drawH}
            fill={carcassFill}
            stroke={carcassStroke}
            strokeWidth="1.2"
          />

          {/* Toe Kick */}
          {kick > 0 && (
            <g>
              <rect
                x={xStart}
                y={floorY - kick * scale}
                width={drawW}
                height={kick * scale}
                fill={kickFill}
                stroke={kickStroke}
                strokeWidth="0.9"
              />
              {kick * scale > 10 && (
                <text
                  x={xStart + drawW / 2}
                  y={floorY - (kick * scale) / 2}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={mutedText}
                  fontSize="7.5"
                  fontFamily="monospace"
                >
                  KICK {Math.round(kick)}
                </text>
              )}
            </g>
          )}

          {/* Stacked Box Dividers */}
          {stacked &&
            (() => {
              let acc = 0;
              return boxHeights.slice(0, -1).map((bh, bi) => {
                acc += bh;
                const by = floorY - acc * scale;
                return (
                  <g key={bi}>
                    <line x1={xStart - 3} y1={by} x2={xStart + drawW + 3} y2={by} stroke={accentAmber} strokeWidth="1" strokeDasharray="3 2" />
                    <text x={xStart + drawW + 6} y={by + 2} fill={accentAmber} fontSize="7" fontFamily="monospace">
                      B{bi + 2}
                    </text>
                  </g>
                );
              });
            })()}

          {/* Rows & Columns */}
          {rowRects.map(({ row, ri, svgTop, svgHeight, lays }) => (
            <g key={row.id}>
              {/* Right side row height label */}
              {svgHeight >= 12 && (
                <text
                  x={xStart + drawW + 6}
                  y={svgTop + svgHeight / 2}
                  dominantBaseline="middle"
                  fill={row.id === targetRow?.id ? rowActiveText : mutedText}
                  fontSize="7.5"
                  fontFamily="monospace"
                >
                  R{ri + 1} · {Math.round(row.h)}
                </text>
              )}

              {row.columns.map((col, ci) => {
                const lay = lays[ci];
                if (!lay) return null;
                const cx = xStart + lay.x * scale;
                const cw = Math.max(4, lay.w * scale);
                const isSelected = row.id === selectedRowId && (!selectedColId || col.id === selectedColId);
                const isDirectTarget = row.id === targetRow?.id && col.id === targetCol?.id;

                const shelfYs = shelfYsForCol(col, row.h, settings);
                const hasDrawers = col.drawers.length > 0;
                const bank = hasDrawers ? drawerBank(col, row.h, settings) : null;

                return (
                  <g
                    key={col.id}
                    className={onSelectZone ? "cursor-pointer" : undefined}
                    onClick={() =>
                      onSelectZone?.({
                        cabinetId: cabinet.id,
                        boxIdx: row.box ?? 0,
                        rowId: row.id,
                        colId: col.id,
                      })
                    }
                  >
                    {/* Cell background */}
                    <rect
                      x={cx}
                      y={svgTop}
                      width={cw}
                      height={svgHeight}
                      fill={
                        isSelected
                          ? "#f5b33c20"
                          : col.door?.material === "glass"
                            ? "#0ea5e916"
                            : col.fixed
                              ? cellFillFixed
                              : cellFillBase
                      }
                      stroke={isSelected || isDirectTarget ? accentAmber : cellStrokeBase}
                      strokeWidth={isSelected ? 1.6 : 0.9}
                    />

                    {/* Hanging Rail */}
                    {col.rail && col.rail !== "off" && (
                      <g>
                        {(col.rail === "double"
                          ? [settings.railDouble1, settings.railDouble2]
                          : [col.railHeight ?? (col.rail === "dresses" ? settings.railDressesH : settings.railSuitsH)]
                        ).map((ry, idx) => {
                          const yPx = svgTop + svgHeight - Math.min(row.h - 10, Math.max(10, ry)) * scale;
                          return (
                            <g key={idx}>
                              <line x1={cx + 3} y1={yPx} x2={cx + cw - 3} y2={yPx} stroke={accentAmber} strokeWidth="1.8" />
                              {cw > 24 && (
                                <path
                                  d={`M${cx + cw / 2 - 4},${yPx} L${cx + cw / 2},${yPx + 6} L${cx + cw / 2 + 4},${yPx}`}
                                  fill="none"
                                  stroke={hangerStroke}
                                  strokeWidth="0.9"
                                />
                              )}
                            </g>
                          );
                        })}
                      </g>
                    )}

                    {/* Shelves */}
                    {shelfYs.map((sy, si) => {
                      const yPx = svgTop + svgHeight - sy * scale;
                      if (yPx <= svgTop + 2 || yPx >= svgTop + svgHeight - 2) return null;
                      return (
                        <line
                          key={si}
                          x1={cx + 1.5}
                          y1={yPx}
                          x2={cx + cw - 1.5}
                          y2={yPx}
                          stroke={mutedText}
                          strokeWidth="1"
                          strokeDasharray={col.door ? "3 2" : undefined}
                        />
                      );
                    })}

                    {/* Drawers bottom -> top */}
                    {hasDrawers && bank && (() => {
                      let dy = bank.y;
                      return col.drawers.map((d, di) => {
                        const dh = Math.max(10, d.frontHeight);
                        const dTop = svgTop + svgHeight - (dy + dh) * scale;
                        const dH = dh * scale;
                        dy += dh;
                        return (
                          <g key={d.id}>
                            <rect
                              x={cx + 2}
                              y={dTop + 1}
                              width={Math.max(2, cw - 4)}
                              height={Math.max(3, dH - 2)}
                              rx="1"
                              fill={d.hidden ? "#0ea5e918" : "#f5b33c18"}
                              stroke={d.hidden ? dimStroke : drawerStroke}
                              strokeWidth="0.85"
                              strokeDasharray={d.hidden ? "2.5 1.5" : undefined}
                            />
                            {dH >= 10 && cw >= 18 && (
                              <line
                                x1={cx + cw * 0.36}
                                y1={dTop + dH / 2}
                                x2={cx + cw * 0.64}
                                y2={dTop + dH / 2}
                                stroke={accentAmber}
                                strokeWidth="1.4"
                                strokeLinecap="round"
                              />
                            )}
                            {dH >= 16 && cw >= 38 && (
                              <text
                                x={cx + cw - 5}
                                y={dTop + dH - 3.5}
                                textAnchor="end"
                                fill={subLabelText}
                                fontSize="6.5"
                                fontFamily="monospace"
                              >
                                D{di + 1}·{Math.round(d.frontHeight)}
                              </text>
                            )}
                          </g>
                        );
                      });
                    })()}

                    {/* Door Swing / Glass / Sliding */}
                    {col.door && (
                      <g pointerEvents="none">
                        {col.door.type === "double" ? (
                          <>
                            <line x1={cx + cw / 2} y1={svgTop + 1} x2={cx + cw / 2} y2={svgTop + svgHeight - 1} stroke={doorLineStroke} strokeWidth="0.9" />
                            <path
                              d={`M${cx + 2},${svgTop + 2} L${cx + cw / 2 - 2},${svgTop + svgHeight / 2} L${cx + 2},${svgTop + svgHeight - 2}`}
                              fill="none"
                              stroke={col.door.material === "glass" ? dimStroke : mutedText}
                              strokeWidth="0.75"
                              strokeDasharray="2.5 2"
                            />
                            <path
                              d={`M${cx + cw - 2},${svgTop + 2} L${cx + cw / 2 + 2},${svgTop + svgHeight / 2} L${cx + cw - 2},${svgTop + svgHeight - 2}`}
                              fill="none"
                              stroke={col.door.material === "glass" ? dimStroke : mutedText}
                              strokeWidth="0.75"
                              strokeDasharray="2.5 2"
                            />
                          </>
                        ) : col.door.type === "sliding" ? (
                          <>
                            <line x1={cx + cw / 2} y1={svgTop + 1} x2={cx + cw / 2} y2={svgTop + svgHeight - 1} stroke={doorLineStroke} strokeWidth="0.9" />
                            <text x={cx + cw / 2} y={svgTop + svgHeight / 2} textAnchor="middle" dominantBaseline="middle" fill={dimStroke} fontSize="10">
                              ⇄
                            </text>
                          </>
                        ) : (
                          <path
                            d={
                              col.door.swing === "right"
                                ? `M${cx + cw - 2},${svgTop + 2} L${cx + 2},${svgTop + svgHeight / 2} L${cx + cw - 2},${svgTop + svgHeight - 2}`
                                : `M${cx + 2},${svgTop + 2} L${cx + cw - 2},${svgTop + svgHeight / 2} L${cx + 2},${svgTop + svgHeight - 2}`
                            }
                            fill="none"
                            stroke={col.door.material === "glass" ? dimStroke : mutedText}
                            strokeWidth="0.8"
                            strokeDasharray="2.5 2"
                          />
                        )}
                      </g>
                    )}

                    {/* Nested column -> sub-rows preview */}
                    {(col.rows ?? []).length > 0 && (() => {
                      const subTotal = (col.rows ?? []).reduce((a, sr) => a + Math.max(1, sr.h), 0) || 1;
                      let sy = svgTop + svgHeight;
                      return (col.rows ?? []).map((sr, sri) => {
                        const sh = (Math.max(1, sr.h) / subTotal) * svgHeight;
                        sy -= sh;
                        return (
                          <rect
                            key={sr.id}
                            x={cx + 2}
                            y={sy + 1}
                            width={Math.max(2, cw - 4)}
                            height={Math.max(2, sh - 2)}
                            fill="none"
                            stroke={dimStroke}
                            strokeWidth="0.75"
                            strokeDasharray={sri > 0 ? "2 1.5" : undefined}
                          />
                        );
                      });
                    })()}

                    {/* Zone label when open/simple */}
                    {cw >= 32 && svgHeight >= 18 && !hasDrawers && (
                      <text
                        x={cx + 4}
                        y={svgTop + 10}
                        fill={isSelected ? rowActiveText : subLabelText}
                        fontSize="7"
                        fontFamily="monospace"
                      >
                        {col.fixed ? "FIXED" : col.door?.material === "glass" ? "GLASS" : col.door ? "DOOR" : col.rail && col.rail !== "off" ? "RAIL" : `C${ci + 1}`}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      </div>

      {/* Polyboard Quick Zone Action Bar */}
      {onUpdateCabinet && targetRow && targetCol && (
        <div className="space-y-1.5 border-t border-slate-200 dark:border-white/[0.06] pt-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-mono tabular-nums text-amber-800 dark:text-amber-200 font-medium">
              Zone R{targetRowIdx + 1}·C{targetColIdx + 1}
              <span className="text-ink-400"> ({Math.round(targetRow.h)}mm H)</span>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={splitRowHorizontally}
                title="Split this row horizontally into two rows"
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-white/[0.08] bg-white dark:bg-ink-900 px-2 py-1 text-[10.5px] font-medium text-ink-200 hover:border-amber-500/50 hover:text-amber-700 dark:hover:text-amber-200"
              >
                <Rows3 size={11} /> Split H
              </button>
              <button
                type="button"
                onClick={splitRowVertically}
                title="Split this row vertically into columns"
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-white/[0.08] bg-white dark:bg-ink-900 px-2 py-1 text-[10.5px] font-medium text-ink-200 hover:border-amber-500/50 hover:text-amber-700 dark:hover:text-amber-200"
              >
                <Columns3 size={11} /> Split V
              </button>
              <button
                type="button"
                onClick={equalizeStructure}
                title="Equalize row heights and flexible column widths"
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-white/[0.08] bg-white dark:bg-ink-900 px-2 py-1 text-[10.5px] font-medium text-ink-200 hover:border-sky-500/50 hover:text-sky-700 dark:hover:text-cyan-200"
              >
                <Equal size={11} /> Equalize
              </button>
              {(cabinet.rows.length > 1 || targetRow.columns.length > 1) && (
                <button
                  type="button"
                  onClick={deleteFocusedZone}
                  title={targetRow.columns.length > 1 ? "Delete active column" : "Delete active row"}
                  className="inline-flex items-center rounded-md border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-400/25 dark:bg-red-500/10 px-1.5 py-1 dark:text-red-300 dark:hover:bg-red-500/20"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Quick front & interior preset for selected zone"
              className="inp !w-auto min-w-[165px] flex-1 !py-1 !px-2 text-[11.5px]"
              value={quickFrontValue(targetCol)}
              onChange={(e) => {
                if (e.target.value) applyQuickFront(e.target.value as QuickFrontPreset);
              }}
            >
              {quickFrontValue(targetCol) === "" && <option value="">Nested sub-rows</option>}
              <option value="open">Front: Open (no door)</option>
              <option value="drawers-2">2 Kitchen Drawers</option>
              <option value="drawers-3">3 Kitchen Drawers</option>
              <option value="drawers-4">4 Kitchen Drawers</option>
              <option value="mdf-left">MDF Single Left Door</option>
              <option value="mdf-right">MDF Single Right Door</option>
              <option value="mdf-double">MDF Double Doors</option>
              <option value="glass-double">Glass Double Doors</option>
              <option value="sliding">Sliding Doors</option>
              <option value="hidden-3">Door + 3 Inner Drawers</option>
              <option value="rail">Wardrobe Hanging Rail</option>
              <option value="fixed">Fixed Panel</option>
            </select>

            {!targetCol.drawers.length && !targetCol.fixed && (
              <div className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-white/[0.08] bg-white dark:bg-ink-900 px-1.5 py-0.5 text-[11px]">
                <span className="text-ink-400">Shelves</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCabinet((c) => ({
                      ...c,
                      rows: c.rows.map((r) =>
                        r.id === targetRow.id
                          ? {
                              ...r,
                              columns: r.columns.map((col) =>
                                col.id === targetCol.id
                                  ? { ...col, shelves: Math.max(0, col.shelves - 1) }
                                  : col,
                              ),
                            }
                          : r,
                      ),
                    }))
                  }
                  className="px-1 text-ink-300 hover:text-ink-100"
                >
                  −
                </button>
                <span className="font-mono tabular-nums text-amber-700 dark:text-amber-300 w-3 text-center">{targetCol.shelves}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCabinet((c) => ({
                      ...c,
                      rows: c.rows.map((r) =>
                        r.id === targetRow.id
                          ? {
                              ...r,
                              columns: r.columns.map((col) =>
                                col.id === targetCol.id
                                  ? { ...col, shelves: col.shelves + 1 }
                                  : col,
                              ),
                            }
                          : r,
                      ),
                    }))
                  }
                  className="px-1 text-ink-300 hover:text-ink-100"
                >
                  <Plus size={10} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
