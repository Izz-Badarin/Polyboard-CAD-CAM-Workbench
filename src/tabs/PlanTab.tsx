import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import {
  ArrowDownUp,
  Box,
  Download,
  Magnet,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import type {
  Cabinet,
  FillerStrip,
  PanelItem,
  ProjectInfo,
  RoomConfig,
  RoomLayoutPreset,
  Settings,
} from "../types";
import { isCorner } from "../lib/model";
import { applyRoomPreset, computeAutoCountertopRuns, migrateRoomConfig } from "../lib/polyboard";
import { CATALOG_DRAG_MIME, findCatalogPreset, type CatalogDragPayload } from "../lib/catalog";
import { useUiTheme } from "../lib/theme";
import { Btn, Chip } from "../components/ui";
import { ThreeCanvas } from "../components/ThreeCanvas";

/* Room & Plan View — multi-wall architectural floor plan, countertops, fillers, 90° rotation & optional 3D preview. */
const SCALE = 0.12;
const GRID = 5;

function PlanNumInput({
  value,
  label,
  step = GRID,
  widthClass = "!w-[62px]",
  onCommit,
}: {
  value: number;
  label: string;
  step?: number;
  widthClass?: string;
  onCommit: (n: number) => void;
}) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => setTxt(String(value)), [value]);
  return (
    <span className="inline-flex items-center gap-1">
      <span className="text-ink-400">{label}</span>
      <input
        className={`inp ${widthClass} !py-0.5 !px-1.5 font-mono text-[10.5px]`}
        type="number"
        step={step}
        inputMode="decimal"
        aria-label={`${label} in millimeters`}
        value={txt}
        onChange={(e) => {
          setTxt(e.target.value);
          const n = e.target.value.trim() ? e.target.valueAsNumber : Number.NaN;
          if (Number.isFinite(n)) onCommit(n);
        }}
        onBlur={() => {
          if (!txt.trim() || !Number.isFinite(Number(txt))) setTxt(String(value));
        }}
      />
      <span className="text-ink-500">mm</span>
    </span>
  );
}

function cabFootprint(c: Cabinet): { w: number; d: number; rotDeg: number } {
  const rotDeg = ((c.plan?.rotDeg ?? 0) % 360 + 360) % 360;
  const swapped = Math.round(rotDeg / 90) % 2 !== 0;
  return {
    w: swapped ? c.depth : c.width,
    d: swapped ? c.width : c.depth,
    rotDeg,
  };
}

export function PlanTab({
  cabinets,
  settings,
  setCabinets,
  panels = [],
  setPanels,
  project,
  setProject,
  onDropCatalogPreset,
}: {
  cabinets: Cabinet[];
  settings: Settings;
  setCabinets: (fn: (cs: Cabinet[]) => Cabinet[]) => void;
  panels?: PanelItem[];
  setPanels?: (fn: (p: PanelItem[]) => PanelItem[]) => void;
  project?: ProjectInfo | null;
  setProject?: Dispatch<SetStateAction<ProjectInfo>>;
  onDropCatalogPreset?: (payload: CatalogDragPayload) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [show3DPreview, setShow3DPreview] = useState(false);
  const [drag, setDrag] = useState<{ id: string; dx: number; dz: number; ox: number; oz: number } | null>(null);
  const [dragPanel, setDragPanel] = useState<{ id: string; dx: number; dz: number; ox: number; oz: number } | null>(null);
  const [dragFiller, setDragFiller] = useState<{ id: string; dx: number; dz: number; ox: number; oz: number } | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [catalogDragOver, setCatalogDragOver] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const isDark = useUiTheme() === "dark";

  const room = useMemo(() => migrateRoomConfig(project?.room), [project?.room]);

  const updateRoom = (mutator: (prev: RoomConfig) => RoomConfig) => {
    if (!setProject) return;
    setProject((prev) => ({
      ...prev,
      room: mutator(migrateRoomConfig(prev.room)),
    }));
  };

  const planPos = useMemo(() => {
    let auto = 0;
    return cabinets.map((c) => {
      const fp = cabFootprint(c);
      const x = c.plan ? c.plan.x : c.layout ? c.layout.x : auto;
      auto += fp.w + 40;
      return {
        cab: c,
        x,
        z: c.plan ? c.plan.z : 0,
        w: fp.w,
        d: fp.d,
        rotDeg: fp.rotDeg,
      };
    });
  }, [cabinets]);

  const panelPlan = useMemo(() => {
    const right = planPos.length ? Math.max(...planPos.map((p) => p.x + p.w)) : 0;
    let cursor = right + 40;
    return panels.map((pn) => {
      const x = pn.plan ? pn.plan.x : pn.layout ? pn.layout.x : cursor;
      if (!pn.plan && !pn.layout) cursor += Math.max(60, pn.w) + 40;
      const thk =
        pn.thk > 0
          ? pn.thk
          : pn.material === "plywood"
            ? settings.bodyThk
            : pn.material === "back"
              ? settings.backThk
              : settings.mdfThk;
      return { pn, x, z: pn.plan ? pn.plan.z : 0, w: pn.w, d: Math.max(thk, 10), h: pn.h };
    });
  }, [planPos, panels, settings]);

  const commit = (id: string, x: number, z: number, rotDeg?: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    setCabinets((cs) =>
      cs.map((c) => {
        if (c.id !== id) return c;
        const nextRot = rotDeg !== undefined ? ((rotDeg % 360) + 360) % 360 : (c.plan?.rotDeg ?? 0);
        return {
          ...c,
          plan: { x: Math.round(x), z: Math.round(z), ...(nextRot ? { rotDeg: nextRot } : {}) },
        };
      }),
    );
  };

  const rotateCabinet90 = (id: string) => {
    const pos = planPos.find((p) => p.cab.id === id);
    if (!pos) return;
    const nextRot = (pos.rotDeg + 90) % 360;
    commit(id, pos.x, pos.z, nextRot);
  };

  const commitPanel = (id: string, x: number, z: number) => {
    if (!setPanels || !Number.isFinite(x) || !Number.isFinite(z)) return;
    setPanels((ps) =>
      ps.map((p) =>
        p.id === id
          ? {
              ...p,
              plan: { x: Math.round(x), z: Math.round(z) },
              layout: { x: Math.round(x), y: p.layout?.y ?? 0 },
            }
          : p,
      ),
    );
  };

  const commitFiller = (id: string, x: number, z: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    updateRoom((prev) => ({
      ...prev,
      fillers: prev.fillers.map((f) =>
        f.id === id ? { ...f, x: Math.round(x), z: Math.round(z) } : f,
      ),
    }));
  };

  const snapX = (x: number, id: string, w: number): number => {
    let best = Math.round(x / GRID) * GRID;
    let bd = Math.abs(best - x);
    if (room.snapToWall) {
      for (const wall of room.walls) {
        if (Math.abs(wall.x1 - wall.x2) <= 5) {
          // Vertical wall on plan
          for (const wx of [wall.x1, wall.x1 - w]) {
            const dd = Math.abs(wx - x);
            if (dd < 20 && dd < bd) {
              bd = dd;
              best = wx;
            }
          }
        }
      }
      if (Math.abs(x) < 16 && Math.abs(x) < bd) {
        bd = Math.abs(x);
        best = 0;
      }
    }
    if (room.snapToNeighbor) {
      planPos.forEach((p) => {
        if (p.cab.id === id) return;
        [p.x, p.x + p.w, p.x - w].forEach((cx) => {
          const dd = Math.abs(cx - x);
          if (dd < bd && dd < 18) {
            bd = dd;
            best = cx;
          }
        });
      });
      room.fillers.forEach((f) => {
        if (f.id === id) return;
        [f.x, f.x + f.width, f.x - w].forEach((cx) => {
          const dd = Math.abs(cx - x);
          if (dd < bd && dd < 18) {
            bd = dd;
            best = cx;
          }
        });
      });
      panelPlan.forEach((p) => {
        if (p.pn.id === id) return;
        [p.x, p.x + p.w, p.x - w].forEach((cx) => {
          const dd = Math.abs(cx - x);
          if (dd < bd && dd < 14) {
            bd = dd;
            best = cx;
          }
        });
      });
    }
    return best;
  };

  const snapZ = (z: number, id: string, d: number): number => {
    let best = Math.round(z / GRID) * GRID;
    let bd = Math.abs(best - z);
    if (room.snapToWall) {
      for (const wall of room.walls) {
        if (Math.abs(wall.y1 - wall.y2) <= 5) {
          for (const wz of [wall.y1, wall.y1 - d]) {
            const dd = Math.abs(wz - z);
            if (dd < 20 && dd < bd) {
              bd = dd;
              best = wz;
            }
          }
        }
      }
      if (Math.abs(z) < 16 && Math.abs(z) < bd) {
        bd = Math.abs(z);
        best = 0;
      }
    }
    if (room.snapToNeighbor) {
      planPos.forEach((p) => {
        if (p.cab.id === id) return;
        [p.z, p.z + p.d, p.z - d].forEach((cz) => {
          const dd = Math.abs(cz - z);
          if (dd < bd && dd < 18) {
            bd = dd;
            best = cz;
          }
        });
      });
      room.fillers.forEach((f) => {
        if (f.id === id) return;
        [f.z, f.z + f.depth, f.z - d].forEach((cz) => {
          const dd = Math.abs(cz - z);
          if (dd < bd && dd < 18) {
            bd = dd;
            best = cz;
          }
        });
      });
      panelPlan.forEach((p) => {
        if (p.pn.id === id) return;
        [p.z, p.z + p.d, p.z - d].forEach((cz) => {
          const dd = Math.abs(cz - z);
          if (dd < bd && dd < 14) {
            bd = dd;
            best = cz;
          }
        });
      });
    }
    return best;
  };

  const onPointerDown = (
    id: string,
    e: React.PointerEvent,
    kind: "cab" | "panel" | "filler" = "cab",
  ) => {
    e.preventDefault();
    setSelId(id);
    if (kind === "panel") {
      const pos = panelPlan.find((p) => p.pn.id === id);
      if (!pos) return;
      const sx = e.clientX,
        sy = e.clientY,
        ox = pos.x,
        oz = pos.z;
      const live: { cur: { dx: number; dz: number } | null } = { cur: null };
      const move = (ev: PointerEvent) => {
        const dx = snapX(ox + (ev.clientX - sx) / SCALE / zoom, id, pos.w) - ox;
        const dz = snapZ(oz + (ev.clientY - sy) / SCALE / zoom, id, pos.d) - oz;
        live.cur = { dx, dz };
        setDragPanel({ id, dx, dz, ox, oz });
      };
      const up = () => {
        const d = live.cur;
        if (d) commitPanel(id, ox + d.dx, oz + d.dz);
        setDragPanel(null);
        wrapRef.current?.removeEventListener("pointermove", move);
        wrapRef.current?.removeEventListener("pointerup", up);
        wrapRef.current?.removeEventListener("pointercancel", up);
      };
      wrapRef.current?.setPointerCapture?.(e.pointerId);
      wrapRef.current?.addEventListener("pointermove", move);
      wrapRef.current?.addEventListener("pointerup", up);
      wrapRef.current?.addEventListener("pointercancel", up);
      return;
    }

    if (kind === "filler") {
      const f = room.fillers.find((item) => item.id === id);
      if (!f) return;
      const sx = e.clientX,
        sy = e.clientY,
        ox = f.x,
        oz = f.z;
      const live: { cur: { dx: number; dz: number } | null } = { cur: null };
      const move = (ev: PointerEvent) => {
        const dx = snapX(ox + (ev.clientX - sx) / SCALE / zoom, id, f.width) - ox;
        const dz = snapZ(oz + (ev.clientY - sy) / SCALE / zoom, id, f.depth) - oz;
        live.cur = { dx, dz };
        setDragFiller({ id, dx, dz, ox, oz });
      };
      const up = () => {
        const d = live.cur;
        if (d) commitFiller(id, ox + d.dx, oz + d.dz);
        setDragFiller(null);
        wrapRef.current?.removeEventListener("pointermove", move);
        wrapRef.current?.removeEventListener("pointerup", up);
        wrapRef.current?.removeEventListener("pointercancel", up);
      };
      wrapRef.current?.setPointerCapture?.(e.pointerId);
      wrapRef.current?.addEventListener("pointermove", move);
      wrapRef.current?.addEventListener("pointerup", up);
      wrapRef.current?.addEventListener("pointercancel", up);
      return;
    }

    const pos = planPos.find((p) => p.cab.id === id);
    if (!pos) return;
    const sx = e.clientX,
      sy = e.clientY,
      ox = pos.x,
      oz = pos.z;
    const live: { cur: { dx: number; dz: number } | null } = { cur: null };
    const move = (ev: PointerEvent) => {
      const dx = snapX(ox + (ev.clientX - sx) / SCALE / zoom, id, pos.w) - ox;
      const dz = snapZ(oz + (ev.clientY - sy) / SCALE / zoom, id, pos.d) - oz;
      live.cur = { dx, dz };
      setDrag({ id, dx, dz, ox, oz });
    };
    const up = () => {
      const d = live.cur;
      if (d) commit(id, ox + d.dx, oz + d.dz, pos.rotDeg);
      setDrag(null);
      wrapRef.current?.removeEventListener("pointermove", move);
      wrapRef.current?.removeEventListener("pointerup", up);
      wrapRef.current?.removeEventListener("pointercancel", up);
    };
    wrapRef.current?.setPointerCapture?.(e.pointerId);
    wrapRef.current?.addEventListener("pointermove", move);
    wrapRef.current?.addEventListener("pointerup", up);
    wrapRef.current?.addEventListener("pointercancel", up);
  };

  const active = useMemo(
    () =>
      planPos.map((p) => ({
        ...p,
        x: p.cab.id === drag?.id ? drag.ox + drag.dx : p.x,
        z: p.cab.id === drag?.id ? drag.oz + drag.dz : p.z,
      })),
    [planPos, drag],
  );

  const activePanels = useMemo(
    () =>
      panelPlan.map((p) => ({
        ...p,
        x: p.pn.id === dragPanel?.id ? dragPanel.ox + dragPanel.dx : p.x,
        z: p.pn.id === dragPanel?.id ? dragPanel.oz + dragPanel.dz : p.z,
      })),
    [panelPlan, dragPanel],
  );

  const activeFillers = useMemo(
    () =>
      room.fillers.map((f) => ({
        ...f,
        x: f.id === dragFiller?.id ? dragFiller.ox + dragFiller.dx : f.x,
        z: f.id === dragFiller?.id ? dragFiller.oz + dragFiller.dz : f.z,
      })),
    [room.fillers, dragFiller],
  );

  const liveCabinetsForPreview = useMemo(
    () =>
      active.map((p) => ({
        ...p.cab,
        plan: {
          x: p.x,
          z: p.z,
          ...(p.rotDeg ? { rotDeg: p.rotDeg } : {}),
        },
        layout: { x: p.x, y: p.cab.layout?.y ?? 0 },
      })),
    [active],
  );

  const countertopSlabs = useMemo(
    () => computeAutoCountertopRuns(liveCabinetsForPreview, room),
    [liveCabinetsForPreview, room],
  );

  const wallMaxX = Math.max(0, ...room.walls.flatMap((w) => [w.x1, w.x2]));
  const wallMaxZ = Math.max(0, ...room.walls.flatMap((w) => [w.y1, w.y2]));
  const wallMinX = Math.min(0, ...room.walls.flatMap((w) => [w.x1, w.x2]));
  const wallMinZ = Math.min(0, ...room.walls.flatMap((w) => [w.y1, w.y2]));

  const minX = Math.min(-180, wallMinX - 180, ...active.map((p) => p.x - 80), ...activeFillers.map((f) => f.x - 80));
  const maxX = Math.max(3200, wallMaxX + 260, ...active.map((p) => p.x + p.w + 200), ...activePanels.map((p) => p.x + p.w + 200), ...activeFillers.map((f) => f.x + f.width + 200));
  const minZ = Math.min(-220, wallMinZ - 180, ...active.map((p) => p.z - 80), ...activePanels.map((p) => p.z - 80), ...activeFillers.map((f) => f.z - 80));
  const maxZ = Math.max(2200, wallMaxZ + 260, ...active.map((p) => p.z + p.d + 220), ...activePanels.map((p) => p.z + p.d + 220), ...activeFillers.map((f) => f.z + f.depth + 220));

  const W = (maxX - minX) * SCALE * zoom;
  const H = (maxZ - minZ) * SCALE * zoom;
  const OFX = -minX * SCALE * zoom;
  const OFZ = -minZ * SCALE * zoom;

  const esc = (s: string) => s.replace(/[<>&"]/g, (m) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[m]!);

  const addFillerStrip = () => {
    const rightEdge = planPos.length ? Math.max(...planPos.map((p) => p.x + p.w)) : 0;
    const filler: FillerStrip = {
      id: `filler-${Date.now().toString(36)}`,
      label: `Filler ${room.fillers.length + 1}`,
      x: Math.round(rightEdge),
      y: 0,
      z: 0,
      width: 60,
      height: planPos[0]?.cab.height ?? 720,
      depth: planPos[0]?.cab.depth ?? 560,
      mat: "plywood",
      matId: settings.defaultPlyId,
    };
    updateRoom((prev) => ({
      ...prev,
      fillers: [...prev.fillers, filler],
    }));
    setSelId(filler.id);
  };

  const deleteFiller = (id: string) => {
    updateRoom((prev) => ({
      ...prev,
      fillers: prev.fillers.filter((f) => f.id !== id),
    }));
    if (selId === id) setSelId(null);
  };

  const exportSvg = () => {
    const wallsSvg = room.walls
      .map((w) => {
        const x1 = (w.x1 - minX) * SCALE;
        const y1 = (w.y1 - minZ) * SCALE;
        const x2 = (w.x2 - minX) * SCALE;
        const y2 = (w.y2 - minZ) * SCALE;
        return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#334155" stroke-width="${Math.max(4, w.thickness * SCALE)}" stroke-linecap="square"/>`;
      })
      .join("");
    const ctSvg = countertopSlabs
      .map((slab) => {
        const sx = (slab.x - minX) * SCALE;
        const sy = (slab.z - minZ) * SCALE;
        const sw = slab.width * SCALE;
        const sd = slab.depth * SCALE;
        const cuts = slab.cutouts
          .map((co) => `<rect x="${sx + co.x * SCALE}" y="${sy + co.z * SCALE}" width="${co.width * SCALE}" height="${co.depth * SCALE}" fill="none" stroke="#0284c7" stroke-dasharray="4 2" stroke-width="1"/>`)
          .join("");
        return `<rect x="${sx}" y="${sy}" width="${sw}" height="${sd}" fill="#e0f2fe" fill-opacity="0.35" stroke="#0284c7" stroke-width="1" stroke-dasharray="6 3"/>${cuts}`;
      })
      .join("");
    const body = active
      .map((p) => {
        const px = (p.x - minX) * SCALE;
        const py = (p.z - minZ) * SCALE;
        const w = p.w * SCALE;
        const d = p.d * SCALE;
        const rect = `M${px},${py} L${px + w},${py} L${px + w},${py + d} L${px},${py + d} Z`;
        const shape = isCorner(p.cab.type) ? rect + ` M${px},${py} L${px + w},${py + d}` : rect;
        return `<path d="${shape}" fill="none" stroke="#0f172a" stroke-width="1.2"/><text x="${px + 6}" y="${py + 16}" font-size="9">${esc(p.cab.name)}</text><text x="${px + 6}" y="${py + 28}" font-size="8">${Math.round(p.w)} x ${Math.round(p.d)} (${p.rotDeg}°)</text>`;
      })
      .join("");
    const fillersSvg = activeFillers
      .map((f) => {
        const fx = (f.x - minX) * SCALE;
        const fy = (f.z - minZ) * SCALE;
        return `<rect x="${fx}" y="${fy}" width="${Math.max(3, f.width * SCALE)}" height="${Math.max(4, f.depth * SCALE)}" fill="#ffedd5" stroke="#c2590b" stroke-width="1"/>`;
      })
      .join("");
    const bodyPanels = activePanels
      .map((p) => {
        const px = (p.x - minX) * SCALE;
        const py = (p.z - minZ) * SCALE;
        const w = p.w * SCALE;
        const d = Math.max(p.d * SCALE, 2.5);
        return `<rect x="${px}" y="${py}" width="${w}" height="${d}" fill="none" stroke="#0f766e" stroke-width="1.4" stroke-dasharray="5 3"/><text x="${px + 4}" y="${py - 4}" font-size="8" fill="#0f766e">${esc(p.pn.name)} ${Math.round(p.w)}x${Math.round(p.h)}</text>`;
      })
      .join("");
    const svgW = (maxX - minX) * SCALE;
    const svgH = (maxZ - minZ) * SCALE;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}"><rect width="${svgW}" height="${svgH}" fill="#fff"/>${wallsSvg}${ctSvg}${body}${fillersSvg}${bodyPanels}</svg>`;
    const a = document.createElement("a");
    a.href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    a.download = "room-plan-view.svg";
    a.click();
  };

  const frontTickCoords = (px: number, py: number, w: number, d: number, rotDeg: number) => {
    const r = Math.round(rotDeg / 90) % 4;
    if (r === 1) return { x1: px + w, y1: py + d / 2 - 12, x2: px + w, y2: py + d / 2 + 12 };
    if (r === 2) return { x1: px + w / 2 - 12, y1: py, x2: px + w / 2 + 12, y2: py };
    if (r === 3) return { x1: px, y1: py + d / 2 - 12, x2: px, y2: py + d / 2 + 12 };
    return { x1: px + w / 2 - 12, y1: py + d, x2: px + w / 2 + 12, y2: py + d };
  };

  return (
    <div
      className={`card relative p-5 anim-rise ${catalogDragOver ? "ring-2 ring-sky-400/70" : ""}`}
      onDragOver={(e) => {
        if (!onDropCatalogPreset || !e.dataTransfer.types.includes(CATALOG_DRAG_MIME)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "copy";
        if (!catalogDragOver) setCatalogDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setCatalogDragOver(false);
        }
      }}
      onDrop={(e) => {
        if (!onDropCatalogPreset) return;
        const raw = e.dataTransfer.getData(CATALOG_DRAG_MIME);
        if (!raw) return;
        e.preventDefault();
        e.stopPropagation();
        setCatalogDragOver(false);
        try {
          const payload = JSON.parse(raw) as CatalogDragPayload;
          if (payload?.presetId && findCatalogPreset(payload.presetId)) {
            onDropCatalogPreset(payload);
          }
        } catch {}
      }}
    >
      {catalogDragOver && (
        <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-xl border-2 border-dashed border-sky-500 dark:border-sky-400 bg-sky-500/10 dark:bg-sky-400/10">
          <span className="rounded-lg border border-sky-500/40 dark:border-sky-400/40 bg-white/95 dark:bg-[#0a111c]/95 px-3.5 py-2 text-[12.5px] font-semibold text-sky-800 dark:text-sky-200 shadow-lg">
            Drop preset to add to room floor plan
          </span>
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="card-h">
            <ArrowDownUp size={17} className="text-sky-600 dark:text-sky-400" /> Room Floor Plan — Multi-Wall, Countertops &amp; Fillers
          </h2>
          <p className="hint mt-1">
            Drag cabinets, wall fillers or panels · magnetic wall &amp; neighbor snap · click Rot 90° to corner-turn · continuous countertop cutouts sync to BOM &amp; Cut List.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["straight", "l-shape", "u-shape", "galley"] as RoomLayoutPreset[]).map((preset) => (
            <Btn
              key={preset}
              size="sm"
              variant={room.preset === preset ? "primary" : "default"}
              onClick={() => updateRoom((prev) => applyRoomPreset(preset, prev))}
              title={`Switch room layout walls to ${preset}`}
            >
              {preset === "straight"
                ? "Straight"
                : preset === "l-shape"
                  ? "L-Shape"
                  : preset === "u-shape"
                    ? "U-Shape"
                    : "Galley"}
            </Btn>
          ))}
          <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/[0.1]" />
          <Btn size="sm" onClick={() => setZoom((z) => Math.min(4, z + 0.25))}>+</Btn>
          <Btn size="sm" onClick={() => setZoom((z) => Math.max(0.4, z - 0.25))}>−</Btn>
          <Chip>{(zoom * 100).toFixed(0)}%</Chip>
          <Btn
            size="sm"
            onClick={() => {
              setCabinets((cs) => cs.map((c) => ({ ...c, plan: null as null })));
              if (setPanels) setPanels((ps) => ps.map((p) => ({ ...p, plan: null as null })));
            }}
            title="Reset all cabinet and panel floor plan coordinates"
          >
            <RotateCcw size={13} /> Reset
          </Btn>
          <Btn size="sm" variant="ok" onClick={exportSvg}>
            <Download size={13} /> SVG
          </Btn>
        </div>
      </div>

      {/* Room automation & architectural toggles bar */}
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-ink-900/50 px-3 py-2 text-[11.5px]">
        <button
          type="button"
          onClick={() => updateRoom((p) => ({ ...p, snapToWall: !p.snapToWall }))}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border font-medium transition ${
            room.snapToWall
              ? "bg-sky-600/15 border-sky-600/40 text-sky-800 dark:text-sky-200"
              : "bg-white dark:bg-ink-900 border-slate-200 dark:border-white/10 text-ink-400"
          }`}
        >
          <Magnet size={12} /> Snap Wall
        </button>
        <button
          type="button"
          onClick={() => updateRoom((p) => ({ ...p, snapToNeighbor: !p.snapToNeighbor }))}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border font-medium transition ${
            room.snapToNeighbor
              ? "bg-sky-600/15 border-sky-600/40 text-sky-800 dark:text-sky-200"
              : "bg-white dark:bg-ink-900 border-slate-200 dark:border-white/10 text-ink-400"
          }`}
        >
          <Magnet size={12} /> Snap Neighbor
        </button>
        <button
          type="button"
          onClick={() =>
            updateRoom((p) => ({
              ...p,
              countertop: { ...p.countertop, enabled: !p.countertop.enabled },
            }))
          }
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border font-medium transition ${
            room.countertop.enabled
              ? "bg-teal-600/15 border-teal-600/40 text-teal-800 dark:text-teal-200"
              : "bg-white dark:bg-ink-900 border-slate-200 dark:border-white/10 text-ink-400"
          }`}
        >
          Countertops ({countertopSlabs.length})
        </button>
        <button
          type="button"
          onClick={() => updateRoom((p) => ({ ...p, continuousPlinth: !p.continuousPlinth }))}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border font-medium transition ${
            room.continuousPlinth
              ? "bg-teal-600/15 border-teal-600/40 text-teal-800 dark:text-teal-200"
              : "bg-white dark:bg-ink-900 border-slate-200 dark:border-white/10 text-ink-400"
          }`}
        >
          Continuous Plinth
        </button>
        <button
          type="button"
          onClick={() => updateRoom((p) => ({ ...p, showWallsIn3D: !p.showWallsIn3D }))}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border font-medium transition ${
            room.showWallsIn3D
              ? "bg-slate-200 dark:bg-white/10 border-slate-300 dark:border-white/20 text-slate-800 dark:text-ink-100"
              : "bg-white dark:bg-ink-900 border-slate-200 dark:border-white/10 text-ink-400"
          }`}
        >
          3D Walls
        </button>
        <div className="flex-1" />
        <Btn size="sm" onClick={addFillerStrip}>
          <Plus size={13} /> Add Filler Strip
        </Btn>
        <Btn
          size="sm"
          variant={show3DPreview ? "primary" : "default"}
          onClick={() => setShow3DPreview((v) => !v)}
        >
          <Box size={13} /> {show3DPreview ? "Hide 3D Room" : "Live 3D Room"}
        </Btn>
      </div>

      {/* Main floor plan + optional Live 3D Room preview */}
      <div className={`mt-3 grid gap-3 ${show3DPreview ? "lg:grid-cols-[minmax(0,1fr)_400px]" : "grid-cols-1"}`}>
        <div
          ref={wrapRef}
          className="blueprint-grid overflow-auto rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#09121e]"
          style={{ height: "500px" }}
        >
          <svg width={W} height={H} style={{ display: "block" }} onPointerDown={() => setSelId(null)}>
            {/* Architectural room walls */}
            {room.walls.map((w) => {
              const x1 = OFX + w.x1 * SCALE * zoom;
              const y1 = OFZ + w.y1 * SCALE * zoom;
              const x2 = OFX + w.x2 * SCALE * zoom;
              const y2 = OFZ + w.y2 * SCALE * zoom;
              const thkPx = Math.max(4, w.thickness * SCALE * zoom);
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2;
              return (
                <g key={w.id}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isDark ? "#475569" : "#334155"}
                    strokeWidth={thkPx}
                    strokeLinecap="square"
                  />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isDark ? "#94a3b8" : "#cbd5e1"}
                    strokeWidth={1}
                    strokeDasharray="6 4"
                  />
                  <text
                    x={mx}
                    y={my - 8}
                    textAnchor="middle"
                    fill={isDark ? "#94a3b8" : "#475569"}
                    fontSize={10}
                    fontWeight={600}
                  >
                    {w.label} ({Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1))}mm)
                  </text>
                </g>
              );
            })}

            {/* Continuous auto countertops + sink/hob cutouts */}
            {room.countertop.enabled &&
              countertopSlabs.map((slab) => {
                const sx = OFX + slab.x * SCALE * zoom;
                const sy = OFZ + slab.z * SCALE * zoom;
                const sw = slab.width * SCALE * zoom;
                const sd = slab.depth * SCALE * zoom;
                return (
                  <g key={slab.id}>
                    <rect
                      x={sx}
                      y={sy}
                      width={Math.max(4, sw)}
                      height={Math.max(4, sd)}
                      rx={2}
                      fill={isDark ? "rgba(14, 165, 233, 0.08)" : "rgba(2, 132, 199, 0.09)"}
                      stroke={isDark ? "#38bdf8" : "#0284c7"}
                      strokeWidth={1.2}
                      strokeDasharray="6 3"
                    />
                    {slab.cutouts.map((co) => (
                      <g key={co.id}>
                        <rect
                          x={sx + co.x * SCALE * zoom}
                          y={sy + co.z * SCALE * zoom}
                          width={co.width * SCALE * zoom}
                          height={co.depth * SCALE * zoom}
                          rx={2}
                          fill={isDark ? "rgba(251, 146, 60, 0.14)" : "rgba(194, 89, 11, 0.12)"}
                          stroke={isDark ? "#fb923c" : "#c2590b"}
                          strokeWidth={1.2}
                          strokeDasharray="4 2"
                        />
                        <text
                          x={sx + (co.x + co.width / 2) * SCALE * zoom}
                          y={sy + (co.z + co.depth / 2) * SCALE * zoom + 3}
                          textAnchor="middle"
                          fill={isDark ? "#fdba74" : "#9a3412"}
                          fontSize={9}
                        >
                          {co.label}
                        </text>
                      </g>
                    ))}
                  </g>
                );
              })}

            {/* Cabinets */}
            {active.map((p) => {
              const px = OFX + p.x * SCALE * zoom;
              const py = OFZ + p.z * SCALE * zoom;
              const w = Math.max(4, p.w * SCALE * zoom);
              const d = Math.max(4, p.d * SCALE * zoom);
              const selected = p.cab.id === selId || p.cab.id === drag?.id;
              const isWall = p.cab.type === "wall" || p.cab.type === "cornerWall";
              const fill = isDark ? (isWall ? "#16324a" : "#1a3048") : isWall ? "#e0f2fe" : "#e2e8f0";
              const tick = frontTickCoords(px, py, w, d, p.rotDeg);
              return (
                <g
                  key={p.cab.id}
                  data-pid={p.cab.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onPointerDown(p.cab.id, e, "cab");
                  }}
                  style={{ cursor: "grab" }}
                >
                  <rect
                    x={px}
                    y={py}
                    width={w}
                    height={d}
                    rx={2}
                    fill={fill}
                    stroke={selected ? (isDark ? "#38bdf8" : "#0284c7") : isDark ? "#3f6c99" : "#475569"}
                    strokeWidth={selected ? 2.2 : 1.1}
                  />
                  {isCorner(p.cab.type) && (
                    <line
                      x1={px}
                      y1={py}
                      x2={px + w}
                      y2={py + d}
                      stroke={isDark ? "#fb923c" : "#c2590b"}
                      strokeWidth={1.3}
                      strokeDasharray="4 2"
                    />
                  )}
                  <text
                    x={px + 5}
                    y={py + 14}
                    fill={selected ? (isDark ? "#7dd3fc" : "#0369a1") : isDark ? "#dbeafe" : "#0f172a"}
                    fontSize={10.5}
                    fontWeight={600}
                  >
                    {p.cab.name}
                  </text>
                  <text x={px + 5} y={py + 26} fill={isDark ? "#94a3b8" : "#475569"} fontSize={9}>
                    {Math.round(p.w)}×{Math.round(p.d)} {p.rotDeg ? `· ${p.rotDeg}°` : ""}
                  </text>
                  <line
                    x1={tick.x1}
                    y1={tick.y1}
                    x2={tick.x2}
                    y2={tick.y2}
                    stroke={isDark ? "#38bdf8" : "#0284c7"}
                    strokeWidth={2.2}
                  />
                </g>
              );
            })}

            {/* Room Filler / Scribe Strips */}
            {activeFillers.map((f) => {
              const fx = OFX + f.x * SCALE * zoom;
              const fy = OFZ + f.z * SCALE * zoom;
              const fw = Math.max(6, f.width * SCALE * zoom);
              const fd = Math.max(8, f.depth * SCALE * zoom);
              const selected = f.id === selId || f.id === dragFiller?.id;
              return (
                <g
                  key={f.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onPointerDown(f.id, e, "filler");
                  }}
                  style={{ cursor: "grab" }}
                >
                  <rect
                    x={fx}
                    y={fy}
                    width={fw}
                    height={fd}
                    rx={1.5}
                    fill={isDark ? "rgba(251, 146, 60, 0.25)" : "rgba(194, 89, 11, 0.18)"}
                    stroke={selected ? (isDark ? "#38bdf8" : "#0284c7") : isDark ? "#fb923c" : "#c2590b"}
                    strokeWidth={selected ? 2 : 1.3}
                  />
                  <text
                    x={fx + fw / 2}
                    y={fy + fd / 2 + 3}
                    textAnchor="middle"
                    fill={isDark ? "#fdba74" : "#9a3412"}
                    fontSize={8.5}
                    fontWeight={600}
                  >
                    F{Math.round(f.width)}
                  </text>
                </g>
              );
            })}

            {/* Raw standing project panels */}
            {activePanels.map((p) => {
              const px = OFX + p.x * SCALE * zoom;
              const py = OFZ + p.z * SCALE * zoom;
              const w = Math.max(4, p.w * SCALE * zoom);
              const d = Math.max(3, p.d * SCALE * zoom);
              const selected = p.pn.id === selId || p.pn.id === dragPanel?.id;
              return (
                <g
                  key={p.pn.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onPointerDown(p.pn.id, e, "panel");
                  }}
                  style={{ cursor: "grab" }}
                >
                  <rect
                    x={px}
                    y={py}
                    width={w}
                    height={d}
                    rx={1.5}
                    fill={isDark ? "#0d3538" : "#ccfbf1"}
                    stroke={selected ? (isDark ? "#38bdf8" : "#0284c7") : isDark ? "#2dd4bf" : "#0f766e"}
                    strokeWidth={selected ? 2 : 1.3}
                    strokeDasharray="5 3"
                  />
                  <text x={px + 4} y={py - 5} fill={isDark ? "#2dd4bf" : "#0f766e"} fontSize={10}>
                    {p.pn.name}
                  </text>
                  <text x={px + 4} y={py + 14} fill={isDark ? "#99f6e4" : "#115e59"} fontSize={9}>
                    {Math.round(p.w)}×{Math.round(p.h)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {show3DPreview && (
          <div className="rounded-lg border border-slate-200 dark:border-white/[0.08] overflow-hidden h-[500px] bg-slate-100 dark:bg-[#08101c]">
            <ThreeCanvas
              cabinets={liveCabinetsForPreview}
              settings={settings}
              followLayout={true}
              panels={panels}
              room={room}
              quality="light"
              showDims={false}
              selectedCabinetId={selId}
            />
          </div>
        )}
      </div>

      {/* Per-cabinet X / Z / Rot 90° editor */}
      <div className="mt-3 flex flex-wrap gap-2">
        {planPos.map((p) => (
          <span
            key={p.cab.id}
            className={`font-mono text-[10.5px] px-2 py-1 rounded border inline-flex items-center gap-2 ${
              selId === p.cab.id
                ? "bg-sky-500/10 border-sky-500/40"
                : "bg-slate-50 dark:bg-ink-900/60 border-slate-200 dark:border-white/[0.06]"
            }`}
          >
            <button
              type="button"
              onClick={() => setSelId(p.cab.id)}
              className="text-sky-700 dark:text-sky-300 font-semibold hover:underline"
            >
              {p.cab.name}
            </button>
            <PlanNumInput label="X" value={p.x} onCommit={(n) => commit(p.cab.id, n, p.z, p.rotDeg)} />
            <PlanNumInput label="Z" value={p.z} onCommit={(n) => commit(p.cab.id, p.x, n, p.rotDeg)} />
            <button
              type="button"
              onClick={() => rotateCabinet90(p.cab.id)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-ink-800 border border-slate-200 dark:border-white/10 text-ink-600 dark:text-ink-200 hover:border-sky-500/50"
              title="Rotate cabinet 90° on floor plan"
            >
              <RotateCw size={11} /> {p.rotDeg}°
            </button>
          </span>
        ))}
        {panelPlan.map((p) => (
          <span
            key={p.pn.id}
            className="font-mono text-[10.5px] px-2 py-1 rounded bg-slate-50 dark:bg-ink-900/60 border border-teal-500/30 dark:border-teal-400/25 inline-flex items-center gap-2"
          >
            <span className="text-teal-700 dark:text-teal-300">{p.pn.name}</span>
            <PlanNumInput label="X" value={p.x} onCommit={(n) => commitPanel(p.pn.id, n, p.z)} />
            <PlanNumInput label="Z" value={p.z} onCommit={(n) => commitPanel(p.pn.id, p.x, n)} />
          </span>
        ))}
      </div>

      {/* Room Fillers & Countertop configuration strip */}
      {(room.fillers.length > 0 || room.countertop.enabled) && (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {room.countertop.enabled && (
            <div className="rounded-lg border border-slate-200 dark:border-white/[0.07] bg-slate-50/70 dark:bg-ink-900/50 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300 mb-2">
                Continuous Countertop &amp; Backsplash ({countertopSlabs.length} slab{countertopSlabs.length === 1 ? "" : "s"})
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-ink-400">Material</span>
                  <input
                    className="inp !w-[160px] !py-0.5 !px-2 text-[11px]"
                    value={room.countertop.materialName}
                    onChange={(e) =>
                      updateRoom((prev) => ({
                        ...prev,
                        countertop: { ...prev.countertop, materialName: e.target.value },
                      }))
                    }
                  />
                </label>
                <PlanNumInput
                  label="Thk"
                  step={2}
                  widthClass="!w-[52px]"
                  value={room.countertop.thickness}
                  onCommit={(n) =>
                    updateRoom((prev) => ({
                      ...prev,
                      countertop: { ...prev.countertop, thickness: Math.max(12, n) },
                    }))
                  }
                />
                <PlanNumInput
                  label="Overhang"
                  step={5}
                  widthClass="!w-[52px]"
                  value={room.countertop.frontOverhang}
                  onCommit={(n) =>
                    updateRoom((prev) => ({
                      ...prev,
                      countertop: { ...prev.countertop, frontOverhang: Math.max(0, n) },
                    }))
                  }
                />
                <PlanNumInput
                  label="Upstand"
                  step={10}
                  widthClass="!w-[54px]"
                  value={room.countertop.backsplashH}
                  onCommit={(n) =>
                    updateRoom((prev) => ({
                      ...prev,
                      countertop: { ...prev.countertop, backsplashH: Math.max(0, n) },
                    }))
                  }
                />
              </div>
            </div>
          )}

          {room.fillers.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-white/[0.07] bg-slate-50/70 dark:bg-ink-900/50 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-orange-700 dark:text-orange-300 mb-2">
                Wall Filler / Scribe Strips ({room.fillers.length})
              </div>
              <div className="flex flex-col gap-1.5">
                {room.fillers.map((f) => (
                  <div
                    key={f.id}
                    className="flex flex-wrap items-center gap-2 text-[11px] font-mono bg-white dark:bg-ink-900/80 border border-slate-200 dark:border-white/[0.06] rounded px-2 py-1"
                  >
                    <input
                      className="inp !w-[92px] !py-0.5 !px-1.5 text-[10.5px]"
                      value={f.label}
                      onChange={(e) =>
                        updateRoom((prev) => ({
                          ...prev,
                          fillers: prev.fillers.map((item) =>
                            item.id === f.id ? { ...item, label: e.target.value } : item,
                          ),
                        }))
                      }
                    />
                    <PlanNumInput
                      label="W"
                      step={5}
                      widthClass="!w-[50px]"
                      value={f.width}
                      onCommit={(n) =>
                        updateRoom((prev) => ({
                          ...prev,
                          fillers: prev.fillers.map((item) =>
                            item.id === f.id ? { ...item, width: Math.max(18, n) } : item,
                          ),
                        }))
                      }
                    />
                    <PlanNumInput
                      label="H"
                      step={10}
                      widthClass="!w-[56px]"
                      value={f.height}
                      onCommit={(n) =>
                        updateRoom((prev) => ({
                          ...prev,
                          fillers: prev.fillers.map((item) =>
                            item.id === f.id ? { ...item, height: Math.max(100, n) } : item,
                          ),
                        }))
                      }
                    />
                    <PlanNumInput label="X" value={f.x} onCommit={(n) => commitFiller(f.id, n, f.z)} />
                    <PlanNumInput label="Z" value={f.z} onCommit={(n) => commitFiller(f.id, f.x, n)} />
                    <button
                      type="button"
                      onClick={() => deleteFiller(f.id)}
                      className="ml-auto p-1 text-rose-500 hover:text-rose-400"
                      title="Delete filler strip"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-ink-400">
        <Chip tone="cobalt">blue tick = cabinet front · dotted slab = continuous countertop</Chip>
        <Chip>orange box = filler strip / cutout</Chip>
        <Chip tone="cyan">teal dashed = standing panel</Chip>
      </div>
    </div>
  );
}