import { useMemo } from "react";
import { RotateCcw, SlidersHorizontal, Wrench } from "lucide-react";
import type { Cabinet, EdgeBandingThickness, JointPriority, PanelOverride, Settings } from "../types";
import { generateCabinetParts } from "../lib/model";
import { resolveCabinetMethod } from "../lib/polyboard";
import { plyMaterialById, plyMaterialsOf } from "../lib/defaults";
import { Btn, Chip, Field, Num } from "./ui";

const LABEL_FOR_PANEL = (key: string): string => {
  if (key === "side-L") return "Left Side Panel";
  if (key === "side-R") return "Right Side Panel";
  if (key === "top") return "Top Panel";
  if (key === "bottom") return "Bottom Panel";
  if (key === "back") return "Back Panel";
  if (key.startsWith("row:")) return "Horizontal Division Shelf";
  if (key.startsWith("upright:")) return "Vertical Upright";
  if (key.startsWith("shelf:")) return "Adjustable / Internal Shelf";
  if (key.startsWith("door:")) return "Door Leaf";
  return key;
};

export function PanelInspector({
  cabinet,
  settings,
  panelKey,
  onUpdateCabinet,
  onClearPanel,
  onOpenMethods,
}: {
  cabinet: Cabinet;
  settings: Settings;
  panelKey: string;
  onUpdateCabinet: (mutator: (c: Cabinet) => Cabinet) => void;
  onClearPanel: () => void;
  onOpenMethods?: () => void;
}) {
  const method = useMemo(() => resolveCabinetMethod(cabinet, settings), [cabinet, settings]);
  const parts = useMemo(() => generateCabinetParts(cabinet, settings), [cabinet, settings]);
  const matchedPart = useMemo(() => parts.find((p) => p.panelKey === panelKey), [parts, panelKey]);

  const ov: PanelOverride = cabinet.panelOverrides?.[panelKey] ?? {};

  const patchOverride = (patch: Partial<PanelOverride>) => {
    onUpdateCabinet((c) => {
      const prev = c.panelOverrides?.[panelKey] ?? {};
      const nextOv: PanelOverride = { ...prev, ...patch };
      return {
        ...c,
        panelOverrides: {
          ...(c.panelOverrides ?? {}),
          [panelKey]: nextOv,
        },
      };
    });
  };

  const resetOverride = () => {
    onUpdateCabinet((c) => {
      const next = { ...(c.panelOverrides ?? {}) };
      delete next[panelKey];
      return {
        ...c,
        panelOverrides: Object.keys(next).length ? next : undefined,
      };
    });
  };

  const isStructuralCorner = panelKey === "top" || panelKey === "bottom" || panelKey === "side-L" || panelKey === "side-R";
  const currentBand = {
    top: ov.band?.top ?? matchedPart?.band?.top ?? false,
    bottom: ov.band?.bottom ?? matchedPart?.band?.bottom ?? false,
    left: ov.band?.left ?? matchedPart?.band?.left ?? false,
    right: ov.band?.right ?? matchedPart?.band?.right ?? false,
  };
  const edgeThk = ov.edgeThicknessMm ?? matchedPart?.edgeThicknessMm ?? method.edgeThicknessMm;

  const activePriority: JointPriority | "inherit" =
    panelKey === "top"
      ? (cabinet.structureOverride?.topPriority ?? "inherit")
      : panelKey === "bottom"
        ? (cabinet.structureOverride?.bottomPriority ?? "inherit")
        : (ov.priority ?? "inherit");

  const setCornerPriority = (val: JointPriority | "inherit") => {
    if (panelKey === "top" || panelKey === "bottom") {
      onUpdateCabinet((c) => {
        const nextStruct = { ...(c.structureOverride ?? {}) };
        if (val === "inherit") {
          if (panelKey === "top") delete nextStruct.topPriority;
          else delete nextStruct.bottomPriority;
        } else {
          if (panelKey === "top") nextStruct.topPriority = val;
          else nextStruct.bottomPriority = val;
        }
        return {
          ...c,
          structureOverride: Object.keys(nextStruct).length ? nextStruct : undefined,
        };
      });
    } else {
      patchOverride({ priority: val === "inherit" ? undefined : val });
    }
  };

  const toggleEdge = (edge: "top" | "bottom" | "left" | "right") => {
    patchOverride({
      band: {
        ...currentBand,
        [edge]: !currentBand[edge],
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 rounded-xl border border-orange-500/35 bg-orange-50/70 dark:border-orange-400/30 dark:bg-orange-400/[0.08] p-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-orange-800 dark:text-orange-200">
            <SlidersHorizontal size={12} /> Panel Inspector
          </div>
          <div className="mt-0.5 truncate font-display text-[14px] font-bold text-ink-100">
            {LABEL_FOR_PANEL(panelKey)}
          </div>
          {matchedPart && (
            <div className="mt-1 font-mono text-[11.5px] tabular-nums text-ink-300">
              {Math.round(matchedPart.w * 10) / 10} × {Math.round(matchedPart.h * 10) / 10} × {matchedPart.thickness} mm
              {matchedPart.holes.length > 0 && ` · ${matchedPart.holes.length} holes`}
              {matchedPart.grooves.length > 0 && ` · ${matchedPart.grooves.length} grooves`}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Btn size="sm" variant="ghost" onClick={resetOverride} title="Reset panel overrides">
            <RotateCcw size={11} /> Reset
          </Btn>
          <Btn size="sm" onClick={onClearPanel}>
            Back
          </Btn>
        </div>
      </div>

      {/* Interactive 4-Edge Banding Diagram */}
      <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-ink-950/60 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-200">Edge Banding Map</span>
          <select
            className="inp !w-[106px] !py-1 !px-2 text-[11px]"
            aria-label="Edge banding thickness"
            value={ov.edgeThicknessMm ?? ""}
            onChange={(e) =>
              patchOverride({
                edgeThicknessMm: e.target.value ? (Number(e.target.value) as EdgeBandingThickness) : undefined,
              })
            }
          >
            <option value="">Method ({method.edgeThicknessMm}mm)</option>
            <option value="0.4">0.4 mm PVC</option>
            <option value="1">1.0 mm ABS</option>
            <option value="2">2.0 mm Heavy</option>
          </select>
        </div>

        <div className="mx-auto grid max-w-[230px] grid-cols-[36px_1fr_36px] grid-rows-[30px_76px_30px] items-center justify-items-center gap-1.5">
          <span />
          <button
            type="button"
            onClick={() => toggleEdge("top")}
            className={`w-full rounded px-2 py-1 font-mono text-[10.5px] font-semibold transition-colors ${
              currentBand.top
                ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950"
                : "border border-slate-300 dark:border-white/15 bg-white dark:bg-ink-900 text-ink-400"
            }`}
          >
            TOP {currentBand.top ? `${edgeThk}mm` : "OFF"}
          </button>
          <span />

          <button
            type="button"
            onClick={() => toggleEdge("left")}
            className={`h-full w-full rounded font-mono text-[10px] font-semibold transition-colors ${
              currentBand.left
                ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950"
                : "border border-slate-300 dark:border-white/15 bg-white dark:bg-ink-900 text-ink-400"
            }`}
            title="Toggle Left edge band"
          >
            L
          </button>
          <div className="flex h-full w-full flex-col items-center justify-center rounded-md border border-dashed border-slate-300 dark:border-white/20 bg-white dark:bg-ink-900/70 px-2 text-center">
            <span className="font-mono text-[10.5px] font-semibold text-ink-200">
              {matchedPart ? `${Math.round(matchedPart.w)} × ${Math.round(matchedPart.h)}` : panelKey}
            </span>
            <span className="text-[9.5px] text-ink-400">Click edge to band</span>
          </div>
          <button
            type="button"
            onClick={() => toggleEdge("right")}
            className={`h-full w-full rounded font-mono text-[10px] font-semibold transition-colors ${
              currentBand.right
                ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950"
                : "border border-slate-300 dark:border-white/15 bg-white dark:bg-ink-900 text-ink-400"
            }`}
            title="Toggle Right edge band"
          >
            R
          </button>

          <span />
          <button
            type="button"
            onClick={() => toggleEdge("bottom")}
            className={`w-full rounded px-2 py-1 font-mono text-[10.5px] font-semibold transition-colors ${
              currentBand.bottom
                ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950"
                : "border border-slate-300 dark:border-white/15 bg-white dark:bg-ink-900 text-ink-400"
            }`}
          >
            BOT {currentBand.bottom ? `${edgeThk}mm` : "OFF"}
          </button>
          <span />
        </div>
      </div>

      {/* Structural Priority + Front / Rear Insets */}
      <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-ink-950/60 p-3 space-y-3">
        {isStructuralCorner && (
          <Field label="Corner Joint Priority (Overpass vs Underpass)">
            <div className="grid grid-cols-3 gap-1">
              {([
                { v: "inherit", l: "Method" },
                { v: "overpass", l: "Overpass" },
                { v: "underpass", l: "Underpass" },
              ] as const).map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  onClick={() => setCornerPriority(opt.v)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                    activePriority === opt.v
                      ? "border-sky-500 bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 font-semibold"
                      : "border-slate-300 dark:border-white/[0.1] bg-white dark:bg-ink-900 text-ink-300 hover:text-ink-100"
                  }`}
                >
                  {opt.l}
                </button>
              ))}
            </div>
          </Field>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Front Inset (mm)">
            <Num
              min={0}
              max={150}
              value={ov.frontInsetMm ?? 0}
              onChange={(v) => patchOverride({ frontInsetMm: v > 0 ? Math.round(v) : undefined })}
            />
          </Field>
          <Field label="Rear Inset (mm)">
            <Num
              min={0}
              max={150}
              value={ov.rearInsetMm ?? 0}
              onChange={(v) => patchOverride({ rearInsetMm: v > 0 ? Math.round(v) : undefined })}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Material Override">
            <select
              className="inp !py-1.5 text-[11.5px]"
              value={ov.matId ?? (ov.finish ? `mdf:${ov.finish}` : "")}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) patchOverride({ matId: undefined, finish: undefined });
                else if (v === "mdf:white") patchOverride({ matId: undefined, finish: "white" });
                else if (v === "mdf:oak") patchOverride({ matId: undefined, finish: "oak" });
                else patchOverride({ matId: v, finish: undefined });
              }}
            >
              <option value="">Inherit ({plyMaterialById(settings, cabinet.matId).name})</option>
              <option value="mdf:white">White MDF Finish</option>
              <option value="mdf:oak">Oak Veneer MDF</option>
              {plyMaterialsOf(settings).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Grain Lock">
            <select
              className="inp !py-1.5 text-[11.5px]"
              value={ov.grainLock === true ? "lock" : ov.grainLock === false ? "unlock" : "auto"}
              onChange={(e) => {
                const v = e.target.value;
                patchOverride({ grainLock: v === "auto" ? undefined : v === "lock" });
              }}
            >
              <option value="auto">Method Default</option>
              <option value="lock">Force Grain Lock</option>
              <option value="unlock">Allow Nest Rotation</option>
            </select>
          </Field>
        </div>
      </div>

      {/* Hardware Fitting Links summary */}
      <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-ink-950/60 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-200">
            <Wrench size={12} className="text-sky-600 dark:text-sky-400" /> Active Fitting Links
          </span>
          {onOpenMethods && (
            <button
              type="button"
              onClick={onOpenMethods}
              className="text-[11px] font-semibold text-sky-700 hover:text-sky-800 dark:text-sky-300 dark:hover:text-sky-200"
            >
              Edit Method…
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 text-[10.5px]">
          <Chip tone="cyan">Top: {method.fittings.topSide.type}</Chip>
          <Chip tone="cyan">Bottom: {method.fittings.bottomSide.type}</Chip>
          <Chip>Divisions: {method.fittings.divisionJoin.type}</Chip>
          <Chip>Shelves: {method.fittings.fixedShelfJoin.type}</Chip>
        </div>
      </div>
    </div>
  );
}
