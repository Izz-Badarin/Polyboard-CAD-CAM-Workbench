import { useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronDown,
  ChevronUp,
  DoorClosed,
  DoorOpen,
  Layers,
  Link2,
  Lock,
  RotateCcw,
  Ruler,
  SquareMousePointer,
  UnfoldVertical,
  Unlock,
} from "lucide-react";
import type { CameraPreset } from "../three/scene";
import { LayerToggles } from "./LayerToggles";

export function ViewportDock({
  onPreset,
  doorsOpen,
  onToggleDoors,
  drawersOpen,
  onToggleDrawers,
  explodeAmount,
  onExplodeChange,
  showDims,
  onToggleDims,
  layers,
  onLayerChange,
  followLayout,
  onToggleFollowLayout,
  selectionLocked,
  onToggleSelectionLock,
  compact = false,
  docked = true,
}: {
  onPreset: (preset: CameraPreset) => void;
  doorsOpen: boolean;
  onToggleDoors: () => void;
  drawersOpen: boolean;
  onToggleDrawers: () => void;
  explodeAmount: number;
  onExplodeChange: (value: number) => void;
  showDims: boolean;
  onToggleDims: () => void;
  layers: Record<string, boolean>;
  onLayerChange: (key: string, value: boolean) => void;
  followLayout?: boolean;
  onToggleFollowLayout?: () => void;
  selectionLocked?: boolean;
  onToggleSelectionLock?: () => void;
  compact?: boolean;
  docked?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const layersWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.key === "h" || e.key === "H") {
        setCollapsed((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!layersOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!layersWrapRef.current?.contains(e.target as Node)) {
        setLayersOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [layersOpen]);

  const presets: { id: CameraPreset; label: string }[] = [
    { id: "iso", label: "Iso" },
    { id: "front", label: "Front" },
    { id: "side", label: "Right" },
    { id: "left", label: "Left" },
    { id: "top", label: "Top" },
    { id: "back", label: "Back" },
  ];

  const controlsStrip = (
    <div className="flex flex-wrap items-center gap-1.5 w-full">
      <div className="flex items-center gap-0.5 pr-1.5 border-r border-slate-200 dark:border-white/[0.08]">
        <Camera size={12} className="mr-0.5 text-sky-600 dark:text-sky-400 shrink-0" />
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onPreset(p.id)}
            className="cad-toolbtn"
          >
            {p.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onPreset("reset")}
          title="Reset camera view"
          className="cad-toolbtn"
        >
          <RotateCcw size={11} />
          {!compact && <span>Reset</span>}
        </button>
      </div>

      <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200 dark:border-white/[0.08]">
        <button
          type="button"
          onClick={onToggleDoors}
          className={`cad-toolbtn ${doorsOpen ? "active" : ""}`}
        >
          {doorsOpen ? <DoorOpen size={11} /> : <DoorClosed size={11} />}
          <span>Doors</span>
        </button>
        <button
          type="button"
          onClick={onToggleDrawers}
          className={`cad-toolbtn ${drawersOpen ? "active" : ""}`}
        >
          <SquareMousePointer size={11} />
          <span>Drawers</span>
        </button>
        <button
          type="button"
          onClick={onToggleDims}
          className={`cad-toolbtn ${showDims ? "active" : ""}`}
        >
          <Ruler size={11} />
          <span>Dims</span>
        </button>
        {onToggleFollowLayout && (
          <button
            type="button"
            onClick={onToggleFollowLayout}
            className={`cad-toolbtn ${followLayout ? "active" : ""}`}
          >
            <Link2 size={11} />
            <span>Follow 2D</span>
          </button>
        )}
        {onToggleSelectionLock && (
          <button
            type="button"
            onClick={onToggleSelectionLock}
            title={selectionLocked ? "Unlock 3D selection clicks" : "Lock 3D selection while orbiting"}
            className={`cad-toolbtn ${selectionLocked ? "active" : ""}`}
          >
            {selectionLocked ? <Lock size={11} /> : <Unlock size={11} />}
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 ml-auto">
        <button
          type="button"
          onClick={() => onExplodeChange(explodeAmount > 0.05 ? 0 : 1)}
          title="Toggle exploded assembly"
          className={`cad-toolbtn ${explodeAmount > 0.05 ? "active" : ""}`}
        >
          <UnfoldVertical size={11} />
          <span>Explode</span>
        </button>
        <input
          type="range"
          aria-label="Exploded view amount"
          min={0}
          max={100}
          step={2}
          value={Math.round(explodeAmount * 100)}
          onChange={(e) => onExplodeChange(Number(e.target.value) / 100)}
          className="w-16 sm:w-20 accent-sky-600 dark:accent-sky-400 cursor-pointer"
        />
        <span className="w-8 text-right font-mono text-[10.5px] tabular-nums text-ink-300">
          {Math.round(explodeAmount * 100)}%
        </span>

        <div ref={layersWrapRef} className="relative">
          <button
            type="button"
            onClick={() => setLayersOpen((v) => !v)}
            className={`cad-toolbtn ${layersOpen ? "active" : ""}`}
          >
            <Layers size={11} />
            <span>Layers</span>
          </button>
          {layersOpen && (
            <div className="absolute right-0 top-full mt-1 z-40 w-[300px] sm:w-[360px] rounded-[5px] border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0c1523] p-2.5 shadow-xl">
              <div className="mb-2 flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-1.5">
                <span className="text-[10.5px] font-semibold tracking-wider text-ink-300 uppercase">Part Visibility</span>
                <button
                  type="button"
                  onClick={() => setLayersOpen(false)}
                  className="text-[11px] text-ink-400 hover:text-ink-100"
                >
                  Close
                </button>
              </div>
              <LayerToggles vis={layers} onChange={onLayerChange} />
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (docked) {
    return (
      <div className="shrink-0 flex items-center gap-2 border-b border-slate-200 dark:border-white/[0.08] bg-slate-100/90 dark:bg-[#09111e] px-2.5 py-1">
        {!collapsed ? controlsStrip : (
          <span className="text-[11px] text-ink-400 font-medium">3D Camera & Layer Controls hidden (H)</span>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title="Toggle 3D toolbar (H)"
          className="ml-auto cad-toolbtn shrink-0"
        >
          {collapsed ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-col items-center">
      <div className="pointer-events-auto flex flex-col items-center">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title="Toggle 3D toolbar (H)"
          className="inline-flex items-center gap-1.5 rounded-t-[4px] border border-b-0 border-slate-200 dark:border-white/[0.1] bg-white/95 dark:bg-[#0a111c]/95 px-3 py-1 text-[10.5px] font-medium text-ink-300 transition-colors hover:text-ink-100 shadow-sm"
        >
          {collapsed ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          <span className="whitespace-nowrap">{collapsed ? "Show Controls" : "Hide Controls"}</span>
        </button>

        {!collapsed && (
          <div className="flex max-w-[94vw] flex-wrap items-center justify-center gap-2 rounded-[5px] border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0c1523] px-3 py-1.5 shadow-xl">
            {controlsStrip}
          </div>
        )}
      </div>
    </div>
  );
}
