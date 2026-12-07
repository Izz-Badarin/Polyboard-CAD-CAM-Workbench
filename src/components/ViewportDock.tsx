import { useEffect, useState } from "react";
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
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);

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

  const presets: { id: CameraPreset; label: string }[] = [
    { id: "iso", label: "Iso" },
    { id: "front", label: "Front" },
    { id: "side", label: "Right" },
    { id: "left", label: "Left" },
    { id: "top", label: "Top" },
    { id: "back", label: "Back" },
  ];

  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-col items-center">
      {layersOpen && !collapsed && (
        <div className="pointer-events-auto mb-2 w-full max-w-[680px] rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white/95 dark:bg-[#0a111c]/95 p-3 shadow-xl dark:shadow-2xl backdrop-blur-sm">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-ink-200 uppercase">Part Visibility</span>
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

      <div className="pointer-events-auto flex flex-col items-center">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title="Toggle 3D toolbar (H)"
          className="inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-200 dark:border-white/[0.1] bg-white/95 dark:bg-[#0a111c]/95 px-3 py-1 text-[10.5px] font-medium text-ink-300 transition-colors hover:text-ink-100 shadow-sm"
        >
          {collapsed ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          <span className="whitespace-nowrap">{collapsed ? "Show Controls" : "Hide Controls"}</span>
        </button>

        {!collapsed && (
          <div className="flex max-w-[94vw] flex-wrap items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white/95 dark:bg-[#0a111c]/95 px-3 py-2 shadow-xl dark:shadow-2xl backdrop-blur-sm">
            <div className="flex items-center gap-1 border-r border-slate-200 dark:border-white/[0.08] pr-2">
              <Camera size={13} className="mr-0.5 text-amber-600 dark:text-amber-400 shrink-0" />
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onPreset(p.id)}
                  className="whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-ink-300 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.07] hover:text-ink-100"
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onPreset("reset")}
                title="Reset camera view"
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-ink-300 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.07] hover:text-ink-100"
              >
                <RotateCcw size={11} />
                {!compact && <span>Reset</span>}
              </button>
            </div>

            <div className="flex items-center gap-1.5 border-r border-slate-200 dark:border-white/[0.08] pr-2">
              <button
                type="button"
                onClick={onToggleDoors}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  doorsOpen
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                    : "border-slate-200 dark:border-white/[0.08] bg-ink-850 dark:bg-ink-900 text-ink-300 hover:text-ink-100"
                }`}
              >
                {doorsOpen ? <DoorOpen size={12} /> : <DoorClosed size={12} />}
                <span>Doors</span>
              </button>
              <button
                type="button"
                onClick={onToggleDrawers}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  drawersOpen
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                    : "border-slate-200 dark:border-white/[0.08] bg-ink-850 dark:bg-ink-900 text-ink-300 hover:text-ink-100"
                }`}
              >
                <SquareMousePointer size={12} />
                <span>Drawers</span>
              </button>
              <button
                type="button"
                onClick={onToggleDims}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  showDims
                    ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200"
                    : "border-slate-200 dark:border-white/[0.08] bg-ink-850 dark:bg-ink-900 text-ink-300 hover:text-ink-100"
                }`}
              >
                <Ruler size={12} />
                <span>Dims</span>
              </button>
              {onToggleFollowLayout && (
                <button
                  type="button"
                  onClick={onToggleFollowLayout}
                  className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    followLayout
                      ? "border-sky-300 bg-sky-50 text-sky-800 dark:border-cyan-400/40 dark:bg-cyan-400/15 dark:text-cyan-200"
                      : "border-slate-200 dark:border-white/[0.08] bg-ink-850 dark:bg-ink-900 text-ink-300 hover:text-ink-100"
                  }`}
                >
                  <Link2 size={12} />
                  <span>Follow 2D</span>
                </button>
              )}
              {onToggleSelectionLock && (
                <button
                  type="button"
                  onClick={onToggleSelectionLock}
                  title={selectionLocked ? "Unlock 3D selection clicks" : "Lock 3D selection while orbiting"}
                  className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                    selectionLocked
                      ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200"
                      : "border-slate-200 dark:border-white/[0.08] bg-ink-850 dark:bg-ink-900 text-ink-300 hover:text-ink-100"
                  }`}
                >
                  {selectionLocked ? <Lock size={12} /> : <Unlock size={12} />}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onExplodeChange(explodeAmount > 0.05 ? 0 : 1)}
                title="Toggle exploded assembly"
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                  explodeAmount > 0.05
                    ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200"
                    : "border-slate-200 dark:border-white/[0.08] bg-ink-850 dark:bg-ink-900 text-ink-300 hover:text-ink-100"
                }`}
              >
                <UnfoldVertical size={12} />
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
                className="w-20 accent-amber-600 dark:accent-amber-500 cursor-pointer"
              />
              <span className="w-9 text-right font-mono text-[10.5px] tabular-nums text-ink-300">
                {Math.round(explodeAmount * 100)}%
              </span>

              <button
                type="button"
                onClick={() => setLayersOpen((v) => !v)}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  layersOpen
                    ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200"
                    : "border-slate-200 dark:border-white/[0.08] bg-ink-850 dark:bg-ink-900 text-ink-300 hover:text-ink-100"
                }`}
              >
                <Layers size={12} />
                <span>Layers</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
