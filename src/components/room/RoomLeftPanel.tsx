import { useMemo, useState } from "react";
import {
  Boxes,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  LayoutGrid,
  Palette,
  PenTool,
  Plus,
  Search,
  Sparkles,
  Square,
  SquareSplitHorizontal,
  Trash2,
} from "lucide-react";
import type {
  Cabinet,
  RoomConfig,
  RoomOpeningKind,
  Settings,
} from "../../types";
import {
  CATALOG_DRAG_MIME,
  CATALOG_PRESETS,
  type CatalogDragPayload,
  type CatalogPreset,
} from "../../lib/catalog";
import { plyMaterialsOf } from "../../lib/defaults";
import { applyRoomPreset } from "../../lib/polyboard";
import {
  createLShapeRoom,
  createPolygonRoom,
  createRectangularRoom,
  createRoomOpening,
  createUShapeRoom,
  getRoomDimensions,
} from "../../lib/roomPlanner";
import { CatalogThumb } from "../CatalogThumb";
import { Btn, Field, Num } from "../ui";
import {
  CABINET_FINISH_SWATCHES,
  COUNTERTOP_FINISH_PRESETS,
  ROOM_APPLIANCE_PRESET_IDS,
  type RoomLeftTab,
  type RoomSelection,
  type RoomTool,
} from "./roomTypes";

type QuickRoomShape = "rect" | "l-shape" | "u-shape" | "polygon";
type CabinetFilter = "all" | "base" | "wall" | "tall" | "appliances" | "wardrobe";

export function RoomLeftPanel({
  collapsed,
  onToggleCollapse,
  activeTab,
  onTabChange,
  room,
  onChangeRoom,
  tool,
  onToolChange,
  selection,
  onSelect,
  settings,
  cabinets,
  selectedCabinet,
  onAddCatalogPreset,
  onUpdateCabinet,
  onApplyFinishToAll,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: RoomLeftTab;
  onTabChange: (tab: RoomLeftTab) => void;
  room: RoomConfig;
  onChangeRoom: (next: RoomConfig, historyLabel?: string) => void;
  tool: RoomTool;
  onToolChange: (next: RoomTool) => void;
  selection: RoomSelection;
  onSelect: (sel: RoomSelection) => void;
  settings: Settings;
  cabinets: Cabinet[];
  selectedCabinet: Cabinet | null;
  onAddCatalogPreset: (payload: CatalogDragPayload) => void;
  onUpdateCabinet: (id: string, fn: (c: Cabinet) => Cabinet, historyLabel?: string) => void;
  onApplyFinishToAll: (color: string | undefined) => void;
}) {
  const dims = useMemo(() => getRoomDimensions(room), [room]);
  const [shape, setShape] = useState<QuickRoomShape>(
    room.preset === "l-shape" ? "l-shape" : room.preset === "u-shape" ? "u-shape" : "rect",
  );
  const [widthMm, setWidthMm] = useState(dims.width);
  const [depthMm, setDepthMm] = useState(dims.depth);
  const [heightMm, setHeightMm] = useState(dims.height);
  const [wingWidthMm, setWingWidthMm] = useState(Math.round(dims.width * 0.45));
  const [wingDepthMm, setWingDepthMm] = useState(Math.round(dims.depth * 0.45));

  const [catQuery, setCatQuery] = useState("");
  const [catFilter, setCatFilter] = useState<CabinetFilter>("all");

  const plyMats = useMemo(() => plyMaterialsOf(settings), [settings]);
  const openings = room.openings ?? [];
  const selectedWall =
    selection.kind === "wall" ? room.walls.find((w) => w.id === selection.id) ?? null : null;

  const filteredPresets = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    return CATALOG_PRESETS.filter((p) => {
      if (catFilter === "appliances" && !ROOM_APPLIANCE_PRESET_IDS.has(p.id)) return false;
      if (catFilter === "base" && p.category !== "base") return false;
      if (catFilter === "wall" && p.category !== "wall") return false;
      if (catFilter === "tall" && p.category !== "tall") return false;
      if (catFilter === "wardrobe" && p.category !== "wardrobe" && p.category !== "media") return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [catFilter, catQuery]);

  const applyQuickRoom = () => {
    const w = Math.max(800, Math.min(50000, Math.round(widthMm)));
    const d = Math.max(800, Math.min(50000, Math.round(depthMm)));
    const h = Math.max(500, Math.min(10000, Math.round(heightMm)));
    if (shape === "rect") {
      onChangeRoom(createRectangularRoom(room, { width: w, depth: d, height: h }), "Create rectangular room");
    } else if (shape === "l-shape") {
      onChangeRoom(
        createLShapeRoom(room, {
          width: w,
          depth: d,
          wingWidth: wingWidthMm,
          wingDepth: wingDepthMm,
          height: h,
        }),
        "Create L-shape room",
      );
    } else if (shape === "u-shape") {
      onChangeRoom(
        createUShapeRoom(room, {
          width: w,
          depth: d,
          height: h,
        }),
        "Create U-shape room",
      );
    } else {
      onChangeRoom(
        createPolygonRoom(
          room,
          [
            { x: 0, y: 0 },
            { x: w, y: 0 },
            { x: w, y: Math.round(d * 0.65) },
            { x: Math.round(w * 0.68), y: d },
            { x: 0, y: d },
          ],
          h,
        ),
        "Create chamfer polygon room",
      );
    }
    onSelect({ kind: "none" });
  };

  const quickInsertOpening = (kind: RoomOpeningKind) => {
    const wall = selectedWall ?? room.walls[0];
    if (!wall) return;
    const op = createRoomOpening(wall, kind);
    onChangeRoom({ ...room, openings: [...openings, op] }, `Add ${kind}`);
    onSelect({ kind: "opening", id: op.id, wallId: wall.id });
    onToolChange("select");
  };

  if (collapsed) {
    return (
      <aside className="flex w-10 shrink-0 flex-col items-center gap-2 border-r border-slate-200 bg-slate-50 py-2 dark:border-white/[0.08] dark:bg-[#0b121e]">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand left library panel"
          aria-label="Expand left library panel"
          className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-ink-300 hover:text-ink-100 dark:border-white/[0.1] dark:bg-white/[0.04]"
        >
          <ChevronRight size={14} />
        </button>
        {(
          [
            { id: "room", icon: LayoutGrid, label: "Room" },
            { id: "openings", icon: DoorOpen, label: "Openings" },
            { id: "cabinets", icon: Boxes, label: "Cabinets" },
            { id: "materials", icon: Palette, label: "Materials" },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              title={t.label}
              aria-label={t.label}
              onClick={() => {
                onTabChange(t.id);
                onToggleCollapse();
              }}
              className={`flex h-8 w-8 items-center justify-center rounded transition-colors ${
                active
                  ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950"
                  : "text-ink-400 hover:bg-slate-200/70 hover:text-ink-100 dark:hover:bg-white/[0.06]"
              }`}
            >
              <Icon size={15} />
            </button>
          );
        })}
      </aside>
    );
  }

  return (
    <aside className="flex w-[276px] shrink-0 flex-col border-r border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#0b121e]">
      {/* Header + Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 px-2.5 py-2 dark:border-white/[0.08]">
        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-300">
          Build & Catalog
        </span>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse panel"
          aria-label="Collapse left panel"
          className="flex h-6 w-6 items-center justify-center rounded text-ink-400 hover:bg-slate-100 hover:text-ink-100 dark:hover:bg-white/[0.06]"
        >
          <ChevronLeft size={14} />
        </button>
      </div>

      <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-50/70 p-1 gap-1 dark:border-white/[0.08] dark:bg-[#09101a]">
        {(
          [
            { id: "room", label: "Room" },
            { id: "openings", label: "Openings" },
            { id: "cabinets", label: "Cabinets" },
            { id: "materials", label: "Finishes" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`whitespace-nowrap rounded-[4px] px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
              activeTab === tab.id
                ? "bg-sky-600 text-white shadow-sm dark:bg-sky-400 dark:text-slate-950"
                : "text-ink-400 hover:bg-slate-200/60 hover:text-ink-100 dark:hover:bg-white/[0.06]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {activeTab === "room" && (
          <>
            <div>
              <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-400">
                1. Quick Room Shape
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "rect", label: "Rectangle" },
                    { id: "l-shape", label: "L-Shape" },
                    { id: "u-shape", label: "U-Shape" },
                    { id: "polygon", label: "Angled Bay" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setShape(item.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-[5px] border px-2 py-2 text-[11.5px] font-semibold transition-colors ${
                      shape === item.id
                        ? "border-sky-600 bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-400/15 dark:text-sky-200"
                        : "border-slate-200 bg-slate-50/70 text-ink-300 hover:border-slate-300 dark:border-white/[0.1] dark:bg-white/[0.03]"
                    }`}
                  >
                    <Square size={12} />
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <Field label="Width (mm)">
                  <Num
                    value={widthMm}
                    min={800}
                    max={50000}
                    step={50}
                    onChange={setWidthMm}
                    className="tabular-nums"
                  />
                </Field>
                <Field label="Depth (mm)">
                  <Num
                    value={depthMm}
                    min={800}
                    max={50000}
                    step={50}
                    onChange={setDepthMm}
                    className="tabular-nums"
                  />
                </Field>
                {shape === "l-shape" && (
                  <>
                    <Field label="Wing Width">
                      <Num
                        value={wingWidthMm}
                        min={600}
                        max={widthMm - 600}
                        step={50}
                        onChange={setWingWidthMm}
                        className="tabular-nums"
                      />
                    </Field>
                    <Field label="Wing Depth">
                      <Num
                        value={wingDepthMm}
                        min={600}
                        max={depthMm - 600}
                        step={50}
                        onChange={setWingDepthMm}
                        className="tabular-nums"
                      />
                    </Field>
                  </>
                )}
                <Field label="Ceiling Height" className="col-span-2">
                  <Num
                    value={heightMm}
                    min={1800}
                    max={10000}
                    step={50}
                    onChange={setHeightMm}
                    className="tabular-nums"
                  />
                </Field>
              </div>

              <Btn variant="primary" size="sm" className="mt-2.5 w-full" onClick={applyQuickRoom}>
                Generate Room ({Math.round(widthMm)} × {Math.round(depthMm)} mm)
              </Btn>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-white/[0.08]">
              <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-400">
                2. Custom Wall Drawing
              </div>
              <p className="mb-2 text-[11px] leading-relaxed text-ink-400">
                Click corners in the 2D floor plan, or type a wall length and press Enter. Snap corners automatically close the room.
              </p>
              <Btn
                variant={tool === "draw-wall" ? "primary" : "default"}
                size="sm"
                className="w-full"
                onClick={() => onToolChange(tool === "draw-wall" ? "select" : "draw-wall")}
              >
                <PenTool size={13} />
                {tool === "draw-wall" ? "Drawing Walls Active (Esc to Finish)" : "Draw Walls Click-by-Click"}
              </Btn>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-white/[0.08]">
              <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-400">
                Quick Open-Wall Layouts
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <Btn
                  size="sm"
                  onClick={() => {
                    onChangeRoom(applyRoomPreset("straight", room), "Straight wall layout");
                    onSelect({ kind: "none" });
                  }}
                >
                  Single Run
                </Btn>
                <Btn
                  size="sm"
                  onClick={() => {
                    onChangeRoom(applyRoomPreset("galley", room), "Galley layout");
                    onSelect({ kind: "none" });
                  }}
                >
                  Galley Corridor
                </Btn>
              </div>
            </div>
          </>
        )}

        {activeTab === "openings" && (
          <>
            <div>
              <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-400">
                Place Doors & Windows
              </div>
              <p className="mb-2.5 text-[11px] leading-relaxed text-ink-400">
                Pick a tool below and click directly on any wall in the 2D plan to place an opening.
              </p>
              <div className="space-y-1.5">
                {(
                  [
                    {
                      toolId: "place-door" as const,
                      kind: "door" as const,
                      title: "Hinged Door",
                      sub: "900 × 2100 mm · Swing arc & clearance check",
                      icon: DoorOpen,
                    },
                    {
                      toolId: "place-window" as const,
                      kind: "window" as const,
                      title: "Window Opening",
                      sub: "1200 × 1100 mm · 900 mm sill (base fits under)",
                      icon: SquareSplitHorizontal,
                    },
                    {
                      toolId: "place-archway" as const,
                      kind: "archway" as const,
                      title: "Open Archway",
                      sub: "1100 × 2100 mm · Pass-through opening",
                      icon: Square,
                    },
                  ]
                ).map((item) => {
                  const Icon = item.icon;
                  const active = tool === item.toolId;
                  return (
                    <div
                      key={item.toolId}
                      className={`rounded-[5px] border p-2 transition-colors ${
                        active
                          ? "border-sky-600 bg-sky-50 dark:border-sky-400 dark:bg-sky-400/12"
                          : "border-slate-200 bg-slate-50/70 dark:border-white/[0.08] dark:bg-white/[0.02]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onToolChange(active ? "select" : item.toolId)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <Icon size={15} className={active ? "text-sky-600 dark:text-sky-300" : "text-ink-300"} />
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-semibold text-ink-100">
                              {item.title}
                            </div>
                            <div className="truncate text-[10px] text-ink-400">{item.sub}</div>
                          </div>
                        </button>
                        <Btn
                          size="sm"
                          variant={active ? "primary" : "default"}
                          onClick={() => quickInsertOpening(item.kind)}
                          title={`Insert on ${selectedWall ? selectedWall.label || "selected wall" : "first wall"}`}
                        >
                          <Plus size={12} /> Add
                        </Btn>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-white/[0.08]">
              <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-ink-400">
                <span>Room Openings</span>
                <span className="font-mono tabular-nums">{openings.length}</span>
              </div>
              {openings.length === 0 ? (
                <p className="text-[11px] text-ink-500">
                  No doors or windows added yet.
                </p>
              ) : (
                <div className="space-y-1">
                  {openings.map((op) => {
                    const wall = room.walls.find((w) => w.id === op.wallId);
                    const isSel = selection.kind === "opening" && selection.id === op.id;
                    return (
                      <div
                        key={op.id}
                        className={`flex items-center gap-2 rounded-[5px] border px-2 py-1.5 text-[11px] ${
                          isSel
                            ? "border-amber-500 bg-amber-50/70 dark:border-amber-400 dark:bg-amber-400/10"
                            : "border-slate-200 dark:border-white/[0.08]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelect({ kind: "opening", id: op.id, wallId: op.wallId })}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate font-semibold text-ink-100">
                            {op.label || op.kind}
                          </div>
                          <div className="truncate font-mono text-[10px] tabular-nums text-ink-400">
                            {wall?.label || "Wall"} · {op.widthMm}×{op.heightMm} mm
                          </div>
                        </button>
                        <button
                          type="button"
                          title="Delete opening"
                          aria-label={`Delete ${op.label || op.kind}`}
                          onClick={() => {
                            onChangeRoom(
                              { ...room, openings: openings.filter((o) => o.id !== op.id) },
                              "Delete opening",
                            );
                            if (isSel) onSelect({ kind: "none" });
                          }}
                          className="rounded p-1 text-ink-400 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-300"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === "cabinets" && (
          <>
            <div className="space-y-2">
              <div className="relative">
                <Search
                  size={13}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400"
                />
                <input
                  type="text"
                  value={catQuery}
                  onChange={(e) => setCatQuery(e.target.value)}
                  placeholder="Search cabinets or appliances..."
                  className="inp !pl-7 text-[11.5px]"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "base", label: "Base" },
                    { id: "wall", label: "Wall" },
                    { id: "tall", label: "Tall" },
                    { id: "appliances", label: "Appliances" },
                    { id: "wardrobe", label: "Wardrobe" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCatFilter(f.id)}
                    className={`whitespace-nowrap rounded-[4px] border px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                      catFilter === f.id
                        ? "border-sky-600 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950"
                        : "border-slate-200 bg-slate-50 text-ink-400 hover:text-ink-100 dark:border-white/[0.08] dark:bg-white/[0.03]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              {filteredPresets.map((preset: CatalogPreset) => {
                const isAppliance = ROOM_APPLIANCE_PRESET_IDS.has(preset.id);
                const payload: CatalogDragPayload = {
                  presetId: preset.id,
                  width: preset.defaultDims[0],
                  height: preset.defaultDims[1],
                  depth: preset.defaultDims[2],
                  isKitchen: preset.defaultKitchen,
                  hasToeKick: preset.defaultToeKick,
                  snapFlush: true,
                };
                return (
                  <div
                    key={preset.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(CATALOG_DRAG_MIME, JSON.stringify(payload));
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    className="group flex items-center gap-2 rounded-[5px] border border-slate-200 bg-slate-50/60 p-1.5 transition-colors hover:border-sky-400 hover:bg-sky-50/40 dark:border-white/[0.08] dark:bg-white/[0.02] dark:hover:border-sky-400/60 dark:hover:bg-sky-400/[0.06] cursor-grab active:cursor-grabbing"
                  >
                    <CatalogThumb kind={preset.preview} className="h-10 w-8" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-[11.5px] font-semibold text-ink-100">
                          {preset.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-ink-400">
                        <span>
                          {preset.defaultDims[0]}×{preset.defaultDims[1]}×{preset.defaultDims[2]}
                        </span>
                        {isAppliance && (
                          <span className="rounded-[3px] border border-amber-500/30 bg-amber-50 px-1 text-[9px] font-semibold text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                            Appliance
                          </span>
                        )}
                      </div>
                    </div>
                    <Btn
                      size="sm"
                      onClick={() => onAddCatalogPreset(payload)}
                      title={`Add ${preset.name} to room`}
                    >
                      <Plus size={12} />
                    </Btn>
                  </div>
                );
              })}
              {filteredPresets.length === 0 && (
                <p className="py-4 text-center text-[11px] text-ink-400">
                  No catalog items match “{catQuery}”.
                </p>
              )}
            </div>
          </>
        )}

        {activeTab === "materials" && (
          <>
            <div>
              <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-400">
                Cabinet Visual Finish
              </div>
              <p className="mb-2 text-[11px] text-ink-400">
                {selectedCabinet
                  ? `Editing visual finish for ${selectedCabinet.name}.`
                  : "Select a cabinet to style it, or apply a finish across all room cabinets."}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {CABINET_FINISH_SWATCHES.map((sw) => {
                  const active =
                    selectedCabinet &&
                    (selectedCabinet.roomFinishColor ?? selectedCabinet.plan?.finishColor ?? null) ===
                      sw.color;
                  return (
                    <button
                      key={sw.name}
                      type="button"
                      disabled={!selectedCabinet}
                      onClick={() => {
                        if (!selectedCabinet) return;
                        onUpdateCabinet(
                          selectedCabinet.id,
                          (c) => ({
                            ...c,
                            roomFinishColor: sw.color ?? undefined,
                            plan: c.plan ? { ...c.plan, finishColor: undefined } : c.plan,
                          }),
                          `Set finish ${sw.name}`,
                        );
                      }}
                      className={`flex items-center gap-2 rounded-[5px] border px-2 py-1.5 text-left text-[11px] font-medium transition-colors disabled:opacity-45 ${
                        active
                          ? "border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-400 dark:bg-sky-400/15 dark:text-sky-100"
                          : "border-slate-200 hover:border-slate-300 dark:border-white/[0.1]"
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-[3px] border border-slate-400/50"
                        style={{
                          background:
                            sw.color ??
                            "conic-gradient(#cbd5e1 0 25%, #fff 0 50%, #cbd5e1 0 75%, #fff 0)",
                        }}
                      />
                      <span className="truncate">{sw.name}</span>
                    </button>
                  );
                })}
              </div>
              {cabinets.length > 0 && (
                <Btn
                  size="sm"
                  className="mt-2 w-full"
                  onClick={() =>
                    onApplyFinishToAll(
                      selectedCabinet?.roomFinishColor ??
                        selectedCabinet?.plan?.finishColor ??
                        "#f2f1ed",
                    )
                  }
                >
                  <Sparkles size={12} /> Apply Finish to All ({cabinets.length})
                </Btn>
              )}
            </div>

            {selectedCabinet && (
              <div className="border-t border-slate-200 pt-3 dark:border-white/[0.08]">
                <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-400">
                  Cut-List Plywood Material
                </div>
                <select
                  value={selectedCabinet.matId ?? settings.defaultPlyId}
                  onChange={(e) =>
                    onUpdateCabinet(
                      selectedCabinet.id,
                      (c) => ({ ...c, matId: e.target.value }),
                      "Change cabinet plywood",
                    )
                  }
                  className="inp text-[11.5px]"
                >
                  {plyMats.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="border-t border-slate-200 pt-3 dark:border-white/[0.08]">
              <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-400">
                Countertop Surface
              </div>
              <div className="space-y-1.5">
                {COUNTERTOP_FINISH_PRESETS.map((ct) => {
                  const active = room.countertop.materialName === ct.name;
                  return (
                    <button
                      key={ct.name}
                      type="button"
                      onClick={() =>
                        onChangeRoom(
                          {
                            ...room,
                            countertop: {
                              ...room.countertop,
                              enabled: true,
                              materialName: ct.name,
                              color: ct.color,
                            },
                          },
                          `Countertop ${ct.name}`,
                        )
                      }
                      className={`flex w-full items-center gap-2 rounded-[5px] border px-2 py-1.5 text-left text-[11.5px] font-medium ${
                        active
                          ? "border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-400 dark:bg-sky-400/15 dark:text-sky-100"
                          : "border-slate-200 hover:border-slate-300 dark:border-white/[0.1]"
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-[3px] border border-slate-400/50"
                        style={{ backgroundColor: ct.color }}
                      />
                      <span className="truncate">{ct.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
