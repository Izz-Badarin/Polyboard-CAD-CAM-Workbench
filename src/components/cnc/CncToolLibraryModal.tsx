import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Copy, Download, Upload, Wrench, X } from "lucide-react";
import type { ExtendedToolType, MachineToolProfile, MachineToolSlot, PartMaterial, Settings } from "../../types";
import { exportToolLibraryJson, importToolLibraryJson } from "../../lib/atcTools";
import { downloadRaw } from "../../lib/export";
import { Btn } from "../ui";

const TOOL_SHAPES: { value: ExtendedToolType; label: string; kind: "router" | "drill" }[] = [
  { value: "end-mill", label: "End Mill", kind: "router" },
  { value: "compression", label: "Compression Spiral", kind: "router" },
  { value: "downcut", label: "Downcut Spiral", kind: "router" },
  { value: "upcut", label: "Upcut Spiral", kind: "router" },
  { value: "grooving-cutter", label: "Grooving Cutter", kind: "router" },
  { value: "v-bit", label: "V-Bit / Engraver", kind: "router" },
  { value: "ball-nose", label: "Ball Nose", kind: "router" },
  { value: "roundover", label: "Roundover", kind: "router" },
  { value: "drill", label: "Brad-Point / Twist Drill", kind: "drill" },
  { value: "hinge-boring", label: "Hinge Cup Boring (Ø35mm)", kind: "drill" },
];

const MATERIALS: PartMaterial[] = ["plywood", "mdf", "back"];

export function CncToolLibraryModal({
  open,
  onClose,
  profile,
  settings,
  onUpdateSettings,
}: {
  open: boolean;
  onClose: () => void;
  profile: MachineToolProfile | undefined;
  settings: Settings;
  onUpdateSettings: (next: Settings) => void;
}) {
  const [selectedSlot, setSelectedSlot] = useState<number>(profile?.activeCutToolNumber || 4);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open || !profile) return null;

  const tools = profile.tools;
  const activeTool = tools.find((t) => t.toolNumber === selectedSlot) ?? tools[0];

  const updateTool = (toolNumber: number, patch: Partial<MachineToolSlot>) => {
    const nextTools = tools.map((t) => (t.toolNumber === toolNumber ? { ...t, ...patch } : t));
    const isActiveCut = toolNumber === profile.activeCutToolNumber;
    onUpdateSettings({
      ...settings,
      machineProfiles: (settings.machineProfiles ?? []).map((p) =>
        p.id === profile.id
          ? {
              ...p,
              customConfigured: true,
              tools: nextTools,
              ...(isActiveCut && patch.diameter != null ? { toolDiameter: patch.diameter } : {}),
              ...(isActiveCut && patch.maxStepDown != null ? { maxStepDown: patch.maxStepDown } : {}),
              ...(isActiveCut && patch.feedRate != null ? { feedRate: patch.feedRate } : {}),
              ...(isActiveCut && patch.plungeRate != null ? { plungeRate: patch.plungeRate } : {}),
              ...(isActiveCut && patch.spindleSpeed != null ? { spindleSpeed: patch.spindleSpeed } : {}),
            }
          : p,
      ),
    });
  };

  const duplicateToEmptySlot = (source: MachineToolSlot) => {
    const empty = tools.find((t) => !t.enabled || !t.name.trim());
    if (!empty) {
      setStatusMsg("All 12 ATC slots are occupied. Select a slot to edit or overwrite.");
      return;
    }
    updateTool(empty.toolNumber, {
      ...source,
      toolNumber: empty.toolNumber,
      toolId: `TL-${String(empty.toolNumber).padStart(2, "0")}`,
      name: `${source.name} (Copy)`,
      enabled: true,
    });
    setSelectedSlot(empty.toolNumber);
    setStatusMsg(`Copied ${source.name} into slot T${empty.toolNumber}.`);
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = importToolLibraryJson(text);
    if (res.error || !res.tools.length) {
      setStatusMsg(`Import failed: ${res.error ?? "Invalid file"}`);
      return;
    }
    onUpdateSettings({
      ...settings,
      machineProfiles: (settings.machineProfiles ?? []).map((p) =>
        p.id === profile.id ? { ...p, customConfigured: true, tools: res.tools } : p,
      ),
    });
    setStatusMsg(`Imported ${res.tools.filter((t) => t.enabled).length} enabled tools into ${profile.name}.`);
  };

  return createPortal(
    <div className="fixed inset-0 z-[145] flex items-center justify-center bg-slate-900/75 dark:bg-[#05080f]/85 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="12-Tool ATC Library">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-[6px] border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-[#0b121e] shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#09101a] px-4 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Wrench size={16} className="text-sky-600 dark:text-sky-400 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-ink-100">ATC Tool Library · {profile.name}</h2>
              <p className="text-[11px] text-ink-400">12 Automatic Tool Changer Slots · Diameter, Cutting Length, Speeds &amp; Feeds</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { void handleImportFile(e.target.files?.[0]); e.target.value = ""; }} />
            <Btn size="sm" onClick={() => fileRef.current?.click()}><Upload size={12} /> Import JSON</Btn>
            <Btn size="sm" onClick={() => {
              const json = exportToolLibraryJson(tools, profile.name);
              downloadRaw(`${profile.name.replace(/[^\w.-]+/g, "_")}-tools.json`, json, "application/json");
              setStatusMsg("Tool library JSON exported.");
            }}><Download size={12} /> Export JSON</Btn>
            <Btn size="sm" variant="ghost" onClick={onClose} ariaLabel="Close Tool Library"><X size={15} /></Btn>
          </div>
        </div>

        {statusMsg && (
          <div className="border-b border-sky-500/30 bg-sky-50 dark:bg-sky-400/[0.08] px-4 py-1.5 text-[11px] text-sky-900 dark:text-sky-100" role="status">
            {statusMsg}
          </div>
        )}

        <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
          {/* Tool Rack T1..T12 */}
          <div className="md:w-80 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#09101a] overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/[0.05]">
            {tools.map((tool) => {
              const isSel = activeTool?.toolNumber === tool.toolNumber;
              return (
                <div
                  key={tool.toolNumber}
                  onClick={() => setSelectedSlot(tool.toolNumber)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedSlot(tool.toolNumber); } }}
                  className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer ${
                    isSel ? "bg-sky-500/[0.1] dark:bg-sky-400/[0.12]" : "hover:bg-slate-100 dark:hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-[3px] border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-black/30 px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-100">
                        T{tool.toolNumber}
                      </span>
                      <span className={`truncate text-[11.5px] font-medium ${tool.enabled ? "text-ink-100" : "text-ink-500 line-through"}`}>
                        {tool.name || `Empty Slot ${tool.toolNumber}`}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-ink-400 tabular-nums">
                      {tool.diameter > 0 ? `Ø${tool.diameter}mm · ${tool.toolShape} · ${tool.spindleSpeed} RPM` : "Unconfigured"}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    className="chk !h-3.5 !w-3.5 shrink-0"
                    checked={tool.enabled}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateTool(tool.toolNumber, { enabled: e.target.checked })}
                    aria-label={`Enable T${tool.toolNumber}`}
                  />
                </div>
              );
            })}
          </div>

          {/* Selected Tool Detail Editor */}
          {activeTool && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-[4px] bg-sky-600 dark:bg-sky-400 px-2 py-0.5 font-mono text-xs font-bold text-white dark:text-slate-950">
                      Slot T{activeTool.toolNumber}
                    </span>
                    <h3 className="text-sm font-semibold text-ink-100">{activeTool.name || "Empty ATC Slot"}</h3>
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-400">
                    {activeTool.toolNumber === profile.activeCutToolNumber ? "Default Profile Cut Tool" : activeTool.toolNumber === profile.activeDrillToolNumber ? "Default Drill Tool" : "Assigned per-operation or auto-matched"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Btn size="sm" onClick={() => duplicateToEmptySlot(activeTool)}><Copy size={12} /> Duplicate to Free Slot</Btn>
                  <Btn size="sm" variant={activeTool.enabled ? "ok" : "default"} onClick={() => updateTool(activeTool.toolNumber, { enabled: !activeTool.enabled })}>
                    {activeTool.enabled ? "Enabled" : "Disabled"}
                  </Btn>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="text-[10.5px] text-ink-400">Tool Name
                  <input className="inp mt-1" value={activeTool.name} onChange={(e) => updateTool(activeTool.toolNumber, { name: e.target.value })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Tool ID
                  <input className="inp mt-1 font-mono" value={activeTool.toolId ?? `TL-${String(activeTool.toolNumber).padStart(2, "0")}`} onChange={(e) => updateTool(activeTool.toolNumber, { toolId: e.target.value })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Tool Geometry Type
                  <select
                    className="inp mt-1"
                    value={activeTool.toolShape}
                    onChange={(e) => {
                      const shape = e.target.value as ExtendedToolType;
                      const found = TOOL_SHAPES.find((s) => s.value === shape);
                      updateTool(activeTool.toolNumber, { toolShape: shape, kind: found?.kind ?? "router" });
                    }}
                  >
                    {TOOL_SHAPES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </label>

                <label className="text-[10.5px] text-ink-400">Diameter (mm)
                  <input type="number" className="inp mt-1 font-mono" min={0.5} step={0.1} value={activeTool.diameter} onChange={(e) => updateTool(activeTool.toolNumber, { diameter: Number(e.target.value) || 0 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Cutting / Flute Length (mm)
                  <input type="number" className="inp mt-1 font-mono" min={1} step={1} value={activeTool.cuttingLength ?? 25} onChange={(e) => updateTool(activeTool.toolNumber, { cuttingLength: Number(e.target.value) || 25 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Overall Length (mm)
                  <input type="number" className="inp mt-1 font-mono" min={10} step={1} value={activeTool.overallLength ?? 70} onChange={(e) => updateTool(activeTool.toolNumber, { overallLength: Number(e.target.value) || 70 })} />
                </label>

                <label className="text-[10.5px] text-ink-400">Spindle Speed (RPM)
                  <input type="number" className="inp mt-1 font-mono" min={0} step={500} value={activeTool.spindleSpeed} onChange={(e) => updateTool(activeTool.toolNumber, { spindleSpeed: Number(e.target.value) || 0 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Feed Rate (mm/min)
                  <input type="number" className="inp mt-1 font-mono" min={0} step={100} value={activeTool.feedRate} onChange={(e) => updateTool(activeTool.toolNumber, { feedRate: Number(e.target.value) || 0 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Plunge Rate (mm/min)
                  <input type="number" className="inp mt-1 font-mono" min={0} step={100} value={activeTool.plungeRate} onChange={(e) => updateTool(activeTool.toolNumber, { plungeRate: Number(e.target.value) || 0 })} />
                </label>

                <label className="text-[10.5px] text-ink-400">Max Step-Down (mm)
                  <input type="number" className="inp mt-1 font-mono" min={0.5} step={0.5} value={activeTool.maxStepDown} onChange={(e) => updateTool(activeTool.toolNumber, { maxStepDown: Number(e.target.value) || 0 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Step-Over (%)
                  <input type="number" className="inp mt-1 font-mono" min={5} max={100} step={5} value={activeTool.stepOverPercent} onChange={(e) => updateTool(activeTool.toolNumber, { stepOverPercent: Number(e.target.value) || 40 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Tool Holder / Collet Info
                  <input className="inp mt-1" placeholder="e.g. ISO30 ER32 Collet" value={activeTool.holderInfo ?? ""} onChange={(e) => updateTool(activeTool.toolNumber, { holderInfo: e.target.value })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Rotation Direction
                  <select className="inp mt-1 font-mono" value={activeTool.rotationDir ?? "CW"} onChange={(e) => updateTool(activeTool.toolNumber, { rotationDir: e.target.value === "CCW" ? "CCW" : "CW" })}>
                    <option value="CW">CW (M3 Standard)</option>
                    <option value="CCW">CCW (M4 Reverse)</option>
                  </select>
                </label>
                <div className="sm:col-span-3 rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/25 px-3 py-1.5 font-mono text-[10px] text-ink-300 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Syntec PostP emit: <strong className="text-sky-700 dark:text-sky-300">(TOOL NUMBER:{activeTool.toolNumber}) ({(activeTool.name || `Tool T${activeTool.toolNumber}`).replace(/[()]/g, "")})</strong>
                  </span>
                  {activeTool.toolNumber === 4 && (
                    <button
                      type="button"
                      className="rounded-[3px] border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[9.5px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                      onClick={() => {
                        updateTool(4, {
                          name: "4.000 mm dia. slot drill",
                          diameter: 4,
                          spindleSpeed: 15000,
                          feedRate: 3600,
                          plungeRate: 2400,
                          enabled: true,
                        });
                        setStatusMsg("Applied confirmed K4.TXT T4 feed (3600), plunge (2400), and S15000 parameters.");
                      }}
                    >
                      Load K4.TXT T4 Defaults
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] p-3">
                <div className="mb-1.5 text-[11px] font-semibold text-ink-200">Compatible Stock Materials</div>
                <div className="flex flex-wrap gap-2">
                  {MATERIALS.map((mat) => {
                    const current = activeTool.compatibleMaterials ?? MATERIALS;
                    const checked = current.includes(mat);
                    return (
                      <label key={mat} className="flex items-center gap-1.5 text-[11px] text-ink-200 cursor-pointer">
                        <input
                          type="checkbox"
                          className="chk !h-3.5 !w-3.5"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked ? [...new Set([...current, mat])] : current.filter((m) => m !== mat);
                            updateTool(activeTool.toolNumber, { compatibleMaterials: next });
                          }}
                        />
                        {mat.toUpperCase()}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#09101a] px-4 py-2">
          <span className="text-[11px] text-ink-400">
            {tools.filter((t) => t.enabled).length} of 12 ATC slots enabled
          </span>
          <Btn size="sm" variant="primary" onClick={onClose}>Done</Btn>
        </div>
      </div>
    </div>,
    document.body,
  );
}
