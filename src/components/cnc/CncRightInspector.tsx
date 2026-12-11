import { useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Cpu,
  Drill,
  Lock,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Wrench,
} from "lucide-react";
import type {
  CncCompensationMode,
  CncController,
  CncCutDirection,
  CncEntryStrategy,
  CncHoldDownMode,
  CncOperationSpec,
  CncOperationType,
  CncPanelFace,
  CncParkMode,
  CncWorkOffset,
  CncWorkflowMode,
  MachineToolProfile,
  Part,
  Settings,
} from "../../types";
import type { Sheet } from "../../lib/nesting";
import type { WorkOrigin } from "../../lib/toolpath";
import type { CncValidationReport } from "../../lib/cncValidation";
import {
  ATC_CLAMP_HOLE_DIAMETER,
  ATC_DRILL_UNIT_MACHINE_ID,
  BUILTIN_MACHINE_PRESETS,
  SYNTEC_E60_VERIFIED_MACHINE_ID,
} from "../../lib/atcTools";
import { cncProfileStartNodePoints } from "../../lib/gcode";
import type { Toolpath } from "../../lib/toolpath";
import type { CncSelectionTarget, CncStepId } from "./cncTypes";
import { CncExportPanel } from "./CncExportPanel";
import { Btn } from "../ui";

export function CncRightInspector({
  step,
  mode,
  basicMode,
  onToggleBasicMode,
  selection: _selection,
  profile,
  settings,
  onSelectPresetMachine,
  onOpenMachineModal,
  onOpenToolLibrary,
  activePart,
  activePartKey,
  partOps,
  selectedOperation,
  onUpdateOperation,
  onDeleteCustomOperation,
  onAddCustomOperation,
  onAutoSelectToolsForPart,
  onRegenerateOutdatedForPart,
  isPartLocked,
  onToggleLockPart,
  placedSheet,
  allSheets,
  paths,
  partOrder,
  startNodesByPart,
  focusBoard,
  onFocusBoard,
  onMovePartOrder,
  onRestoreNestOrder,
  onRestoreNestLayout,
  onReNestUnlocked,
  onSetPartPlacement,
  applyStartNodeToSimilar,
  onToggleApplyStartNodeSimilar,
  // Setup & Safety controls
  postController,
  onChangePostController,
  safeZ,
  onChangeSafeZ,
  spindleRpm,
  onChangeSpindleRpm,
  rpmVerified,
  onChangeRpmVerified,
  grooveDepth,
  onChangeGrooveDepth,
  holdDownMode,
  onChangeHoldDownMode,
  onionSkinMm,
  onChangeOnionSkinMm,
  tabCount,
  onChangeTabCount,
  tabWidth,
  onChangeTabWidth,
  tabThickness,
  onChangeTabThickness,
  origin,
  onChangeOrigin,
  workOffset,
  onChangeWorkOffset,
  parkMode,
  onChangeParkMode,
  machineHomeX,
  onChangeMachineHomeX,
  machineHomeY,
  onChangeMachineHomeY,
  machineParkZ,
  onChangeMachineParkZ,
  rampEnabled,
  onChangeRampEnabled,
  rampLengthMm,
  onChangeRampLengthMm,
  useCannedDrill,
  onChangeUseCannedDrill,
  vacuumControl,
  onChangeVacuumControl,
  optimizeRapids,
  onChangeOptimizeRapids,
  screwHolesEnabled,
  onChangeScrewHolesEnabled,
  clampDrillTools,
  screwHoleToolNumber,
  onChangeScrewHoleToolNumber,
  screwHoleDepth,
  onChangeScrewHoleDepth,
  screwDrillVerified,
  onChangeScrewDrillVerified,
  onSaveTabSettings,
  // Export props
  clampAxis,
  program,
  programExtension,
  validationReport,
  acknowledged,
  setAcknowledged,
  batchAcknowledged,
  setBatchAcknowledged,
  onDownloadCurrent,
  onDownloadAllSheets,
  batchExportMessage,
  estimatedSeconds,
}: {
  step: CncStepId;
  mode: CncWorkflowMode;
  basicMode: boolean;
  onToggleBasicMode: () => void;
  selection: CncSelectionTarget;
  profile: MachineToolProfile | undefined;
  settings: Settings;
  onSelectPresetMachine: (presetId: string) => void;
  onOpenMachineModal: () => void;
  onOpenToolLibrary: () => void;
  activePart: Part | null;
  activePartKey: string | null;
  partOps: CncOperationSpec[];
  selectedOperation: CncOperationSpec | null;
  onUpdateOperation: (opId: string, patch: Partial<CncOperationSpec>) => void;
  onDeleteCustomOperation: (partKey: string, opId: string) => void;
  onAddCustomOperation: (partKey: string, type: CncOperationType) => void;
  onAutoSelectToolsForPart?: (partKey: string) => void;
  onRegenerateOutdatedForPart: (partKey: string) => void;
  isPartLocked: boolean;
  onToggleLockPart: (partKey: string) => void;
  placedSheet: Sheet | null;
  allSheets: Sheet[];
  paths: Toolpath[];
  partOrder: number[];
  startNodesByPart: Record<number, number>;
  focusBoard: number | null;
  onFocusBoard: (idx: number | null) => void;
  onMovePartOrder: (idx: number, delta: -1 | 1) => void;
  onRestoreNestOrder: () => void;
  onRestoreNestLayout: () => void;
  onReNestUnlocked: () => void;
  onSetPartPlacement: (idx: number, x: number, y: number) => void;
  applyStartNodeToSimilar: boolean;
  onToggleApplyStartNodeSimilar: (v: boolean) => void;
  postController: CncController;
  onChangePostController: (c: CncController) => void;
  safeZ: number;
  onChangeSafeZ: (v: number) => void;
  spindleRpm: number;
  onChangeSpindleRpm: (v: number) => void;
  rpmVerified: boolean;
  onChangeRpmVerified: (v: boolean) => void;
  grooveDepth: number;
  onChangeGrooveDepth: (v: number) => void;
  holdDownMode: CncHoldDownMode;
  onChangeHoldDownMode: (m: CncHoldDownMode) => void;
  onionSkinMm: number;
  onChangeOnionSkinMm: (v: number) => void;
  tabCount: number;
  onChangeTabCount: (v: number) => void;
  tabWidth: number;
  onChangeTabWidth: (v: number) => void;
  tabThickness: number;
  onChangeTabThickness: (v: number) => void;
  origin: WorkOrigin;
  onChangeOrigin: (o: WorkOrigin) => void;
  workOffset: CncWorkOffset;
  onChangeWorkOffset: (w: CncWorkOffset) => void;
  parkMode: CncParkMode;
  onChangeParkMode: (p: CncParkMode) => void;
  machineHomeX: number;
  onChangeMachineHomeX: (v: number) => void;
  machineHomeY: number;
  onChangeMachineHomeY: (v: number) => void;
  machineParkZ: number;
  onChangeMachineParkZ: (v: number) => void;
  rampEnabled: boolean;
  onChangeRampEnabled: (v: boolean) => void;
  rampLengthMm: number;
  onChangeRampLengthMm: (v: number) => void;
  useCannedDrill: boolean;
  onChangeUseCannedDrill: (v: boolean) => void;
  vacuumControl: boolean;
  onChangeVacuumControl: (v: boolean) => void;
  optimizeRapids: boolean;
  onChangeOptimizeRapids: (v: boolean) => void;
  screwHolesEnabled: boolean;
  onChangeScrewHolesEnabled: (v: boolean) => void;
  clampDrillTools: MachineToolProfile["tools"];
  screwHoleToolNumber: number;
  onChangeScrewHoleToolNumber: (v: number) => void;
  screwHoleDepth: number;
  onChangeScrewHoleDepth: (v: number) => void;
  screwDrillVerified: boolean;
  onChangeScrewDrillVerified: (v: boolean) => void;
  onSaveTabSettings: () => void;
  clampAxis: "X" | "Y";
  program: string;
  programExtension: string;
  validationReport: CncValidationReport;
  acknowledged: boolean;
  setAcknowledged: (v: boolean) => void;
  batchAcknowledged: boolean;
  setBatchAcknowledged: (v: boolean) => void;
  onDownloadCurrent: () => void;
  onDownloadAllSheets: () => void;
  batchExportMessage: string;
  estimatedSeconds: number | null;
}) {
  const [tab, setTab] = useState<"context" | "sheet" | "export">("context");
  const effectiveTab = step === 6 ? "export" : step === 2 ? "context" : tab;

  const isOutdatedPart = partOps.some((o) => o.outdated);
  const drillUnit = profile?.extensionDrillUnit;
  const isSyntecBottomRef = postController === "syntec-atc" || postController === "artcam-atc";

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden bg-slate-50/80 dark:bg-[#09101a]" aria-label="CNC Context Inspector">
      {/* Inspector Header & Sub-Tabs */}
      <div className="shrink-0 flex items-center justify-between gap-1.5 border-b border-slate-200 dark:border-white/[0.08] bg-slate-100/80 dark:bg-[#0d1524] px-2.5 py-1.5">
        <div className="flex items-center gap-1 rounded-[4px] border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-black/25 p-0.5 text-[10px]">
          <button
            type="button"
            onClick={() => setTab("context")}
            className={`rounded-[3px] px-2 py-0.5 font-medium ${effectiveTab === "context" ? "bg-sky-600 text-white" : "text-ink-300 hover:text-ink-100"}`}
          >
            {selectedOperation ? "Operation" : step === 2 ? "Machine" : "Inspector"}
          </button>
          <button
            type="button"
            onClick={() => setTab("sheet")}
            className={`rounded-[3px] px-2 py-0.5 font-medium ${effectiveTab === "sheet" ? "bg-sky-600 text-white" : "text-ink-300 hover:text-ink-100"}`}
          >
            Setup &amp; Nest
          </button>
          <button
            type="button"
            onClick={() => setTab("export")}
            className={`rounded-[3px] px-2 py-0.5 font-medium ${effectiveTab === "export" ? "bg-sky-600 text-white" : "text-ink-300 hover:text-ink-100"}`}
          >
            Export
          </button>
        </div>
        <button
          type="button"
          onClick={onToggleBasicMode}
          className="inline-flex items-center gap-1 rounded-[4px] border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-black/30 px-1.5 py-0.5 text-[10px] font-medium text-ink-200 hover:border-sky-500/50"
          title="Switch between Basic guided settings and full Advanced CAM parameters"
        >
          <SlidersHorizontal size={11} />
          {basicMode ? "Basic" : "Advanced"}
        </button>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto">
        {effectiveTab === "export" ? (
          <CncExportPanel
            mode={mode}
            profile={profile}
            postController={postController}
            onChangePostController={onChangePostController}
            settings={settings}
            sheet={placedSheet}
            allSheets={allSheets}
            activePart={activePart}
            clampAxis={clampAxis}
            program={program}
            programExtension={programExtension}
            validationReport={validationReport}
            workOffset={workOffset}
            acknowledged={acknowledged}
            setAcknowledged={setAcknowledged}
            batchAcknowledged={batchAcknowledged}
            setBatchAcknowledged={setBatchAcknowledged}
            rpmVerified={rpmVerified}
            onDownloadCurrent={onDownloadCurrent}
            onDownloadAllSheets={onDownloadAllSheets}
            batchExportMessage={batchExportMessage}
            estimatedSeconds={estimatedSeconds}
          />
        ) : effectiveTab === "context" ? (
          <div className="p-2.5 space-y-2.5">
            {/* Step 2 Machine Switcher Card */}
            <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0d1626] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Cpu size={13} className="text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="truncate text-[11px] font-semibold text-ink-100">{profile?.name ?? "No Machine"}</span>
                </div>
                {profile?.extensionDrillUnit?.enabled && (
                  <span className="shrink-0 rounded-[3px] border border-teal-500/35 bg-teal-50 dark:bg-teal-400/10 px-1 py-0.5 font-mono text-[9px] text-teal-700 dark:text-teal-300">
                    <Drill size={9} className="inline mr-0.5" />9V+6H
                  </span>
                )}
              </div>
              <div className="font-mono text-[9.5px] text-ink-400 tabular-nums">
                {profile?.controllerModel ?? profile?.controller} · {profile?.workAreaX ?? 2440}×{profile?.workAreaY ?? 1220}×{profile?.workAreaZ ?? 160}mm · {profile?.tools.filter((t) => t.enabled).length ?? 0}/12 ATC
              </div>
              <div className="space-y-1">
                {BUILTIN_MACHINE_PRESETS.map((preset) => {
                  const isAct = profile?.id === preset.id;
                  const shortTag =
                    preset.id === SYNTEC_E60_VERIFIED_MACHINE_ID
                      ? "K4.TXT Ref · Z100 · Y3060"
                      : preset.id === ATC_DRILL_UNIT_MACHINE_ID
                        ? "9V + 6H Edge Boring"
                        : "12-Slot Router · TDB";
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPresetMachine(preset.id)}
                      className={`w-full rounded-[4px] border px-2 py-1 text-left text-[10px] transition-colors flex items-center justify-between gap-2 ${
                        isAct
                          ? "border-sky-500 bg-sky-500/[0.1] text-ink-100 font-semibold"
                          : "border-slate-200 dark:border-white/[0.08] text-ink-300 hover:border-sky-500/40"
                      }`}
                    >
                      <span className="truncate">{preset.label}</span>
                      <span className="truncate font-mono text-[8.5px] text-ink-400 shrink-0">{shortTag}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5">
                <Btn size="sm" className="flex-1" onClick={onOpenMachineModal}>Setup Wizard</Btn>
                <Btn size="sm" className="flex-1" onClick={onOpenToolLibrary}><Wrench size={11} /> Tool Library</Btn>
              </div>
            </div>

            {/* Selected Operation Inspector */}
            {selectedOperation && (
              <div className="rounded-[5px] border border-sky-500/35 dark:border-sky-400/30 bg-white dark:bg-[#0d1626] p-2.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-ink-100 truncate">{selectedOperation.label}</div>
                    <div className="text-[9.5px] text-ink-400">{selectedOperation.partName} · {selectedOperation.sourceOrigin === "manual" ? "Custom Op" : "Auto-recognized"}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <label className="flex items-center gap-1 text-[10px] text-ink-200">
                      <input
                        type="checkbox"
                        className="chk !h-3.5 !w-3.5"
                        checked={selectedOperation.enabled}
                        onChange={(e) => onUpdateOperation(selectedOperation.id, { enabled: e.target.checked })}
                      />
                      On
                    </label>
                    {selectedOperation.sourceOrigin === "manual" && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomOperation(selectedOperation.partKey, selectedOperation.id)}
                        className="rounded-[3px] p-1 text-ink-400 hover:bg-red-500/10 hover:text-red-500"
                        title="Delete custom operation"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {selectedOperation.outdated && (
                  <div className="rounded-[4px] border border-amber-500/40 bg-amber-50 dark:bg-amber-400/[0.08] p-2 text-[10px] text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1"><AlertTriangle size={12} /> Part dimensions changed</span>
                    <Btn size="sm" variant="warn" className="!py-0.5 !px-1.5 text-[9.5px]" onClick={() => onRegenerateOutdatedForPart(selectedOperation.partKey)}>
                      Regenerate
                    </Btn>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <label className="col-span-2 text-[9.5px] text-ink-400">Assigned ATC Tool
                    <select
                      className="inp mt-0.5 !py-1 text-[10.5px]"
                      value={selectedOperation.toolNumber}
                      onChange={(e) => {
                        const tn = Number(e.target.value);
                        const tool = profile?.tools.find((t) => t.toolNumber === tn);
                        onUpdateOperation(selectedOperation.id, {
                          toolNumber: tn,
                          drillSpindleId: undefined,
                          ...(tool && tool.diameter > 0 && selectedOperation.type === "profile" ? { diameter: tool.diameter } : {}),
                          ...(tool && tool.maxStepDown > 0 ? { stepDown: tool.maxStepDown } : {}),
                          ...(tool && tool.feedRate > 0 ? { feedRate: tool.feedRate } : {}),
                          ...(tool && tool.plungeRate > 0 ? { plungeRate: tool.plungeRate } : {}),
                          ...(tool && tool.spindleSpeed > 0 ? { spindleRpm: tool.spindleSpeed } : {}),
                        });
                      }}
                    >
                      {(profile?.tools ?? []).map((t) => (
                        <option key={t.toolNumber} value={t.toolNumber}>
                          T{t.toolNumber} · {t.name || `Slot ${t.toolNumber}`} {t.diameter > 0 ? `(Ø${t.diameter}mm)` : ""} {!t.enabled ? "[DISABLED]" : ""}
                        </option>
                      ))}
                    </select>
                  </label>

                  {drillUnit?.enabled && (selectedOperation.type.startsWith("drill")) && (
                    <label className="col-span-2 text-[9.5px] text-ink-400">Extension Drill Unit Spindle (Optional)
                      <select
                        className="inp mt-0.5 !py-1 text-[10.5px]"
                        value={selectedOperation.drillSpindleId ?? ""}
                        onChange={(e) => onUpdateOperation(selectedOperation.id, { drillSpindleId: e.target.value || undefined })}
                      >
                        <option value="">Main ATC Spindle (T{selectedOperation.toolNumber})</option>
                        {[...drillUnit.verticalSpindles, ...drillUnit.horizontalSpindles]
                          .filter((s) => s.enabled)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.spindleCode} · {s.label} (Ø{s.diameter}mm)
                            </option>
                          ))}
                      </select>
                    </label>
                  )}

                  <label className="text-[9.5px] text-ink-400">Cut Depth (mm)
                    <input type="number" step="0.5" min="0.1" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={selectedOperation.depth}
                      onChange={(e) => onUpdateOperation(selectedOperation.id, { depth: Number(e.target.value) || 0 })} />
                  </label>
                  <label className="text-[9.5px] text-ink-400">Step-Down (mm)
                    <input type="number" step="0.5" min="0.5" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={selectedOperation.stepDown}
                      onChange={(e) => onUpdateOperation(selectedOperation.id, { stepDown: Number(e.target.value) || 0 })} />
                  </label>
                  <label className="text-[9.5px] text-ink-400">Feed (mm/min)
                    <input type="number" step="100" min="100" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={selectedOperation.feedRate}
                      onChange={(e) => onUpdateOperation(selectedOperation.id, { feedRate: Number(e.target.value) || 0 })} />
                  </label>
                  <label className="text-[9.5px] text-ink-400">Plunge (mm/min)
                    <input type="number" step="100" min="50" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={selectedOperation.plungeRate}
                      onChange={(e) => onUpdateOperation(selectedOperation.id, { plungeRate: Number(e.target.value) || 0 })} />
                  </label>
                </div>
                {(() => {
                  const assignedSlot = profile?.tools.find((t) => t.toolNumber === selectedOperation.toolNumber);
                  if (!assignedSlot) return null;
                  return (
                    <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.06] bg-slate-50/70 dark:bg-black/20 px-2 py-1 font-mono text-[9.5px] text-ink-300 flex flex-wrap items-center justify-between gap-1">
                      <span>Ø{assignedSlot.diameter}mm · S{selectedOperation.spindleRpm} · SafeZ {safeZ}mm</span>
                      {assignedSlot.holderInfo && <span className="text-ink-400">{assignedSlot.holderInfo}</span>}
                    </div>
                  );
                })()}

                {/* Advanced CAM Operation Controls */}
                {!basicMode && (
                  <div className="border-t border-slate-200 dark:border-white/[0.08] pt-2 grid grid-cols-2 gap-2">
                    <label className="text-[9.5px] text-ink-400">Operation Type
                      <select className="inp mt-0.5 !py-1 text-[10px]" value={selectedOperation.type} onChange={(e) => onUpdateOperation(selectedOperation.id, { type: e.target.value as CncOperationType })}>
                        <option value="profile">Profile</option>
                        <option value="pocket">Pocket</option>
                        <option value="cutout">Cutout</option>
                        <option value="groove">Groove</option>
                        <option value="rabbet">Rabbet</option>
                        <option value="drill-through">Drill Through</option>
                        <option value="drill-blind">Drill Blind</option>
                        <option value="drill-hinge">Hinge Cup</option>
                        <option value="drill-shelf">Shelf Pin</option>
                        <option value="drill-edge">Edge Drill</option>
                        <option value="engrave">Engrave</option>
                      </select>
                    </label>
                    <label className="text-[9.5px] text-ink-400">Panel Face
                      <select className="inp mt-0.5 !py-1 text-[10px]" value={selectedOperation.face} onChange={(e) => onUpdateOperation(selectedOperation.id, { face: e.target.value as CncPanelFace })}>
                        <option value="top">Top Face</option>
                        <option value="bottom">Bottom (Flipside)</option>
                        <option value="edge-front">Edge Front (Y=0)</option>
                        <option value="edge-back">Edge Back (Y=H)</option>
                        <option value="edge-left">Edge Left (X=0)</option>
                        <option value="edge-right">Edge Right (X=W)</option>
                      </select>
                    </label>
                    <label className="text-[9.5px] text-ink-400">Entry Strategy
                      <select className="inp mt-0.5 !py-1 text-[10px]" value={selectedOperation.entryStrategy} onChange={(e) => onUpdateOperation(selectedOperation.id, { entryStrategy: e.target.value as CncEntryStrategy })}>
                        <option value="plunge">Plunge</option>
                        <option value="ramp">Ramp Lead-In</option>
                        <option value="helix">Helical</option>
                        <option value="lead-in">Arc Lead-In</option>
                      </select>
                    </label>
                    <label className="text-[9.5px] text-ink-400">Cut Direction
                      <select className="inp mt-0.5 !py-1 text-[10px]" value={selectedOperation.cutDirection} onChange={(e) => onUpdateOperation(selectedOperation.id, { cutDirection: e.target.value as CncCutDirection })}>
                        <option value="conventional">Conventional</option>
                        <option value="climb">Climb</option>
                      </select>
                    </label>
                    <label className="text-[9.5px] text-ink-400">Compensation
                      <select className="inp mt-0.5 !py-1 text-[10px]" value={selectedOperation.compensation} onChange={(e) => onUpdateOperation(selectedOperation.id, { compensation: e.target.value as CncCompensationMode })}>
                        <option value="computer-left">Computer Outside (G41)</option>
                        <option value="computer-right">Computer Inside (G42)</option>
                        <option value="center">Center (On Line)</option>
                        <option value="controller-g41">Controller G41</option>
                        <option value="controller-g42">Controller G42</option>
                      </select>
                    </label>
                    <label className="text-[9.5px] text-ink-400">Step-Over (%)
                      <input type="number" min="5" max="100" step="5" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={selectedOperation.stepOverPercent}
                        onChange={(e) => onUpdateOperation(selectedOperation.id, { stepOverPercent: Number(e.target.value) || 40 })} />
                    </label>
                    {selectedOperation.center && (
                      <>
                        <label className="text-[9.5px] text-ink-400">Center X (mm)
                          <input type="number" step="0.5" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={selectedOperation.center[0]}
                            onChange={(e) => onUpdateOperation(selectedOperation.id, { center: [Number(e.target.value) || 0, selectedOperation.center![1]] })} />
                        </label>
                        <label className="text-[9.5px] text-ink-400">Center Y (mm)
                          <input type="number" step="0.5" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={selectedOperation.center[1]}
                            onChange={(e) => onUpdateOperation(selectedOperation.id, { center: [selectedOperation.center![0], Number(e.target.value) || 0] })} />
                        </label>
                      </>
                    )}
                    {selectedOperation.rect && (
                      <>
                        <label className="text-[9.5px] text-ink-400">Pocket Width (mm)
                          <input type="number" min="4" step="1" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={selectedOperation.rect.width}
                            onChange={(e) => onUpdateOperation(selectedOperation.id, { rect: { ...selectedOperation.rect!, width: Number(e.target.value) || 20 } })} />
                        </label>
                        <label className="text-[9.5px] text-ink-400">Pocket Height (mm)
                          <input type="number" min="4" step="1" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={selectedOperation.rect.height}
                            onChange={(e) => onUpdateOperation(selectedOperation.id, { rect: { ...selectedOperation.rect!, height: Number(e.target.value) || 20 } })} />
                        </label>
                      </>
                    )}
                    {selectedOperation.type === "engrave" && (
                      <label className="col-span-2 text-[9.5px] text-ink-400">Engrave Text
                        <input className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={selectedOperation.engraveText ?? ""}
                          onChange={(e) => onUpdateOperation(selectedOperation.id, { engraveText: e.target.value })} />
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Selected Part Inspector */}
            {activePart && activePartKey && (
              <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0d1626] p-2.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-ink-100 truncate">#{activePart.partNumber ?? "—"} · {activePart.name}</div>
                    <div className="text-[9.5px] text-ink-400">{activePart.cabName} · {activePart.material.toUpperCase()}</div>
                  </div>
                  {mode === "nesting" && (
                    <Btn size="sm" variant={isPartLocked ? "warn" : "default"} className="!py-0.5 !px-2 text-[10px]" onClick={() => onToggleLockPart(activePartKey)}>
                      {isPartLocked ? <><Lock size={10} /> Locked</> : <><Unlock size={10} /> Lock</>}
                    </Btn>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px] tabular-nums">
                  <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] px-2 py-1">
                    <span className="block text-[8.5px] text-ink-400">Width</span>
                    <strong className="text-ink-100">{activePart.w.toFixed(1)}mm</strong>
                  </div>
                  <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] px-2 py-1">
                    <span className="block text-[8.5px] text-ink-400">Height</span>
                    <strong className="text-ink-100">{activePart.h.toFixed(1)}mm</strong>
                  </div>
                  <div className="rounded-[3px] border border-slate-200 dark:border-white/[0.06] px-2 py-1">
                    <span className="block text-[8.5px] text-ink-400">Thk</span>
                    <strong className="text-ink-100">{activePart.thickness}mm</strong>
                  </div>
                </div>
                {isOutdatedPart && (
                  <div className="flex items-center justify-between gap-2 rounded-[4px] border border-amber-500/35 bg-amber-50 dark:bg-amber-400/[0.08] px-2 py-1.5 text-[10px] text-amber-900 dark:text-amber-200">
                    <span>Cabinet geometry changed</span>
                    <Btn size="sm" variant="warn" className="!py-0.5 !px-1.5 text-[9.5px]" onClick={() => onRegenerateOutdatedForPart(activePartKey)}>
                      <RefreshCw size={10} /> Regenerate Ops
                    </Btn>
                  </div>
                )}
                <div className="flex flex-wrap gap-1 pt-0.5">
                  <Btn size="sm" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAddCustomOperation(activePartKey, "drill-blind")}><Plus size={10} /> Bore</Btn>
                  <Btn size="sm" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAddCustomOperation(activePartKey, "drill-edge")}><Plus size={10} /> Edge Bore</Btn>
                  <Btn size="sm" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAddCustomOperation(activePartKey, "pocket")}><Plus size={10} /> Pocket</Btn>
                  <Btn size="sm" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAddCustomOperation(activePartKey, "groove")}><Plus size={10} /> Groove</Btn>
                  <Btn size="sm" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAddCustomOperation(activePartKey, "engrave")}><Plus size={10} /> Engrave</Btn>
                  {onAutoSelectToolsForPart && (
                    <Btn size="sm" variant="primary" className="!px-1.5 !py-0.5 text-[9.5px]" onClick={() => onAutoSelectToolsForPart(activePartKey)}>
                      <Wrench size={10} /> Auto-Select ATC Tools
                    </Btn>
                  )}
                </div>
              </div>
            )}

            {/* Quick Safety Summary */}
            <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0d1626] p-2.5 space-y-2">
              <div className="text-[10.5px] font-semibold text-ink-200">Spindle &amp; Clearance Sign-off</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[9.5px] text-ink-400">Spindle RPM
                  <input type="number" min="1" step="500" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={spindleRpm}
                    onChange={(e) => { onChangeSpindleRpm(Number(e.target.value) || 0); onChangeRpmVerified(false); }} />
                </label>
                <label className="text-[9.5px] text-ink-400">Safe Z (mm)
                  <input type="number" min="1" step="1" className="inp mt-0.5 !py-1 font-mono text-[10.5px]" value={safeZ}
                    onChange={(e) => onChangeSafeZ(Number(e.target.value) || 0)} />
                </label>
              </div>
              <label className="flex items-start gap-2 text-[10px] leading-snug text-amber-900 dark:text-amber-200 cursor-pointer">
                <input type="checkbox" className="chk mt-0.5 !h-3.5 !w-3.5" checked={rpmVerified}
                  disabled={!Number.isFinite(spindleRpm) || spindleRpm <= 0}
                  onChange={(e) => onChangeRpmVerified(e.target.checked)} />
                <span>I verified this RPM ({spindleRpm}) against the physical machine/controller.</span>
              </label>
            </div>
          </div>
        ) : (
          /* SETUP & NESTING PARAMETERS TAB */
          <div className="p-2.5 space-y-2.5">
            {mode === "nesting" && placedSheet && (
              <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0d1626] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-ink-100">Sheet Nesting &amp; Cut Order</span>
                  <Btn size="sm" variant="primary" className="!py-0.5 !px-2 text-[9.5px]" onClick={onReNestUnlocked}>
                    <RefreshCw size={10} /> Re-nest Unlocked
                  </Btn>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Btn size="sm" variant="ghost" className="!py-0.5 !px-1.5 text-[9.5px]" onClick={onRestoreNestLayout}>Restore Layout</Btn>
                  <Btn size="sm" variant="ghost" className="!py-0.5 !px-1.5 text-[9.5px]" onClick={onRestoreNestOrder}>Restore Cut Order</Btn>
                </div>
                <label className="flex items-center gap-1.5 text-[9.5px] text-ink-300">
                  <input type="checkbox" className="chk !h-3 !w-3" checked={applyStartNodeToSimilar} onChange={(e) => onToggleApplyStartNodeSimilar(e.target.checked)} />
                  Apply chosen start node to similar parts
                </label>
                {focusBoard != null && placedSheet.placed[focusBoard] && (
                  <div className="grid grid-cols-2 gap-1.5 rounded-[4px] border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-black/20 p-1.5">
                    <label className="text-[9px] text-ink-400">Placed X (mm)
                      <input type="number" step="0.5" className="inp mt-0.5 !py-0.5 font-mono text-[10px]" value={placedSheet.placed[focusBoard].x}
                        onChange={(e) => onSetPartPlacement(focusBoard, Number(e.target.value), placedSheet.placed[focusBoard].y)} />
                    </label>
                    <label className="text-[9px] text-ink-400">Placed Y (mm)
                      <input type="number" step="0.5" className="inp mt-0.5 !py-0.5 font-mono text-[10px]" value={placedSheet.placed[focusBoard].y}
                        onChange={(e) => onSetPartPlacement(focusBoard, placedSheet.placed[focusBoard].x, Number(e.target.value))} />
                    </label>
                  </div>
                )}
                <div className="max-h-44 overflow-y-auto rounded-[4px] border border-slate-200 dark:border-white/[0.06] divide-y divide-slate-200/60 dark:divide-white/[0.04]">
                  {partOrder.map((partIndex, orderIdx) => {
                    const placed = placedSheet.placed[partIndex];
                    if (!placed) return null;
                    const profilePath = paths.find((p) => p.id.startsWith(`part-${partIndex + 1}-`) && p.kind === "profile");
                    const nodeCount = profilePath?.points?.length ? cncProfileStartNodePoints(profilePath.points).length : 0;
                    const selNode = (startNodesByPart[partIndex] ?? 0) % Math.max(1, nodeCount);
                    return (
                      <div key={`${placed.part.name}-${partIndex}`} className={`flex items-center justify-between gap-1 px-2 py-1 text-[10px] ${focusBoard === partIndex ? "bg-sky-500/10" : ""}`}>
                        <button type="button" onClick={() => onFocusBoard(focusBoard === partIndex ? null : partIndex)} className="min-w-0 flex-1 text-left truncate">
                          <span className="font-mono text-sky-600 dark:text-sky-300 mr-1">{String(orderIdx + 1).padStart(2, "0")}</span>
                          <span className="font-medium text-ink-100">{placed.part.name}</span>
                          {nodeCount > 0 && <span className="ml-1 text-[8.5px] text-ink-400">N{selNode + 1}</span>}
                        </button>
                        <div className="flex items-center shrink-0">
                          <Btn size="sm" variant="ghost" className="!px-1 !py-0.5" disabled={postController === "syntec-atc" || orderIdx === 0} onClick={() => onMovePartOrder(partIndex, -1)}><ArrowUp size={11} /></Btn>
                          <Btn size="sm" variant="ghost" className="!px-1 !py-0.5" disabled={postController === "syntec-atc" || orderIdx === partOrder.length - 1} onClick={() => onMovePartOrder(partIndex, 1)}><ArrowDown size={11} /></Btn>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Milling & Post Settings */}
            <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0d1626] p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-ink-100">Work Setup &amp; Hold-Down</span>
                <Btn size="sm" variant="ghost" className="!py-0.5 !px-1.5 text-[9.5px]" onClick={onSaveTabSettings}>Save Defaults</Btn>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="text-[9.5px] text-ink-400">Hold-down Mode
                  <select className="inp mt-0.5 !py-1 text-[10px]" value={holdDownMode} onChange={(e) => onChangeHoldDownMode(e.target.value as CncHoldDownMode)}>
                    <option value="tabs">Holding Tabs</option>
                    <option value="onion-skin">Onion-Skin</option>
                    <option value="both">Tabs + Onion-Skin</option>
                  </select>
                </label>
                <label className="text-[9.5px] text-ink-400">Groove Depth (mm)
                  <input type="number" step="0.5" min="0.5" className="inp mt-0.5 !py-1 font-mono text-[10px]" value={grooveDepth} onChange={(e) => onChangeGrooveDepth(Number(e.target.value) || 0)} />
                </label>
                {(holdDownMode === "tabs" || holdDownMode === "both") && (
                  <>
                    <label className="text-[9.5px] text-ink-400">Tabs / Part
                      <input type="number" min="0" step="1" className="inp mt-0.5 !py-1 font-mono text-[10px]" value={tabCount} onChange={(e) => onChangeTabCount(Number(e.target.value) || 0)} />
                    </label>
                    <label className="text-[9.5px] text-ink-400">Tab Width (mm)
                      <input type="number" min="2" step="1" className="inp mt-0.5 !py-1 font-mono text-[10px]" value={tabWidth} onChange={(e) => onChangeTabWidth(Number(e.target.value) || 0)} />
                    </label>
                    <label className="text-[9.5px] text-ink-400">Tab Thickness (mm)
                      <input type="number" min="0.5" step="0.5" className="inp mt-0.5 !py-1 font-mono text-[10px]" value={tabThickness} onChange={(e) => onChangeTabThickness(Number(e.target.value) || 0)} />
                    </label>
                  </>
                )}
                {(holdDownMode === "onion-skin" || holdDownMode === "both") && (
                  <label className="text-[9.5px] text-ink-400">Onion Skin (mm)
                    <input type="number" min="0.1" step="0.1" className="inp mt-0.5 !py-1 font-mono text-[10px]" value={onionSkinMm} onChange={(e) => onChangeOnionSkinMm(Number(e.target.value) || 0.5)} />
                  </label>
                )}
                <label className="text-[9.5px] text-ink-400">Work Origin
                  <select className="inp mt-0.5 !py-1 text-[10px]" value={origin} onChange={(e) => onChangeOrigin(e.target.value as WorkOrigin)}>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="top-left">Top Left</option>
                    <option value="top-right">Top Right</option>
                  </select>
                </label>
                <label className="text-[9.5px] text-ink-400">Work Offset
                  <select className="inp mt-0.5 !py-1 text-[10px]" value={workOffset} onChange={(e) => onChangeWorkOffset(e.target.value as CncWorkOffset)}>
                    {(["G54", "G55", "G56", "G57", "G58", "G59"] as const).map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
              </div>

              {!basicMode && (
                <div className="border-t border-slate-200 dark:border-white/[0.08] pt-2 space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="text-[9.5px] text-ink-400">End Park
                      <select className="inp mt-0.5 !py-1 text-[10px]" value={parkMode} disabled={postController === "syntec-atc"} onChange={(e) => onChangeParkMode(e.target.value as CncParkMode)}>
                        <option value="safe-z">Safe Z</option>
                        <option value="g28">G28 Home Z</option>
                        <option value="g53-z0">G53 Z0</option>
                      </select>
                    </label>
                    <label className="text-[9.5px] text-ink-400">Ramp Length (mm)
                      <input type="number" min="2" max="80" step="2" disabled={!rampEnabled} className="inp mt-0.5 !py-1 font-mono text-[10px]" value={rampLengthMm}
                        onChange={(e) => onChangeRampLengthMm(Number(e.target.value) || 20)} />
                    </label>
                    {isSyntecBottomRef && (
                      <>
                        <label className="text-[9.5px] text-ink-400">Home X (mm)
                          <input type="number" className="inp mt-0.5 !py-1 font-mono text-[10px]" value={machineHomeX} onChange={(e) => onChangeMachineHomeX(Number(e.target.value) || 0)} />
                        </label>
                        <label className="text-[9.5px] text-ink-400">Home Y (mm)
                          <input type="number" className="inp mt-0.5 !py-1 font-mono text-[10px]" value={machineHomeY} onChange={(e) => onChangeMachineHomeY(Number(e.target.value) || 0)} />
                        </label>
                        <label className="col-span-2 text-[9.5px] text-ink-400">Park Z (mm)
                          <input type="number" className="inp mt-0.5 !py-1 font-mono text-[10px]" value={machineParkZ} onChange={(e) => onChangeMachineParkZ(Number(e.target.value) || 100)} />
                        </label>
                      </>
                    )}
                  </div>
                  <label className="flex items-center gap-1.5 text-[10px] text-ink-200">
                    <input type="checkbox" className="chk !h-3 !w-3" checked={rampEnabled} onChange={(e) => onChangeRampEnabled(e.target.checked)} />
                    Ramp lead-in &amp; helical entry
                  </label>
                  <label className="flex items-center gap-1.5 text-[10px] text-ink-200">
                    <input type="checkbox" className="chk !h-3 !w-3" checked={useCannedDrill} onChange={(e) => onChangeUseCannedDrill(e.target.checked)} />
                    Canned drill cycles (G81 / G83)
                  </label>
                  {postController !== "syntec-atc" && (
                    <label className="flex items-center gap-1.5 text-[10px] text-ink-200">
                      <input type="checkbox" className="chk !h-3 !w-3" checked={vacuumControl} onChange={(e) => onChangeVacuumControl(e.target.checked)} />
                      Vacuum / dust hood output (M8/M9)
                    </label>
                  )}
                  <label className="flex items-center gap-1.5 text-[10px] text-ink-200">
                    <input type="checkbox" className="chk !h-3 !w-3" checked={optimizeRapids} disabled={postController === "syntec-atc"} onChange={(e) => onChangeOptimizeRapids(e.target.checked)} />
                    Optimize rapid travel path
                  </label>
                </div>
              )}

              {/* Sheet Clamp Screw Holes */}
              {mode === "nesting" && placedSheet && (
                <div className="border-t border-slate-200 dark:border-white/[0.08] pt-2 space-y-1.5">
                  <label className="flex items-start gap-1.5 text-[10px] text-ink-200">
                    <input type="checkbox" className="chk mt-0.5 !h-3 !w-3" checked={screwHolesEnabled} disabled={!clampDrillTools.length}
                      onChange={(e) => onChangeScrewHolesEnabled(e.target.checked)} />
                    <span>Add Ø{ATC_CLAMP_HOLE_DIAMETER}mm clamp screw holes along sheet edge</span>
                  </label>
                  {screwHolesEnabled && clampDrillTools.length > 0 && (
                    <div className="pl-4 space-y-1.5">
                      <select className="inp !py-0.5 text-[10px]" value={screwHoleToolNumber} onChange={(e) => { onChangeScrewHoleToolNumber(Number(e.target.value)); onChangeScrewDrillVerified(false); }}>
                        {clampDrillTools.map((t) => <option key={t.toolNumber} value={t.toolNumber}>T{t.toolNumber} · {t.name}</option>)}
                      </select>
                      <input type="number" step="0.5" min="0.5" max={placedSheet.thickness - 0.5} className="inp !py-0.5 font-mono text-[10px]" value={screwHoleDepth}
                        onChange={(e) => { onChangeScrewHoleDepth(Number(e.target.value) || 0); onChangeScrewDrillVerified(false); }} />
                      <label className="flex items-start gap-1.5 text-[9.5px] text-amber-800 dark:text-amber-200">
                        <input type="checkbox" className="chk mt-0.5 !h-3 !w-3" checked={screwDrillVerified} onChange={(e) => onChangeScrewDrillVerified(e.target.checked)} />
                        Verified physical Ø10mm clamp drill &amp; shallow depth
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
