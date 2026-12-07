import { useEffect, useMemo, useState } from "react";
import { FileDown, FolderDown, Layers, PackageOpen } from "lucide-react";
import type { Cabinet, PanelItem, PartMaterial, Settings } from "../types";
import { buildDxf, dxfFileDefs, plyGroupMatch } from "../lib/dxf";
import { allPartsMerged, type CutListOverrides, type GrainOverrides, type RotationOverrides, type SizeOverrides, type SkipNestOverrides } from "../lib/model";
import { nestParts } from "../lib/nesting";
import { downloadRaw } from "../lib/export";
import { Btn, Empty, Stat } from "../components/ui";
import { ProductionPreflight } from "../components/ProductionPreflight";
import { collectProductionIssues, type ProductionIssue } from "../lib/preflight";

const TONE: Record<PartMaterial, "ok" | "warn" | "default"> = {
  plywood: "ok",
  mdf: "warn",
  back: "default",
  glass: "default",
};

export function DxfTab({
  cabinets,
  settings,
  grain = {},
  setSettings,
  panels = [],
  rotation = {},
  skipNest = {},
  sizeOverride = {},
  cutListOverrides = {},
  onNavigateToIssue,
}: {
  cabinets: Cabinet[];
  settings: Settings;
  grain?: GrainOverrides;
  setSettings?: (s: Settings) => void;
  panels?: PanelItem[];
  rotation?: RotationOverrides;
  skipNest?: SkipNestOverrides;
  sizeOverride?: SizeOverrides;
  cutListOverrides?: CutListOverrides;
  onNavigateToIssue?: (issue: ProductionIssue) => void;
}) {
  const defs = useMemo(() => dxfFileDefs(settings), [settings]);
  // cut-list manual 90° rotations are part of the input — the DXF nests the
  // rotated pieces exactly as the cut list shows them
  const parts = useMemo(
    () => allPartsMerged(cabinets, settings, grain, panels, rotation, skipNest, sizeOverride, cutListOverrides),
    [cabinets, settings, grain, panels, rotation, skipNest, sizeOverride, cutListOverrides],
  );
  const groups = useMemo(() => nestParts(parts, settings), [parts, settings]);
  const hasOverride = parts.some((p) => p.sizeOverride);
  const [preview, setPreview] = useState<string>("");
  const [allowInvalidExport, setAllowInvalidExport] = useState(false);
  const preflightIssues = useMemo(
    () => collectProductionIssues(cabinets, settings, panels, sizeOverride, grain, rotation, skipNest, cutListOverrides),
    [cabinets, settings, panels, sizeOverride, grain, rotation, skipNest, cutListOverrides],
  );
  const blockingIssues = preflightIssues.filter((issue) => issue.level === "error");
  const blockingFingerprint = blockingIssues.map((issue) => `${issue.area}:${issue.message}`).join("|");
  const exportBlocked = blockingIssues.length > 0 && !allowInvalidExport;
  useEffect(() => setAllowInvalidExport(false), [blockingFingerprint]);

  if (cabinets.length === 0 && panels.length === 0) {
    return (
      <div className="cad-pane rounded-[5px] border border-slate-200 dark:border-white/[0.08] p-6 anim-rise">
        <Empty title="Nothing to export" sub="Add cabinets (or raw panels), then export nested DXF sheets ready for your CAM pipeline." icon={<PackageOpen size={26} />} />
      </div>
    );
  }

  const matStats = (mat: PartMaterial, matId?: string | null) => {
    // plywood AND veneer-back use the shared rule-J match (default "def"
    // group → project-default file) — keeps the table in sync with buildDxf
    const gs = groups.filter((g) => {
      if (g.material !== mat) return false;
      if (mat === "plywood" || mat === "back") return plyGroupMatch(g, matId, settings.defaultPlyId);
      return true;
    });
    const sheets = gs.reduce((a, g) => a + g.sheets.length, 0);
    const parts = gs.reduce((a, g) => a + g.partCount, 0);
    const util = gs.length ? gs.reduce((a, g) => a + g.avgUtil, 0) / gs.length : 0;
    const thks = gs.map((g) => g.thickness).join(" / ");
    return { sheets, parts, util, thks };
  };

  const doExport = (mat: PartMaterial | null, labels: boolean, matId?: string | null) => {
    if (exportBlocked) {
      setPreview("DXF export is blocked by preflight errors. Review the report or explicitly allow export after checking the issues.");
      return;
    }
    if (mat === null) {
      let made = 0;
      const skipped: string[] = [];
      defs.forEach((d) => {
        const st = matStats(d.material, d.matId);
        if (st.sheets === 0) {
          skipped.push(d.title); // a 0-sheet DXF is just a header — it opens EMPTY
          return;
        }
        downloadRaw(`${d.filename}${labels ? "" : "_nolabel"}.dxf`, buildDxf(cabinets, settings, d.material, labels, grain, d.matId, panels, rotation, skipNest, sizeOverride));
        made++;
      });
      setPreview(
        `Exported ${made} DXF file(s)${labels ? "" : " without labels"}${skipped.length ? ` · skipped ${skipped.length} empty file(s): ${skipped.join(", ")}` : ""}.`,
      );
      return;
    }
    const def = defs.find((d) => d.material === mat && d.matId === (matId ?? null))!;
    const st = matStats(mat, def.matId);
    if (st.sheets === 0) {
      setPreview(`Nothing to cut from ${def.title} — the file was skipped (a 0-sheet DXF opens empty).`);
      return;
    }
    const name = `${def.filename}${labels ? "" : "_nolabel"}.dxf`;
    downloadRaw(name, buildDxf(cabinets, settings, mat, labels, grain, def.matId, panels, rotation, skipNest, sizeOverride));
    setPreview(
      `Exported ${name} — ${st.sheets} sheet(s), ${st.parts} parts, avg util ${(st.util * 100).toFixed(1)}%${labels ? "" : " (no labels)"}.`,
    );
  };

  return (
    <div className="cad-pane rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden anim-rise">
      <div className="cad-pane-header flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <FolderDown size={15} className="text-sky-600 dark:text-sky-400" />
          <span className="font-display font-semibold text-ink-100">DXF Export — Flat Layout ({defs.length} files by material)</span>
        </div>
        {setSettings && (
          <label
            className={`cad-toolbtn cursor-pointer border text-[11px] ${
              settings.bandMarkers !== false
                ? "active"
                : "border-slate-200 dark:border-white/[0.08]"
            }`}
            title="Edge-banding arrows: 3 small triangle arrowheads per banded edge on the BANDING layer — uncheck to export DXF without them"
          >
            <input
              type="checkbox"
              className="chk !h-3.5 !w-3.5"
              checked={settings.bandMarkers !== false}
              onChange={(e) => setSettings({ ...settings, bandMarkers: e.target.checked })}
            />
            Edge Arrows (BANDING layer)
          </label>
        )}
      </div>

      <div className="p-4 space-y-4">
        {hasOverride && (
          <div className="flex items-start gap-2 rounded-[4px] border border-amber-500/35 dark:border-amber-400/40 bg-amber-50 dark:bg-amber-400/10 px-3 py-2 text-[12px] text-amber-900 dark:text-amber-200">
            <Layers size={15} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <b>Nest-only size overrides active.</b> Some exported parts are cut at edited sizes that <b>don't match the 3D model</b> — these
              sheets reflect the overridden Length/Width, not the cabinet geometry. Verify before cutting.
            </span>
          </div>
        )}

        <ProductionPreflight issues={preflightIssues} onNavigate={onNavigateToIssue} />
        {blockingIssues.length > 0 && (
          <label className="flex cursor-pointer items-start gap-2 rounded-[4px] border border-red-500/30 dark:border-red-400/20 bg-red-50 dark:bg-red-400/[0.04] p-2.5 text-[11px] text-red-800 dark:text-red-100">
            <input type="checkbox" className="chk mt-0.5" checked={allowInvalidExport} onChange={(e) => setAllowInvalidExport(e.target.checked)} />
            I reviewed the blocking issues and want to export anyway
          </label>
        )}

        <div className="rounded-[4px] border border-sky-500/30 dark:border-sky-400/20 bg-sky-50 dark:bg-sky-400/[0.05] px-3.5 py-2.5 text-[12px] text-sky-900 dark:text-sky-200/90 leading-relaxed">
          <span className="font-semibold">DXF Layers:</span> CUT · CLAMP_HOLES · SHELF_HOLES · SLIDE_HOLES · DRAWER_GROOVE · SHEET · LABEL
          {settings.bandMarkers !== false ? " · BANDING (edge arrows ON)" : ""}.
          Units mm, AutoCAD R12-compatible (LINE / CIRCLE / TEXT). Sheets tiled N columns × 5 rows with 10mm clamping holes in free areas (≥300mm apart). Ø35 hinge cups stay out of the DXF.
        </div>

        <div className="space-y-2">
          <div className="flex gap-2 flex-wrap">
            {defs.map((d) => (
              <Btn key={d.filename} variant={TONE[d.material]} disabled={exportBlocked} title={exportBlocked ? "Resolve preflight errors or check the reviewed override" : undefined} onClick={() => doExport(d.material, true, d.matId)}>
                <FileDown size={14} /> {d.title} DXF
              </Btn>
            ))}
            <Btn variant="primary" disabled={exportBlocked} title={exportBlocked ? "Resolve preflight errors or check the reviewed override" : undefined} onClick={() => doExport(null, true)}>
              <Layers size={14} /> All {defs.length} files
            </Btn>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {defs.map((d) => (
              <Btn key={d.filename + "nl"} size="sm" variant={TONE[d.material]} disabled={exportBlocked} title={exportBlocked ? "Resolve preflight errors or check the reviewed override" : undefined} onClick={() => doExport(d.material, false, d.matId)}>
                {d.title} (no labels)
              </Btn>
            ))}
            <Btn size="sm" disabled={exportBlocked} title={exportBlocked ? "Resolve preflight errors or check the reviewed override" : undefined} onClick={() => doExport(null, false)}>
              All {defs.length} (no labels)
            </Btn>
          </div>
        </div>

        <div className="flex gap-2.5 flex-wrap">
          {groups.map((g) => (
            <Stat
              key={g.key}
              label={g.key}
              value={`${g.sheets.length}`}
              unit={`sheet(s) · ${(g.avgUtil * 100).toFixed(0)}% util`}
              tone={g.material === "mdf" ? "#fbbf24" : g.material === "back" ? "#94a3b8" : "#6ee7b7"}
            />
          ))}
        </div>

        {preview && (
          <div className="rounded-[4px] border border-teal-500/35 dark:border-teal-400/25 bg-teal-50 dark:bg-teal-400/[0.06] px-3.5 py-2.5 text-[12px] text-teal-800 dark:text-teal-200">
            {preview}
          </div>
        )}

        <div className="overflow-x-auto rounded-[4px] border border-slate-200 dark:border-white/[0.08]">
          <table className="tbl w-full min-w-[560px]">
            <thead>
              <tr><th>File</th><th>Contents</th><th className="!text-right">Sheets</th><th className="!text-right">Parts</th><th className="!text-right">Avg util</th></tr>
            </thead>
            <tbody className="bg-white dark:bg-[#0b121e]">
              {defs.map((d) => {
                const st = matStats(d.material, d.matId);
                return (
                  <tr key={d.filename}>
                    <td className="font-mono text-sky-700 dark:text-sky-300">{d.filename}.dxf</td>
                    <td className="text-ink-300">
                      {d.title} {st.thks ? `${st.thks}mm` : ""}
                      {d.material === "plywood" ? " — carcass, shelves, kicks, drawer boxes" : d.material === "mdf" ? " — doors & drawer fronts" : " — back panels & drawer bottoms"}
                    </td>
                    <td className="!text-right font-mono">{st.sheets}</td>
                    <td className="!text-right font-mono">{st.parts}</td>
                    <td className="!text-right font-mono text-teal-700 dark:text-teal-300">{st.sheets ? `${(st.util * 100).toFixed(1)}%` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
