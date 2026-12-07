import { useMemo, useState } from "react";
import {
  Box,
  ChevronDown,
  ChevronRight,
  Copy,
  FolderKanban,
  GripVertical,
  Layers,
  LayoutGrid,
  ListTree,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Cabinet, ColumnSpec, PanelItem, ProjectInfo, Settings } from "../types";
import { TYPE_META } from "../lib/defaults";
import { stackOn, stackedHeights, validateCabinet } from "../lib/model";
import {
  CATALOG_CATEGORIES,
  CATALOG_DRAG_MIME,
  CATALOG_PRESETS,
  type CatalogCategory,
  type CatalogDragPayload,
  type CatalogPreset,
} from "../lib/catalog";
import { CatalogThumb } from "./CatalogThumb";

export interface ZoneSelection {
  cabinetId: string;
  boxIdx?: number;
  rowId?: string;
  colId?: string;
  panelKey?: string | null;
}

interface TreePanelEntry {
  panelKey: string;
  label: string;
  zone?: { rowId?: string; colId?: string; boxIdx?: number };
}

function collectCabinetPanelKeys(cab: Cabinet): TreePanelEntry[] {
  const out: TreePanelEntry[] = [
    { panelKey: "side-L", label: "Left Side" },
    { panelKey: "side-R", label: "Right Side" },
    { panelKey: "top", label: "Top Panel" },
    { panelKey: "bottom", label: "Bottom Panel" },
  ];
  if (cab.hasBack !== false) out.push({ panelKey: "back", label: "Back Panel" });
  cab.rows.forEach((row, ri) => {
    if (ri > 0) {
      out.push({ panelKey: `row:${row.id}`, label: `Division Shelf R${ri}/${ri + 1}`, zone: { rowId: row.id, boxIdx: row.box ?? 0 } });
    }
    row.columns.forEach((col, ci) => {
      if (ci > 0) {
        out.push({ panelKey: `upright:${row.id}:${col.id}`, label: `Upright R${ri + 1} C${ci}/${ci + 1}`, zone: { rowId: row.id, colId: col.id } });
      }
      for (let si = 0; si < col.shelves; si++) {
        out.push({ panelKey: `shelf:${col.id}:${si}`, label: `Shelf R${ri + 1}·C${ci + 1} #${si + 1}`, zone: { rowId: row.id, colId: col.id } });
      }
      if (col.door && !col.fixed) {
        const count = col.door.type === "double" || col.door.type === "sliding" ? 2 : 1;
        for (let dj = 0; dj < count; dj++) {
          out.push({ panelKey: `door:${col.id}:${dj}`, label: `Door R${ri + 1}·C${ci + 1}${count > 1 ? ` #${dj + 1}` : ""}`, zone: { rowId: row.id, colId: col.id } });
        }
      }
    });
  });
  return out;
}

function summarizeColumn(col: ColumnSpec): string {
  if (col.rows && col.rows.length > 0) return `${col.rows.length} sub-rows`;
  if (col.fixed) return "Fixed panel";
  if (col.drawers.length > 0) return `${col.drawers.length} drawer${col.drawers.length === 1 ? "" : "s"}`;
  if (col.door) return `${col.door.material === "glass" ? "Glass" : "MDF"} ${col.door.type}`;
  if (col.rail && col.rail !== "off") return `Rail (${col.rail})`;
  if (col.shelves > 0) return `${col.shelves} shelf${col.shelves === 1 ? "" : "ves"}`;
  return "Open";
}

export function ProjectExplorer({
  project,
  cabinets,
  panels,
  settings,
  healthByCab: externalHealth,
  selectedId,
  selectedZone,
  collapsed,
  onToggleCollapse,
  onSelectCabinet,
  onSelectZone,
  onDuplicateCabinet,
  onDeleteCabinet,
  onOpenProjectManager,
  onOpenSettings,
  onOpenRoom,
  onAddFromCatalog,
  onOpenWizard,
}: {
  project: ProjectInfo;
  cabinets: Cabinet[];
  panels: PanelItem[];
  settings: Settings;
  healthByCab?: Map<string, { err: number; warn: number }>;
  selectedId: string | null;
  selectedZone: ZoneSelection | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectCabinet: (id: string) => void;
  onSelectZone: (zone: ZoneSelection) => void;
  onDuplicateCabinet: (id: string) => void;
  onDeleteCabinet: (id: string) => void;
  onOpenProjectManager: () => void;
  onOpenSettings: () => void;
  onOpenRoom?: () => void;
  onAddFromCatalog: (payload: CatalogDragPayload) => void;
  onOpenWizard: () => void;
}) {
  const [mode, setMode] = useState<"tree" | "catalog">("tree");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [panelsExpanded, setPanelsExpanded] = useState<Record<string, boolean>>({});
  const [category, setCategory] = useState<CatalogCategory | "all">("all");

  // Inline Quick-Size Bar overrides (null/blank = use each preset's natural dimension)
  const [quickW, setQuickW] = useState<number | null>(null);
  const [quickH, setQuickH] = useState<number | null>(null);
  const [quickD, setQuickD] = useState<number | null>(null);
  const [quickKitchen, setQuickKitchen] = useState<boolean | null>(null);
  const [quickKick, setQuickKick] = useState<boolean | null>(null);
  const [snapFlush, setSnapFlush] = useState<boolean>(true);

  const computedHealth = useMemo(() => {
    if (externalHealth) return externalHealth;
    const map = new Map<string, { err: number; warn: number }>();
    cabinets.forEach((c) => {
      const issues = validateCabinet(c, settings);
      map.set(c.id, {
        err: issues.filter((i) => i.level === "err").length,
        warn: issues.filter((i) => i.level === "warn").length,
      });
    });
    return map;
  }, [cabinets, settings, externalHealth]);

  const filteredCabs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cabinets;
    return cabinets.filter((c) =>
      `${c.name} ${TYPE_META[c.type].label} ${c.width}x${c.height}x${c.depth}`.toLowerCase().includes(q),
    );
  }, [cabinets, search]);

  const filteredPresets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CATALOG_PRESETS.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return `${p.name} ${p.subtitle} ${p.category}`.toLowerCase().includes(q);
    });
  }, [category, search]);

  const payloadForPreset = (preset: CatalogPreset): CatalogDragPayload => ({
    presetId: preset.id,
    width: quickW ?? undefined,
    height: quickH ?? undefined,
    depth: quickD ?? undefined,
    isKitchen: quickKitchen ?? undefined,
    hasToeKick: quickKick ?? undefined,
    snapFlush,
  });

  const hasQuickOverride =
    quickW !== null || quickH !== null || quickD !== null || quickKitchen !== null || quickKick !== null;

  const resetQuickBar = () => {
    setQuickW(null);
    setQuickH(null);
    setQuickD(null);
    setQuickKitchen(null);
    setQuickKick(null);
  };

  if (collapsed) {
    return (
      <aside className="hidden lg:flex w-11 shrink-0 flex-col items-center border-r border-slate-200 dark:border-white/[0.07] bg-white dark:bg-ink-900/90 py-3 gap-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand Project Explorer"
          className="rounded-lg p-1.5 text-ink-300 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
        >
          <PanelLeftOpen size={16} />
        </button>
        <button
          type="button"
          onClick={() => {
            onToggleCollapse();
            setMode("catalog");
          }}
          title="Open Kitchen & Wardrobe Catalog"
          className="rounded-lg p-1.5 text-sky-700 dark:text-sky-300 transition-colors hover:bg-sky-500/12"
        >
          <LayoutGrid size={16} />
        </button>
        <button
          type="button"
          onClick={onOpenWizard}
          title="Guided Kitchen Builder"
          className="rounded-lg p-1.5 text-sky-700 dark:text-cyan-300 transition-colors hover:bg-sky-500/12"
        >
          <Sparkles size={16} />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          title="Workshop & Machine Settings"
          className="mt-auto rounded-lg p-1.5 text-ink-300 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
        >
          <Settings2 size={16} />
        </button>
      </aside>
    );
  }

  return (
    <aside className="flex w-full lg:w-[292px] shrink-0 flex-col border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-white/[0.07] bg-white dark:bg-ink-900/90">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.06] px-3 py-2.5">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold tracking-wide text-ink-400 dark:text-ink-300">Studio Explorer</div>
          <div className="truncate text-[13px] font-semibold text-ink-100">
            {project.name || "Untitled Project"}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenWizard}
            title="Launch 3-step Guided Kitchen & Wardrobe Builder"
            className="inline-flex items-center gap-1 rounded-md bg-amber-glow px-2 py-1 text-[11px] font-semibold text-slate-950 transition-colors hover:brightness-105"
          >
            <Sparkles size={12} />
            <span>Wizard</span>
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse sidebar"
            className="hidden lg:inline-flex rounded-md p-1.5 text-ink-400 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
          >
            <PanelLeftClose size={14} />
          </button>
        </div>
      </div>

      {/* Mode Switcher: Project Tree | Catalog */}
      <div className="grid grid-cols-2 gap-1 border-b border-slate-200 dark:border-white/[0.06] bg-slate-100/80 dark:bg-ink-950/60 p-1.5">
        <button
          type="button"
          onClick={() => setMode("tree")}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-medium transition-colors ${
            mode === "tree"
              ? "bg-white dark:bg-ink-800 text-sky-800 dark:text-sky-200 border border-sky-500/40 shadow-xs"
              : "text-ink-400 hover:text-ink-100"
          }`}
        >
          <ListTree size={13} />
          <span>Project ({cabinets.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("catalog")}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-medium transition-colors ${
            mode === "catalog"
              ? "bg-white dark:bg-ink-800 text-sky-800 dark:text-sky-200 border border-sky-500/40 shadow-xs"
              : "text-ink-400 hover:text-ink-100"
          }`}
        >
          <LayoutGrid size={13} />
          <span>Catalog ({CATALOG_PRESETS.length})</span>
        </button>
      </div>

      {/* Search */}
      <div className="border-b border-slate-200 dark:border-white/[0.06] px-3 py-2">
        <div className="relative">
          <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={mode === "tree" ? "Filter project cabinets..." : "Search kitchen & wardrobe presets..."}
            className="inp !py-1.5 !pl-8 !text-[12px]"
          />
        </div>
      </div>

      {mode === "tree" ? (
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1 max-h-[280px] lg:max-h-none">
          <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-ink-400">
            <span>Cabinets ({cabinets.length})</span>
            <button
              type="button"
              onClick={() => setMode("catalog")}
              className="text-[11px] font-semibold text-sky-700 hover:text-sky-800 dark:text-sky-300 dark:hover:text-sky-200"
            >
              + From Catalog
            </button>
          </div>

          {filteredCabs.length === 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-white/[0.05] bg-slate-50 dark:bg-ink-950/50 p-3 text-center space-y-2">
              <p className="text-[12px] text-ink-400">
                {cabinets.length === 0 ? "No cabinets yet" : "No matching cabinets"}
              </p>
              <div className="flex items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode("catalog")}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-ink-800 px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300 hover:bg-slate-100 dark:hover:bg-ink-700"
                >
                  <LayoutGrid size={12} /> Browse Catalog
                </button>
                <button
                  type="button"
                  onClick={onOpenWizard}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-glow px-2.5 py-1 text-[11px] font-semibold text-slate-950"
                >
                  <Sparkles size={12} /> Wizard
                </button>
              </div>
            </div>
          )}

          {filteredCabs.map((cab) => {
            const isSelected = cab.id === selectedId;
            const isOpen = expanded[cab.id] ?? isSelected;
            const health = computedHealth.get(cab.id);
            const stacked = stackOn(cab);
            const boxHeights = stacked ? stackedHeights(cab) : [];

            return (
              <div
                key={cab.id}
                className={`rounded-lg border transition-colors ${
                  isSelected
                    ? "border-sky-500/45 bg-sky-50 dark:border-sky-400/35 dark:bg-sky-400/[0.06]"
                    : "border-transparent hover:border-slate-200 dark:hover:border-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.02]"
                }`}
              >
                <div className="group flex items-center gap-1.5 px-2 py-1.5">
                  <button
                    type="button"
                    aria-label={isOpen ? `Collapse ${cab.name}` : `Expand ${cab.name}`}
                    onClick={() => setExpanded((prev) => ({ ...prev, [cab.id]: !isOpen }))}
                    className="rounded p-0.5 text-ink-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectCabinet(cab.id)}
                    className="flex min-w-0 flex-1 flex-col text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <Box size={12} className={isSelected ? "text-sky-700 dark:text-sky-300 shrink-0" : "text-ink-400 shrink-0"} />
                      <span className={`truncate text-[12.5px] font-medium ${isSelected ? "text-sky-900 dark:text-sky-100" : "text-ink-100"}`}>
                        {cab.name}
                      </span>
                      {cab.qty > 1 && (
                        <span className="font-mono text-[10.5px] tabular-nums text-sky-700 dark:text-sky-300">×{cab.qty}</span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 pl-4 font-mono text-[10.5px] tabular-nums text-ink-400">
                      <span>{cab.width}×{cab.height}×{cab.depth}</span>
                      {health && health.err > 0 && (
                        <span className="text-red-700 dark:text-red-300">· {health.err} err</span>
                      )}
                      {health && health.err === 0 && health.warn > 0 && (
                        <span className="text-orange-700 dark:text-orange-300">· {health.warn} warn</span>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    <button
                      type="button"
                      title="Duplicate cabinet"
                      onClick={() => onDuplicateCabinet(cab.id)}
                      className="rounded p-1 text-ink-400 hover:bg-slate-200/80 dark:hover:bg-white/[0.08] hover:text-ink-100"
                    >
                      <Copy size={11} />
                    </button>
                    <button
                      type="button"
                      title="Delete cabinet"
                      onClick={() => onDeleteCabinet(cab.id)}
                      className="rounded p-1 text-ink-400 hover:bg-red-500/15 hover:text-red-700 dark:hover:text-red-300"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-slate-200 dark:border-white/[0.05] px-2.5 py-1.5 pl-6 space-y-1">
                    {stacked && (
                      <div className="text-[10.5px] font-mono tabular-nums text-ink-400">
                        {boxHeights.length} stacked boxes ({boxHeights.join(" + ")} mm)
                      </div>
                    )}
                    {cab.rows.map((row, ri) => (
                      <div key={row.id} className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => onSelectZone({ cabinetId: cab.id, boxIdx: row.box ?? 0, rowId: row.id, panelKey: null })}
                          className={`flex w-full items-center justify-between rounded px-1.5 py-0.5 text-left text-[11px] transition-colors ${
                            selectedZone?.cabinetId === cab.id && selectedZone?.rowId === row.id && !selectedZone?.colId && !selectedZone?.panelKey
                              ? "bg-sky-500/15 text-sky-800 dark:text-sky-200 font-medium"
                              : "text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.04] hover:text-ink-100"
                          }`}
                        >
                          <span className="font-mono tabular-nums">
                            {stacked ? `B${(row.box ?? 0) + 1}·` : ""}R{ri + 1}
                          </span>
                          <span className="font-mono text-[10.5px] tabular-nums text-ink-400">{Math.round(row.h)} mm</span>
                        </button>
                        {row.columns.map((col, ci) => {
                          const activeCol =
                            selectedZone?.cabinetId === cab.id &&
                            selectedZone?.rowId === row.id &&
                            selectedZone?.colId === col.id &&
                            !selectedZone?.panelKey;
                          return (
                            <button
                              key={col.id}
                              type="button"
                              onClick={() =>
                                onSelectZone({ cabinetId: cab.id, boxIdx: row.box ?? 0, rowId: row.id, colId: col.id, panelKey: null })
                              }
                              className={`flex w-full items-center justify-between rounded pl-4 pr-1.5 py-0.5 text-left text-[10.5px] transition-colors ${
                                activeCol
                                  ? "bg-sky-500/15 text-sky-800 dark:text-sky-200 font-medium"
                                  : "text-ink-400 hover:bg-slate-100 dark:hover:bg-white/[0.04] hover:text-ink-200"
                              }`}
                            >
                              <span className="truncate">
                                C{ci + 1} · {summarizeColumn(col)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}

                    {/* Expandable Panels Tree */}
                    {(() => {
                      const cabPanels = collectCabinetPanelKeys(cab);
                      const pOpen = panelsExpanded[cab.id] ?? (selectedZone?.cabinetId === cab.id && !!selectedZone?.panelKey);
                      return (
                        <div className="pt-1 border-t border-slate-200/70 dark:border-white/[0.04]">
                          <button
                            type="button"
                            onClick={() => setPanelsExpanded((prev) => ({ ...prev, [cab.id]: !pOpen }))}
                            className="flex w-full items-center justify-between rounded px-1.5 py-0.5 text-[10.5px] font-medium text-ink-400 hover:text-ink-200"
                          >
                            <span className="flex items-center gap-1">
                              {pOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                              Panels ({cabPanels.length})
                            </span>
                          </button>
                          {pOpen && (
                            <div className="mt-0.5 space-y-0.5 pl-3">
                              {cabPanels.map((pe) => {
                                const isActivePanel =
                                  selectedZone?.cabinetId === cab.id && selectedZone?.panelKey === pe.panelKey;
                                const hasOverride = !!cab.panelOverrides?.[pe.panelKey];
                                return (
                                  <button
                                    key={pe.panelKey}
                                    type="button"
                                    onClick={() =>
                                      onSelectZone({
                                        cabinetId: cab.id,
                                        boxIdx: pe.zone?.boxIdx,
                                        rowId: pe.zone?.rowId,
                                        colId: pe.zone?.colId,
                                        panelKey: pe.panelKey,
                                      })
                                    }
                                    className={`flex w-full items-center justify-between rounded px-1.5 py-0.5 text-left text-[10.5px] transition-colors ${
                                      isActivePanel
                                        ? "bg-orange-500/15 text-orange-800 dark:text-orange-200 font-semibold"
                                        : "text-ink-400 hover:bg-slate-100 dark:hover:bg-white/[0.04] hover:text-ink-200"
                                    }`}
                                  >
                                    <span className="truncate">{pe.label}</span>
                                    {hasOverride && (
                                      <span className="font-mono text-[9px] text-orange-600 dark:text-orange-300">mod</span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}

          {onOpenRoom && project.room && (
            <button
              type="button"
              onClick={onOpenRoom}
              className="mt-2 flex w-full items-center justify-between rounded-lg border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-ink-950/50 px-2.5 py-1.5 text-left text-[11.5px] text-ink-200 hover:border-sky-500/40 hover:text-ink-100"
            >
              <span className="flex items-center gap-1.5">
                <LayoutGrid size={12} className="text-sky-600 dark:text-sky-400" />
                Room ({project.room.preset})
              </span>
              <span className="font-mono text-[10.5px] tabular-nums text-ink-400">
                {project.room.fillers.length}F
              </span>
            </button>
          )}

          {panels.length > 0 && (
            <button
              type="button"
              onClick={onOpenProjectManager}
              className="mt-2 flex w-full items-center justify-between rounded-lg border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-ink-950/50 px-2.5 py-1.5 text-left text-[11.5px] text-ink-200 hover:border-sky-500/40 hover:text-ink-100"
            >
              <span className="flex items-center gap-1.5">
                <Layers size={12} className="text-sky-700 dark:text-cyan-300" />
                Raw Panels
              </span>
              <span className="font-mono text-[11px] tabular-nums text-ink-400">{panels.length}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col min-h-0">
          {/* Inline Quick-Size Bar */}
          <div className="border-b border-slate-200 dark:border-white/[0.06] bg-slate-50/90 dark:bg-ink-950/75 px-2.5 py-2 space-y-2">
            <div className="flex items-center justify-between text-[10.5px]">
              <span className="font-semibold uppercase tracking-wider text-ink-300">Inline Quick Size (mm)</span>
              {hasQuickOverride && (
                <button
                  type="button"
                  onClick={resetQuickBar}
                  className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-800 dark:text-sky-300 dark:hover:text-sky-200"
                >
                  <RotateCcw size={10} /> Reset
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {([
                ["W", quickW, setQuickW],
                ["H", quickH, setQuickH],
                ["D", quickD, setQuickD],
              ] as const).map(([lbl, val, setter]) => (
                <label key={lbl} className="flex items-center gap-1 rounded-md border border-slate-300 dark:border-white/[0.08] bg-white dark:bg-ink-900 px-1.5 py-1">
                  <span className="font-mono text-[10px] text-ink-400">{lbl}</span>
                  <input
                    type="number"
                    min={120}
                    placeholder="Auto"
                    value={val ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (!raw) setter(null);
                      else {
                        const n = Math.round(Number(raw));
                        if (Number.isFinite(n) && n > 0) setter(n);
                      }
                    }}
                    className="w-full bg-transparent font-mono text-[11px] tabular-nums text-ink-100 outline-none placeholder:text-ink-500"
                  />
                </label>
              ))}
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {[400, 450, 600, 800, 900, 1000].map((wChip) => (
                <button
                  key={wChip}
                  type="button"
                  onClick={() => setQuickW(quickW === wChip ? null : wChip)}
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors ${
                    quickW === wChip
                      ? "border-sky-500/70 bg-amber-glow text-white dark:text-slate-950 font-semibold"
                      : "border-slate-300 dark:border-white/[0.08] bg-white dark:bg-ink-900 text-ink-300 dark:text-ink-400 hover:text-ink-100"
                  }`}
                >
                  {wChip}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 text-[10.5px] text-ink-300">
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  className="chk !h-3 !w-3"
                  checked={quickKitchen ?? true}
                  onChange={(e) => setQuickKitchen(e.target.checked)}
                />
                <span>Kitchen</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  className="chk !h-3 !w-3"
                  checked={quickKick ?? true}
                  onChange={(e) => setQuickKick(e.target.checked)}
                />
                <span>Kick</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer" title="Automatically place inserted units flush against the rightmost unit in the run">
                <input
                  type="checkbox"
                  className="chk !h-3 !w-3"
                  checked={snapFlush}
                  onChange={(e) => setSnapFlush(e.target.checked)}
                />
                <span className="text-sky-700 dark:text-sky-300 font-medium">Snap flush</span>
              </label>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex items-center gap-1 border-b border-slate-200 dark:border-white/[0.06] px-2 py-1.5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
            {CATALOG_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`whitespace-nowrap rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors ${
                  category === c.id
                    ? "bg-sky-500/15 text-sky-800 dark:text-sky-200 border border-sky-500/40"
                    : "text-ink-400 hover:text-ink-100"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* Draggable Presets List */}
          <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1.5 max-h-[340px] lg:max-h-none">
            <div className="px-1 text-[10px] text-ink-400">
              Drag any cabinet onto 3D / Layout, or click <b className="text-ink-200">+</b> to insert
            </div>
            {filteredPresets.map((preset) => {
              const wShown = quickW ?? preset.defaultDims[0];
              const hShown = quickH ?? preset.defaultDims[1];
              const dShown = quickD ?? preset.defaultDims[2];
              const payload = payloadForPreset(preset);
              return (
                <div
                  key={preset.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(CATALOG_DRAG_MIME, JSON.stringify(payload));
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  className="group flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/[0.07] bg-slate-50/75 dark:bg-ink-950/60 p-2 transition-colors hover:border-sky-500/45 hover:bg-white dark:hover:bg-ink-900/90 cursor-grab active:cursor-grabbing"
                >
                  <GripVertical size={12} className="text-ink-500 group-hover:text-ink-300 shrink-0" />
                  <CatalogThumb kind={preset.preview} className="h-10 w-8" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold text-ink-100">{preset.name}</div>
                    <div className="truncate text-[10.5px] text-ink-400">{preset.subtitle}</div>
                    <div className="mt-0.5 font-mono text-[10px] tabular-nums text-sky-700 dark:text-cyan-300">
                      {wShown} × {hShown} × {dShown}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddFromCatalog(payload)}
                    title={`Insert ${preset.name} (${wShown}×${hShown}×${dShown} mm)`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-sky-500/40 bg-sky-500/12 text-sky-800 dark:text-sky-200 transition-colors hover:bg-amber-glow hover:text-white dark:hover:text-slate-950"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              );
            })}
            {filteredPresets.length === 0 && (
              <div className="py-6 text-center text-[11.5px] text-ink-400">
                No matching presets. Try clearing your filter.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <div className="border-t border-slate-200 dark:border-white/[0.06] p-2 space-y-1">
        <button
          type="button"
          onClick={onOpenProjectManager}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-ink-200 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-ink-100"
        >
          <FolderKanban size={14} className="text-sky-700 dark:text-sky-300" />
          <span>Project, Library & Panels</span>
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-ink-300 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-ink-100"
        >
          <Settings2 size={14} className="text-ink-400" />
          <span>Machine & Shop Settings</span>
        </button>
      </div>
    </aside>
  );
}
