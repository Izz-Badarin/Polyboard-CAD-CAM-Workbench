import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp, Download, FileOutput, RotateCcw } from "lucide-react";
import type { Cabinet, PanelItem, Settings } from "../types";
import { isCorner } from "../lib/model";
import { Btn, Chip } from "../components/ui";
import { CATALOG_DRAG_MIME, findCatalogPreset, type CatalogDragPayload } from "../lib/catalog";
import { useUiTheme } from "../lib/theme";

/* Plan View — top-down footprints, dimension-accurate, draggable. */
const SCALE = 0.12;
const GRID = 5;

/** small controlled mm input for the per-cabinet X / Z (depth) fields */
function PlanPosInput({ value, label, onCommit }: { value: number; label: string; onCommit: (n: number) => void }) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => setTxt(String(value)), [value]);
  return (
    <span className="inline-flex items-center gap-1">
      <span className="text-ink-400">{label}</span>
      <input
        className="inp !w-[64px] !py-0.5 !px-1.5 font-mono text-[10.5px]"
        type="number"
        step={GRID}
        inputMode="decimal"
        aria-label={`${label} position in millimeters`}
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

export function PlanTab({
  cabinets,
  settings,
  setCabinets,
  panels = [],
  setPanels,
  onDropCatalogPreset,
}: {
  cabinets: Cabinet[];
  settings: Settings;
  setCabinets: (fn: (cs: Cabinet[]) => Cabinet[]) => void;
  panels?: PanelItem[];
  setPanels?: (fn: (p: PanelItem[]) => PanelItem[]) => void;
  onDropCatalogPreset?: (payload: CatalogDragPayload) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState<{ id: string; dx: number; dz: number; ox: number; oz: number } | null>(null);
  const [dragPanel, setDragPanel] = useState<{ id: string; dx: number; dz: number; ox: number; oz: number } | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [catalogDragOver, setCatalogDragOver] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const isDark = useUiTheme() === "dark";
  void settings;

  const planPos = useMemo(() => {
    let auto = 0;
    return cabinets.map((c) => {
      const x = c.plan ? c.plan.x : c.layout ? c.layout.x : auto;
      auto += c.width + 40;
      return { cab: c, x, z: c.plan ? c.plan.z : 0, w: c.width, d: c.depth };
    });
  }, [cabinets]);

  // raw project panels — standing w × thk footprints; X from plan.x or layout.x
  // (or auto-flow), Z from plan.z (0 = front wall)
  const panelPlan = useMemo(() => {
    const right = planPos.length ? Math.max(...planPos.map((p) => p.x + p.w)) : 0;
    let cursor = right + 40;
    return panels.map((pn) => {
      const x = pn.plan ? pn.plan.x : pn.layout ? pn.layout.x : cursor;
      if (!pn.plan && !pn.layout) cursor += Math.max(60, pn.w) + 40;
      const thk = pn.thk > 0 ? pn.thk : pn.material === "plywood" ? settings.bodyThk : pn.material === "back" ? settings.backThk : settings.mdfThk;
      return { pn, x, z: pn.plan ? pn.plan.z : 0, w: pn.w, d: Math.max(thk, 10), h: pn.h };
    });
  }, [planPos, panels, settings]);

  const commit = (id: string, x: number, z: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return; // a NaN commit blanks 3D
    setCabinets((cs) => cs.map((c) => (c.id === id ? { ...c, plan: { x: Math.round(x), z: Math.round(z) } } : c)));
  };
  const commitPanel = (id: string, x: number, z: number) => {
    if (!setPanels) return;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    setPanels((ps) =>
      ps.map((p) =>
        p.id === id
          ? { ...p, plan: { x: Math.round(x), z: Math.round(z) }, layout: { x: Math.round(x), y: p.layout?.y ?? 0 } }
          : p,
      ),
    );
  };

  const snapX = (x: number, id: string, w: number): number => {
    let best = Math.round(x / GRID) * GRID;
    let bd = Math.abs(best - x);
    planPos.forEach((p) => {
      if (p.cab.id === id) return;
      [p.x, p.x + p.w, p.x - w].forEach((cx) => {
        const dd = Math.abs(cx - x);
        if (dd < bd && dd < 12) { bd = dd; best = cx; }
      });
    });
    panelPlan.forEach((p) => {
      if (p.pn.id === id) return;
      [p.x, p.x + p.w, p.x - w].forEach((cx) => {
        const dd = Math.abs(cx - x);
        if (dd < bd && dd < 12) { bd = dd; best = cx; }
      });
    });
    return best;
  };
  const snapZ = (z: number, id: string, d: number): number => {
    let best = Math.round(z / GRID) * GRID;
    let bd = Math.abs(best - z);
    planPos.forEach((p) => {
      if (p.cab.id === id) return;
      [p.z, p.z + p.d, p.z - d].forEach((cz) => {
        const dd = Math.abs(cz - z);
        if (dd < bd && dd < 12) { bd = dd; best = cz; }
      });
    });
    panelPlan.forEach((p) => {
      if (p.pn.id === id) return;
      [p.z, p.z + p.d, p.z - d].forEach((cz) => {
        const dd = Math.abs(cz - z);
        if (dd < bd && dd < 12) { bd = dd; best = cz; }
      });
    });
    return best;
  };

  const onPointerDown = (id: string, e: React.PointerEvent, kind: 'cab'|'panel' = 'cab') => {
    e.preventDefault();
    setSelId(id);
    if (kind === 'panel') {
      const pos = panelPlan.find((p) => p.pn.id === id);
      if (!pos) return;
      const sx = e.clientX, sy = e.clientY, ox = pos.x, oz = pos.z;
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
    const pos = planPos.find((p) => p.cab.id === id);
    if (!pos) return;
    const sx = e.clientX, sy = e.clientY, ox = pos.x, oz = pos.z;
    const live: { cur: { dx: number; dz: number } | null } = { cur: null };
    const move = (ev: PointerEvent) => {
      const dx = snapX(ox + (ev.clientX - sx) / SCALE / zoom, id, pos.w) - ox;
      const dz = snapZ(oz + (ev.clientY - sy) / SCALE / zoom, id, pos.d) - oz;
      live.cur = { dx, dz };
      setDrag({ id, dx, dz, ox, oz });
    };
    const up = () => {
      const d = live.cur;
      if (d) commit(id, ox + d.dx, oz + d.dz);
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
const active = planPos.map((p) => ({
    ...p,
    x: p.cab.id === drag?.id ? drag.ox + drag.dx : p.x,
    z: p.cab.id === drag?.id ? drag.oz + drag.dz : p.z,
  }));
  const activePanels = panelPlan.map((p)=>({
    ...p,
    x: p.pn.id === dragPanel?.id ? dragPanel.ox + dragPanel.dx : p.x,
    z: p.pn.id === dragPanel?.id ? dragPanel.oz + dragPanel.dz : p.z,
  }));

  const maxX = Math.max(5, ...active.map((p) => p.x + p.w), ...activePanels.map((p) => p.x + p.w)) + 200;
  const minZ = Math.min(0, ...active.map((p) => p.z - 60), ...activePanels.map((p) => p.z - 60));
  const maxZ = Math.max(60, ...active.map((p) => p.z + p.d), ...activePanels.map((p) => p.z + p.d)) + 200;
  const W = maxX * SCALE * zoom;
  const H = (maxZ - minZ) * SCALE * zoom;
  const OFZ = -minZ * SCALE * zoom;
  const esc = (s: string) => s.replace(/[<>&"]/g, (m) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[m]!);

  const exportSvg = () => {
    const body = active.map((p) => {
      const px = p.x * SCALE, py = (p.z - minZ) * SCALE;
      const w = p.w * SCALE, d = p.d * SCALE;
      const rect = `M${px},${py} L${px + w},${py} L${px + w},${py + d} L${px},${py + d} Z`;
      const shape = isCorner(p.cab.type) ? rect + ` M${px},${py} L${px + w},${py + d}` : rect;
      return `<path d="${shape}" fill="none" stroke="#22314a" stroke-width="1.2"/><text x="${px + 6}" y="${py + 16}" font-size="9">${esc(p.cab.name)}</text><text x="${px + 6}" y="${py + 28}" font-size="8">${Math.round(p.w)} x ${Math.round(p.d)}</text>`;
    }).join("");
    const bodyPanels = activePanels.map((p) => {
      const px = p.x * SCALE, py = (p.z - minZ) * SCALE;
      const w = p.w * SCALE, d = Math.max(p.d * SCALE, 2.5);
      return `<rect x="${px}" y="${py}" width="${w}" height="${d}" fill="none" stroke="#0e7490" stroke-width="1.4" stroke-dasharray="5 3"/><text x="${px + 4}" y="${py - 4}" font-size="8" fill="#0e7490">${esc(p.pn.name)} ${Math.round(p.w)}x${Math.round(p.h)}</text>`;
    }).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/><g transform="translate(0,${OFZ}) scale(${SCALE * zoom})">${body}${bodyPanels}</g></svg>`;
    const a = document.createElement("a");
    a.href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    a.download = "plan-view.svg";
    a.click();
  };
return (
    <div
      className={`card relative p-5 anim-rise ${catalogDragOver ? "ring-2 ring-amber-400/70" : ""}`}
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
        <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-xl border-2 border-dashed border-amber-500 dark:border-amber-400 bg-amber-500/10 dark:bg-amber-400/10">
          <span className="rounded-lg border border-amber-500/40 dark:border-amber-400/40 bg-white/95 dark:bg-[#0a111c]/95 px-3.5 py-2 text-[12.5px] font-semibold text-amber-800 dark:text-amber-200 shadow-lg">
            Drop preset to add to floor plan
          </span>
        </div>
      )}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="card-h"><ArrowDownUp size={17} className="text-amber-600 dark:text-amber-400" /> Plan View — Top-Down Footprints</h2>
          <p className="hint mt-1">Drag any cabinet or panel · X along the wall, Z into the room · 5 mm grid + edge snap · saved to the project.</p>
        </div>
        <div className="flex gap-2">
          <Btn size="sm" onClick={() => setZoom((z) => Math.min(4, z + 0.25))}>+</Btn>
          <Btn size="sm" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>−</Btn>
          <Chip>{(zoom * 100).toFixed(0)}%</Chip>
          <Btn
            size="sm"
            onClick={() => {
              setCabinets((cs) => cs.map((c) => ({ ...c, plan: null as null })));
              if (setPanels) setPanels((ps) => ps.map((p) => ({ ...p, plan: null as null })));
            }}
            title="Clear all manual plan positions (cabinets and panels)"
          >
            <RotateCcw size={14} /> Reset
          </Btn>
          <Btn size="sm" variant="ok" onClick={exportSvg}>
            <Download size={14} /> Export SVG
          </Btn>
        </div>
      </div>

      <div ref={wrapRef} className="mt-4 overflow-auto rounded-lg border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-[#0b1220]" style={{ height: "520px" }}>
        <svg width={W} height={H} style={{ display: "block" }} onPointerDown={() => setSelId(null)}>
          {active.map((p) => {
            const px = p.x * SCALE * zoom;
            const py = OFZ + (p.z - minZ) * SCALE * zoom;
            const w = p.w * SCALE * zoom;
            const d = p.d * SCALE * zoom;
            const selected = p.cab.id === selId || p.cab.id === drag?.id;
            const isWall = p.cab.type === "wall" || p.cab.type === "cornerWall";
            const fill = isDark ? (isWall ? "#16324a" : "#1d3b57") : isWall ? "#dbeafe" : "#e2e8f0";
            return (
              <g key={p.cab.id} data-pid={p.cab.id} onPointerDown={(e) => { e.stopPropagation(); onPointerDown(p.cab.id, e); }} style={{ cursor: "grab" }}>
                <rect x={px} y={py} width={Math.max(2, w)} height={Math.max(2, d)} rx={2} fill={fill} stroke={selected ? "#d97706" : isDark ? "#3f6c99" : "#475569"} strokeWidth={selected ? 2 : 1.1} />
                {isCorner(p.cab.type) && <line x1={px} y1={py} x2={px + w} y2={py + d} stroke={isDark ? "#f59e0b" : "#b45309"} strokeWidth={1.4} strokeDasharray="4 2" />}
                <text x={px + 5} y={py + 14} fill={selected ? (isDark ? "#fde68a" : "#b45309") : (isDark ? "#c9d7ea" : "#0f172a")} fontSize={11}>{p.cab.name}</text>
                <text x={px + 5} y={py + 26} fill={isDark ? "#8fa8c8" : "#475569"} fontSize={9.5}>
                  {Math.round(p.w)}×{Math.round(p.d)} · h {p.cab.height}
                </text>
                <line x1={px + w / 2 - 12} y1={py} x2={px + w / 2 + 12} y2={py} stroke={isDark ? "#7dd3fc" : "#0284c7"} strokeWidth={1.4} />
              </g>
            );
          })}
          {/* raw project panels — standing w×thk footprints — draggable */}
          {activePanels.map((p) => {
            const px = p.x * SCALE * zoom;
            const py = OFZ + (p.z - minZ) * SCALE * zoom;
            const w = Math.max(2, p.w * SCALE * zoom);
            const d = Math.max(2.5, p.d * SCALE * zoom);
            const selected = p.pn.id === selId || p.pn.id === dragPanel?.id;
            return (
              <g key={p.pn.id} onPointerDown={(e)=>{e.stopPropagation(); onPointerDown(p.pn.id,e,'panel');}} style={{cursor:'grab'}}>
                <rect x={px} y={py} width={w} height={d} rx={1.5} fill={isDark ? "#0b2f3f" : "#cffafe"} stroke={selected ? "#d97706" : isDark ? "#22d3ee" : "#0891b2"} strokeWidth={selected ? 2 : 1.3} strokeDasharray="5 3" />
                <text x={px + 4} y={py - 5} fill={isDark ? "#22d3ee" : "#0e7490"} fontSize={10}>
                  {p.pn.name}
                </text>
                <text x={px + 4} y={py + 14} fill={isDark ? "#7dd3fc" : "#155e75"} fontSize={9}>
                  {Math.round(p.w)}×{Math.round(p.h)} (standing)
                </text>
              </g>
            );
          })}
          <g stroke={isDark ? "#22314a" : "#cbd5e1"} strokeWidth={0.8} fill="none">
            {Array.from({ length: Math.floor(maxX / 250) }).map((_, i) => (
              <line key={i} x1={(i + 1) * 250 * SCALE * zoom} y1={0} x2={(i + 1) * 250 * SCALE * zoom} y2={10} />
            ))}
          </g>
        </svg>
      </div>
      {/* per-cabinet numeric X / Z (depth) inputs — same values as the drag */}
      <div className="mt-3 flex flex-wrap gap-2">
        {planPos.map((p) => (
          <span key={p.cab.id} className="font-mono text-[10.5px] px-2 py-1 rounded bg-slate-50 dark:bg-ink-900/60 border border-slate-200 dark:border-white/[0.06] inline-flex items-center gap-2">
            <span className="text-amber-700 dark:text-amber-300">{p.cab.name}</span>
            <PlanPosInput label="X" value={p.x} onCommit={(n) => commit(p.cab.id, n, p.z)} />
            <PlanPosInput label="Z" value={p.z} onCommit={(n) => commit(p.cab.id, p.x, n)} />
          </span>
        ))}
        {/* raw panels get their own X / Z (depth) row — a panel's plan Z is
            what the 2D front view uses to decide overlap (different Z = no overlap) */}
        {panelPlan.map((p) => (
          <span key={p.pn.id} className="font-mono text-[10.5px] px-2 py-1 rounded bg-slate-50 dark:bg-ink-900/60 border border-cyan-500/30 dark:border-cyan-400/25 inline-flex items-center gap-2">
            <span className="text-cyan-700 dark:text-cyan-300">{p.pn.name}</span>
            <PlanPosInput label="X" value={p.x} onCommit={(n) => commitPanel(p.pn.id, n, p.z)} />
            <PlanPosInput label="Z" value={p.z} onCommit={(n) => commitPanel(p.pn.id, p.x, n)} />
          </span>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-ink-400">
        <Chip>wall / corner-wall = blue</Chip>
        <Chip tone="amber">base / tall / custom = slate</Chip>
        <Chip tone="cyan">amber outline = selected · blue tick = front</Chip>
      </div>
      <div className="mt-1 text-[11px] text-ink-500">
        <FileOutput size={12} className="text-ink-400" /> Plan positions are display-only — they never change the cut list, nesting or DXF.
      </div>
    </div>
  );
}