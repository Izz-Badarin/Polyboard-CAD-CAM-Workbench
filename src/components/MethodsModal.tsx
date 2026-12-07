import { useRef, useState } from "react";
import { Check, Copy, FileUp, Layers, Plus, Sparkles, Trash2, Upload, X } from "lucide-react";
import type {
  BackMountMode,
  Cabinet,
  EdgeBandingThickness,
  EdgeRuleMode,
  FittingLinkRule,
  FittingType,
  JointPriority,
  ManufacturingMethod,
  PlinthMode,
  Settings,
} from "../types";
import {
  DEFAULT_METHOD_ID,
  defaultManufacturingMethods,
  extractMethodFromCabinet,
  extractMethodFromProjectJson,
  type ImportedJsonMethodResult,
} from "../lib/polyboard";
import { uid } from "../lib/defaults";
import { Btn, Field, Num } from "./ui";

const JOINT_LABELS: { key: keyof ManufacturingMethod["fittings"]; label: string }[] = [
  { key: "topSide", label: "Top ↔ Sides" },
  { key: "bottomSide", label: "Bottom ↔ Sides" },
  { key: "divisionJoin", label: "Vertical Divisions" },
  { key: "fixedShelfJoin", label: "Fixed Row Shelves" },
];

export function MethodsModal({
  open,
  onClose,
  settings,
  onUpdateSettings,
  cabinets = [],
  selectedCabinetId = null,
  activeCabinetName,
  onApplyToCabinet,
  onApplyToAllCabinets,
  onSyncWorkshopSettings,
}: {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  onUpdateSettings: (fn: (s: Settings) => Settings) => void;
  cabinets?: Cabinet[];
  selectedCabinetId?: string | null;
  activeCabinetName?: string | null;
  onApplyToCabinet?: (methodId: string) => void;
  onApplyToAllCabinets?: (methodId: string) => void;
  onSyncWorkshopSettings?: (method: ManufacturingMethod) => void;
}) {
  const methods = settings.manufacturingMethods?.length ? settings.manufacturingMethods : defaultManufacturingMethods();
  const [selectedId, setSelectedId] = useState<string>(settings.activeMethodId || methods[0].id);
  const [notice, setNotice] = useState<string | null>(null);
  const [importRaw, setImportRaw] = useState<string | null>(null);
  const [importCabIdx, setImportCabIdx] = useState(0);
  const [importName, setImportName] = useState("");
  const [importPreview, setImportPreview] = useState<ImportedJsonMethodResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const active = methods.find((m) => m.id === selectedId) ?? methods[0];
  const isBuiltin = active.id === DEFAULT_METHOD_ID || !!active.builtin;
  const selectedCabinet = cabinets.find((c) => c.id === selectedCabinetId) ?? cabinets[0] ?? null;

  const updateMethod = (patch: Partial<ManufacturingMethod>) => {
    onUpdateSettings((s) => ({
      ...s,
      manufacturingMethods: (s.manufacturingMethods ?? defaultManufacturingMethods()).map((m) =>
        m.id === active.id ? { ...m, ...patch } : m,
      ),
    }));
  };

  const updateFitting = (jointKey: keyof ManufacturingMethod["fittings"], patch: Partial<FittingLinkRule>) => {
    updateMethod({
      fittings: {
        ...active.fittings,
        [jointKey]: { ...active.fittings[jointKey], ...patch },
      },
    });
  };

  const duplicateCurrent = () => {
    const copy: ManufacturingMethod = {
      ...JSON.parse(JSON.stringify(active)),
      id: `method-${uid()}`,
      name: `${active.name} Copy`,
      builtin: false,
    };
    onUpdateSettings((s) => ({
      ...s,
      manufacturingMethods: [...(s.manufacturingMethods ?? defaultManufacturingMethods()), copy],
    }));
    setSelectedId(copy.id);
    setNotice(`Cloned "${copy.name}".`);
  };

  const createBlank = () => {
    const created: ManufacturingMethod = {
      ...JSON.parse(JSON.stringify(defaultManufacturingMethods()[1])),
      id: `method-${uid()}`,
      name: `Custom Method ${methods.length}`,
      builtin: false,
    };
    onUpdateSettings((s) => ({
      ...s,
      manufacturingMethods: [...(s.manufacturingMethods ?? defaultManufacturingMethods()), created],
    }));
    setSelectedId(created.id);
  };

  const createFromSelectedCabinet = () => {
    const created = extractMethodFromCabinet(selectedCabinet, settings);
    onUpdateSettings((s) => ({
      ...s,
      manufacturingMethods: [...(s.manufacturingMethods ?? defaultManufacturingMethods()), created],
    }));
    setSelectedId(created.id);
    setNotice(`Saved "${created.name}" from ${selectedCabinet ? selectedCabinet.name : "current settings"}.`);
  };

  const handleJsonFilePick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const res = extractMethodFromProjectJson(text, undefined, 0);
      setImportRaw(text);
      setImportCabIdx(0);
      setImportName(res.method?.name ?? file.name.replace(/\.json$/i, ""));
      setImportPreview(res);
    } catch (err) {
      setImportPreview({
        method: null,
        cabinetNames: [],
        summary: "",
        error: err instanceof Error ? err.message : "Could not read JSON file",
      });
    }
  };

  const confirmJsonImport = (applyShopToo: boolean) => {
    if (!importRaw) return;
    const res = extractMethodFromProjectJson(importRaw, importName, importCabIdx);
    if (!res.method) {
      setImportPreview(res);
      return;
    }
    const created = res.method;
    onUpdateSettings((s) => ({
      ...s,
      manufacturingMethods: [...(s.manufacturingMethods ?? defaultManufacturingMethods()), created],
      activeMethodId: created.id,
    }));
    if (applyShopToo) {
      onSyncWorkshopSettings?.(created);
    }
    setSelectedId(created.id);
    setImportRaw(null);
    setImportPreview(null);
    setNotice(
      applyShopToo
        ? `Imported "${created.name}" & applied workshop thicknesses/boring settings.`
        : `Imported "${created.name}" into Methods.`,
    );
  };

  const deleteCurrent = () => {
    if (isBuiltin || methods.length <= 1) return;
    const nextList = methods.filter((m) => m.id !== active.id);
    onUpdateSettings((s) => ({
      ...s,
      activeMethodId: s.activeMethodId === active.id ? nextList[0].id : s.activeMethodId,
      manufacturingMethods: nextList,
    }));
    setSelectedId(nextList[0].id);
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-[960px] flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0b1322] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] px-5 py-3.5">
          <div>
            <h2 className="font-display text-[16px] font-bold text-ink-100 flex items-center gap-2">
              <Layers size={16} className="text-sky-600 dark:text-sky-400" /> Manufacturing Methods & Joint Rules
            </h2>
            <p className="text-[11.5px] text-ink-400">
              Capture cabinet construction into reusable Methods, import project JSON specs, and configure divider & boring alignment.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body Split: Left list + Right Editor */}
        <div className="grid flex-1 overflow-hidden md:grid-cols-[260px_1fr]">
          <div className="flex flex-col border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#08101c] p-3 space-y-2 overflow-y-auto">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-400">Presets ({methods.length})</span>
              <Btn size="sm" onClick={createBlank}><Plus size={11} /> New</Btn>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Btn
                size="sm"
                onClick={createFromSelectedCabinet}
                title={selectedCabinet ? `Save rules & thickness from ${selectedCabinet.name}` : "Save current workshop settings as a Method"}
              >
                <Sparkles size={11} /> From Cab
              </Btn>
              <Btn size="sm" onClick={() => fileInputRef.current?.click()} title="Import method template from a project or cabinet .json">
                <FileUp size={11} /> Import JSON
              </Btn>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  void handleJsonFilePick(file);
                }}
              />
            </div>

            <div className="space-y-1">
              {methods.map((m) => {
                const isSel = m.id === active.id;
                const isProjDef = settings.activeMethodId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      isSel
                        ? "border-sky-500/60 bg-sky-50 dark:border-sky-400/50 dark:bg-sky-500/12"
                        : "border-transparent hover:bg-white dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`truncate text-[12px] font-semibold ${isSel ? "text-sky-800 dark:text-sky-200" : "text-ink-100"}`}>
                        {m.name}
                      </span>
                      {isProjDef && (
                        <span className="rounded bg-sky-600/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-700 dark:text-sky-300">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-ink-400">
                      {m.structure.topPriority}/{m.structure.bottomPriority} · {m.structure.backMode} back
                      {m.workshopSettings ? ` · ${m.workshopSettings.bodyThk}mm` : ""}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="mt-auto flex items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-white/[0.06]">
              <Btn size="sm" onClick={duplicateCurrent}><Copy size={11} /> Clone</Btn>
              <Btn size="sm" variant="danger" disabled={isBuiltin || methods.length <= 1} onClick={deleteCurrent}>
                <Trash2 size={11} /> Delete
              </Btn>
            </div>
          </div>

          <div className="overflow-y-auto p-5 space-y-4">
            {notice && (
              <div className="flex items-center justify-between rounded-lg border border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-900 dark:text-emerald-200">
                <span>{notice}</span>
                <button type="button" onClick={() => setNotice(null)} className="text-[10.5px] underline opacity-80">Dismiss</button>
              </div>
            )}

            {importPreview && (
              <div className="rounded-xl border border-sky-500/40 bg-sky-50/90 dark:bg-sky-500/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[12px] font-bold text-sky-900 dark:text-sky-100">
                    <Upload size={13} /> Import Method from JSON
                  </span>
                  <button
                    type="button"
                    onClick={() => { setImportRaw(null); setImportPreview(null); }}
                    className="text-[11px] text-ink-400 hover:text-ink-100"
                  >
                    Cancel
                  </button>
                </div>
                {importPreview.error || !importPreview.method ? (
                  <p className="text-[11.5px] text-red-700 dark:text-red-300">{importPreview.error || "No valid method extracted."}</p>
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <Field label="Imported Method Name">
                        <input
                          className="inp !py-1.5 text-[12px]"
                          value={importName}
                          onChange={(e) => setImportName(e.target.value)}
                        />
                      </Field>
                      {importPreview.cabinetNames.length > 0 && (
                        <Field label="Reference Cabinet">
                          <select
                            className="inp !py-1.5 text-[12px]"
                            value={importCabIdx}
                            onChange={(e) => {
                              const idx = Number(e.target.value);
                              setImportCabIdx(idx);
                              if (importRaw) {
                                const updated = extractMethodFromProjectJson(importRaw, importName, idx);
                                setImportPreview(updated);
                              }
                            }}
                          >
                            {importPreview.cabinetNames.map((cn, idx) => (
                              <option key={idx} value={idx}>{cn}</option>
                            ))}
                          </select>
                        </Field>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-sky-900 dark:text-sky-200">{importPreview.summary}</p>
                    <div className="flex flex-wrap gap-2">
                      <Btn size="sm" onClick={() => confirmJsonImport(false)}>
                        <Plus size={12} /> Add Method Only
                      </Btn>
                      <Btn size="sm" variant="ok" onClick={() => confirmJsonImport(true)}>
                        <Check size={12} /> Add Method & Apply Shop Settings
                      </Btn>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Method Name">
                <input
                  className="inp !py-1.5 text-[12.5px]"
                  value={active.name}
                  disabled={isBuiltin}
                  onChange={(e) => updateMethod({ name: e.target.value })}
                />
              </Field>
              <Field label="Description">
                <input
                  className="inp !py-1.5 text-[12.5px]"
                  value={active.description ?? ""}
                  disabled={isBuiltin}
                  onChange={(e) => updateMethod({ description: e.target.value })}
                />
              </Field>
            </div>

            {isBuiltin && (
              <div className="rounded-lg border border-sky-500/30 bg-sky-50 dark:bg-sky-500/10 px-3 py-2 text-[11.5px] text-sky-800 dark:text-sky-200">
                <b>{active.name}</b> is a built-in preset. Click <b>Clone</b> on the left to customize its rules freely.
              </div>
            )}

            {active.workshopSettings && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/35 bg-cyan-50/75 dark:bg-cyan-500/10 px-3.5 py-2.5">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-900 dark:text-cyan-200">
                    Workshop Sheet & Boring Spec
                  </div>
                  <div className="font-mono text-[11px] text-ink-300">
                    {active.workshopSettings.bodyThk}mm {active.workshopSettings.plyName || "carcass"} · {active.workshopSettings.mdfThk}mm MDF ·{" "}
                    {active.workshopSettings.backThk}mm back · divDeduct {active.workshopSettings.dividerDeduct}mm · boring{" "}
                    {active.workshopSettings.shelfHoleCenter}/{active.workshopSettings.shelfHoleSpacing}×{active.workshopSettings.shelfHolesPerSide} ·{" "}
                    {active.workshopSettings.mdfSheet}
                  </div>
                </div>
                {onSyncWorkshopSettings && (
                  <Btn
                    size="sm"
                    variant="ok"
                    onClick={() => {
                      onSyncWorkshopSettings(active);
                      setNotice(`Applied ${active.name} board thicknesses & boring pattern to Settings.`);
                    }}
                  >
                    <Check size={12} /> Apply Shop Settings
                  </Btn>
                )}
              </div>
            )}

            {/* Section 1: Structure & Priorities */}
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-ink-950/50 p-3.5 space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-200">Carcass Joint Priorities & Back Mounting</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Top Panel Priority">
                  <select
                    className="inp !py-1.5 text-[12px]"
                    disabled={isBuiltin}
                    value={active.structure.topPriority}
                    onChange={(e) => updateMethod({ structure: { ...active.structure, topPriority: e.target.value as JointPriority } })}
                  >
                    <option value="overpass">Overpass (Top over Sides)</option>
                    <option value="underpass">Underpass (Between Sides)</option>
                  </select>
                </Field>
                <Field label="Bottom Panel Priority">
                  <select
                    className="inp !py-1.5 text-[12px]"
                    disabled={isBuiltin}
                    value={active.structure.bottomPriority}
                    onChange={(e) => updateMethod({ structure: { ...active.structure, bottomPriority: e.target.value as JointPriority } })}
                  >
                    <option value="overpass">Overpass (Sides on Bottom)</option>
                    <option value="underpass">Underpass (Between Sides)</option>
                  </select>
                </Field>
                <Field label="Plinth / Kick Construction">
                  <select
                    className="inp !py-1.5 text-[12px]"
                    disabled={isBuiltin}
                    value={active.structure.plinthMode}
                    onChange={(e) => updateMethod({ structure: { ...active.structure, plinthMode: e.target.value as PlinthMode } })}
                  >
                    <option value="separate-box">Separate Plinth Box</option>
                    <option value="integrated-sides">Extended Side Panels</option>
                    <option value="legs">Adjustable Plastic Legs</option>
                  </select>
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Back Panel Mounting">
                  <select
                    className="inp !py-1.5 text-[12px]"
                    disabled={isBuiltin}
                    value={active.structure.backMode}
                    onChange={(e) => updateMethod({ structure: { ...active.structure, backMode: e.target.value as BackMountMode } })}
                  >
                    <option value="applied">Applied (Plant-on Rear)</option>
                    <option value="grooved">Grooved (8–10mm Dado)</option>
                    <option value="rabbeted">Rabbeted (Rebate)</option>
                    <option value="inset">Inset Flush</option>
                  </select>
                </Field>
                <Field label="Back Groove Depth (mm)">
                  <Num
                    min={4}
                    max={14}
                    value={active.structure.backGrooveDepthMm}
                    onChange={(v) => !isBuiltin && updateMethod({ structure: { ...active.structure, backGrooveDepthMm: Math.max(4, Math.min(14, Math.round(v))) } })}
                  />
                </Field>
                <Field label="Back Wall Clearance (mm)">
                  <Num
                    min={0}
                    max={40}
                    value={active.structure.backRearClearanceMm}
                    onChange={(v) => !isBuiltin && updateMethod({ structure: { ...active.structure, backRearClearanceMm: Math.max(0, Math.min(40, Math.round(v))) } })}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-slate-200/80 dark:border-white/[0.06] pt-2.5 sm:grid-cols-3 items-center">
                <label className="flex items-center gap-2 text-[11.5px] text-ink-200 cursor-pointer">
                  <input
                    type="checkbox"
                    className="chk"
                    disabled={isBuiltin}
                    checked={active.structure.dividerOppositeSideL !== false}
                    onChange={(e) =>
                      updateMethod({ structure: { ...active.structure, dividerOppositeSideL: e.target.checked } })
                    }
                  />
                  <span>Dividers opposite Side L</span>
                </label>
                <label className="flex items-center gap-2 text-[11.5px] text-ink-200 cursor-pointer">
                  <input
                    type="checkbox"
                    className="chk"
                    disabled={isBuiltin}
                    checked={active.structure.dividerCenterY !== false}
                    onChange={(e) =>
                      updateMethod({ structure: { ...active.structure, dividerCenterY: e.target.checked } })
                    }
                  />
                  <span>Center shelf holes on divider</span>
                </label>
                <Field label="Short Divider < mm">
                  <Num
                    min={80}
                    max={1000}
                    value={active.structure.shortDividerThresholdMm ?? 330}
                    onChange={(v) =>
                      !isBuiltin &&
                      updateMethod({
                        structure: { ...active.structure, shortDividerThresholdMm: Math.max(80, Math.min(1000, Math.round(v))) },
                      })
                    }
                  />
                </Field>
              </div>
            </div>

            {/* Section 2: Edge Banding */}
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-ink-950/50 p-3.5 space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-200">Edge Banding Defaults</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Automatic Banding Rule">
                  <select
                    className="inp !py-1.5 text-[12px]"
                    disabled={isBuiltin}
                    value={active.edgeRules}
                    onChange={(e) => updateMethod({ edgeRules: e.target.value as EdgeRuleMode })}
                  >
                    <option value="allSides">All 4 Sides (Moisture Seal)</option>
                    <option value="visibleSidesAndFront">Exposed / Visible Edges</option>
                    <option value="carcassFrontOnly">Front Edge Only</option>
                  </select>
                </Field>
                <Field label="Default Tape Gauge (mm)">
                  <select
                    className="inp !py-1.5 text-[12px]"
                    disabled={isBuiltin}
                    value={active.edgeThicknessMm}
                    onChange={(e) => updateMethod({ edgeThicknessMm: Number(e.target.value) as EdgeBandingThickness })}
                  >
                    <option value={0.4}>0.4 mm PVC Tape</option>
                    <option value={1}>1.0 mm ABS Tape</option>
                    <option value={2}>2.0 mm Heavy Edge</option>
                  </select>
                </Field>
              </div>
            </div>

            {/* Section 3: Fitting Links */}
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-ink-950/50 p-3.5 space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-200">Joint Hardware & CNC Boring Links</div>
              <div className="overflow-x-auto">
                <table className="tbl w-full text-[11.5px]">
                  <thead>
                    <tr>
                      <th>Joint</th>
                      <th>Connector</th>
                      <th>Count Rule</th>
                      <th className="text-right">Inset (mm)</th>
                      <th className="text-right">Pitch (mm)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {JOINT_LABELS.map(({ key, label }) => {
                      const rule = active.fittings[key];
                      return (
                        <tr key={key}>
                          <td className="font-medium text-ink-100">{label}</td>
                          <td>
                            <select
                              className="inp !py-1 !px-1.5 text-[11px]"
                              disabled={isBuiltin}
                              value={rule.type}
                              onChange={(e) => updateFitting(key, { type: e.target.value as FittingType })}
                            >
                              <option value="none">None</option>
                              <option value="minifix">Minifix Cam-Lock + Dowel</option>
                              <option value="dowel">Wood Dowel (Ø8mm)</option>
                              <option value="confirmat">Confirmat Screw (Ø5mm)</option>
                              <option value="cabineo">Lamello Cabineo 12</option>
                            </select>
                          </td>
                          <td>
                            <select
                              className="inp !py-1 !px-1.5 text-[11px]"
                              disabled={isBuiltin || rule.type === "none"}
                              value={rule.countRule}
                              onChange={(e) => updateFitting(key, { countRule: e.target.value as FittingLinkRule["countRule"] })}
                            >
                              <option value="auto">Auto by Depth</option>
                              <option value="2">2 per Edge</option>
                              <option value="3">3 per Edge</option>
                              <option value="pitch32">32mm Pitch Step</option>
                            </select>
                          </td>
                          <td className="text-right">
                            <Num
                              className="!w-[64px] !py-1 !px-1.5 ml-auto"
                              min={18}
                              max={120}
                              value={rule.edgeInsetMm}
                              onChange={(v) => !isBuiltin && updateFitting(key, { edgeInsetMm: Math.max(18, Math.round(v)) })}
                            />
                          </td>
                          <td className="text-right">
                            <Num
                              className="!w-[68px] !py-1 !px-1.5 ml-auto"
                              min={32}
                              max={480}
                              value={rule.pitchMm ?? 128}
                              onChange={(v) => !isBuiltin && updateFitting(key, { pitchMm: Math.max(32, Math.round(v)) })}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#08101c] px-5 py-3">
          <div className="text-[11.5px] text-ink-400">
            Selected Method: <b className="text-ink-100">{active.name}</b>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onApplyToCabinet && activeCabinetName && (
              <Btn
                size="sm"
                onClick={() => {
                  onApplyToCabinet(active.id);
                  onClose();
                }}
              >
                <Check size={12} /> Apply to {activeCabinetName}
              </Btn>
            )}
            {onApplyToAllCabinets && (
              <Btn
                size="sm"
                variant="ok"
                onClick={() => {
                  onUpdateSettings((s) => ({ ...s, activeMethodId: active.id }));
                  onApplyToAllCabinets(active.id);
                  onClose();
                }}
              >
                <Check size={12} /> Set Project Default & Apply All
              </Btn>
            )}
            <Btn size="sm" variant="ghost" onClick={onClose}>
              Close
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

