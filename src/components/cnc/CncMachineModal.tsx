import { useState } from "react";
import { createPortal } from "react-dom";
import { Cpu, Copy, Plus, Trash2, X, Drill, CheckCircle2, HelpCircle, AlertTriangle } from "lucide-react";
import type { CncController, CncOperationType, CncWorkOffset, MachineCategory, MachineToolProfile, Settings, SyntecVerificationLevel } from "../../types";
import {
  ATC_DRILL_UNIT_MACHINE_ID,
  BUILTIN_MACHINE_PRESETS,
  SYNTEC_E60_ATC_MACHINE_ID,
  SYNTEC_E60_VERIFIED_MACHINE_ID,
  createDefaultExtensionDrillUnit,
} from "../../lib/atcTools";
import { Btn } from "../ui";

const ALL_OP_TYPES: { id: CncOperationType; label: string }[] = [
  { id: "profile", label: "Outer Profile" },
  { id: "pocket", label: "Pocket Clear" },
  { id: "cutout", label: "Internal Cutout" },
  { id: "groove", label: "Groove / Dado" },
  { id: "rabbet", label: "Rabbet" },
  { id: "drill-through", label: "Drill Through" },
  { id: "drill-blind", label: "Drill Blind" },
  { id: "drill-hinge", label: "Hinge Cup Ø35" },
  { id: "drill-shelf", label: "Shelf Pins" },
  { id: "drill-edge", label: "Horizontal Edge Drill" },
  { id: "engrave", label: "Text Engrave" },
];

export function CncMachineModal({
  open,
  onClose,
  settings,
  onUpdateSettings,
  onOpenToolLibrary,
}: {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  onUpdateSettings: (next: Settings) => void;
  onOpenToolLibrary: () => void;
}) {
  const profiles = settings.machineProfiles ?? [];
  const activeId = settings.activeMachineProfileId ?? profiles[0]?.id ?? "";
  const [editingId, setEditingId] = useState<string>(activeId);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const selected = profiles.find((p) => p.id === editingId) ?? profiles[0];

  if (!open) return null;

  const updateProfile = (patch: Partial<MachineToolProfile>) => {
    if (!selected) return;
    onUpdateSettings({
      ...settings,
      machineProfiles: profiles.map((p) => (p.id === selected.id ? { ...p, ...patch, customConfigured: true } : p)),
    });
  };

  const setVerification = (key: keyof NonNullable<MachineToolProfile["verificationMap"]>, level: SyntecVerificationLevel) => {
    if (!selected) return;
    updateProfile({
      verificationMap: {
        ...(selected.verificationMap ?? {}),
        [key]: level,
      },
    });
  };

  const activateOrInstallPreset = (presetId: string) => {
    const existing = profiles.find((p) => p.id === presetId);
    if (existing) {
      setEditingId(existing.id);
      const isSyntec = existing.controller === "syntec-atc";
      onUpdateSettings({
        ...settings,
        activeMachineProfileId: existing.id,
        cncSimulation: {
          ...settings.cncSimulation,
          controller: existing.controller,
          safeZ: isSyntec ? Math.max(existing.defaultSafeZ ?? 50, settings.cncSimulation.safeZ) : settings.cncSimulation.safeZ,
          machineHomeX: existing.homeX ?? settings.cncSimulation.machineHomeX,
          machineHomeY: existing.homeY ?? settings.cncSimulation.machineHomeY,
          machineParkZ: existing.parkZ ?? settings.cncSimulation.machineParkZ,
          workOffset: existing.defaultWorkOffset ?? settings.cncSimulation.workOffset,
        },
      });
      return;
    }
    const preset = BUILTIN_MACHINE_PRESETS.find((b) => b.id === presetId);
    if (!preset) return;
    const created = preset.factory();
    setEditingId(created.id);
    const isSyntec = created.controller === "syntec-atc";
    onUpdateSettings({
      ...settings,
      activeMachineProfileId: created.id,
      machineProfiles: [...profiles, created],
      cncSimulation: {
        ...settings.cncSimulation,
        controller: created.controller,
        safeZ: isSyntec ? Math.max(created.defaultSafeZ ?? 50, settings.cncSimulation.safeZ) : settings.cncSimulation.safeZ,
        machineHomeX: created.homeX ?? settings.cncSimulation.machineHomeX,
        machineHomeY: created.homeY ?? settings.cncSimulation.machineHomeY,
        machineParkZ: created.parkZ ?? settings.cncSimulation.machineParkZ,
        workOffset: created.defaultWorkOffset ?? settings.cncSimulation.workOffset,
      },
    });
  };

  const duplicateCurrent = () => {
    if (!selected) return;
    const newId = `custom-machine-${Date.now().toString(36)}`;
    const copy: MachineToolProfile = {
      ...JSON.parse(JSON.stringify(selected)),
      id: newId,
      name: `${selected.name} (Copy)`,
      customConfigured: true,
    };
    setEditingId(newId);
    onUpdateSettings({
      ...settings,
      activeMachineProfileId: newId,
      machineProfiles: [...profiles, copy],
    });
  };

  const deleteProfile = (id: string) => {
    if (profiles.length <= 1) return;
    const remaining = profiles.filter((p) => p.id !== id);
    const nextActive = id === activeId ? remaining[0].id : activeId;
    setEditingId(remaining[0].id);
    onUpdateSettings({
      ...settings,
      activeMachineProfileId: nextActive,
      machineProfiles: remaining,
    });
  };

  const drillUnit = selected?.extensionDrillUnit;

  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/75 dark:bg-[#05080f]/85 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="CNC Machine Manager">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-[6px] border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-[#0b121e] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#09101a] px-4 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu size={16} className="text-sky-600 dark:text-sky-400 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-ink-100">CNC Machine Manager</h2>
              <p className="text-[11px] text-ink-400">Configure Syntec E60 ATC, 12-Tool ATC + Extension Drill Unit, or custom machines</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Btn size="sm" variant={wizardOpen ? "primary" : "default"} onClick={() => setWizardOpen((v) => !v)}>
              {wizardOpen ? "Full Profile Editor" : "Machine Setup Wizard"}
            </Btn>
            <Btn size="sm" onClick={onOpenToolLibrary}>Edit 12-Tool ATC Library</Btn>
            <Btn size="sm" variant="ghost" onClick={onClose} ariaLabel="Close Machine Manager"><X size={15} /></Btn>
          </div>
        </div>

        {/* Built-in Ready-to-Run Hardware Presets */}
        <div className="border-b border-slate-200 dark:border-white/[0.08] bg-sky-50/50 dark:bg-sky-400/[0.04] px-4 py-2.5">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-400">Built-In Workshop Hardware Presets</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {BUILTIN_MACHINE_PRESETS.map((preset) => {
              const isActive = activeId === preset.id;
              const isInstalled = profiles.some((p) => p.id === preset.id);
              return (
                <div
                  key={preset.id}
                  className={`flex items-center justify-between gap-2 rounded-[5px] border px-3 py-2 ${
                    isActive
                      ? "border-sky-500 bg-sky-500/[0.08] dark:border-sky-400/60 dark:bg-sky-400/[0.1]"
                      : "border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0d1626]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-ink-100">{preset.label}</span>
                      {preset.id === SYNTEC_E60_VERIFIED_MACHINE_ID && (
                        <span className="rounded-[3px] border border-emerald-500/35 bg-emerald-50 dark:bg-emerald-400/10 px-1 py-0.5 font-mono text-[9px] text-emerald-700 dark:text-emerald-300">K4 REF</span>
                      )}
                      {preset.id === ATC_DRILL_UNIT_MACHINE_ID && (
                        <span className="rounded-[3px] border border-teal-500/35 bg-teal-50 dark:bg-teal-400/10 px-1 py-0.5 font-mono text-[9px] text-teal-700 dark:text-teal-300">9V + 6H</span>
                      )}
                      {preset.id === SYNTEC_E60_ATC_MACHINE_ID && (
                        <span className="rounded-[3px] border border-sky-500/35 bg-sky-50 dark:bg-sky-400/10 px-1 py-0.5 font-mono text-[9px] text-sky-700 dark:text-sky-300">12-ATC</span>
                      )}
                    </div>
                    <div className="truncate text-[10.5px] text-ink-400">{preset.subtitle}</div>
                  </div>
                  <Btn size="sm" variant={isActive ? "primary" : "default"} onClick={() => activateOrInstallPreset(preset.id)}>
                    {isActive ? "Active" : isInstalled ? "Activate" : "Add & Activate"}
                  </Btn>
                </div>
              );
            })}
          </div>
        </div>

        {/* Main Split: Profile List + Editor */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
          <aside className="md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#09101a] p-2.5 overflow-y-auto space-y-1.5">
            <div className="flex items-center justify-between px-1 pb-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">Saved Machines ({profiles.length})</span>
              <Btn size="sm" variant="ghost" onClick={duplicateCurrent} title="Duplicate selected machine"><Copy size={12} /> Copy</Btn>
            </div>
            {profiles.map((p) => {
              const isSel = selected?.id === p.id;
              const isAct = p.id === activeId;
              return (
                <div
                  key={p.id}
                  onClick={() => setEditingId(p.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setEditingId(p.id); } }}
                  className={`rounded-[4px] border p-2 cursor-pointer transition-colors ${
                    isSel
                      ? "border-sky-500 bg-sky-500/[0.09] dark:border-sky-400/50 dark:bg-sky-400/[0.1]"
                      : "border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#0d1626] hover:border-slate-300 dark:hover:border-white/[0.15]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[11.5px] font-semibold text-ink-100">{p.name}</span>
                    {isAct && <span className="shrink-0 rounded-[3px] bg-teal-600 dark:bg-teal-400 px-1 py-0.5 font-mono text-[8.5px] font-bold text-white dark:text-slate-950">ACTIVE</span>}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[9.5px] text-ink-400">
                    {p.controllerModel ?? p.controller} · {p.workAreaX ?? 2440}×{p.workAreaY ?? 1220}mm
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    {!isAct && (
                      <Btn size="sm" variant="default" className="!py-0.5 !px-1.5 text-[10px]" onClick={() => onUpdateSettings({ ...settings, activeMachineProfileId: p.id })}>
                        Set Active
                      </Btn>
                    )}
                    {profiles.length > 1 && (
                      <button type="button" onClick={(e) => { e.stopPropagation(); deleteProfile(p.id); }} className="ml-auto rounded-[3px] p-1 text-ink-400 hover:bg-red-500/10 hover:text-red-500" title="Remove machine">
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </aside>

          {selected && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {wizardOpen && (
                <div className="rounded-[6px] border border-sky-500/40 bg-sky-50/70 dark:bg-sky-400/[0.06] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-ink-100">Syntec E60 Machine Setup Wizard (Step {wizardStep}/4)</div>
                      <p className="text-[10.5px] text-ink-400">
                        Confirm physical hardware values against your Syntec E60 controller parameters before running multi-tool ATC jobs.
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {([1, 2, 3, 4] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setWizardStep(s)}
                          className={`rounded-[3px] px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            wizardStep === s ? "bg-sky-600 text-white" : "bg-white dark:bg-black/30 text-ink-300 border border-slate-300 dark:border-white/[0.1]"
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {wizardStep === 1 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="text-[10.5px] text-ink-300">Physical X Travel (mm)
                        <input type="number" className="inp mt-1 font-mono" value={selected.workAreaX ?? 2440} onChange={(e) => updateProfile({ workAreaX: Number(e.target.value) || 2440 })} />
                      </label>
                      <label className="text-[10.5px] text-ink-300">Physical Y Travel (mm)
                        <input type="number" className="inp mt-1 font-mono" value={selected.workAreaY ?? 1220} onChange={(e) => updateProfile({ workAreaY: Number(e.target.value) || 1220 })} />
                      </label>
                      <label className="text-[10.5px] text-ink-300">Physical Z Stroke (mm)
                        <input type="number" className="inp mt-1 font-mono" value={selected.workAreaZ ?? 160} onChange={(e) => updateProfile({ workAreaZ: Number(e.target.value) || 160 })} />
                      </label>
                      <div className="sm:col-span-3 flex items-center justify-between pt-1">
                        <span className="flex items-center gap-1.5 text-[10.5px] text-ink-400">
                          <AlertTriangle size={12} className="text-amber-500" /> Status: <strong className="uppercase">{selected.verificationMap?.workAreaTravel ?? "unverified"}</strong>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Btn size="sm" variant="ok" onClick={() => { setVerification("workAreaTravel", "confirmed"); setWizardStep(2); }}>
                            <CheckCircle2 size={12} /> Mark Travel Verified &amp; Next
                          </Btn>
                        </div>
                      </div>
                    </div>
                  )}

                  {wizardStep === 2 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="text-[10.5px] text-ink-300">Max Spindle RPM
                        <input type="number" className="inp mt-1 font-mono" value={selected.maxSpindleRpm ?? 24000} onChange={(e) => updateProfile({ maxSpindleRpm: Number(e.target.value) || 24000 })} />
                      </label>
                      <label className="text-[10.5px] text-ink-300">Bottom-Ref Safe Z (mm)
                        <input type="number" className="inp mt-1 font-mono" value={selected.defaultSafeZ ?? 100} onChange={(e) => updateProfile({ defaultSafeZ: Number(e.target.value) || 100 })} />
                      </label>
                      <label className="text-[10.5px] text-ink-300">Park Clearance Z (mm)
                        <input type="number" className="inp mt-1 font-mono" value={selected.parkZ ?? 100} onChange={(e) => updateProfile({ parkZ: Number(e.target.value) || 100 })} />
                      </label>
                      <div className="sm:col-span-3 flex items-center justify-between pt-1">
                        <span className="text-[10.5px] text-ink-400">K4.TXT confirmed S15000 &amp; Z100.0000 bottom-referenced clearance.</span>
                        <Btn size="sm" variant="ok" onClick={() => { setVerification("spindleRpm", "confirmed"); setVerification("safeZHeight", "confirmed"); setWizardStep(3); }}>
                          <CheckCircle2 size={12} /> Confirm Spindle &amp; Z &amp; Next
                        </Btn>
                      </div>
                    </div>
                  )}

                  {wizardStep === 3 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="text-[10.5px] text-ink-300">Tool-Change Park X (mm)
                        <input type="number" className="inp mt-1 font-mono" value={selected.homeX ?? 0} onChange={(e) => updateProfile({ homeX: Number(e.target.value) || 0 })} />
                      </label>
                      <label className="text-[10.5px] text-ink-300">Tool-Change Park Y (mm)
                        <input type="number" className="inp mt-1 font-mono" value={selected.homeY ?? 3060} onChange={(e) => updateProfile({ homeY: Number(e.target.value) || 3060 })} />
                      </label>
                      <label className="text-[10.5px] text-ink-300">ATC Pocket / Holder Config
                        <input className="inp mt-1" value={selected.axisConfig ?? "3-Axis XYZ · 12-Tool ATC"} onChange={(e) => updateProfile({ axisConfig: e.target.value })} />
                      </label>
                      <div className="sm:col-span-3 flex items-center justify-between pt-1">
                        <span className="text-[10.5px] text-amber-800 dark:text-amber-300">
                          Multi-tool TOOLCHANGE (M5/G49/T/G43 H) is configured from PostP — verify magazine capacity on machine.
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Btn size="sm" variant="ok" onClick={() => { setVerification("toolChangerSlots", "confirmed"); setVerification("toolChangeParkCoords", "confirmed"); setVerification("multiToolSequence", "confirmed"); setWizardStep(4); }}>
                            <CheckCircle2 size={12} /> Confirm ATC &amp; Next
                          </Btn>
                        </div>
                      </div>
                    </div>
                  )}

                  {wizardStep === 4 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="text-[10.5px] text-ink-300">Default Work Offset
                        <select className="inp mt-1" value={selected.defaultWorkOffset ?? "G54"} onChange={(e) => updateProfile({ defaultWorkOffset: e.target.value as CncWorkOffset })}>
                          {(["G54", "G55", "G56", "G57", "G58", "G59"] as const).map((g) => <option key={g} value={g}>{g}</option>)}
                        </select>
                      </label>
                      <label className="text-[10.5px] text-ink-300">Machine Shop Notes
                        <input className="inp mt-1" value={selected.machineNotes ?? ""} placeholder="Controller notes, M-codes, vacuum zones…" onChange={(e) => updateProfile({ machineNotes: e.target.value })} />
                      </label>
                      <div className="sm:col-span-2 flex items-center justify-between pt-1">
                        <span className="flex items-center gap-1 text-[10.5px] text-ink-400">
                          <HelpCircle size={12} className="text-sky-500" /> Post-processor format locked to Syntec-MM-Arcs-ATC (*.TXT CRLF).
                        </span>
                        <Btn size="sm" variant="primary" onClick={() => setWizardOpen(false)}>Finish Wizard</Btn>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="text-[10.5px] text-ink-400">Machine Name
                  <input className="inp mt-1" value={selected.name} onChange={(e) => updateProfile({ name: e.target.value })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Manufacturer
                  <input className="inp mt-1" value={selected.manufacturer ?? ""} placeholder="Syntec / Biesse / SCM" onChange={(e) => updateProfile({ manufacturer: e.target.value })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Controller Model
                  <input className="inp mt-1" value={selected.controllerModel ?? ""} placeholder="Syntec E60" onChange={(e) => updateProfile({ controllerModel: e.target.value })} />
                </label>

                <label className="text-[10.5px] text-ink-400">Machine Type
                  <select className="inp mt-1" value={selected.machineCategory ?? "nesting"} onChange={(e) => updateProfile({ machineCategory: e.target.value as MachineCategory })}>
                    <option value="nesting">Nesting CNC Router</option>
                    <option value="point-to-point">Point-to-Point CNC Center</option>
                    <option value="3-axis-router">3-Axis CNC Router</option>
                    <option value="drilling">Drilling / Boring Center</option>
                  </select>
                </label>
                <label className="text-[10.5px] text-ink-400">Post-Processor Format
                  <select className="inp mt-1" value={selected.controller} onChange={(e) => updateProfile({ controller: e.target.value as CncController })}>
                    <option value="syntec-atc">Syntec-MM-Arcs-ATC (*.TXT)</option>
                    <option value="artcam-atc">ArtCAM ATC Single-Tool (*.TXT)</option>
                    <option value="iso-tap">ISO G-code (*.tap)</option>
                    <option value="grbl">GRBL (*.nc)</option>
                    <option value="mach3">Mach3 (*.nc)</option>
                    <option value="linuxcnc">LinuxCNC (*.nc)</option>
                  </select>
                </label>
                <label className="text-[10.5px] text-ink-400">Axis / Changer Config
                  <input className="inp mt-1" value={selected.axisConfig ?? "3-Axis XYZ · 12-Tool ATC"} onChange={(e) => updateProfile({ axisConfig: e.target.value })} />
                </label>

                <label className="text-[10.5px] text-ink-400">Work Area X (mm)
                  <input type="number" className="inp mt-1 font-mono" min={300} step={10} value={selected.workAreaX ?? 2440} onChange={(e) => updateProfile({ workAreaX: Number(e.target.value) || 2440 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Work Area Y (mm)
                  <input type="number" className="inp mt-1 font-mono" min={300} step={10} value={selected.workAreaY ?? 1220} onChange={(e) => updateProfile({ workAreaY: Number(e.target.value) || 1220 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Max Z Travel (mm)
                  <input type="number" className="inp mt-1 font-mono" min={40} step={5} value={selected.workAreaZ ?? 160} onChange={(e) => updateProfile({ workAreaZ: Number(e.target.value) || 160 })} />
                </label>

                <label className="text-[10.5px] text-ink-400">Home / Park X (mm)
                  <input type="number" className="inp mt-1 font-mono" step={10} value={selected.homeX ?? 0} onChange={(e) => updateProfile({ homeX: Number(e.target.value) || 0 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Home / Park Y (mm)
                  <input type="number" className="inp mt-1 font-mono" step={10} value={selected.homeY ?? 3060} onChange={(e) => updateProfile({ homeY: Number(e.target.value) || 3060 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Park Clearance Z (mm)
                  <input type="number" className="inp mt-1 font-mono" step={5} value={selected.parkZ ?? 100} onChange={(e) => updateProfile({ parkZ: Number(e.target.value) || 100 })} />
                </label>

                <label className="text-[10.5px] text-ink-400">Max Spindle RPM
                  <input type="number" className="inp mt-1 font-mono" min={1000} step={500} value={selected.maxSpindleRpm ?? 24000} onChange={(e) => updateProfile({ maxSpindleRpm: Number(e.target.value) || 24000 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Default Spindle RPM
                  <input type="number" className="inp mt-1 font-mono" min={0} step={500} value={selected.spindleSpeed} onChange={(e) => updateProfile({ spindleSpeed: Number(e.target.value) || 0, spindleSpeedConfigured: Number(e.target.value) > 0 })} />
                </label>
                <label className="text-[10.5px] text-ink-400">Rapid Traverse (mm/min)
                  <input type="number" className="inp mt-1 font-mono" min={0} step={500} value={selected.rapidRate} onChange={(e) => updateProfile({ rapidRate: Number(e.target.value) || 0 })} />
                </label>
              </div>

              {/* Supported Operation Capabilities */}
              <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] p-3">
                <div className="mb-2 text-[11px] font-semibold text-ink-200">Supported Operations</div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_OP_TYPES.map((op) => {
                    const fallbackOps: CncOperationType[] = ALL_OP_TYPES.filter((o) => o.id !== "drill-edge" || Boolean(selected.extensionDrillUnit?.enabled)).map((o) => o.id);
                    const list = selected.supportedOperations ?? fallbackOps;
                    const checked = list.includes(op.id);
                    return (
                      <label key={op.id} className={`flex items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[10.5px] cursor-pointer ${checked ? "border-sky-500/40 bg-sky-500/[0.08] text-ink-100" : "border-slate-200 dark:border-white/[0.08] text-ink-400"}`}>
                        <input
                          type="checkbox"
                          className="chk !h-3 !w-3"
                          checked={checked}
                          onChange={(e) => {
                            const next: CncOperationType[] = e.target.checked ? [...new Set([...list, op.id])] : list.filter((x) => x !== op.id);
                            updateProfile({ supportedOperations: next });
                          }}
                        />
                        {op.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Extension Drill Set Unit Config */}
              <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-black/20 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Drill size={15} className="text-teal-600 dark:text-teal-400" />
                    <div>
                      <div className="text-xs font-semibold text-ink-100">Extension Drill Set Unit / Boring Block</div>
                      <div className="text-[10.5px] text-ink-400">Multi-spindle vertical System-32 bank + horizontal edge-boring spindles</div>
                    </div>
                  </div>
                  {drillUnit ? (
                    <label className="flex items-center gap-1.5 text-xs font-medium text-ink-100">
                      <input
                        type="checkbox"
                        className="chk"
                        checked={drillUnit.enabled}
                        onChange={(e) => updateProfile({ extensionDrillUnit: { ...drillUnit, enabled: e.target.checked } })}
                      />
                      Unit Enabled
                    </label>
                  ) : (
                    <Btn size="sm" variant="ok" onClick={() => updateProfile({ extensionDrillUnit: createDefaultExtensionDrillUnit(), supportedOperations: Array.from(new Set<CncOperationType>([...(selected.supportedOperations ?? ALL_OP_TYPES.map((o) => o.id)), "drill-edge"])) })}>
                      <Plus size={12} /> Attach Boring Block
                    </Btn>
                  )}
                </div>

                {drillUnit && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <label className="text-[10px] text-ink-400">Unit Name
                        <input className="inp mt-1 text-[11px]" value={drillUnit.unitName} onChange={(e) => updateProfile({ extensionDrillUnit: { ...drillUnit, unitName: e.target.value } })} />
                      </label>
                      <label className="text-[10px] text-ink-400">Drill Block RPM
                        <input type="number" className="inp mt-1 font-mono text-[11px]" value={drillUnit.rpm} onChange={(e) => updateProfile({ extensionDrillUnit: { ...drillUnit, rpm: Number(e.target.value) || 4500 } })} />
                      </label>
                      <label className="text-[10px] text-ink-400">Drill Plunge Rate (mm/min)
                        <input type="number" className="inp mt-1 font-mono text-[11px]" value={drillUnit.plungeRate} onChange={(e) => updateProfile({ extensionDrillUnit: { ...drillUnit, plungeRate: Number(e.target.value) || 2000 } })} />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0b121e] p-2">
                        <div className="mb-1 text-[10px] font-semibold uppercase text-ink-400">Vertical Spindles ({drillUnit.verticalSpindles.filter((s) => s.enabled).length}/{drillUnit.verticalSpindles.length})</div>
                        <div className="max-h-40 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/[0.05]">
                          {drillUnit.verticalSpindles.map((sp) => (
                            <label key={sp.id} className="flex items-center justify-between gap-2 py-1 text-[10.5px] text-ink-200">
                              <span className="flex items-center gap-1.5 min-w-0">
                                <input
                                  type="checkbox"
                                  className="chk !h-3 !w-3"
                                  checked={sp.enabled}
                                  onChange={(e) => updateProfile({
                                    extensionDrillUnit: {
                                      ...drillUnit,
                                      verticalSpindles: drillUnit.verticalSpindles.map((x) => (x.id === sp.id ? { ...x, enabled: e.target.checked } : x)),
                                    },
                                  })}
                                />
                                <span className="font-mono text-sky-700 dark:text-sky-300">{sp.spindleCode}</span>
                                <span className="truncate">{sp.label}</span>
                              </span>
                              <span className="font-mono text-[10px] text-ink-400 shrink-0">Ø{sp.diameter}mm</span>
                            </label>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0b121e] p-2">
                        <div className="mb-1 text-[10px] font-semibold uppercase text-ink-400">Horizontal Edge Spindles ({drillUnit.horizontalSpindles.filter((s) => s.enabled).length}/{drillUnit.horizontalSpindles.length})</div>
                        <div className="max-h-40 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/[0.05]">
                          {drillUnit.horizontalSpindles.map((sp) => (
                            <label key={sp.id} className="flex items-center justify-between gap-2 py-1 text-[10.5px] text-ink-200">
                              <span className="flex items-center gap-1.5 min-w-0">
                                <input
                                  type="checkbox"
                                  className="chk !h-3 !w-3"
                                  checked={sp.enabled}
                                  onChange={(e) => updateProfile({
                                    extensionDrillUnit: {
                                      ...drillUnit,
                                      horizontalSpindles: drillUnit.horizontalSpindles.map((x) => (x.id === sp.id ? { ...x, enabled: e.target.checked } : x)),
                                    },
                                  })}
                                />
                                <span className="font-mono text-teal-700 dark:text-teal-300">{sp.spindleCode}</span>
                                <span className="truncate">{sp.label}</span>
                              </span>
                              <span className="font-mono text-[10px] text-ink-400 shrink-0">Ø{sp.diameter}mm</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#09101a] px-4 py-2">
          <span className="text-[11px] text-ink-400">
            Active machine: <strong className="text-ink-100">{profiles.find((p) => p.id === activeId)?.name ?? "None"}</strong>
          </span>
          <Btn size="sm" variant="primary" onClick={onClose}>Done</Btn>
        </div>
      </div>
    </div>,
    document.body,
  );
}
