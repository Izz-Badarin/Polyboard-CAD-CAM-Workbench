import { useMemo, useState } from "react";
import { AlertCircle, Check, Clipboard, Download, FileCode2, Layers, ShieldCheck } from "lucide-react";
import type { CncController, CncWorkflowMode, MachineToolProfile, Part, Settings } from "../../types";
import type { Sheet } from "../../lib/nesting";
import type { CncValidationReport } from "../../lib/cncValidation";
import { cncProgramExtension, cncProgramFormatLabel } from "../../lib/gcode";
import { buildSheetMachiningIR, postProcessorRegistry } from "../../lib/postProcessors";
import { downloadRaw } from "../../lib/export";
import { Btn } from "../ui";

export function CncExportPanel({
  mode,
  profile,
  postController,
  onChangePostController,
  settings,
  sheet,
  allSheets,
  activePart,
  clampAxis,
  program,
  programExtension,
  validationReport,
  workOffset,
  acknowledged,
  setAcknowledged,
  batchAcknowledged,
  setBatchAcknowledged,
  rpmVerified,
  onDownloadCurrent,
  onDownloadAllSheets,
  batchExportMessage,
  estimatedSeconds,
}: {
  mode: CncWorkflowMode;
  profile: MachineToolProfile | undefined;
  postController: CncController;
  onChangePostController: (ctrl: CncController) => void;
  settings: Settings;
  sheet: Sheet | null;
  allSheets: Sheet[];
  activePart: Part | null;
  clampAxis: "X" | "Y";
  program: string;
  programExtension: string;
  validationReport: CncValidationReport;
  workOffset: string;
  acknowledged: boolean;
  setAcknowledged: (v: boolean) => void;
  batchAcknowledged: boolean;
  setBatchAcknowledged: (v: boolean) => void;
  rpmVerified: boolean;
  onDownloadCurrent: () => void;
  onDownloadAllSheets: () => void;
  batchExportMessage: string;
  estimatedSeconds: number | null;
}) {
  const [copyMsg, setCopyMsg] = useState("");
  const allDialects = useMemo(() => postProcessorRegistry.listProfiles(), []);
  const [dialectQuery, setDialectQuery] = useState("");
  const [selectedDialectId, setSelectedDialectId] = useState(() => allDialects[0]?.id ?? "");
  const [flipSide, setFlipSide] = useState<"front" | "back">("front");

  const filteredDialects = useMemo(() => {
    const q = dialectQuery.trim().toLowerCase();
    if (!q) return allDialects;
    return allDialects.filter((d) => `${d.vendor} ${d.model} ${d.family} ${d.fileExtension}`.toLowerCase().includes(q));
  }, [allDialects, dialectQuery]);

  const dialectOutput = useMemo(() => {
    if (!sheet) return null;
    const id = filteredDialects.some((d) => d.id === selectedDialectId)
      ? selectedDialectId
      : (filteredDialects[0]?.id ?? allDialects[0]?.id);
    if (!id) return null;
    try {
      const ir = buildSheetMachiningIR(sheet, settings, flipSide, clampAxis);
      return postProcessorRegistry.emit(ir, id);
    } catch {
      return null;
    }
  }, [sheet, settings, flipSide, clampAxis, selectedDialectId, filteredDialects, allDialects]);

  const handleCopy = async () => {
    if (!program) return;
    try {
      await navigator.clipboard.writeText(program);
      setCopyMsg("NC program copied to clipboard.");
    } catch (err) {
      setCopyMsg(`Copy failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const canSingleExport = validationReport.canExport && Boolean(program) && acknowledged;
  const canBatchExport = validationReport.canExport && rpmVerified && batchAcknowledged && mode === "nesting" && allSheets.length > 0;

  return (
    <div className="space-y-3 p-3">
      {/* Machine & Dialect Card */}
      <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0d1626] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-ink-100">Active Target Post-Processor</span>
          <span className="rounded-[3px] border border-sky-500/30 bg-sky-50 dark:bg-sky-400/10 px-1.5 py-0.5 font-mono text-[9.5px] text-sky-700 dark:text-sky-300">
            {programExtension || cncProgramExtension(postController)}
          </span>
        </div>
        <div className="text-[10.5px] text-ink-300">
          Machine: <strong className="text-ink-100">{profile?.name ?? "None"}</strong>
          {profile?.controllerModel && <span className="text-ink-400"> · {profile.controllerModel}</span>}
        </div>
        {profile?.extensionDrillUnit?.enabled && (
          <div className="rounded-[3px] border border-teal-500/30 bg-teal-50/70 dark:bg-teal-400/[0.08] px-2 py-1 text-[10px] text-teal-800 dark:text-teal-200">
            Extension Drill Unit Active: 9V + 6H spindles (T101–T115) included in post output
          </div>
        )}
        <label className="block text-[10px] text-ink-400">Controller Format
          <select className="inp mt-1 text-[11px]" value={postController} onChange={(e) => onChangePostController(e.target.value as CncController)}>
            <option value="syntec-atc">Syntec E60 / Syntec-MM-Arcs-ATC (*.TXT)</option>
            <option value="artcam-atc">ArtCAM ATC Single-Tool (*.TXT)</option>
            <option value="iso-tap">ISO Standard G-code (*.tap)</option>
            <option value="grbl">GRBL (*.nc)</option>
            <option value="mach3">Mach3 (*.nc)</option>
            <option value="linuxcnc">LinuxCNC (*.nc)</option>
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-ink-400 tabular-nums">
          <span>Format: {cncProgramFormatLabel(postController)}</span>
          {estimatedSeconds != null && <span>· Cycle: {Math.floor(estimatedSeconds / 60)}m {Math.round(estimatedSeconds % 60)}s</span>}
          <span>· Lines: {program ? program.split(/\r?\n/).length : 0}</span>
        </div>
      </div>

      {/* Validation Status */}
      {!validationReport.canExport ? (
        <div className="rounded-[5px] border border-red-500/40 bg-red-50 dark:bg-red-500/[0.08] p-2.5 text-[11px] text-red-800 dark:text-red-200 space-y-1" role="alert">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertCircle size={13} /> Export Blocked ({validationReport.errors.length} error{validationReport.errors.length === 1 ? "" : "s"})
          </div>
          <ul className="list-disc pl-4 space-y-0.5 text-[10.5px]">
            {validationReport.errors.slice(0, 4).map((e) => (
              <li key={e.id}>{e.title}: {e.message}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-[5px] border border-teal-500/35 bg-teal-50 dark:bg-teal-400/[0.08] px-2.5 py-2 text-[11px] text-teal-900 dark:text-teal-200 flex items-center gap-2">
          <ShieldCheck size={14} className="shrink-0" />
          <span>All safety &amp; tooling checks passed. Confirm operator sign-off below to download NC files.</span>
        </div>
      )}

      {/* Safety Acknowledgements */}
      <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0d1626] p-2.5 space-y-2">
        <label className="flex items-start gap-2 text-[10.5px] leading-snug text-ink-200 cursor-pointer">
          <input type="checkbox" className="chk mt-0.5 !h-3.5 !w-3.5" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
          <span>
            I verified the <strong>{postController}</strong> post, work offset (<strong>{workOffset}</strong>), active tools, safe Z, and stock hold-down for{" "}
            {mode === "point-to-point" ? (activePart?.name ?? "this panel") : `Sheet ${(sheet?.index ?? 0) + 1}`}.
          </span>
        </label>
        {mode === "nesting" && allSheets.length > 1 && (
          <label className="flex items-start gap-2 text-[10.5px] leading-snug text-ink-200 cursor-pointer">
            <input type="checkbox" className="chk mt-0.5 !h-3.5 !w-3.5" checked={batchAcknowledged} onChange={(e) => setBatchAcknowledged(e.target.checked)} />
            <span>I verified layouts and clamp/vacuum hold-down across all {allSheets.length} sheets for batch export.</span>
          </label>
        )}

        <div className="flex flex-wrap gap-1.5 pt-1">
          <Btn size="sm" variant="primary" disabled={!canSingleExport} onClick={onDownloadCurrent}>
            <Download size={12} /> {mode === "point-to-point" ? "Export Panel NC" : `Download Sheet ${(sheet?.index ?? 0) + 1}`}
          </Btn>
          {mode === "nesting" && (
            <Btn size="sm" disabled={!canBatchExport} onClick={onDownloadAllSheets}>
              <Layers size={12} /> Batch Export All ({allSheets.length})
            </Btn>
          )}
          <Btn size="sm" variant="default" disabled={!validationReport.canExport || !program} onClick={() => void handleCopy()}>
            {copyMsg.startsWith("NC program") ? <Check size={12} /> : <Clipboard size={12} />} Copy NC
          </Btn>
        </div>
        {batchExportMessage && <p className="text-[10.5px] text-sky-700 dark:text-sky-300" role="status">{batchExportMessage}</p>}
        {copyMsg && <p className="text-[10.5px] text-teal-700 dark:text-teal-300" role="status">{copyMsg}</p>}
      </div>

      {/* Multi-Vendor Industrial Post-Processors (180+ Dialects: Biesse CIX, SCM XXL, Homag MPR, Fanuc, etc.) */}
      {mode === "nesting" && sheet && (
        <div className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0d1626] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-100">
              <FileCode2 size={13} className="text-sky-600 dark:text-sky-400" />
              Machine-Specific Dialects ({allDialects.length})
            </span>
            <span className="font-mono text-[9.5px] text-ink-400">{dialectOutput?.profile.fileExtension ?? ".cix"}</span>
          </div>
          <input
            type="search"
            className="inp !py-1 text-[10.5px]"
            value={dialectQuery}
            onChange={(e) => setDialectQuery(e.target.value)}
            placeholder="Search Biesse, SCM, Homag, Weeke, Fanuc, .cix, .mpr…"
          />
          <select
            className="inp !py-1 text-[10.5px]"
            value={filteredDialects.some((d) => d.id === selectedDialectId) ? selectedDialectId : (filteredDialects[0]?.id ?? "")}
            onChange={(e) => setSelectedDialectId(e.target.value)}
          >
            {filteredDialects.map((d) => (
              <option key={d.id} value={d.id}>
                {d.vendor} · {d.model} ({d.fileExtension})
              </option>
            ))}
          </select>
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-[4px] border border-slate-300 dark:border-white/[0.12] overflow-hidden text-[10px]">
              {(["front", "back"] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setFlipSide(side)}
                  className={`px-2 py-0.5 font-medium ${flipSide === side ? "bg-sky-600 text-white" : "text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.05]"}`}
                >
                  {side === "front" ? "Front Pass" : "Flipside Pass"}
                </button>
              ))}
            </div>
            <Btn
              size="sm"
              disabled={!validationReport.canExport || !dialectOutput}
              onClick={() => {
                if (!dialectOutput || !sheet) return;
                const name = `sheet-${sheet.index + 1}-${flipSide}-${dialectOutput.profile.id}${dialectOutput.profile.fileExtension}`.replace(/[^\w.-]+/g, "_");
                downloadRaw(name, dialectOutput.content, "text/plain");
              }}
            >
              <Download size={11} /> Export {dialectOutput?.profile.fileExtension ?? ""}
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}
