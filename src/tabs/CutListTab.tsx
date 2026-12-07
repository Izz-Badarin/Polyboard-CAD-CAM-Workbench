import { useEffect, useMemo, useState } from "react";
import { Compass, Download, FileSpreadsheet, FileText, LayoutList, Printer, Tags, Lock, RotateCw } from "lucide-react";
import type { Cabinet, PanelItem, ProjectInfo, Settings } from "../types";
import { MATERIAL_LABEL } from "../types";
import { allProjectPartsMerged, bandLengthMm, bandStr, partToggleId, type CutListOverrides, type GrainOverrides, type RotationOverrides, type SizeOverrides, type SkipNestOverrides } from "../lib/model";
import { partMatName, plyMaterialById } from "../lib/defaults";
import { cutListCsv, cutListHtml, download, labelsHtml, openPrintWindow, shopDrawingHtml } from "../lib/export";
import { partColor } from "../lib/nesting";
import { Btn, Chip, Empty, Num, Stat } from "../components/ui";
import { useDebounced } from "../lib/useDebounced";
import { collectProductionIssues, type ProductionIssue } from "../lib/preflight";
import { ProductionPreflight } from "../components/ProductionPreflight";

/* English-only labels */
const L: Record<string, string> = {
  noParts: "No parts yet",
  addCabinetsFirst: "Add cabinets first.",
  cutList: "Cut List",
  grainHint: "Checked = grain locked (no rotation during nesting).",
  csv: "CSV",
  print: "HTML / Print",
  pdf: "PDF",
  labels: "Part labels",
  parts: "Parts",
  netArea: "Net area",
  holes: "Holes",
  edgeBanding: "Edge banding",
  grainLock: "Grain lock",
  cabinets: "Cabinet",
  part: "Part",
  grain: "Grain",
  length: "Length",
  width: "Width",
  qty: "Qty",
  banding: "Banding",
  bend: "Bend (m)",
  shape: "Shape",
  polygon: "polygon",
  rect: "rect",
};
const lang = "en";
const t = (_l: string, k: string) => L[k] ?? k;

export function CutListTab({
  cabinets,
  settings,
  grain,
  setGrain,
  panels = [],
  project = null,
  rotation = {},
  skipNest = {},
  setSkipNest,
  sizeOverride = {},
  setSizeOverride,
  cutListOverrides = {},
  setCutListOverrides,
  setRotation,
  onNavigateToIssue,
}: {
  cabinets: Cabinet[];
  settings: Settings;
  grain: GrainOverrides;
  setGrain: (fn: (g: GrainOverrides) => GrainOverrides) => void;
  panels?: PanelItem[];
  project?: ProjectInfo | null;
  rotation?: RotationOverrides;
  setRotation?: (fn: (r: RotationOverrides) => RotationOverrides) => void;
  skipNest: SkipNestOverrides;
  setSkipNest: (fn: (s: SkipNestOverrides) => SkipNestOverrides) => void;
  sizeOverride: SizeOverrides;
  setSizeOverride: (fn: (s: SizeOverrides) => SizeOverrides) => void;
  cutListOverrides?: CutListOverrides;
  setCutListOverrides: (fn: (overrides: CutListOverrides) => CutListOverrides) => void;
  onNavigateToIssue?: (issue: ProductionIssue) => void;
}) {
  // heavy recompute — let typing settle first
  const dCabinets = useDebounced(cabinets, 180);
  const dSettings = useDebounced(settings, 180);
  const dPanels = useDebounced(panels, 180);
  const parts = useMemo(
    () => allProjectPartsMerged(dCabinets, dSettings, project, grain, dPanels, rotation, skipNest, sizeOverride, cutListOverrides),
    [dCabinets, dSettings, project, grain, dPanels, rotation, skipNest, sizeOverride, cutListOverrides],
  );
  const autoPartNumber = useMemo(() => new Map(parts.map((p, index) => [partToggleId(p), index + 1])), [parts]);
  const [filterCab, setFilterCab] = useState<string>("all");
  const [filterMat, setFilterMat] = useState<string>("all");
  const [cutListDrafts, setCutListDrafts] = useState<Record<string, string>>({});
  const [allowInvalidExport, setAllowInvalidExport] = useState(false);
  const preflightIssues = useMemo(
    () => collectProductionIssues(cabinets, settings, panels, sizeOverride, grain, rotation, skipNest, cutListOverrides),
    [cabinets, settings, panels, sizeOverride, grain, rotation, skipNest, cutListOverrides],
  );
  const blockingIssues = preflightIssues.filter((issue) => issue.level === "error");
  const blockingFingerprint = blockingIssues.map((issue) => `${issue.area}:${issue.message}`).join("|");
  const exportBlocked = blockingIssues.length > 0 && !allowInvalidExport;
  useEffect(() => setAllowInvalidExport(false), [blockingFingerprint]);
  const toggleSkipNest = (cid: string) =>
    setSkipNest((s) => {
      const n = { ...s };
      if (n[cid]) delete n[cid];
      else n[cid] = true;
      return n;
    });
  /** nest-only size override: set one dimension of a row (Length/Width for the sheet only) */
  const setSizeOverrideVal = (cid: string, w: number, h: number) =>
    setSizeOverride((s) => {
      const n = { ...s };
      const wv = Math.round((Number.isFinite(w) && w > 0 ? w : 1) * 10) / 10;
      const hv = Math.round((Number.isFinite(h) && h > 0 ? h : 1) * 10) / 10;
      n[cid] = { w: wv, h: hv };
      return n;
    });
  /** clear a row's nest-only size override → back to the real cabinet size */
  const clearSizeOverride = (cid: string) =>
    setSizeOverride((s) => {
      const n = { ...s };
      delete n[cid];
      return n;
    });
  const setCutListField = (cid: string, field: "number" | "qty", value: number | null) =>
    setCutListOverrides((current) => {
      const next = { ...current };
      const row = { ...(next[cid] ?? {}) };
      if (value === null) delete row[field];
      else if (field === "number") row.number = value;
      else row.qty = value;
      if (Object.keys(row).length) next[cid] = row;
      else delete next[cid];
      return next;
    });
  const finishCutListEdit = (cid: string, field: "number" | "qty", value: string) => {
    const parsed = value.trim() === "" ? null : Number(value);
    if (parsed === null || (Number.isInteger(parsed) && parsed >= 1)) setCutListField(cid, field, parsed);
    setCutListDrafts((drafts) => {
      const next = { ...drafts };
      delete next[`${cid}:${field}`];
      return next;
    });
  };
  const filtered = useMemo(
    () =>
      parts.filter(
        (p) =>
          (filterCab === "all" || p.cabName === filterCab) &&
          (filterMat === "all" || p.material + "@" + p.thickness + "@" + (p.matId ?? "def") === filterMat),
      ),
    [parts, filterCab, filterMat],
  );
  const cabOptions = [...new Set(parts.map((p) => p.cabName))].sort();
  const matOptions = (() => {
    const seen = new Map<string, string>();
    filtered.forEach((p) => {
      const key = p.material + "@" + p.thickness + "@" + (p.matId ?? "def");
      if (seen.has(key)) return;
      let label: string;
      if (p.material === "back" || p.material === "plywood") {
        const m = plyMaterialById(settings, p.matId ?? null);
        label = p.material === "back" ? partMatName(settings, { material: "back", matId: p.matId ?? null }) : m ? m.name : "Plywood";
      } else label = MATERIAL_LABEL[p.material];
      seen.set(key, label + " - " + p.thickness + "mm");
    });
    return [...seen.entries()].map(([k, v]) => ({ value: k, label: v })).sort((a, b) => a.label.localeCompare(b.label));
  })();
  const toggleRotate = (cid: string) =>
    setRotation?.((r) => {
      const n = { ...r };
      if (n[cid]) delete n[cid];
      else n[cid] = true;
      return n;
    });

  const byMat = useMemo(() => {
    const m = new Map<string, typeof parts>();
    filtered.forEach((p) => {
      // plywood material id splits same-thickness plywood into separate groups
      const key = `${p.material}@${p.thickness}@${p.matId ?? "def"}`;
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(p);
    });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  if (cabinets.length === 0 && panels.length === 0) {
    return (
      <div className="cad-pane rounded-[5px] border border-slate-200 dark:border-white/[0.08] p-6 anim-rise">
        <Empty title={t(lang, "noParts")} sub={t(lang, "addCabinetsFirst")} icon={<LayoutList size={26} />} />
      </div>
    );
  }

  const totalParts = filtered.reduce((a, p) => a + p.qty, 0);
  const totalArea = filtered.reduce((a, p) => a + (p.w * p.h * p.qty) / 1e6, 0);
  const totalHoles = filtered.reduce((a, p) => a + p.holes.length * p.qty, 0);
  const bandM =
    filtered.reduce(
      (a, p) => a + ((p.band.top ? p.w : 0) + (p.band.bottom ? p.w : 0) + (p.band.left ? p.h : 0) + (p.band.right ? p.h : 0)) * p.qty,
      0,
    ) / 1000;
  const lockedCount = filtered.filter((p) => p.grain).length;
  const rotatedCount = filtered.filter((p) => p.note.includes("manual 90°")).length;
  const excludedInView = filtered.filter((p) => p.skipNest).length;
  const overriddenCount = parts.filter((p) => p.sizeOverride).length;
  const overriddenInView = filtered.filter((p) => p.sizeOverride).length;

  return (
    <div className="cad-pane rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden anim-rise">
      <div className="cad-pane-header flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <LayoutList size={15} className="text-sky-600 dark:text-sky-400" />
          <span className="font-display font-semibold text-ink-100">{t(lang, "cutList")}</span>
          <Chip tone="slate">{totalParts} pcs</Chip>
          <Chip tone="cobalt">{totalArea.toFixed(2)} m²</Chip>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          <Btn size="sm" disabled={exportBlocked} title={exportBlocked ? "Resolve preflight errors or check the reviewed override" : undefined} onClick={() => download("cut-list.csv", cutListCsv(cabinets, settings, grain, panels, rotation, sizeOverride, cutListOverrides), "text/csv")}>
            <FileSpreadsheet size={13} /> {t(lang, "csv")}
          </Btn>
          <Btn size="sm" variant="ok" disabled={exportBlocked} title={exportBlocked ? "Resolve preflight errors or check the reviewed override" : undefined} onClick={() => openPrintWindow(cutListHtml(cabinets, settings, grain, panels, rotation, sizeOverride, cutListOverrides))}>
            <FileText size={13} /> {t(lang, "print")}
          </Btn>
          <Btn size="sm" variant="warn" disabled={exportBlocked} title={exportBlocked ? "Resolve preflight errors or check the reviewed override" : undefined} onClick={() => openPrintWindow(cutListHtml(cabinets, settings, grain, panels, rotation, sizeOverride, cutListOverrides))}>
            <Printer size={13} /> {t(lang, "pdf")}
          </Btn>
          <Btn size="sm" disabled={exportBlocked} title={exportBlocked ? "Resolve preflight errors or check the reviewed override" : undefined} onClick={() => openPrintWindow(labelsHtml(cabinets, settings, grain, panels, rotation, sizeOverride, cutListOverrides))}>
            <Tags size={13} /> {t(lang, "labels")}
          </Btn>
          <Btn
            size="sm"
            variant="ok"
            disabled={exportBlocked}
            title={exportBlocked ? "Resolve preflight errors or check the reviewed override" : "Front elevation + Side L vs Vertical Divider boring datum schedule + complete cut list"}
            onClick={() => openPrintWindow(shopDrawingHtml(cabinets, settings, project, grain, panels, rotation, sizeOverride, cutListOverrides))}
          >
            <Compass size={13} /> Shop Drawing
          </Btn>
        </div>
      </div>

      {/* Filters & Bulk Grain/Rotation Toolbar */}
      <div className="cad-toolbar justify-between gap-2">
        <div className="flex gap-1.5 flex-wrap items-center">
          <span className="text-[11px] font-medium text-ink-400">Filter:</span>
          <select
            className="inp !w-auto !py-1 !px-2 text-[11.5px]"
            value={filterCab}
            onChange={(e) => setFilterCab(e.target.value)}
            title="Only show this cabinet's parts (across all materials)"
          >
            <option value="all">All cabinets</option>
            {cabOptions.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <select
            className="inp !w-auto !py-1 !px-2 text-[11.5px]"
            value={filterMat}
            onChange={(e) => setFilterMat(e.target.value)}
            title="Only show this material's parts (across all cabinets)"
          >
            <option value="all">All materials</option>
            {matOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          {excludedInView > 0 && <Chip tone="amber">Excluded: {excludedInView}</Chip>}
          {overriddenInView > 0 && (
            <span title="These parts are cut at edited sizes that don't match the 3D model — nesting/DXF show the override, drilling stays on the real geometry">
              <Chip tone="amber">Size override: {overriddenInView}</Chip>
            </span>
          )}
        </div>

        <div className="flex gap-1.5 flex-wrap items-center">
          <Btn size="sm" onClick={() => setGrain(() => Object.fromEntries(parts.map((p) => [partToggleId(p), true])))}>
            <Lock size={12} /> Lock all
          </Btn>
          <Btn size="sm" onClick={() => setGrain(() => Object.fromEntries(parts.map((p) => [partToggleId(p), false])))}>
            Unlock all
          </Btn>
          {filtered.some((p) => p.skipNest) && (
            <Btn
              size="sm"
              variant="ghost"
              onClick={() =>
                setSkipNest((s) => {
                  const n = { ...s };
                  filtered.forEach((p) => {
                    n[partToggleId(p)] = false;
                  });
                  return n;
                })
              }
              title="Include all parts currently shown (across the active filters)"
            >
              <Lock size={12} /> Include {filtered.filter((p) => p.skipNest).length} excluded
            </Btn>
          )}
          <Btn size="sm" variant="ghost" onClick={() => setGrain(() => ({}))}>
            Follow system ({settings.grainLock ? "locked" : "free"})
          </Btn>
          {rotatedCount > 0 && (
            <Btn size="sm" variant="ghost" onClick={() => setRotation?.(() => ({}))} title="Clear every manual 90° rotation">
              <RotateCw size={12} /> Reset rot ({rotatedCount})
            </Btn>
          )}
          {overriddenCount > 0 && (
            <Btn
              size="sm"
              variant="ghost"
              onClick={() => setSizeOverride(() => ({}))}
              title="Restore every part to its real cabinet size (clears all nest-only size overrides)"
            >
              ↺ Reset sizes ({overriddenCount})
            </Btn>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4">
        <p className="hint">
          Span panels (tops, bottoms, shelves, sections) and backs keep their <span className="text-sky-700 dark:text-sky-300 font-medium">grain along the length</span>; every
          other piece is <span className="text-sky-700 dark:text-sky-300 font-medium">rotated once (length ↔ width)</span> before grain lock is applied. {t(lang, "grainHint")} The{" "}
          <RotateCw size={11} className="inline -mt-0.5 text-teal-700 dark:text-teal-300" /> button rotates <span className="text-teal-700 dark:text-teal-300 font-medium">any piece 90°</span> — length,
          width, holes, grooves and banding all follow across nesting, DXF, drilling, and BOM.
        </p>

        <ProductionPreflight issues={preflightIssues} onNavigate={onNavigateToIssue} />
        {blockingIssues.length > 0 && (
          <label className="flex cursor-pointer items-start gap-2 rounded-[4px] border border-red-500/30 dark:border-red-400/20 bg-red-50 dark:bg-red-400/[0.04] p-2.5 text-[11px] text-red-800 dark:text-red-100">
            <input type="checkbox" className="chk mt-0.5" checked={allowInvalidExport} onChange={(e) => setAllowInvalidExport(e.target.checked)} />
            I reviewed the blocking issues and want to export anyway
          </label>
        )}

        <div className="flex gap-2 flex-wrap">
          <Stat label={t(lang, "parts")} value={String(totalParts)} />
          <Stat label={t(lang, "netArea")} value={totalArea.toFixed(2)} unit="m²" tone="#38bdf8" />
          <Stat label={t(lang, "holes")} value={String(totalHoles)} tone="#0284c7" />
          <Stat label={t(lang, "edgeBanding")} value={bandM.toFixed(1)} unit="m" tone="#2dd4bf" />
          <Stat label={t(lang, "grainLock")} value={`${lockedCount}/${parts.length}`} tone="#fb923c" />
          <Stat label="Auto rotation" value="L↔W" unit="applied" tone="#7dd3fc" />
          <Stat label="Rotated 90°" value={String(rotatedCount)} unit={rotatedCount === 1 ? "piece" : "pieces"} tone="#67e8f9" />
        </div>

        {byMat.map(([key, list]) => {
          const [mat, thk, mid] = key.split("@");
          const matId = mid === "def" ? null : mid;
          // veneer back follows the cabinet plywood — group by its board name
          const ply = mat === "plywood" || mat === "back" ? plyMaterialById(settings, matId) : null;
          const matLabel =
            mat === "back" ? partMatName(settings, { material: "back", matId }) : ply ? ply.name : MATERIAL_LABEL[mat as keyof typeof MATERIAL_LABEL];
          const area = list.reduce((a, p) => a + (p.w * p.h * p.qty) / 1e6, 0);
          // rule R — one checkbox locks/unlocks the grain of the WHOLE group
          const groupLocked = list.every((p) => p.grain);
          const groupSome = list.some((p) => p.grain);
          const setGroupGrain = (v: boolean) =>
            setGrain((g) => {
              const ng = { ...g };
              list.forEach((p) => (ng[partToggleId(p)] = v));
              return ng;
            });
          return (
            <div key={key} className="rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden bg-white dark:bg-[#0b121e]">
              <div className="cad-pane-header">
                <div className="flex items-center gap-2">
                  <Download size={13} className="text-sky-600 dark:text-sky-400" />
                  {ply && <span className="inline-block h-3 w-3 rounded-[2px] border border-black/15" style={{ background: ply.color }} />}
                  <span className="font-display text-[12.5px] font-semibold text-ink-100">
                    {matLabel} — {thk}mm
                  </span>
                  <Chip tone="cobalt">{area.toFixed(2)} m²</Chip>
                  <Chip>{list.reduce((a, p) => a + p.qty, 0)} {t(lang, "parts")}</Chip>
                </div>
                <button
                  className="cad-toolbtn !border-slate-300 dark:!border-white/[0.1] !text-[11px]"
                  title="Rotate every piece of this group 90° (toggles off when all are already rotated)"
                  onClick={() =>
                    setRotation?.((r) => {
                      const ids = list.map(partToggleId);
                      const allOn = ids.every((id) => r[id]);
                      const n = { ...r };
                      ids.forEach((id) => {
                        if (allOn) delete n[id];
                        else n[id] = true;
                      });
                      return n;
                    })
                  }
                >
                  <RotateCw size={12} /> Rotate group 90°
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="tbl w-full min-w-[860px]">
                <caption className="sr-only">{matLabel} {thk} mm material cut list</caption>
                <thead className="bg-slate-100/90 dark:bg-ink-900/80">
                  <tr>
                    <th scope="col" className="!text-center" title="Included in nesting — uncheck to exclude this part from sheet nesting + DXF (it stays in the cut list & BOM)">In nesting</th>
                    <th scope="col">#</th>
                    <th scope="col">{t(lang, "cabinets")}</th>
                    <th scope="col">{t(lang, "part")}</th>
                    <th scope="col" className="!text-center" title="Rotate this piece 90° — length ↔ width, holes, grooves and banding all follow; nesting, DXF, drilling and BOM update to match">
                      <RotateCw size={13} className="inline text-cyan-700 dark:text-cyan-300" />
                    </th>
                    <th scope="col" className="!text-center" title={`${t(lang, "grainHint")} (group — toggles every row below)`}>
                      <input
                        type="checkbox"
                        className="chk"
                        aria-label={`Lock grain direction for all ${matLabel} ${thk} mm parts`}
                        checked={groupLocked}
                        ref={(el) => {
                          if (el) el.indeterminate = groupSome && !groupLocked;
                        }}
                        onChange={(e) => setGroupGrain(e.target.checked)}
                      />
                    </th>
                    <th scope="col" className="!text-right" title="Nest-only Length (mm) — editable for the sheet; the 3D model is unchanged">{t(lang, "length")}</th>
                    <th scope="col" className="!text-right" title="Nest-only Width (mm) — editable for the sheet; the 3D model is unchanged">{t(lang, "width")}</th>
                    <th scope="col" className="!text-right">{t(lang, "qty")}</th>
                    <th scope="col">{t(lang, "banding")}</th>
                    <th scope="col" className="!text-right" title="Total banded-edge length for this row (incl. qty) — edge-banding tape to buy">{t(lang, "bend")}</th>
                    <th scope="col" className="!text-right">{t(lang, "holes")}</th>
                    <th scope="col">{t(lang, "shape")}</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-ink-850/60">
                  {list.map((p, i) => {
                    const id = partToggleId(p);
                    const rotated = !!rotation[id];
                    return (
                      <tr key={id + i} className={p.skipNest ? "opacity-60" : rotated ? "bg-cyan-50/80 dark:bg-cyan-400/[0.06]" : undefined}>
                        <td className="!text-center">
                          <input
                            type="checkbox"
                            className="chk"
                            checked={!p.skipNest}
                            aria-label={`${p.skipNest ? "Include" : "Exclude"} ${p.name} from nesting`}
                            title={p.skipNest ? "Excluded from nesting — tick to include it again" : "Included in sheet nesting — untick to exclude it"}
                            onChange={() => toggleSkipNest(id)}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            className="w-[58px] rounded-md border border-slate-300 dark:border-white/10 bg-white dark:bg-ink-900/80 px-1 py-0.5 text-right font-mono text-[12px] text-ink-100 focus:border-sky-500/70 dark:focus:border-sky-400/60 focus:outline-none"
                            value={cutListDrafts[`${id}:number`] ?? String(p.partNumber ?? autoPartNumber.get(id) ?? i + 1)}
                            aria-label={`Cut-list number for ${p.name}`}
                            title="Editable cut-list line number"
                            onChange={(e) => setCutListDrafts((drafts) => ({ ...drafts, [`${id}:number`]: e.target.value }))}
                            onBlur={(e) => finishCutListEdit(id, "number", e.target.value)}
                          />
                        </td>
                        <td className="text-ink-300">{p.cabName}</td>
                        <td>
                          <span className="inline-flex items-center gap-2">
                            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: partColor(p) }} />
                            {p.name}
                            {rotated && (
                              <span className="rounded border border-cyan-500/45 dark:border-cyan-400/40 px-1 text-[10px] text-cyan-700 dark:text-cyan-300" title="Manually rotated 90° — reflected in nesting, DXF, drilling and BOM">
                                ⟳ 90°
                              </span>
                            )}
                            {p.sizeOverride && (
                              <button
                                className="rounded border border-orange-500/50 dark:border-orange-400/50 bg-orange-50 dark:bg-orange-400/10 px-1 text-[10px] text-orange-800 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-400/20"
                                title="Nest-only size override — cut at this edited size (doesn't match the 3D model). Click to restore the real cabinet size."
                                onClick={() => clearSizeOverride(id)}
                              >
                                OVR ↺
                              </button>
                            )}
                          </span>
                        </td>
                        <td className="!text-center">
                          <button
                            type="button"
                            className={`inline-flex items-center justify-center rounded-md border p-1 ${
                              rotated
                                ? "border-cyan-500/60 dark:border-cyan-400/60 bg-cyan-50 dark:bg-cyan-400/15 text-cyan-800 dark:text-cyan-200"
                                : "border-slate-300 dark:border-white/10 text-ink-400 hover:border-cyan-500/50 dark:hover:border-cyan-400/40 hover:text-cyan-700 dark:hover:text-cyan-300"
                            }`}
                            aria-label={rotated ? `Undo rotation of ${p.name}` : `Rotate ${p.name} 90 degrees`}
                            aria-pressed={rotated}
                            title={rotated ? "Undo the manual 90° rotation" : "Rotate this piece 90° (nesting, DXF, drilling and BOM follow)"}
                            onClick={() => toggleRotate(id)}
                          >
                            <RotateCw size={13} />
                          </button>
                        </td>
                        <td className="!text-center">
                          <input
                            type="checkbox"
                            className="chk"
                            checked={p.grain}
                            aria-label={`Lock grain direction for ${p.name}`}
                            title={t(lang, "grainHint")}
                            onChange={(e) => setGrain((g) => ({ ...g, [id]: e.target.checked }))}
                          />
                        </td>
                        <td className="!text-right font-mono">
                          {p.shape === "rect" ? (
                            <Num
                              className={`!w-[74px] !px-1 !py-0.5 !text-right font-mono text-[12px] ${
                                p.sizeOverride ? "border-orange-500/60 dark:border-orange-400/50 bg-orange-50 dark:bg-orange-400/5 text-orange-800 dark:text-orange-200" : "border-slate-300 dark:border-white/10 bg-white dark:bg-ink-900/80 focus:border-sky-500/70 dark:focus:border-sky-400/60"
                              }`}
                              value={p.w}
                              min={1}
                              aria-label={`Nest-only length in millimeters for ${p.name}`}
                              onChange={(value) => setSizeOverrideVal(id, value, p.h)}
                            />
                          ) : (
                            p.w
                          )}
                        </td>
                        <td className="!text-right font-mono">
                          {p.shape === "rect" ? (
                            <Num
                              className={`!w-[74px] !px-1 !py-0.5 !text-right font-mono text-[12px] ${
                                p.sizeOverride ? "border-orange-500/60 dark:border-orange-400/50 bg-orange-50 dark:bg-orange-400/5 text-orange-800 dark:text-orange-200" : "border-slate-300 dark:border-white/10 bg-white dark:bg-ink-900/80 focus:border-sky-500/70 dark:focus:border-sky-400/60"
                              }`}
                              value={p.h}
                              min={1}
                              aria-label={`Nest-only width in millimeters for ${p.name}`}
                              onChange={(value) => setSizeOverrideVal(id, p.w, value)}
                            />
                          ) : (
                            p.h
                          )}
                        </td>
                        <td className="!text-right font-mono text-sky-700 dark:text-sky-300">
                          <input
                            type="number"
                            min={1}
                            step={1}
                            className="w-[64px] rounded-md border border-slate-300 dark:border-white/10 bg-white dark:bg-ink-900/80 px-1 py-0.5 text-right font-mono text-[12px] text-sky-800 dark:text-sky-200 focus:border-sky-500/70 dark:focus:border-sky-400/60 focus:outline-none"
                            value={cutListDrafts[`${id}:qty`] ?? String(p.qty)}
                            aria-label={`Quantity for ${p.name}`}
                            title="Editable cut quantity; updates totals and nesting"
                            onChange={(e) => setCutListDrafts((drafts) => ({ ...drafts, [`${id}:qty`]: e.target.value }))}
                            onBlur={(e) => finishCutListEdit(id, "qty", e.target.value)}
                          />
                        </td>
                        <td className="font-mono text-[11px] text-ink-300">
                          {bandStr(p.band)}
                          {p.edgeThicknessMm && bandLengthMm(p) > 0 ? ` (${p.edgeThicknessMm}mm)` : ""}
                        </td>
                        <td className="!text-right font-mono">{bandLengthMm(p) > 0 ? ((bandLengthMm(p) * p.qty) / 1000).toFixed(2) : "—"}</td>
                        <td className="!text-right font-mono">{p.holes.length * p.qty || "—"}</td>
                        <td className="text-[11px] text-ink-400">{p.shape === "poly" ? `${t(lang, "polygon")} (${p.outline.length})` : t(lang, "rect")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      </div>
    </div>
  );
}
