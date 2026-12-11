import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent as ReactDragEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import {
  Copy,
  DoorOpen,
  Magnet,
  Maximize2,
  PencilRuler,
  RotateCw,
  Scissors,
  SquareSplitHorizontal,
  Trash2,
} from "lucide-react";
import type { Cabinet, FillerStrip, RoomConfig, RoomOpening, RoomOpeningKind, WallSegment } from "../../types";
import { CATALOG_DRAG_MIME, findCatalogPreset, type CatalogDragPayload } from "../../lib/catalog";
import { isCorner } from "../../lib/model";
import { computeAutoCountertopRuns } from "../../lib/polyboard";
import {
  cabinetFootprint,
  computeCabinetDistances,
  createRoomOpening,
  detectClosedRoomLoop,
  detectRoomIssuesExtended,
  moveWallEndpoint,
  resizeWallSegment,
  snapCabinetInRoom,
  snapWallDrawPoint,
  wallLength,
  wallUnitAndNormal,
  type Point2D,
  type SnapGuideLine,
} from "../../lib/roomPlanner";
import { useUiTheme } from "../../lib/theme";
import type { RoomCursorReadout, RoomSelection, RoomTool } from "./roomTypes";

interface ContextMenuState {
  screenX: number;
  screenY: number;
  target:
    | { kind: "cabinet"; id: string }
    | { kind: "wall"; id: string; worldPt: Point2D }
    | { kind: "opening"; id: string; wallId: string };
}

interface InlineDimEditorState {
  screenX: number;
  screenY: number;
  title: string;
  hint: string;
  value: number;
  apply: (nextMm: number) => void;
}

export function RoomPlan2DCanvas({
  room,
  cabinets,
  tool,
  selection,
  showDimensions,
  onSelect,
  onChangeRoom,
  onCommitCabinets,
  onCursorMove,
  onToolChange,
  onEditCabinet,
  onDuplicateCabinet,
  onDeleteCabinet,
  onDropCatalogAt,
  onMeasureReadout,
  fitTrigger,
}: {
  room: RoomConfig;
  cabinets: Cabinet[];
  tool: RoomTool;
  selection: RoomSelection;
  showDimensions: boolean;
  onSelect: (sel: RoomSelection) => void;
  onChangeRoom: (nextRoom: RoomConfig, historyLabel?: string) => void;
  onCommitCabinets: (nextCabinets: Cabinet[], historyLabel?: string) => void;
  onCursorMove: (readout: RoomCursorReadout) => void;
  onToolChange: (tool: RoomTool) => void;
  onEditCabinet: (id: string) => void;
  onDuplicateCabinet: (id: string) => void;
  onDeleteCabinet: (id: string) => void;
  onDropCatalogAt: (payload: CatalogDragPayload, xMm: number, zMm: number) => void;
  onMeasureReadout: (text: string | null) => void;
  fitTrigger: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDark = useUiTheme() === "dark";

  // View transform: screen = world * scale + pan
  const [view, setView] = useState<{ scale: number; panX: number; panY: number }>({
    scale: 0.14,
    panX: 80,
    panY: 80,
  });
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 800, h: 520 });

  // Active drag state
  const [cabDrag, setCabDrag] = useState<{
    id: string;
    x: number;
    z: number;
    rotDeg: number;
    wallId?: string;
    guides: SnapGuideLine[];
    snappedTo?: string;
  } | null>(null);
  const [epDrag, setEpDrag] = useState<{
    wallId: string;
    end: "start" | "end";
    x: number;
    y: number;
  } | null>(null);

  // Wall drawing chain state
  const [drawStart, setDrawStart] = useState<Point2D | null>(null);
  const [drawChainOrigin, setDrawChainOrigin] = useState<Point2D | null>(null);
  const [drawHover, setDrawHover] = useState<{ point: Point2D; snappedKind: string; snapLabel: string | null } | null>(null);
  const [typedWallLen, setTypedWallLen] = useState<string>("");

  // Opening hover preview state
  const [openingPreview, setOpeningPreview] = useState<{ wall: WallSegment; offsetMm: number; widthMm: number } | null>(null);

  // Tape measure state
  const [measurePts, setMeasurePts] = useState<{ a: Point2D | null; b: Point2D | null; locked: boolean }>({
    a: null,
    b: null,
    locked: false,
  });

  // Context menu & inline dimension editor
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const [dimEditor, setDimEditor] = useState<InlineDimEditorState | null>(null);
  const [dimInputVal, setDimInputVal] = useState<string>("");
  const [catalogDragOver, setCatalogDragOver] = useState(false);

  const spacePressedRef = useRef(false);
  const panStateRef = useRef<{ startClientX: number; startClientY: number; origPanX: number; origPanY: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, Math.round(entry.contentRect.width));
        const h = Math.max(200, Math.round(entry.contentRect.height));
        setSize({ w, h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fitView = useCallback(() => {
    const pts: Point2D[] = [
      ...room.walls.flatMap((w) => [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]),
      ...cabinets.flatMap((c) => {
        const fp = cabinetFootprint(c);
        return [{ x: fp.x, y: fp.z }, { x: fp.x + fp.width, y: fp.z + fp.depth }];
      }),
    ];
    if (!pts.length) {
      pts.push({ x: 0, y: 0 }, { x: 3600, y: 3000 });
    }
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const spanX = Math.max(1200, maxX - minX);
    const spanY = Math.max(1200, maxY - minY);
    const pad = 110;
    const scaleX = Math.max(0.03, (size.w - pad * 2) / spanX);
    const scaleY = Math.max(0.03, (size.h - pad * 2) / spanY);
    const scale = Math.min(0.4, Math.max(0.04, Math.min(scaleX, scaleY)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setView({
      scale,
      panX: size.w / 2 - cx * scale,
      panY: size.h / 2 - cy * scale,
    });
  }, [cabinets, room.walls, size.h, size.w]);

  const initialFitRef = useRef(false);
  useEffect(() => {
    if (!initialFitRef.current && size.w > 220) {
      initialFitRef.current = true;
      fitView();
    }
  }, [fitView, size.w]);

  useEffect(() => {
    if (fitTrigger > 0) fitView();
  }, [fitTrigger, fitView]);

  // Reset tool-transient states when tool switches
  useEffect(() => {
    if (tool !== "draw-wall") {
      setDrawStart(null);
      setDrawChainOrigin(null);
      setDrawHover(null);
      setTypedWallLen("");
    }
    if (tool !== "place-door" && tool !== "place-window" && tool !== "place-archway") {
      setOpeningPreview(null);
    }
    if (tool !== "measure") {
      setMeasurePts({ a: null, b: null, locked: false });
      onMeasureReadout(null);
    }
  }, [onMeasureReadout, tool]);

  // Keyboard support for numerical wall length entry & Escape & Space pan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") spacePressedRef.current = true;
      const activeTag = (document.activeElement?.tagName ?? "").toLowerCase();
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;

      if (e.key === "Escape") {
        setCtxMenu(null);
        setDimEditor(null);
        if (tool === "draw-wall" && drawStart) {
          setDrawStart(null);
          setDrawChainOrigin(null);
          setTypedWallLen("");
        } else if (tool === "measure" && measurePts.a) {
          setMeasurePts({ a: null, b: null, locked: false });
          onMeasureReadout(null);
        } else if (tool !== "select") {
          onToolChange("select");
        } else {
          onSelect({ kind: "none" });
        }
        return;
      }

      if (tool === "draw-wall" && drawStart) {
        if (/^[0-9]$/.test(e.key)) {
          e.preventDefault();
          setTypedWallLen((prev) => (prev.length < 5 ? prev + e.key : prev));
        } else if (e.key === "Backspace") {
          e.preventDefault();
          setTypedWallLen((prev) => prev.slice(0, -1));
        } else if (e.key === "Enter" && typedWallLen) {
          e.preventDefault();
          const len = Number(typedWallLen);
          if (Number.isFinite(len) && len >= 200 && len <= 50000) {
            const targetPt = drawHover?.point ?? { x: drawStart.x + 1000, y: drawStart.y };
            const dx = targetPt.x - drawStart.x;
            const dy = targetPt.y - drawStart.y;
            const d = Math.hypot(dx, dy);
            const ux = d > 1 ? dx / d : 1;
            const uy = d > 1 ? dy / d : 0;
            const endPt = {
              x: Math.round(drawStart.x + ux * len),
              y: Math.round(drawStart.y + uy * len),
            };
            const newWall: WallSegment = {
              id: `wall-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
              label: `Wall ${room.walls.length + 1}`,
              x1: Math.round(drawStart.x),
              y1: Math.round(drawStart.y),
              x2: endPt.x,
              y2: endPt.y,
              height: room.walls[0]?.height ?? 2400,
              thickness: room.walls[0]?.thickness ?? 120,
            };
            onChangeRoom({ ...room, preset: "custom", walls: [...room.walls, newWall] }, "Draw wall");
            if (drawChainOrigin && Math.hypot(endPt.x - drawChainOrigin.x, endPt.y - drawChainOrigin.y) <= 25) {
              setDrawStart(null);
              setDrawChainOrigin(null);
              onToolChange("select");
            } else {
              setDrawStart(endPt);
            }
            setTypedWallLen("");
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") spacePressedRef.current = false;
    };
    const clearPan = () => {
      panStateRef.current = null;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerup", clearPan);
    window.addEventListener("blur", clearPan);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerup", clearPan);
      window.removeEventListener("blur", clearPan);
    };
  }, [drawChainOrigin, drawHover, drawStart, measurePts.a, onChangeRoom, onMeasureReadout, onSelect, onToolChange, room, tool, typedWallLen]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - view.panX) / view.scale,
        y: (clientY - rect.top - view.panY) / view.scale,
      };
    },
    [view.panX, view.panY, view.scale],
  );

  const worldToScreen = useCallback(
    (x: number, y: number): Point2D => ({
      x: x * view.scale + view.panX,
      y: y * view.scale + view.panY,
    }),
    [view.panX, view.panY, view.scale],
  );

  // Live merged room & cabinet states during drag
  const liveRoom = useMemo(() => {
    if (!epDrag) return room;
    return moveWallEndpoint(room, epDrag.wallId, epDrag.end, epDrag.x, epDrag.y, true);
  }, [epDrag, room]);

  const liveCabinets = useMemo(() => {
    if (!cabDrag) return cabinets;
    return cabinets.map((c) =>
      c.id === cabDrag.id
        ? {
            ...c,
            plan: {
              ...c.plan,
              x: cabDrag.x,
              z: cabDrag.z,
              rotDeg: cabDrag.rotDeg,
              wallId: cabDrag.wallId,
            },
            layout: { x: cabDrag.x, y: c.layout?.y ?? 0 },
          }
        : c,
    );
  }, [cabDrag, cabinets]);

  const closedPolygon = useMemo(() => detectClosedRoomLoop(liveRoom.walls), [liveRoom.walls]);
  const issues = useMemo(() => detectRoomIssuesExtended(liveCabinets, liveRoom), [liveCabinets, liveRoom]);
  const issueByCab = useMemo(() => {
    const map = new Map<string, { severity: "err" | "warn"; messages: string[] }>();
    for (const iss of issues) {
      const prev = map.get(iss.cabinetId);
      if (!prev) map.set(iss.cabinetId, { severity: iss.severity, messages: [iss.message] });
      else {
        if (iss.severity === "err") prev.severity = "err";
        prev.messages.push(iss.message);
      }
    }
    return map;
  }, [issues]);

  const countertopSlabs = useMemo(
    () => computeAutoCountertopRuns(liveCabinets, liveRoom),
    [liveCabinets, liveRoom],
  );

  const selectedCabinet = selection.kind === "cabinet" ? liveCabinets.find((c) => c.id === selection.id) ?? null : null;
  const selectedDistances = useMemo(
    () => (selectedCabinet ? computeCabinetDistances(selectedCabinet, liveCabinets, liveRoom) : null),
    [liveCabinets, liveRoom, selectedCabinet],
  );

  const findNearestWallSlot = useCallback(
    (pt: Point2D, kind: RoomOpeningKind): { wall: WallSegment; offsetMm: number; widthMm: number } | null => {
      const defWidth = kind === "window" ? 1200 : kind === "archway" ? 1100 : 900;
      let best: { wall: WallSegment; offsetMm: number; widthMm: number; dist: number } | null = null;
      for (const w of room.walls) {
        const dx = w.x2 - w.x1;
        const dy = w.y2 - w.y1;
        const len = Math.hypot(dx, dy);
        if (len < 360) continue;
        const ux = dx / len;
        const uy = dy / len;
        const proj = (pt.x - w.x1) * ux + (pt.y - w.y1) * uy;
        const clampedProj = Math.max(0, Math.min(len, proj));
        const px = w.x1 + ux * clampedProj;
        const py = w.y1 + uy * clampedProj;
        const dist = Math.hypot(pt.x - px, pt.y - py);
        if (dist > 280) continue;
        const widthMm = Math.min(defWidth, Math.round(len - 40));
        const offsetMm = Math.round(Math.max(0, Math.min(len - widthMm, proj - widthMm / 2)));
        if (!best || dist < best.dist) best = { wall: w, offsetMm, widthMm, dist };
      }
      return best ? { wall: best.wall, offsetMm: best.offsetMm, widthMm: best.widthMm } : null;
    },
    [room.walls],
  );

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.cancelable) e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setView((prev) => {
      const nextScale = Math.min(0.8, Math.max(0.025, prev.scale * factor));
      const worldX = (mx - prev.panX) / prev.scale;
      const worldY = (my - prev.panY) / prev.scale;
      return {
        scale: nextScale,
        panX: mx - worldX * nextScale,
        panY: my - worldY * nextScale,
      };
    });
  };

  const handleCanvasPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    setCtxMenu(null);
    // Middle mouse or Space+left click pans
    if (e.button === 1 || (e.button === 0 && spacePressedRef.current)) {
      e.preventDefault();
      panStateRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: view.panX,
        origPanY: view.panY,
      };
      return;
    }

    if (e.button === 2) {
      if (tool === "draw-wall" && drawStart) {
        e.preventDefault();
        setDrawStart(null);
        setDrawChainOrigin(null);
        setTypedWallLen("");
      }
      return;
    }

    if (e.button !== 0) return;
    const raw = clientToWorld(e.clientX, e.clientY);

    if (tool === "draw-wall") {
      const snap = snapWallDrawPoint(raw, drawStart, room.walls, room.snapGridMm ?? 25, true);
      if (!drawStart) {
        setDrawStart(snap.point);
        setDrawChainOrigin(snap.point);
        setDrawHover(snap);
      } else {
        const len = Math.hypot(snap.point.x - drawStart.x, snap.point.y - drawStart.y);
        if (len >= 200) {
          const newWall: WallSegment = {
            id: `wall-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            label: `Wall ${room.walls.length + 1}`,
            x1: drawStart.x,
            y1: drawStart.y,
            x2: snap.point.x,
            y2: snap.point.y,
            height: room.walls[0]?.height ?? 2400,
            thickness: room.walls[0]?.thickness ?? 120,
          };
          onChangeRoom({ ...room, preset: "custom", walls: [...room.walls, newWall] }, "Draw wall");
          if (drawChainOrigin && Math.hypot(snap.point.x - drawChainOrigin.x, snap.point.y - drawChainOrigin.y) <= 25) {
            setDrawStart(null);
            setDrawChainOrigin(null);
            onToolChange("select");
          } else {
            setDrawStart(snap.point);
          }
          setTypedWallLen("");
        }
      }
      return;
    }

    if (tool === "place-door" || tool === "place-window" || tool === "place-archway") {
      const kind: RoomOpeningKind = tool === "place-door" ? "door" : tool === "place-window" ? "window" : "archway";
      const slot = findNearestWallSlot(raw, kind);
      if (slot) {
        const op = createRoomOpening(slot.wall, kind, slot.offsetMm);
        onChangeRoom({ ...room, openings: [...(room.openings ?? []), op] }, `Add ${kind}`);
        onSelect({ kind: "opening", id: op.id, wallId: slot.wall.id });
        onToolChange("select");
      }
      return;
    }

    if (tool === "measure") {
      const snap = snapWallDrawPoint(raw, measurePts.a && !measurePts.locked ? measurePts.a : null, room.walls, room.snapGridMm ?? 25, false);
      if (!measurePts.a || measurePts.locked) {
        setMeasurePts({ a: snap.point, b: snap.point, locked: false });
        onMeasureReadout("Measure: pick second point");
      } else {
        const dx = Math.abs(snap.point.x - measurePts.a.x);
        const dz = Math.abs(snap.point.y - measurePts.a.y);
        const dist = Math.round(Math.hypot(dx, dz));
        setMeasurePts({ a: measurePts.a, b: snap.point, locked: true });
        onMeasureReadout(`Measured ${dist} mm (ΔX ${Math.round(dx)} · ΔZ ${Math.round(dz)})`);
      }
      return;
    }

    // Empty space click in select mode -> pan if dragged, else deselect
    setDimEditor(null);
    panStateRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: view.panX,
      origPanY: view.panY,
    };
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const raw = clientToWorld(e.clientX, e.clientY);

    const pan = panStateRef.current;
    if (pan) {
      const nextPanX = pan.origPanX + (e.clientX - pan.startClientX);
      const nextPanY = pan.origPanY + (e.clientY - pan.startClientY);
      setView((prev) => ({
        ...prev,
        panX: nextPanX,
        panY: nextPanY,
      }));
      onCursorMove({ x: Math.round(raw.x), z: Math.round(raw.y), hint: "Panning viewport" });
      return;
    }

    if (tool === "draw-wall") {
      const snap = snapWallDrawPoint(raw, drawStart, room.walls, room.snapGridMm ?? 25, true);
      setDrawHover(snap);
      onCursorMove({
        x: snap.point.x,
        z: snap.point.y,
        hint: drawStart
          ? `Length ${Math.round(Math.hypot(snap.point.x - drawStart.x, snap.point.y - drawStart.y))} mm${snap.snapLabel ? ` (${snap.snapLabel})` : ""} — click to place or type exact mm + Enter`
          : "Click anywhere to start wall",
      });
      return;
    }

    if (tool === "place-door" || tool === "place-window" || tool === "place-archway") {
      const kind: RoomOpeningKind = tool === "place-door" ? "door" : tool === "place-window" ? "window" : "archway";
      const slot = findNearestWallSlot(raw, kind);
      setOpeningPreview(slot);
      onCursorMove({
        x: Math.round(raw.x),
        z: Math.round(raw.y),
        hint: slot ? `Click to place ${kind} on ${slot.wall.label || "wall"} at ${slot.offsetMm} mm` : `Hover near a wall to place ${kind}`,
      });
      return;
    }

    if (tool === "measure") {
      const snap = snapWallDrawPoint(raw, measurePts.a && !measurePts.locked ? measurePts.a : null, room.walls, room.snapGridMm ?? 25, false);
      if (measurePts.a && !measurePts.locked) {
        setMeasurePts({ a: measurePts.a, b: snap.point, locked: false });
        const dx = Math.abs(snap.point.x - measurePts.a.x);
        const dz = Math.abs(snap.point.y - measurePts.a.y);
        onMeasureReadout(`Measure: ${Math.round(Math.hypot(dx, dz))} mm (ΔX ${Math.round(dx)} · ΔZ ${Math.round(dz)})`);
      }
      onCursorMove({ x: snap.point.x, z: snap.point.y, hint: measurePts.a && !measurePts.locked ? "Click end point" : "Click start point" });
      return;
    }

    onCursorMove({ x: Math.round(raw.x), z: Math.round(raw.y) });
  };

  const handleCanvasPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (panStateRef.current) {
      const moved = Math.hypot(e.clientX - panStateRef.current.startClientX, e.clientY - panStateRef.current.startClientY);
      panStateRef.current = null;
      if (moved < 4 && tool === "select") {
        const targetEl = e.target as Element | null;
        if (targetEl?.tagName?.toLowerCase() === "svg" || targetEl?.getAttribute("data-bg") === "1") {
          onSelect({ kind: "none" });
        }
      }
    }
  };

  const startCabinetDrag = (cab: Cabinet, e: ReactPointerEvent<SVGGElement>) => {
    if (tool !== "select" || e.button !== 0 || spacePressedRef.current) return;
    e.stopPropagation();
    setCtxMenu(null);
    setDimEditor(null);
    onSelect({ kind: "cabinet", id: cab.id });

    const fp = cabinetFootprint(cab);
    const sx = e.clientX;
    const sy = e.clientY;
    let didMove = false;
    let latest = { x: fp.x, z: fp.z, rotDeg: fp.rotDeg, wallId: cab.plan?.wallId, snappedTo: undefined as string | undefined };

    const onMove = (ev: PointerEvent) => {
      didMove = true;
      const dxMm = (ev.clientX - sx) / view.scale;
      const dyMm = (ev.clientY - sy) / view.scale;
      const snapped = snapCabinetInRoom(cab, fp.x + dxMm, fp.z + dyMm, cabinets, room, {
        currentRotDeg: fp.rotDeg,
        autoRotateToWall: !ev.shiftKey,
      });
      latest = { x: snapped.x, z: snapped.z, rotDeg: snapped.rotDeg, wallId: snapped.wallId, snappedTo: snapped.snappedTo };
      setCabDrag({
        id: cab.id,
        x: snapped.x,
        z: snapped.z,
        rotDeg: snapped.rotDeg,
        wallId: snapped.wallId,
        guides: snapped.guides,
        snappedTo: snapped.snappedTo,
      });
      onCursorMove({
        x: snapped.x,
        z: snapped.z,
        hint: snapped.snappedTo ? `Snapped to ${snapped.snappedTo}` : "Hold Shift to lock rotation while moving",
      });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (didMove && (latest.x !== fp.x || latest.z !== fp.z || latest.rotDeg !== fp.rotDeg)) {
        const nextCabs = cabinets.map((c) =>
          c.id === cab.id
            ? {
                ...c,
                plan: {
                  ...c.plan,
                  x: latest.x,
                  z: latest.z,
                  ...(latest.rotDeg ? { rotDeg: latest.rotDeg } : { rotDeg: undefined }),
                  ...(latest.wallId ? { wallId: latest.wallId } : {}),
                },
                layout: { x: latest.x, y: c.layout?.y ?? 0 },
              }
            : c,
        );
        onCommitCabinets(nextCabs, `Move ${cab.name}`);
      }
      setCabDrag(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startEndpointDrag = (wall: WallSegment, end: "start" | "end", e: ReactPointerEvent<SVGCircleElement>) => {
    if (tool !== "select" || e.button !== 0) return;
    e.stopPropagation();
    const anchorPt = end === "start" ? { x: wall.x2, y: wall.y2 } : { x: wall.x1, y: wall.y1 };
    let latestPt = end === "start" ? { x: wall.x1, y: wall.y1 } : { x: wall.x2, y: wall.y2 };

    const onMove = (ev: PointerEvent) => {
      const raw = clientToWorld(ev.clientX, ev.clientY);
      const otherWalls = room.walls.filter((w) => w.id !== wall.id);
      const snap = snapWallDrawPoint(raw, anchorPt, otherWalls, room.snapGridMm ?? 25, true);
      latestPt = snap.point;
      setEpDrag({ wallId: wall.id, end, x: snap.point.x, y: snap.point.y });
      onCursorMove({
        x: snap.point.x,
        z: snap.point.y,
        hint: `Wall length ${Math.round(Math.hypot(snap.point.x - anchorPt.x, snap.point.y - anchorPt.y))} mm`,
      });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const nextRoom = moveWallEndpoint(room, wall.id, end, latestPt.x, latestPt.y, true);
      onChangeRoom(nextRoom, "Resize wall endpoint");
      setEpDrag(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const rotateCabinet90 = (cab: Cabinet) => {
    const curRot = ((cab.plan?.rotDeg ?? 0) % 360 + 360) % 360;
    const nextRot = (curRot + 90) % 360;
    const nextCabs = cabinets.map((c) =>
      c.id === cab.id
        ? {
            ...c,
            plan: {
              ...c.plan,
              x: c.plan?.x ?? c.layout?.x ?? 0,
              z: c.plan?.z ?? 0,
              ...(nextRot ? { rotDeg: nextRot } : {}),
            },
          }
        : c,
    );
    onCommitCabinets(nextCabs, `Rotate ${cab.name} 90°`);
  };

  const snapCabinetToNearestWall = (cab: Cabinet) => {
    const fp = cabinetFootprint(cab);
    const snapped = snapCabinetInRoom(cab, fp.x, fp.z, cabinets, { ...room, snapToWall: true }, {
      currentRotDeg: fp.rotDeg,
      autoRotateToWall: true,
    });
    const nextCabs = cabinets.map((c) =>
      c.id === cab.id
        ? {
            ...c,
            plan: {
              ...c.plan,
              x: snapped.x,
              z: snapped.z,
              ...(snapped.rotDeg ? { rotDeg: snapped.rotDeg } : {}),
              ...(snapped.wallId ? { wallId: snapped.wallId } : {}),
            },
            layout: { x: snapped.x, y: c.layout?.y ?? 0 },
          }
        : c,
    );
    onCommitCabinets(nextCabs, `Snap ${cab.name} to wall`);
  };

  const openWallDimEditor = (wall: WallSegment, e: ReactMouseEvent) => {
    e.stopPropagation();
    const mid = worldToScreen((wall.x1 + wall.x2) / 2, (wall.y1 + wall.y2) / 2);
    const len = Math.round(wallLength(wall));
    setDimInputVal(String(len));
    setDimEditor({
      screenX: Math.min(size.w - 220, Math.max(12, mid.x - 95)),
      screenY: Math.min(size.h - 130, Math.max(12, mid.y - 45)),
      title: `${wall.label || "Wall"} Length`,
      hint: "Moves the wall End vertex (keeps Start corner anchored)",
      value: len,
      apply: (nextMm) => {
        if (nextMm >= 200 && nextMm <= 50000) {
          onChangeRoom(resizeWallSegment(room, wall.id, nextMm, "start", true), "Resize wall length");
        }
      },
    });
  };

  const openClearanceEditor = (
    cab: Cabinet,
    direction: "left" | "right" | "back" | "front",
    currentGap: number,
    targetLabel: string,
    screenPt: Point2D,
    e: ReactMouseEvent,
  ) => {
    e.stopPropagation();
    const fp = cabinetFootprint(cab);
    setDimInputVal(String(currentGap));
    const hintText =
      direction === "left"
        ? `Moves ${cab.name} horizontally from ${targetLabel}`
        : direction === "right"
          ? `Moves ${cab.name} horizontally toward ${targetLabel}`
          : direction === "back"
            ? `Moves ${cab.name} vertically from ${targetLabel}`
            : `Moves ${cab.name} vertically toward ${targetLabel}`;

    setDimEditor({
      screenX: Math.min(size.w - 220, Math.max(12, screenPt.x - 95)),
      screenY: Math.min(size.h - 130, Math.max(12, screenPt.y - 45)),
      title: `Gap to ${targetLabel}`,
      hint: hintText,
      value: currentGap,
      apply: (nextGap) => {
        if (!Number.isFinite(nextGap) || nextGap < 0) return;
        const delta = Math.round(nextGap - currentGap);
        const nx = direction === "left" ? fp.x + delta : direction === "right" ? fp.x - delta : fp.x;
        const nz = direction === "back" ? fp.z + delta : direction === "front" ? fp.z - delta : fp.z;
        const nextCabs = cabinets.map((c) =>
          c.id === cab.id
            ? { ...c, plan: { ...c.plan, x: Math.round(nx), z: Math.round(nz) }, layout: { x: Math.round(nx), y: c.layout?.y ?? 0 } }
            : c,
        );
        onCommitCabinets(nextCabs, `Set gap to ${targetLabel}`);
      },
    });
  };

  const handleDrop = (e: ReactDragEvent<HTMLDivElement>) => {
    const raw = e.dataTransfer.getData(CATALOG_DRAG_MIME);
    if (!raw) return;
    e.preventDefault();
    e.stopPropagation();
    setCatalogDragOver(false);
    try {
      const payload = JSON.parse(raw) as CatalogDragPayload;
      if (payload?.presetId && findCatalogPreset(payload.presetId)) {
        const pt = clientToWorld(e.clientX, e.clientY);
        onDropCatalogAt(payload, pt.x, pt.y);
      }
    } catch {}
  };

  const renderOpening2D = (op: RoomOpening, wall: WallSegment) => {
    const { tx, ty, nx, ny } = wallUnitAndNormal(wall, liveRoom.walls);
    const sx = wall.x1 + tx * op.offsetMm;
    const sy = wall.y1 + ty * op.offsetMm;
    const ex = wall.x1 + tx * (op.offsetMm + op.widthMm);
    const ey = wall.y1 + ty * (op.offsetMm + op.widthMm);
    const p1 = worldToScreen(sx, sy);
    const p2 = worldToScreen(ex, ey);
    const isSel = selection.kind === "opening" && selection.id === op.id;
    const strokeCol = isSel ? (isDark ? "#fb923c" : "#ea580c") : op.kind === "window" ? (isDark ? "#38bdf8" : "#0284c7") : isDark ? "#f8fafc" : "#0f172a";
    const thickPx = Math.max(5, wall.thickness * view.scale);
    const widthPx = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const angleDeg = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;

    if (op.kind === "window") {
      return (
        <g
          key={op.id}
          transform={`translate(${p1.x},${p1.y}) rotate(${angleDeg})`}
          onPointerDown={(e) => {
            if (tool !== "select") return;
            e.stopPropagation();
            onSelect({ kind: "opening", id: op.id, wallId: wall.id });
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSelect({ kind: "opening", id: op.id, wallId: wall.id });
            const rect = containerRef.current?.getBoundingClientRect();
            setCtxMenu({
              screenX: e.clientX - (rect?.left ?? 0),
              screenY: e.clientY - (rect?.top ?? 0),
              target: { kind: "opening", id: op.id, wallId: wall.id },
            });
          }}
          style={{ cursor: tool === "select" ? "pointer" : undefined }}
        >
          <rect x={0} y={-thickPx / 2 - 2} width={widthPx} height={thickPx + 4} fill={isDark ? "#0b121e" : "#ffffff"} stroke={strokeCol} strokeWidth={isSel ? 2.2 : 1.4} />
          <line x1={2} y1={-1.5} x2={widthPx - 2} y2={-1.5} stroke={isDark ? "#38bdf8" : "#0284c7"} strokeWidth={1.3} />
          <line x1={2} y1={1.5} x2={widthPx - 2} y2={1.5} stroke={isDark ? "#38bdf8" : "#0284c7"} strokeWidth={1.3} />
        </g>
      );
    }

    if (op.kind === "archway") {
      return (
        <g
          key={op.id}
          transform={`translate(${p1.x},${p1.y}) rotate(${angleDeg})`}
          onPointerDown={(e) => {
            if (tool !== "select") return;
            e.stopPropagation();
            onSelect({ kind: "opening", id: op.id, wallId: wall.id });
          }}
          style={{ cursor: tool === "select" ? "pointer" : undefined }}
        >
          <rect x={0} y={-thickPx / 2 - 2} width={widthPx} height={thickPx + 4} fill={isDark ? "#0b121e" : "#ffffff"} stroke={strokeCol} strokeWidth={1.2} strokeDasharray="4 3" />
        </g>
      );
    }

    // Architectural door with dashed swing arc
    const inwardSign = op.openInward !== false ? 1 : -1;
    // Check whether (nx, ny) points same side as local +y after wall rotation
    const wallSideCross = tx * ny - ty * nx;
    const localNormSign = (wallSideCross >= 0 ? 1 : -1) * inwardSign;
    const hingeAtStart = op.swing !== "right";
    const hx = hingeAtStart ? 0 : widthPx;
    const tipX = hingeAtStart ? widthPx : 0;
    const arcY = localNormSign * widthPx;
    const sweepFlag = (hingeAtStart ? 1 : 0) ^ (localNormSign > 0 ? 0 : 1);

    return (
      <g
        key={op.id}
        transform={`translate(${p1.x},${p1.y}) rotate(${angleDeg})`}
        onPointerDown={(e) => {
          if (tool !== "select") return;
          e.stopPropagation();
          onSelect({ kind: "opening", id: op.id, wallId: wall.id });
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onSelect({ kind: "opening", id: op.id, wallId: wall.id });
          const rect = containerRef.current?.getBoundingClientRect();
          setCtxMenu({
            screenX: e.clientX - (rect?.left ?? 0),
            screenY: e.clientY - (rect?.top ?? 0),
            target: { kind: "opening", id: op.id, wallId: wall.id },
          });
        }}
        style={{ cursor: tool === "select" ? "pointer" : undefined }}
      >
        <rect x={0} y={-thickPx / 2 - 2} width={widthPx} height={thickPx + 4} fill={isDark ? "#0b121e" : "#ffffff"} stroke={strokeCol} strokeWidth={isSel ? 2 : 1.1} />
        <line x1={hx} y1={0} x2={hx} y2={arcY} stroke={strokeCol} strokeWidth={2.2} />
        <path
          d={`M ${tipX} 0 A ${widthPx} ${widthPx} 0 0 ${sweepFlag} ${hx} ${arcY}`}
          fill="none"
          stroke={strokeCol}
          strokeWidth={1.1}
          strokeDasharray="4 3"
        />
      </g>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full select-none overflow-hidden blueprint-grid ${catalogDragOver ? "ring-2 ring-inset ring-sky-500 bg-sky-500/5" : ""}`}
      onWheel={handleWheel}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(CATALOG_DRAG_MIME)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "copy";
        if (!catalogDragOver) setCatalogDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setCatalogDragOver(false);
      }}
      onDrop={handleDrop}
    >
      {/* Top-right subtle zoom + fit floating controls */}
      <div className="pointer-events-auto absolute right-2.5 top-2.5 z-10 flex items-center gap-1 rounded-[4px] border border-slate-200 dark:border-white/[0.12] bg-white/95 dark:bg-[#0b121e]/95 px-1.5 py-1 shadow-sm text-[11px] font-mono tabular-nums">
        <button
          type="button"
          onClick={() => setView((v) => ({ ...v, scale: Math.max(0.03, v.scale * 0.85) }))}
          className="px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-white/[0.08]"
          title="Zoom Out"
        >
          −
        </button>
        <span className="px-1 text-ink-300">{Math.round((view.scale / 0.14) * 100)}%</span>
        <button
          type="button"
          onClick={() => setView((v) => ({ ...v, scale: Math.min(0.8, v.scale * 1.18) }))}
          className="px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-white/[0.08]"
          title="Zoom In"
        >
          +
        </button>
        <div className="mx-0.5 h-3.5 w-px bg-slate-200 dark:bg-white/[0.12]" />
        <button
          type="button"
          onClick={fitView}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-white/[0.08] font-sans font-medium text-ink-200"
          title="Fit Room to Viewport"
        >
          <Maximize2 size={11} /> Fit
        </button>
      </div>

      {/* Draw Wall floating keyboard length bar */}
      {tool === "draw-wall" && (
        <div className="pointer-events-none absolute left-3 top-2.5 z-10 rounded-[4px] border border-sky-500/40 bg-white/95 dark:bg-[#0b121e]/95 px-2.5 py-1.5 shadow-md text-[11px]">
          <div className="font-semibold text-sky-700 dark:text-sky-300">
            {drawStart ? "Draw Wall — Click next point or type mm + Enter" : "Draw Wall — Click first corner point"}
          </div>
          {drawStart && typedWallLen && (
            <div className="mt-0.5 font-mono tabular-nums text-ink-100">
              Length input: <span className="font-bold text-sky-600 dark:text-sky-400">{typedWallLen} mm</span>
            </div>
          )}
        </div>
      )}

      {catalogDragOver && (
        <div className="pointer-events-none absolute inset-4 z-30 flex items-center justify-center rounded-[5px] border-2 border-dashed border-sky-500 bg-sky-500/10">
          <span className="rounded-[4px] border border-sky-500/40 bg-white dark:bg-[#0b121e] px-3.5 py-2 text-[12px] font-semibold text-sky-800 dark:text-sky-200 shadow-lg">
            Drop to place cabinet &amp; auto-snap to nearest wall
          </span>
        </div>
      )}

      <svg
        width="100%"
        height="100%"
        className="block h-full w-full"
        style={{
          cursor:
            tool === "draw-wall" || tool === "measure" || tool.startsWith("place-")
              ? "crosshair"
              : spacePressedRef.current
                ? "grab"
                : "default",
        }}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={() => { panStateRef.current = null; }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <rect data-bg="1" x={0} y={0} width={size.w} height={size.h} fill="transparent" />

        {/* Origin axis indicator */}
        {(() => {
          const o = worldToScreen(0, 0);
          return (
            <g opacity={0.45} className="pointer-events-none">
              <line x1={o.x - 10} y1={o.y} x2={o.x + 18} y2={o.y} stroke={isDark ? "#38bdf8" : "#0284c7"} strokeWidth={1} />
              <line x1={o.x} y1={o.y - 10} x2={o.x} y2={o.y + 18} stroke={isDark ? "#2dd4bf" : "#0f766e"} strokeWidth={1} />
            </g>
          );
        })()}

        {/* Closed room floor fill */}
        {closedPolygon && (
          <polygon
            data-bg="1"
            points={closedPolygon
              .map((p) => {
                const s = worldToScreen(p.x, p.y);
                return `${s.x},${s.y}`;
              })
              .join(" ")}
            fill={isDark ? "rgba(30, 41, 59, 0.38)" : "rgba(226, 232, 240, 0.48)"}
            stroke="none"
          />
        )}

        {/* Countertop slabs & cutouts */}
        {room.countertop.enabled &&
          countertopSlabs.map((slab) => {
            const p = worldToScreen(slab.x, slab.z);
            const wPx = Math.max(4, slab.width * view.scale);
            const dPx = Math.max(4, slab.depth * view.scale);
            return (
              <g key={slab.id} className="pointer-events-none">
                <rect
                  x={p.x}
                  y={p.y}
                  width={wPx}
                  height={dPx}
                  rx={2}
                  fill={isDark ? "rgba(56, 189, 248, 0.08)" : "rgba(2, 132, 199, 0.08)"}
                  stroke={isDark ? "#38bdf8" : "#0284c7"}
                  strokeWidth={1}
                  strokeDasharray="6 3"
                />
                {slab.cutouts.map((co) => (
                  <rect
                    key={co.id}
                    x={p.x + co.x * view.scale}
                    y={p.y + co.z * view.scale}
                    width={Math.max(4, co.width * view.scale)}
                    height={Math.max(4, co.depth * view.scale)}
                    rx={2}
                    fill={isDark ? "rgba(251, 146, 60, 0.14)" : "rgba(194, 89, 11, 0.12)"}
                    stroke={isDark ? "#fb923c" : "#c2590b"}
                    strokeWidth={1.1}
                    strokeDasharray="3 2"
                  />
                ))}
              </g>
            );
          })}

        {/* Wall segments */}
        {liveRoom.walls.map((w) => {
          const p1 = worldToScreen(w.x1, w.y1);
          const p2 = worldToScreen(w.x2, w.y2);
          const selected = selection.kind === "wall" && selection.id === w.id;
          const thickPx = Math.max(6, w.thickness * view.scale);
          const lenMm = Math.round(wallLength(w));
          const midX = (p1.x + p2.x) / 2;
          const midY = (p1.y + p2.y) / 2;
          const { nx, ny } = wallUnitAndNormal(w, liveRoom.walls);
          // Dimension label placed slightly outward from wall
          const lblX = midX - nx * (thickPx / 2 + 18);
          const lblY = midY - ny * (thickPx / 2 + 18);

          return (
            <g key={w.id}>
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={selected ? (isDark ? "#38bdf8" : "#0284c7") : isDark ? "#475569" : "#334155"}
                strokeWidth={thickPx}
                strokeLinecap="square"
                onPointerDown={(e) => {
                  if (tool !== "select") return;
                  e.stopPropagation();
                  onSelect({ kind: "wall", id: w.id });
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSelect({ kind: "wall", id: w.id });
                  const rect = containerRef.current?.getBoundingClientRect();
                  setCtxMenu({
                    screenX: e.clientX - (rect?.left ?? 0),
                    screenY: e.clientY - (rect?.top ?? 0),
                    target: { kind: "wall", id: w.id, worldPt: clientToWorld(e.clientX, e.clientY) },
                  });
                }}
                style={{ cursor: tool === "select" ? "pointer" : undefined }}
              />
              {showDimensions && (
                <g
                  onClick={(e) => openWallDimEditor(w, e)}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x={lblX - 28}
                    y={lblY - 9}
                    width={56}
                    height={18}
                    rx={3}
                    fill={selected ? (isDark ? "#0284c7" : "#0369a1") : isDark ? "rgba(11,18,30,0.92)" : "rgba(255,255,255,0.94)"}
                    stroke={selected ? "#38bdf8" : isDark ? "#334155" : "#cbd5e1"}
                    strokeWidth={1}
                  />
                  <text
                    x={lblX}
                    y={lblY + 3.5}
                    textAnchor="middle"
                    fill={selected ? "#ffffff" : isDark ? "#cbd5e1" : "#1e293b"}
                    fontSize={10}
                    fontFamily="var(--font-mono)"
                    fontWeight={600}
                  >
                    {lenMm}
                  </text>
                </g>
              )}
              {selected && tool === "select" && (
                <>
                  <circle
                    cx={p1.x}
                    cy={p1.y}
                    r={6}
                    fill="#38bdf8"
                    stroke="#ffffff"
                    strokeWidth={1.6}
                    style={{ cursor: "move" }}
                    onPointerDown={(e) => startEndpointDrag(w, "start", e)}
                  />
                  <circle
                    cx={p2.x}
                    cy={p2.y}
                    r={6}
                    fill="#38bdf8"
                    stroke="#ffffff"
                    strokeWidth={1.6}
                    style={{ cursor: "move" }}
                    onPointerDown={(e) => startEndpointDrag(w, "end", e)}
                  />
                </>
              )}
            </g>
          );
        })}

        {/* Wall openings (doors, windows, archways) */}
        {(liveRoom.openings ?? []).map((op) => {
          const w = liveRoom.walls.find((item) => item.id === op.wallId);
          return w ? renderOpening2D(op, w) : null;
        })}

        {/* Opening hover placement preview */}
        {openingPreview &&
          renderOpening2D(
            {
              id: "__preview",
              wallId: openingPreview.wall.id,
              kind: tool === "place-door" ? "door" : tool === "place-window" ? "window" : "archway",
              offsetMm: openingPreview.offsetMm,
              widthMm: openingPreview.widthMm,
              heightMm: tool === "place-window" ? 1100 : 2100,
              sillMm: tool === "place-window" ? 900 : 0,
              swing: "left",
              openInward: true,
            },
            openingPreview.wall,
          )}

        {/* Fillers */}
        {liveRoom.fillers.map((f: FillerStrip) => {
          const p = worldToScreen(f.x, f.z);
          return (
            <rect
              key={f.id}
              x={p.x}
              y={p.y}
              width={Math.max(4, f.width * view.scale)}
              height={Math.max(4, f.depth * view.scale)}
              fill={isDark ? "rgba(251, 146, 60, 0.25)" : "rgba(194, 89, 11, 0.18)"}
              stroke={isDark ? "#fb923c" : "#c2590b"}
              strokeWidth={1}
            />
          );
        })}

        {/* Smart Snap Guides while dragging */}
        {cabDrag?.guides.map((g, i) => {
          const p1 = worldToScreen(g.x1, g.y1);
          const p2 = worldToScreen(g.x2, g.y2);
          return (
            <line
              key={i}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={g.kind === "wall" ? "#2dd4bf" : "#38bdf8"}
              strokeWidth={1.5}
              strokeDasharray="5 3"
              className="pointer-events-none"
            />
          );
        })}

        {/* Cabinets */}
        {liveCabinets.map((cab) => {
          const fp = cabinetFootprint(cab);
          const pos = worldToScreen(fp.x, fp.z);
          const wPx = Math.max(8, fp.width * view.scale);
          const dPx = Math.max(8, fp.depth * view.scale);
          const isSel = selection.kind === "cabinet" && selection.id === cab.id;
          const isUpper = cab.type === "wall" || cab.type === "openWall" || cab.type === "cornerWall";
          const iss = issueByCab.get(cab.id);
          const baseFill = cab.roomFinishColor || cab.plan?.finishColor
            ? cab.roomFinishColor || cab.plan?.finishColor
            : isDark
              ? isUpper
                ? "#16334d"
                : "#1b2e47"
              : isUpper
                ? "#e0f2fe"
                : "#e2e8f0";
          const strokeCol = iss
            ? iss.severity === "err"
              ? "#ef4444"
              : "#f59e0b"
            : isSel
              ? isDark
                ? "#38bdf8"
                : "#0284c7"
              : isDark
                ? "#4a76a8"
                : "#475569";

          // Front face indicator line matching 0=South(+Z), 90=East(+X), 180=North(-Z), 270=West(-X)
          const r = Math.round(fp.rotDeg / 90) % 4;
          const frontLine =
            r === 1
              ? { x1: pos.x + wPx, y1: pos.y + 4, x2: pos.x + wPx, y2: pos.y + dPx - 4 }
              : r === 2
                ? { x1: pos.x + 4, y1: pos.y, x2: pos.x + wPx - 4, y2: pos.y }
                : r === 3
                  ? { x1: pos.x, y1: pos.y + 4, x2: pos.x, y2: pos.y + dPx - 4 }
                  : { x1: pos.x + 4, y1: pos.y + dPx, x2: pos.x + wPx - 4, y2: pos.y + dPx };

          return (
            <g
              key={cab.id}
              onPointerDown={(e) => startCabinetDrag(cab, e)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onEditCabinet(cab.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onSelect({ kind: "cabinet", id: cab.id });
                const rect = containerRef.current?.getBoundingClientRect();
                setCtxMenu({
                  screenX: e.clientX - (rect?.left ?? 0),
                  screenY: e.clientY - (rect?.top ?? 0),
                  target: { kind: "cabinet", id: cab.id },
                });
              }}
              style={{ cursor: tool === "select" ? "grab" : undefined }}
            >
              <rect
                x={pos.x}
                y={pos.y}
                width={wPx}
                height={dPx}
                rx={2}
                fill={baseFill}
                fillOpacity={isUpper ? 0.65 : 0.92}
                stroke={strokeCol}
                strokeWidth={isSel ? 2.4 : iss ? 2 : 1.2}
                strokeDasharray={isUpper ? "5 2" : undefined}
              />
              {isCorner(cab.type) && (
                <line
                  x1={pos.x}
                  y1={pos.y}
                  x2={pos.x + wPx}
                  y2={pos.y + dPx}
                  stroke={isDark ? "#fb923c" : "#c2590b"}
                  strokeWidth={1.2}
                  strokeDasharray="4 2"
                />
              )}
              <line
                x1={frontLine.x1}
                y1={frontLine.y1}
                x2={frontLine.x2}
                y2={frontLine.y2}
                stroke={isDark ? "#38bdf8" : "#0284c7"}
                strokeWidth={3}
              />
              {wPx > 32 && dPx > 22 && (
                <>
                  <text
                    x={pos.x + wPx / 2}
                    y={pos.y + dPx / 2 - 2}
                    textAnchor="middle"
                    fill={isSel ? (isDark ? "#7dd3fc" : "#0369a1") : isDark ? "#f1f5f9" : "#0f172a"}
                    fontSize={10.5}
                    fontWeight={600}
                    className="pointer-events-none"
                  >
                    {cab.name}
                  </text>
                  <text
                    x={pos.x + wPx / 2}
                    y={pos.y + dPx / 2 + 10}
                    textAnchor="middle"
                    fill={isDark ? "#cbd5e1" : "#334155"}
                    fontSize={9}
                    fontFamily="var(--font-mono)"
                    className="pointer-events-none"
                  >
                    {Math.round(fp.width)}×{Math.round(fp.depth)}
                  </text>
                </>
              )}

              {/* Direct rotation handle on selected cabinet */}
              {isSel && tool === "select" && (
                <g
                  transform={`translate(${pos.x + wPx / 2}, ${pos.y - 16})`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    rotateCabinet90(cab);
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <title>Rotate 90°</title>
                  <line x1={0} y1={7} x2={0} y2={16} stroke="#38bdf8" strokeWidth={1.4} />
                  <circle cx={0} cy={0} r={8.5} fill={isDark ? "#0284c7" : "#0369a1"} stroke="#ffffff" strokeWidth={1.4} />
                  <text x={0} y={3.5} textAnchor="middle" fill="#ffffff" fontSize={9.5} fontWeight={700}>
                    ↻
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Selected cabinet live clearance distance dimensions */}
        {showDimensions && selectedCabinet && selectedDistances && tool === "select" && (() => {
          const entries: {
            dir: "left" | "right" | "back" | "front";
            mm: number | null;
            label: string;
            line: { x1: number; y1: number; x2: number; y2: number } | null;
          }[] = [
            { dir: "left", mm: selectedDistances.leftMm, label: selectedDistances.leftTargetLabel, line: selectedDistances.leftLine },
            { dir: "right", mm: selectedDistances.rightMm, label: selectedDistances.rightTargetLabel, line: selectedDistances.rightLine },
            { dir: "back", mm: selectedDistances.backMm, label: selectedDistances.backTargetLabel, line: selectedDistances.backLine },
            { dir: "front", mm: selectedDistances.frontMm, label: selectedDistances.frontTargetLabel, line: selectedDistances.frontLine },
          ];
          return entries.map((item) => {
            if (item.mm === null || !item.line || item.mm < 2) return null;
            const s1 = worldToScreen(item.line.x1, item.line.y1);
            const s2 = worldToScreen(item.line.x2, item.line.y2);
            const mx = (s1.x + s2.x) / 2;
            const my = (s1.y + s2.y) / 2;
            return (
              <g
                key={item.dir}
                onClick={(e) => openClearanceEditor(selectedCabinet, item.dir, item.mm!, item.label, { x: mx, y: my }, e)}
                style={{ cursor: "pointer" }}
              >
                <line x1={s1.x} y1={s1.y} x2={s2.x} y2={s2.y} stroke={isDark ? "#2dd4bf" : "#0f766e"} strokeWidth={1.3} strokeDasharray="3 2" />
                <rect
                  x={mx - 24}
                  y={my - 8.5}
                  width={48}
                  height={17}
                  rx={3}
                  fill={isDark ? "#0f172a" : "#ffffff"}
                  stroke={isDark ? "#2dd4bf" : "#0f766e"}
                  strokeWidth={1}
                />
                <text
                  x={mx}
                  y={my + 3.5}
                  textAnchor="middle"
                  fill={isDark ? "#5eead4" : "#0f766e"}
                  fontSize={9.5}
                  fontFamily="var(--font-mono)"
                  fontWeight={600}
                >
                  {item.mm}
                </text>
              </g>
            );
          });
        })()}

        {/* Draw Wall interactive rubberband preview */}
        {tool === "draw-wall" && drawStart && drawHover && (() => {
          const s1 = worldToScreen(drawStart.x, drawStart.y);
          const s2 = worldToScreen(drawHover.point.x, drawHover.point.y);
          const dist = Math.round(Math.hypot(drawHover.point.x - drawStart.x, drawHover.point.y - drawStart.y));
          const mx = (s1.x + s2.x) / 2;
          const my = (s1.y + s2.y) / 2;
          return (
            <g className="pointer-events-none">
              <line x1={s1.x} y1={s1.y} x2={s2.x} y2={s2.y} stroke="#0ea5e9" strokeWidth={6} strokeOpacity={0.55} />
              <line x1={s1.x} y1={s1.y} x2={s2.x} y2={s2.y} stroke="#38bdf8" strokeWidth={1.5} strokeDasharray="5 3" />
              <circle cx={s1.x} cy={s1.y} r={5} fill="#0ea5e9" />
              <circle cx={s2.x} cy={s2.y} r={drawHover.snappedKind === "endpoint" ? 7 : 4.5} fill={drawHover.snappedKind === "endpoint" ? "#10b981" : "#38bdf8"} stroke="#fff" strokeWidth={1.5} />
              <rect x={mx - 34} y={my - 22} width={68} height={18} rx={3} fill="#0284c7" />
              <text x={mx} y={my - 9.5} textAnchor="middle" fill="#fff" fontSize={10} fontFamily="var(--font-mono)" fontWeight={700}>
                {dist} mm
              </text>
            </g>
          );
        })()}

        {/* Draw Wall hover snap target before start */}
        {tool === "draw-wall" && !drawStart && drawHover && (() => {
          const s = worldToScreen(drawHover.point.x, drawHover.point.y);
          return (
            <circle
              cx={s.x}
              cy={s.y}
              r={drawHover.snappedKind === "endpoint" ? 7 : 5}
              fill={drawHover.snappedKind === "endpoint" ? "#10b981" : "#0ea5e9"}
              fillOpacity={0.85}
              stroke="#fff"
              strokeWidth={1.5}
              className="pointer-events-none"
            />
          );
        })()}

        {/* Tape Measure preview & locked line */}
        {tool === "measure" && measurePts.a && measurePts.b && (() => {
          const s1 = worldToScreen(measurePts.a.x, measurePts.a.y);
          const s2 = worldToScreen(measurePts.b.x, measurePts.b.y);
          const dist = Math.round(Math.hypot(measurePts.b.x - measurePts.a.x, measurePts.b.y - measurePts.a.y));
          const mx = (s1.x + s2.x) / 2;
          const my = (s1.y + s2.y) / 2;
          return (
            <g className="pointer-events-none">
              <line x1={s1.x} y1={s1.y} x2={s2.x} y2={s2.y} stroke="#f97316" strokeWidth={2} />
              <circle cx={s1.x} cy={s1.y} r={4.5} fill="#f97316" />
              <circle cx={s2.x} cy={s2.y} r={4.5} fill="#f97316" />
              <rect x={mx - 36} y={my - 22} width={72} height={19} rx={3} fill="#ea580c" />
              <text x={mx} y={my - 9} textAnchor="middle" fill="#fff" fontSize={10} fontFamily="var(--font-mono)" fontWeight={700}>
                {dist} mm
              </text>
            </g>
          );
        })()}
      </svg>

      {/* Clickable inline dimension editor popover */}
      {dimEditor && (
        <div
          className="absolute z-30 w-[210px] rounded-md border border-slate-200 dark:border-white/[0.15] bg-white dark:bg-[#0b121e] p-2.5 shadow-xl space-y-2"
          style={{ left: dimEditor.screenX, top: dimEditor.screenY }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="text-[11px] font-semibold text-ink-100">{dimEditor.title}</div>
          <div className="text-[10.5px] text-ink-400 leading-snug">{dimEditor.hint}</div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = Number(dimInputVal);
              if (Number.isFinite(val)) dimEditor.apply(val);
              setDimEditor(null);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              autoFocus
              type="number"
              className="inp !py-1 !px-2 text-[12px] font-mono tabular-nums"
              value={dimInputVal}
              onChange={(e) => setDimInputVal(e.target.value)}
            />
            <span className="text-[11px] text-ink-400">mm</span>
            <button
              type="submit"
              className="rounded bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
            >
              Apply
            </button>
          </form>
        </div>
      )}

      {/* Right-click CAD Context Menu */}
      {ctxMenu && (
        <div
          className="absolute z-40 w-48 rounded-md border border-slate-200 dark:border-white/[0.15] bg-white dark:bg-[#0a111c] p-1 shadow-xl text-[12px]"
          style={{
            left: Math.min(size.w - 200, Math.max(8, ctxMenu.screenX)),
            top: Math.min(size.h - 190, Math.max(8, ctxMenu.screenY)),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {ctxMenu.target.kind === "cabinet" && (() => {
            const targetId = ctxMenu.target.id;
            const cab = cabinets.find((c) => c.id === targetId);
            if (!cab) return null;
            return (
              <>
                <button
                  type="button"
                  onClick={() => { rotateCabinet90(cab); setCtxMenu(null); }}
                  className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <RotateCw size={13} /> Rotate 90°
                </button>
                <button
                  type="button"
                  onClick={() => { snapCabinetToNearestWall(cab); setCtxMenu(null); }}
                  className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <Magnet size={13} /> Snap to Nearest Wall
                </button>
                <button
                  type="button"
                  onClick={() => { onDuplicateCabinet(cab.id); setCtxMenu(null); }}
                  className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <Copy size={13} /> Duplicate Cabinet
                </button>
                <button
                  type="button"
                  onClick={() => { onEditCabinet(cab.id); setCtxMenu(null); }}
                  className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <PencilRuler size={13} /> Edit in Cabinet Studio
                </button>
                <div className="my-1 border-t border-slate-200 dark:border-white/[0.08]" />
                <button
                  type="button"
                  onClick={() => { onDeleteCabinet(cab.id); setCtxMenu(null); }}
                  className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-red-700 dark:text-red-300 hover:bg-red-500/10"
                >
                  <Trash2 size={13} /> Delete Cabinet
                </button>
              </>
            );
          })()}

          {ctxMenu.target.kind === "wall" && (() => {
            const wall = room.walls.find((w) => w.id === (ctxMenu.target as { id: string }).id);
            if (!wall) return null;
            return (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const op = createRoomOpening(wall, "door");
                    onChangeRoom({ ...room, openings: [...(room.openings ?? []), op] }, "Add door");
                    onSelect({ kind: "opening", id: op.id, wallId: wall.id });
                    setCtxMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <DoorOpen size={13} /> Add Door on Wall
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const op = createRoomOpening(wall, "window");
                    onChangeRoom({ ...room, openings: [...(room.openings ?? []), op] }, "Add window");
                    onSelect({ kind: "opening", id: op.id, wallId: wall.id });
                    setCtxMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <SquareSplitHorizontal size={13} /> Add Window on Wall
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idx = room.walls.findIndex((w) => w.id === wall.id);
                    if (idx >= 0) {
                      const mx = Math.round((wall.x1 + wall.x2) / 2);
                      const my = Math.round((wall.y1 + wall.y2) / 2);
                      const w1 = { ...wall, id: `${wall.id}-a`, x2: mx, y2: my };
                      const w2 = { ...wall, id: `${wall.id}-b`, x1: mx, y1: my, label: `${wall.label || "Wall"} B` };
                      const nextWalls = [...room.walls];
                      nextWalls.splice(idx, 1, w1, w2);
                      onChangeRoom({ ...room, preset: "custom", walls: nextWalls }, "Split wall");
                    }
                    setCtxMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <Scissors size={13} /> Split Wall at Midpoint
                </button>
                <div className="my-1 border-t border-slate-200 dark:border-white/[0.08]" />
                <button
                  type="button"
                  onClick={() => {
                    onChangeRoom({
                      ...room,
                      preset: "custom",
                      walls: room.walls.filter((w) => w.id !== wall.id),
                      openings: (room.openings ?? []).filter((o) => o.wallId !== wall.id),
                    }, "Delete wall");
                    onSelect({ kind: "none" });
                    setCtxMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-red-700 dark:text-red-300 hover:bg-red-500/10"
                >
                  <Trash2 size={13} /> Delete Wall
                </button>
              </>
            );
          })()}

          {ctxMenu.target.kind === "opening" && (() => {
            const targetId = (ctxMenu.target as { id: string }).id;
            const op = (room.openings ?? []).find((o) => o.id === targetId);
            if (!op) return null;
            return (
              <>
                {op.kind === "door" && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeRoom({
                        ...room,
                        openings: (room.openings ?? []).map((o) =>
                          o.id === op.id ? { ...o, swing: o.swing === "right" ? "left" : "right" } : o,
                        ),
                      }, "Flip door swing");
                      setCtxMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                  >
                    <RotateCw size={13} /> Flip Hinge Side
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onChangeRoom({
                      ...room,
                      openings: (room.openings ?? []).filter((o) => o.id !== op.id),
                    }, "Delete opening");
                    onSelect({ kind: "none" });
                    setCtxMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-red-700 dark:text-red-300 hover:bg-red-500/10"
                >
                  <Trash2 size={13} /> Delete Opening
                </button>
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}
