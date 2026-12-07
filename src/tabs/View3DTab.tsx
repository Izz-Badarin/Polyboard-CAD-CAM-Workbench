import { useRef, useState } from "react";
import { Move3d, PencilRuler, SlidersHorizontal, X } from "lucide-react";
import type { Cabinet, PanelItem, RoomConfig, Settings } from "../types";
import { Btn, Empty, Field, Num } from "../components/ui";
import { ThreeCanvas } from "../components/ThreeCanvas";
import { ViewportDock } from "../components/ViewportDock";
import { CATALOG_DRAG_MIME, findCatalogPreset, type CatalogDragPayload } from "../lib/catalog";
import type { CabinetViewer } from "../three/scene";

export function View3DTab({
  cabinets,
  settings,
  setSettings,
  panels = [],
  room = null,
  selectedId = null,
  onSelectCabinet,
  onEditCabinet,
  onDropCatalogPreset,
  doorsOpen: controlledDoors,
  onToggleDoors,
  drawersOpen: controlledDrawers,
  onToggleDrawers,
  explodeAmount: controlledExplode,
  onExplodeChange,
  showDims: controlledDims,
  onToggleDims,
}: {
  cabinets: Cabinet[];
  settings: Settings;
  setSettings?: (s: Settings) => void;
  panels?: PanelItem[];
  room?: RoomConfig | null;
  selectedId?: string | null;
  onSelectCabinet?: (id: string) => void;
  onEditCabinet?: (id: string) => void;
  onDropCatalogPreset?: (payload: CatalogDragPayload) => void;
  doorsOpen?: boolean;
  onToggleDoors?: () => void;
  drawersOpen?: boolean;
  onToggleDrawers?: () => void;
  explodeAmount?: number;
  onExplodeChange?: (value: number) => void;
  showDims?: boolean;
  onToggleDims?: () => void;
}) {
  const viewer = useRef<CabinetViewer | null>(null);
  const [spacing, setSpacing] = useState(0);

  const [internalDoors, setInternalDoors] = useState(false);
  const doorsOpen = controlledDoors ?? internalDoors;
  const toggleDoors = onToggleDoors ?? (() => setInternalDoors((v) => !v));

  const [internalDrawers, setInternalDrawers] = useState(false);
  const drawersOpen = controlledDrawers ?? internalDrawers;
  const toggleDrawers = onToggleDrawers ?? (() => setInternalDrawers((v) => !v));

  const [internalExplode, setInternalExplode] = useState(0);
  const explodeAmount = controlledExplode ?? internalExplode;
  const setExplodeAmount = onExplodeChange ?? setInternalExplode;

  const [internalDims, setInternalDims] = useState(false);
  const showDims = controlledDims ?? internalDims;
  const toggleDims = onToggleDims ?? (() => setInternalDims((v) => !v));

  const [layers, setLayers] = useState<Record<string, boolean>>({});
  const [followLayout, setFollowLayout] = useState(true);
  const [selectionLocked, setSelectionLocked] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [catalogDragOver, setCatalogDragOver] = useState(false);

  const anyLaid = cabinets.some((c) => c.layout);
  const selectedCab = cabinets.find((c) => c.id === selectedId) ?? null;
  const totalRun =
    followLayout && anyLaid
      ? (() => {
          const xs = cabinets.flatMap((c) => (c.layout ? [c.layout.x, c.layout.x + c.width] : []));
          return xs.length ? Math.max(...xs) - Math.min(0, ...xs) : cabinets.reduce((a, c) => a + c.width, 0);
        })()
      : cabinets.reduce((a, c) => a + c.width, 0) + spacing * Math.max(0, cabinets.length - 1);

  if (cabinets.length === 0 && panels.length === 0) {
    return (
      <div
        className={`flex flex-1 min-h-0 flex-col items-center justify-center p-6 bg-ink-900 dark:bg-[#0b121e] ${catalogDragOver ? "ring-2 ring-sky-500/70 bg-sky-500/5" : ""}`}
        onDragOver={(e) => {
          if (!onDropCatalogPreset || !e.dataTransfer.types.includes(CATALOG_DRAG_MIME)) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = "copy";
          if (!catalogDragOver) setCatalogDragOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setCatalogDragOver(false);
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
        <Empty
          title="Nothing to render"
          sub="Drag a preset from the Catalog sidebar here, or add cabinets from Project, Library & Panels."
          icon={<Move3d size={26} />}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-ink-900 dark:bg-[#0b121e]">
      <div className="cad-pane-header flex-wrap gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11.5px] normal-case tracking-normal">
          <span className="font-display text-[13px] font-bold text-ink-100">3D Full Run</span>
          <span className="text-ink-500">·</span>
          <span className="font-mono tabular-nums text-ink-300">Run {Math.round(totalRun)} mm</span>
          <span className="text-ink-500">·</span>
          <span className={followLayout && anyLaid ? "text-cyan-700 dark:text-cyan-300" : "text-ink-400"}>
            {followLayout && anyLaid ? "Following 2D Layout" : "Auto Row"}
          </span>
          {selectedCab && (
            <>
              <span className="text-ink-500">·</span>
              <span className="font-semibold text-sky-700 dark:text-sky-300">{selectedCab.name}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 normal-case tracking-normal">
          {selectedCab && onEditCabinet && (
            <Btn size="sm" variant="ok" onClick={() => onEditCabinet(selectedCab.id)}>
              <PencilRuler size={12} /> Edit {selectedCab.name}
            </Btn>
          )}
          <Btn size="sm" variant={drawerOpen ? "primary" : "default"} onClick={() => setDrawerOpen((v) => !v)}>
            <SlidersHorizontal size={12} /> Spacing & Opacity
          </Btn>
        </div>
      </div>

      <ViewportDock
        docked
        onPreset={(preset) => viewer.current?.setView(preset)}
        doorsOpen={doorsOpen}
        onToggleDoors={toggleDoors}
        drawersOpen={drawersOpen}
        onToggleDrawers={toggleDrawers}
        explodeAmount={explodeAmount}
        onExplodeChange={setExplodeAmount}
        showDims={showDims}
        onToggleDims={toggleDims}
        layers={layers}
        onLayerChange={(k, v) => {
          setLayers((s) => ({ ...s, [k]: v }));
          viewer.current?.setLayer(k, v);
        }}
        followLayout={followLayout}
        onToggleFollowLayout={() => setFollowLayout((v) => !v)}
        selectionLocked={selectionLocked}
        onToggleSelectionLock={() => setSelectionLocked((v) => !v)}
      />

      <div
        className="relative flex-1 min-h-[380px] bg-[#eef2f7] dark:bg-[#070b12]"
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
          <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-[5px] border-2 border-dashed border-sky-500 dark:border-sky-400 bg-sky-500/10">
            <span className="rounded-[4px] border border-sky-500/40 dark:border-sky-400/40 bg-white dark:bg-[#0c1523] px-3.5 py-2 text-[12px] font-semibold text-sky-800 dark:text-sky-200 shadow-lg">
              Drop preset to add cabinet to room run
            </span>
          </div>
        )}
        {drawerOpen && (
          <div className="absolute right-3 top-3 z-20 w-[270px] rounded-[5px] border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0c1523] p-3 shadow-2xl space-y-2.5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-1.5">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-200">
                Spacing & Material Opacity
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded p-0.5 text-ink-400 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] hover:text-ink-100"
              >
                <X size={13} />
              </button>
            </div>

            <Field label={`Cabinet spacing mm${followLayout && anyLaid ? " (unplaced only)" : ""}`}>
              <Num value={spacing} min={0} max={2000} onChange={(v) => setSpacing(Math.max(0, v))} />
            </Field>

            {setSettings && (
              <div className="space-y-2 border-t border-slate-200 dark:border-white/[0.07] pt-2">
                {([
                  ["opacityPlywood", "Plywood"],
                  ["opacityMdf", "MDF"],
                  ["opacityBack", "Back"],
                  ["opacityKick", "Kick"],
                ] as const).map(([k, label]) => (
                  <div key={k}>
                    <div className="flex items-center justify-between text-[11px] text-ink-300">
                      <span>{label}</span>
                      <span className="font-mono tabular-nums text-sky-700 dark:text-sky-300">
                        {Math.round(((settings[k] as number) ?? 1) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={Math.round(((settings[k] as number) ?? 1) * 100)}
                      onChange={(e) => setSettings({ ...settings, [k]: parseInt(e.target.value) / 100 })}
                      className="w-full accent-sky-600 dark:accent-sky-400 cursor-pointer"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <ThreeCanvas
          cabinets={cabinets}
          settings={settings}
          spacing={spacing}
          showDims={showDims}
          doorsOpen={doorsOpen}
          drawersOpen={drawersOpen}
          explodeAmount={explodeAmount}
          followLayout={followLayout}
          panels={panels}
          room={room}
          selectedCabinetId={selectedId}
          selectionLocked={selectionLocked}
          onCabinetClick={(cab) => {
            if (cab) onSelectCabinet?.(cab.id);
          }}
          onReady={(v) => (viewer.current = v)}
          className="h-full w-full"
        />
      </div>
    </div>
  );
}
