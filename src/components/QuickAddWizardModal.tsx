import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from "lucide-react";
import type { Cabinet, ColumnSpec, DoorSpec, Settings } from "../types";
import {
  AVAILABLE_DRAWER_DEPTHS,
  mkColumn,
  mkDoor,
  mkDrawer,
  nextCopyName,
  recommendedShelves,
  slideDepthForCabinet,
  TYPE_META,
  uid,
} from "../lib/defaults";
import { boxHeight, carcassDepth } from "../lib/model";
import {
  CATALOG_CATEGORIES,
  CATALOG_PRESETS,
  type CatalogCategory,
  evenDrawerHeights,
  proportionedKitchenDrawerHeights,
} from "../lib/catalog";
import { CatalogThumb } from "./CatalogThumb";
import { CabinetFaceSchematic } from "./CabinetFaceSchematic";
import { Btn, Field, Num } from "./ui";

type FrontChoice =
  | "preset"
  | "drawers-2"
  | "drawers-3"
  | "drawers-4"
  | "mdf-double"
  | "mdf-single"
  | "glass-double"
  | "hidden-3"
  | "rail"
  | "open";

export function QuickAddWizardModal({
  open,
  onClose,
  existingCabinets,
  settings,
  onCreateCabinet,
}: {
  open: boolean;
  onClose: () => void;
  existingCabinets: Cabinet[];
  settings: Settings;
  onCreateCabinet: (cab: Cabinet) => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [category, setCategory] = useState<CatalogCategory | "all">("base");
  const [presetId, setPresetId] = useState<string>(CATALOG_PRESETS[0].id);
  const [width, setWidth] = useState<number>(CATALOG_PRESETS[0].defaultDims[0]);
  const [height, setHeight] = useState<number>(CATALOG_PRESETS[0].defaultDims[1]);
  const [depth, setDepth] = useState<number>(CATALOG_PRESETS[0].defaultDims[2]);
  const [qty, setQty] = useState<number>(1);
  const [name, setName] = useState<string>(CATALOG_PRESETS[0].name);
  const [isKitchen, setIsKitchen] = useState<boolean>(CATALOG_PRESETS[0].defaultKitchen);
  const [hasToeKick, setHasToeKick] = useState<boolean>(CATALOG_PRESETS[0].defaultToeKick);
  const [frontChoice, setFrontChoice] = useState<FrontChoice>("preset");
  const [shelves, setShelves] = useState<number>(1);
  const [finish, setFinish] = useState<"white" | "oak">(settings.mdfFinish ?? "white");

  const preset = useMemo(
    () => CATALOG_PRESETS.find((p) => p.id === presetId) ?? CATALOG_PRESETS[0],
    [presetId],
  );

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setFrontChoice("preset");
  }, [open]);

  const selectPreset = (id: string) => {
    const p = CATALOG_PRESETS.find((item) => item.id === id);
    if (!p) return;
    setPresetId(p.id);
    setWidth(p.defaultDims[0]);
    setHeight(p.defaultDims[1]);
    setDepth(p.defaultDims[2]);
    setIsKitchen(p.defaultKitchen);
    setHasToeKick(p.defaultToeKick);
    setName(p.name);
    setFrontChoice("preset");
  };

  const draftCabinet = useMemo<Cabinet>(() => {
    const base = preset.build(
      {
        width,
        height,
        depth,
        name,
        qty,
        isKitchen,
        hasToeKick,
        doorFinish: finish,
      },
      settings,
    );

    if (frontChoice === "preset") {
      return base;
    }

    const BH = boxHeight(base, settings);
    const netDepth = carcassDepth(base, settings);
    const slideRaw = slideDepthForCabinet(netDepth, base.isKitchen);
    const slideCm = AVAILABLE_DRAWER_DEPTHS.includes(slideRaw) ? slideRaw : 45;

    const mkDoorSpec = (type: DoorSpec["type"], material: DoorSpec["material"]) =>
      mkDoor(type, { material, finish, mdfThk: settings.mdfThk });

    let col: ColumnSpec = mkColumn({ shelves: Math.max(0, shelves) });
    let hasFronts = true;

    if (frontChoice === "open") {
      col = mkColumn({ shelves: Math.max(0, shelves) });
      hasFronts = false;
    } else if (frontChoice === "drawers-2" || frontChoice === "drawers-3" || frontChoice === "drawers-4") {
      const cnt = frontChoice === "drawers-2" ? 2 : frontChoice === "drawers-3" ? 3 : 4;
      const hs = base.isKitchen ? proportionedKitchenDrawerHeights(BH, cnt) : evenDrawerHeights(BH, cnt);
      col = mkColumn({
        drawers: hs.map((fh) => mkDrawer(fh, { slideDepthCm: slideCm, frontMdf: true })),
      });
    } else if (frontChoice === "mdf-double" || frontChoice === "mdf-single" || frontChoice === "glass-double") {
      const door =
        frontChoice === "mdf-double"
          ? mkDoorSpec("double", "mdf")
          : frontChoice === "mdf-single"
            ? mkDoorSpec("single", "mdf")
            : mkDoorSpec("double", "glass");
      col = mkColumn({ shelves: Math.max(0, shelves), door });
    } else if (frontChoice === "hidden-3") {
      const bankH = Math.min(540, Math.round(BH * 0.45));
      col = mkColumn({
        shelves: Math.max(1, shelves),
        splitter: true,
        splitterShelves: Math.max(1, shelves),
        door: mkDoorSpec(width >= 550 ? "double" : "single", "mdf"),
        drawers: evenDrawerHeights(bankH, 3).map((fh) =>
          mkDrawer(fh, { slideDepthCm: slideCm, hidden: true, frontMdf: true }),
        ),
      });
    } else if (frontChoice === "rail") {
      col = mkColumn({
        rail: "suits",
        railShelf: true,
        railShelfMode: "auto",
        door: mkDoorSpec(width >= 550 ? "double" : "single", "mdf"),
      });
    }

    return {
      ...base,
      hasFronts,
      rows: [{ id: uid(), h: BH, columns: [col] }],
    };
  }, [preset, width, height, depth, name, qty, isKitchen, hasToeKick, finish, frontChoice, shelves, settings]);

  if (!open) return null;

  const filteredPresets =
    category === "all" ? CATALOG_PRESETS : CATALOG_PRESETS.filter((p) => p.category === category);

  const handleFinish = () => {
    const taken = existingCabinets.map((c) => c.name);
    const finalName = taken.includes(draftCabinet.name) ? nextCopyName(draftCabinet.name, taken) : draftCabinet.name;
    onCreateCabinet({ ...draftCabinet, name: finalName });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 dark:bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wizard-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0a111c] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.07] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
              <Sparkles size={16} />
            </div>
            <div>
              <h2 id="wizard-title" className="font-display text-[15px] font-bold text-ink-100">
                Guided Kitchen & Wardrobe Builder
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-ink-400">
                <span className={step === 1 ? "text-amber-700 dark:text-amber-300 font-semibold" : ""}>1. Role & Preset</span>
                <span>·</span>
                <span className={step === 2 ? "text-amber-700 dark:text-amber-300 font-semibold" : ""}>2. Size & Rules</span>
                <span>·</span>
                <span className={step === 3 ? "text-amber-700 dark:text-amber-300 font-semibold" : ""}>3. Interior & Preview</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
            aria-label="Close guided builder"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {CATALOG_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                      category === cat.id
                        ? "border-amber-500/50 bg-amber-glow text-slate-950 font-semibold"
                        : "border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-ink-900/70 text-ink-200 hover:text-ink-100"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredPresets.map((p) => {
                  const active = p.id === presetId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectPreset(p.id)}
                      className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                        active
                          ? "border-amber-500/60 bg-amber-50 dark:bg-amber-400/10"
                          : "border-slate-200 dark:border-white/[0.07] bg-slate-50/80 dark:bg-ink-950/60 hover:border-slate-300 dark:hover:border-white/20"
                      }`}
                    >
                      <CatalogThumb kind={p.preview} className="h-12 w-10" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12.5px] font-semibold text-ink-100">{p.name}</div>
                        <div className="truncate text-[11px] text-ink-400">{p.subtitle}</div>
                        <div className="mt-1 font-mono text-[10.5px] tabular-nums text-sky-700 dark:text-cyan-300">
                          {p.defaultDims[0]}×{p.defaultDims[1]}×{p.defaultDims[2]}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-ink-950/60 p-3">
                <CatalogThumb kind={preset.preview} className="h-12 w-10" />
                <div>
                  <div className="text-[13px] font-semibold text-ink-100">{preset.name}</div>
                  <div className="text-[11.5px] text-ink-400">{preset.subtitle}</div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Cabinet name">
                  <input
                    className="inp"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={preset.name}
                  />
                </Field>
                <Field label="Quantity">
                  <Num min={1} value={qty} onChange={(v) => setQty(Math.max(1, Math.round(v)))} />
                </Field>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <Field label="Width (mm)">
                  <Num min={120} value={width} onChange={(v) => setWidth(Math.max(120, Math.round(v)))} />
                </Field>
                <Field label="Height (mm)">
                  <Num min={120} value={height} onChange={(v) => setHeight(Math.max(120, Math.round(v)))} />
                </Field>
                <Field label="Depth (mm)">
                  <Num min={100} value={depth} onChange={(v) => setDepth(Math.max(100, Math.round(v)))} />
                </Field>
              </div>

              <div>
                <div className="field-label">Standard Widths (one click)</div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(new Set([...preset.quickWidths, 450, 600, 800, 900])).sort((a, b) => a - b).map((qw) => (
                    <button
                      key={qw}
                      type="button"
                      onClick={() => setWidth(qw)}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[11.5px] tabular-nums transition-colors ${
                        width === qw
                          ? "border-amber-500 bg-amber-glow text-slate-950 font-semibold"
                          : "border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-ink-900 text-ink-200 hover:text-ink-100"
                      }`}
                    >
                      {qw} mm
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 ${isKitchen ? "border-emerald-500/45 bg-emerald-50 dark:border-emerald-400/40 dark:bg-emerald-400/10" : "border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-ink-950/60"}`}>
                  <div>
                    <div className="text-[12.5px] font-semibold text-ink-100">Kitchen Mode</div>
                    <div className="text-[11px] text-ink-400">Auto 450/500mm slides & kitchen drawer rules</div>
                  </div>
                  <input type="checkbox" className="chk" checked={isKitchen} onChange={(e) => setIsKitchen(e.target.checked)} />
                </label>

                <label className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 ${hasToeKick && TYPE_META[preset.type].kick ? "border-amber-500/45 bg-amber-50 dark:border-amber-400/40 dark:bg-amber-400/10" : "border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-ink-950/60"}`}>
                  <div>
                    <div className="text-[12.5px] font-semibold text-ink-100">Toe Kick ({settings.kickHeight} mm)</div>
                    <div className="text-[11px] text-ink-400">
                      {TYPE_META[preset.type].kick ? "Recessed plinth under carcass" : "Wall unit — no toe kick"}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    className="chk"
                    disabled={!TYPE_META[preset.type].kick}
                    checked={hasToeKick && TYPE_META[preset.type].kick}
                    onChange={(e) => setHasToeKick(e.target.checked)}
                  />
                </label>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-5 md:grid-cols-[1fr_290px]">
              <div className="space-y-4">
                <div>
                  <div className="field-label">Fronts & Interior Configuration</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      ["preset", `Preset (${preset.name.split(" ")[0]})`],
                      ["drawers-2", "2 Deep Drawers"],
                      ["drawers-3", "3 Kitchen Drawers"],
                      ["drawers-4", "4 Drawers"],
                      ["mdf-double", "Double MDF Doors"],
                      ["mdf-single", "Single MDF Door"],
                      ["glass-double", "Glass Display Doors"],
                      ["hidden-3", "Door + 3 Inner Drawers"],
                      ["rail", "Wardrobe Rail + Shelf"],
                      ["open", "Open Shelves Only"],
                    ] as const).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setFrontChoice(val);
                          if (val === "mdf-double" || val === "mdf-single" || val === "glass-double" || val === "open" || val === "hidden-3") {
                            setShelves(Math.max(1, recommendedShelves(Math.max(200, height - (hasToeKick ? settings.kickHeight : 0)), settings)));
                          }
                        }}
                        className={`rounded-lg border px-2.5 py-2 text-left text-[11.5px] font-medium transition-colors ${
                          frontChoice === val
                            ? "border-amber-500/60 bg-amber-glow text-slate-950 font-semibold"
                            : "border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-ink-950/60 text-ink-200 hover:border-slate-300 dark:hover:border-white/25"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {frontChoice !== "preset" && frontChoice !== "drawers-2" && frontChoice !== "drawers-3" && frontChoice !== "drawers-4" && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Interior Shelves">
                      <Num min={0} max={12} value={shelves} onChange={(v) => setShelves(Math.max(0, Math.round(v)))} />
                    </Field>
                    <Field label="Front Finish">
                      <select className="inp" value={finish} onChange={(e) => setFinish(e.target.value as "white" | "oak")}>
                        <option value="white">White Matt MDF</option>
                        <option value="oak">Oak Veneer (banded)</option>
                      </select>
                    </Field>
                  </div>
                )}

                {frontChoice === "preset" && (
                  <Field label="Front Finish">
                    <select className="inp" value={finish} onChange={(e) => setFinish(e.target.value as "white" | "oak")}>
                      <option value="white">White Matt MDF</option>
                      <option value="oak">Oak Veneer (banded)</option>
                    </select>
                  </Field>
                )}
              </div>

              <div className="space-y-2">
                <CabinetFaceSchematic cabinet={draftCabinet} settings={settings} />
                <div className="rounded-lg border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-ink-950/60 px-3 py-2 text-[11px] font-mono tabular-nums text-ink-300">
                  {draftCabinet.name} · {draftCabinet.width}×{draftCabinet.height}×{draftCabinet.depth} mm
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-ink-950/70 px-5 py-3">
          <Btn variant="ghost" onClick={step === 1 ? onClose : () => setStep((s) => (s === 3 ? 2 : 1))}>
            {step === 1 ? (
              "Cancel"
            ) : (
              <>
                <ArrowLeft size={14} /> Back
              </>
            )}
          </Btn>

          <div className="flex items-center gap-2">
            {step < 3 ? (
              <Btn variant="ok" onClick={() => setStep((s) => (s === 1 ? 2 : 3))}>
                Next <ArrowRight size={14} />
              </Btn>
            ) : (
              <Btn variant="ok" onClick={handleFinish}>
                <Check size={14} /> Create & Open in Studio
              </Btn>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
