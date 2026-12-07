import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleStop, FileSpreadsheet, Maximize2, Minus, Package, PackageOpen, Play, Plus, Printer, Recycle, Search, TriangleAlert, Trash2, X, ZoomIn, ZoomOut } from "lucide-react";
import type { Cabinet, OffcutStockItem, PanelItem, PartMaterial, ProjectInfo, Settings } from "../types";
import { MATERIAL_LABEL } from "../types";
import { allProjectPartsMerged, partToggleId, type CutListOverrides, type GrainOverrides, type RotationOverrides, type SizeOverrides, type SkipNestOverrides } from "../lib/model";
import { partMatName, plyMaterialById, uid } from "../lib/defaults";
import { NEST_ORIGIN_EDGE_CLEARANCE, NEST_OTHER_EDGE_CLEARANCE, runNesting, nestingPartKey, nestingMaterialGroupKey, partColor, placedFeaturePoint, placedOutline, grainAxisOnSheet, type NestGroup, type NestRunProgress, type PlacedPart, type Sheet } from "../lib/nesting";
import NestWorker from "../lib/nesting.worker?worker&inline";
import { buildDxf, buildDxfFromSheets, dxfFileDefs, plyGroupMatch } from "../lib/dxf";
import { download, downloadRaw, nestingCsv } from "../lib/export";
import { Btn, Chip, Empty, Stat } from "../components/ui";
import { useUiTheme } from "../lib/theme";

export function NestingTab({
  cabinets,
  settings,
  grain = {},
  setSettings,
  panels = [],
  project = null,
  setCutListOverrides,
  rotation = {},
  skipNest = {},
  sizeOverride = {},
  cutListOverrides = {},
  onSummaryChange,
}: {
  cabinets: Cabinet[];
  settings: Settings;
  grain?: GrainOverrides;
  setSettings?: (s: Settings) => void;
  panels?: PanelItem[];
  project?: ProjectInfo | null;
  setCutListOverrides?: (fn: (overrides: CutListOverrides) => CutListOverrides) => void;
  rotation?: RotationOverrides;
  skipNest?: SkipNestOverrides;
  sizeOverride?: SizeOverrides;
  cutListOverrides?: CutListOverrides;
  onSummaryChange?: (summary: { sheets: number; avgUtil: number } | null) => void;
}) {
  // cut-list manual 90° rotations are part of the input — nesting packs the
  // rotated pieces exactly as the cut list shows them
  const parts = useMemo(
    () => allProjectPartsMerged(cabinets, settings, project, grain, panels, rotation, skipNest, sizeOverride, cutListOverrides),
    [cabinets, settings, project, grain, panels, rotation, skipNest, sizeOverride, cutListOverrides],
  );
  // nesting must re-run when ANY manufacturing input changes — not just
  // name/size/qty. Holes, grooves, material ids, grain, skip flags and banding
  // all land on the sheet (DXF clamp holes are computed from placements), so a
  // drilling or material change with identical part rectangles used to leave a
  // STALE layout on screen and in the selected-sheets DXF export.
  const partsSig = useMemo(
    () =>
      parts
        .map(
          (p) =>
            `${p.name}:${p.w}x${p.h}:${p.qty}:${p.material}:${p.matId ?? ""}:${p.thickness ?? ""}:${p.grain ? 1 : 0}:${p.noRotate ? 1 : 0}:${p.skipNest ? 1 : 0}:${p.band ? Object.values(p.band).filter(Boolean).length : 0}:${p.holes.length}:${p.grooves.length}:${(p.cutouts ?? []).map((c) => `${c.id},${c.shape},${c.x},${c.y},${c.width ?? ""},${c.height ?? ""},${c.diameter ?? ""},${c.label ?? ""}`).join(";")}`,
        )
        .join("|"),
    [parts],
  );
  const [prog, setProg] = useState<NestRunProgress>({ running: false, phase: "Idle", done: 0, total: 0, groups: [] });
  const stopRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);
  const timer = useRef<number | null>(null);
  /** per-sheet (per-board) DXF selection — declared BEFORE the early return so
   *  React hook order never changes between empty and populated projects */
  const [selSheets, setSelSheets] = useState<Set<string>>(new Set());
  const [printError, setPrintError] = useState<string | null>(null);
  const [partSearch, setPartSearch] = useState("");
  const [partTarget, setPartTarget] = useState<{
    key: string;
    material: (typeof parts)[number]["material"];
    matId: string | null;
    thickness: number;
  } | null>(null);
  const [targetSheetKey, setTargetSheetKey] = useState<string | null>(null);
  const [newOffcutW, setNewOffcutW] = useState(900);
  const [newOffcutH, setNewOffcutH] = useState(600);
  const [newOffcutMat, setNewOffcutMat] = useState<PartMaterial>("plywood");
  const savedOffcuts = settings.offcutLibrary ?? [];

  /* ---- rule N — nest ONE MATERIAL at a time (faster budget, cleaner DXF) ---- */
  const groupKeyOf = (p: (typeof parts)[number]) => nestingMaterialGroupKey(p, settings);
  const matGroups = useMemo(() => {
    const m = new Map<string, { material: (typeof parts)[number]["material"]; matId: string | null; count: number }>();
    parts.forEach((p) => {
      const k = groupKeyOf(p);
      const e = m.get(k) ?? { material: p.material, matId: p.matId ?? null, count: 0 };
      e.count += p.qty;
      m.set(k, e);
    });
    return [...m.entries()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts]);
  const [matSel, setMatSel] = useState("all");
  const matSelEff = matSel !== "all" && !matGroups.some(([k]) => k === matSel) ? "all" : matSel;
  const nestedParts = matSelEff === "all" ? parts : parts.filter((p) => groupKeyOf(p) === matSelEff);
  const addedPanelParts = parts.filter((part) => part.cabId.startsWith("panel:"));
  const partSearchResults = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    return q ? parts.filter((part) => `${part.name} ${part.cabName}`.toLowerCase().includes(q)).slice(0, 10) : [];
  }, [partSearch, parts]);
  useEffect(() => {
    if (!partTarget || prog.running) return;
    const group = prog.groups.find((candidate) =>
      candidate.material === partTarget.material &&
      candidate.matId === partTarget.matId &&
      candidate.thickness === partTarget.thickness &&
      candidate.sheets.some((sheet) => sheet.placed.some((placed) => nestingPartKey(placed.part) === partTarget.key)),
    );
    const sheet = group?.sheets.find((candidate) => candidate.placed.some((placed) => nestingPartKey(placed.part) === partTarget.key));
    if (!group || !sheet) return;
    const key = `${group.key}#${sheet.index}`;
    setTargetSheetKey(key);
    document.getElementById(`nesting-sheet-${encodeURIComponent(key)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [partTarget, prog.groups, prog.running]);
  const groupLabel = (k: string) => {
    const [mat, mid] = k.split("@");
    if (mat === "plywood") {
      const m = plyMaterialById(settings, mid === "def" ? null : mid);
      return m ? m.name : "Plywood";
    }
    if (mat === "back") {
      // veneer back follows the cabinet plywood — show its board name
      return partMatName(settings, { material: "back", matId: mid === "def" ? null : mid });
    }
    return MATERIAL_LABEL[mat as keyof typeof MATERIAL_LABEL];
  };

  const exportDxf = (labels: boolean) => {
    let n = 0;
    const defs = dxfFileDefs(settings);
    // one-material mode → export ONLY that material's file. Plywood AND
    // veneer-back map through the shared rule-J match (the "def" group
    // belongs to the project-default file — same rule as buildDxf).
    const defsToExport =
      matSelEff === "all"
        ? defs
        : defs.filter((d) => {
            const [mat, mid] = matSelEff.split("@");
            if (d.material !== mat) return false;
            if (mat === "plywood" || mat === "back") return plyGroupMatch({ matId: mid === "def" ? null : mid }, d.matId, settings.defaultPlyId);
            return true;
          });
    defsToExport.forEach((d) => {
      const dxf = buildDxf(cabinets, settings, d.material, labels, grain, d.matId, panels, rotation, skipNest, sizeOverride);
      if (dxf.includes("LINE")) {
        downloadRaw(`${d.filename}${labels ? "" : "_nolabel"}.dxf`, dxf);
        n++;
      }
    });
    return n;
  };

  type Mode = "labels" | "nolabel" | "none";
  const finish = (mode: Mode, stopped: boolean) => {
    if (stopped) {
      setProg((p) => ({ ...p, running: false, phase: "Stopped — keeping current best" }));
      return;
    }
    if (mode !== "none") {
      const n = exportDxf(mode === "labels");
      setProg((p) => ({ ...p, phase: `${p.phase} · exported ${n} DXF file(s)${mode === "nolabel" ? " (no labels)" : ""}` }));
    }
  };

  const start = (mode: Mode = "none") => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    stopRef.current = false;
    setProg({ running: true, phase: "Starting…", done: 0, total: 0, groups: [] });
    const run = (pp: typeof nestedParts) => runNesting(pp, settings, setProg, () => stopRef.current).then(() => finish(mode, stopRef.current));
    // preferred path: Web Worker (UI never freezes — the optimizer runs off-thread)
    try {
      const w = new NestWorker();
      workerRef.current = w;
      w.onmessage = (e: MessageEvent) => {
        const m = e.data as { type: string; p?: NestRunProgress; message?: string };
        if (m.type === "progress" && m.p) setProg(m.p);
        else if (m.type === "done") {
          w.terminate();
          workerRef.current = null;
          finish(mode, stopRef.current);
        } else if (m.type === "error") {
          w.terminate();
          workerRef.current = null;
          // fall back to the in-thread engine
          void run(nestedParts);
        }
      };
      w.onerror = () => {
        w.terminate();
        workerRef.current = null;
        void run(nestedParts);
      };
      w.postMessage({ type: "run", parts: nestedParts, settings });
      return;
    } catch {
      workerRef.current = null;
    }
    // fallback: in-thread async engine (yields between strategies)
    void run(nestedParts);
  };

  // auto-run when parts (or the selected material) change (debounced)
  useEffect(() => {
    if (nestedParts.length === 0) return;
    stopRef.current = true;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => start("none"), 150);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
      const w = workerRef.current;
      if (w) {
        w.postMessage({ type: "stop" });
        w.terminate();
        workerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partsSig, matSelEff, settings]);

  useEffect(() => {
    if (!onSummaryChange) return;
    if (cabinets.length === 0 && panels.length === 0) {
      onSummaryChange(null);
      return;
    }
    if (prog.groups.length === 0) return;
    const sheets = prog.groups.reduce((a, g) => a + g.sheets.length, 0);
    const avg = prog.groups.reduce((a, g) => a + g.avgUtil, 0) / prog.groups.length;
    onSummaryChange({ sheets, avgUtil: avg });
  }, [cabinets.length, panels.length, prog.groups, onSummaryChange]);

  if (cabinets.length === 0 && panels.length === 0) {
    return (
      <div className="cad-pane flex flex-1 min-h-0 items-center justify-center p-6">
        <Empty title="Nothing to nest" sub="Add cabinets (or raw panels), then generate optimized sheet layouts with live progress and offcut detection." icon={<PackageOpen size={26} />} />
      </div>
    );
  }

  const groups = prog.groups;
  const sheetsTotal = groups.reduce((a, g) => a + g.sheets.length, 0);
  const avgUtil = groups.length ? groups.reduce((a, g) => a + g.avgUtil, 0) / groups.length : 0;
  const unplaced = groups.reduce((a, g) => a + g.unplaced, 0);
  const strategyProgress = prog.strategyTotal
    ? (prog.strategyDone ?? 0) / prog.strategyTotal
    : 0;
  const pct = prog.running
    ? prog.total
      ? Math.min(99, Math.round(((prog.done + strategyProgress) / prog.total) * 100))
      : 8
    : groups.length > 0
      ? 100
      : 0;

  /* ---- per-sheet (per-board) DXF selection ---- */
  const sheetKey = (g: NestGroup, s: Sheet) => `${g.key}#${s.index}`;
  const allSheetKeys = groups.flatMap((g) => g.sheets.map((s) => sheetKey(g, s)));
  const selectedRefs = groups.flatMap((g) =>
    g.sheets.filter((s) => selSheets.has(sheetKey(g, s))).map((sheet) => ({ key: g.key, sheet })),
  );
  const previewRefs = groups.flatMap((g) =>
    g.sheets.map((sheet) => ({
      key: sheetKey(g, sheet),
      sheet,
      label: `${groupLabel(g.key)} · ${g.thickness}mm`,
    })),
  );
  const offcutInventory = groups.flatMap((group) => group.sheets.flatMap((sheet) =>
    sheet.offcuts.map((offcut) => ({ group, sheet, offcut })),
  ));
  const rankedOffcuts = [...offcutInventory].sort((a, b) => b.offcut.w * b.offcut.h - a.offcut.w * a.offcut.h);
  const reusableOffcutArea = offcutInventory.reduce((area, item) => area + item.offcut.w * item.offcut.h, 0);
  const largestOffcut = rankedOffcuts[0]?.offcut;
  const exportOffcutInventory = () => {
    const csvCell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const rows = [
      ["Material", "Thickness (mm)", "Source sheet", "Sheet width (mm)", "Sheet height (mm)", "Left (mm)", "Bottom (mm)", "Width (mm)", "Height (mm)", "Area (m2)"],
      ...offcutInventory.map(({ group, sheet, offcut }) => [
        groupLabel(group.key),
        group.thickness,
        sheet.index + 1,
        sheet.sheetW,
        sheet.sheetH,
        Math.round((settings.sheetMargin + offcut.x) * 10) / 10,
        Math.round((settings.sheetMargin + offcut.y) * 10) / 10,
        Math.round(offcut.w * 10) / 10,
        Math.round(offcut.h * 10) / 10,
        (offcut.w * offcut.h / 1e6).toFixed(3),
      ]),
    ];
    download("reusable_offcuts.csv", rows.map((row) => row.map(csvCell).join(",")).join("\r\n"), "text/csv");
  };
  const toggleSheet = (key: string) =>
    setSelSheets((prev) => {
      const n = new Set(prev);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  const setAllSheets = (on: boolean) => setSelSheets(new Set(on ? allSheetKeys : []));
  const exportSelected = (labels: boolean) => {
    if (!selectedRefs.length) return;
    const dxf = buildDxfFromSheets(selectedRefs, settings, labels);
    downloadRaw(`nested_selected${labels ? "" : "_nolabel"}.dxf`, dxf);
    setProg((p) => ({ ...p, phase: `Exported ${selectedRefs.length} selected sheet(s) to DXF${labels ? "" : " (no labels)"}.` }));
  };
  const openSheetsPdf = (refs: typeof previewRefs, title: string) => {
    const drawings = new Map(
      Array.from(document.querySelectorAll<SVGSVGElement>(".nest-sheet-card svg[data-nesting-sheet-key]"))
        .map((svg) => [svg.dataset.nestingSheetKey ?? "", svg.outerHTML] as const),
    );
    const escapeHtml = (value: string) =>
      value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
    const pages = refs.map((ref) => {
      const drawing = drawings.get(ref.key);
      if (!drawing) return null;
      const sheetW = ref.sheet.sheetW || settings.sheetW;
      const sheetH = ref.sheet.sheetH || settings.sheetH;
      return `<section class="sheet-page">
        <header><strong>${escapeHtml(ref.label)}</strong><span>Sheet ${ref.sheet.index + 1} · ${sheetW} × ${sheetH} mm · ${(ref.sheet.util * 100).toFixed(1)}% utilization · ${ref.sheet.placed.length} parts</span></header>
        <div class="drawing">${drawing}</div>
      </section>`;
    });
    if (pages.some((page) => page === null)) {
      setPrintError("Some sheet drawings are not ready yet. Wait for nesting to finish, then try again.");
      return;
    }

    const docHtml = `<!doctype html>
      <html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
      <style>
        @page { size: landscape; margin: 8mm; }
        * { box-sizing: border-box; }
        html, body { margin: 0; background: #fff; color: #172033; font: 10pt "Segoe UI", Arial, sans-serif; }
        .toolbar { position: sticky; top: 0; z-index: 1; display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; background: #0f172a; color: #fff; }
        .toolbar button { border: 0; border-radius: 6px; background: #0284c7; padding: 8px 14px; color: #fff; font-weight: 700; cursor: pointer; }
        .sheet-page { display: flex; flex-direction: column; width: 100%; height: calc(100vh - 16mm); break-after: page; page-break-after: always; overflow: hidden; }
        .sheet-page:last-child { break-after: auto; page-break-after: auto; }
        .sheet-page header { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 0 0 4mm; color: #172033; }
        .sheet-page header span { color: #526078; font-size: 9pt; }
        .drawing { display: flex; flex: 1; min-height: 0; align-items: center; justify-content: center; overflow: hidden; border: 1px solid #cbd5e1; }
        .drawing svg { display: block; width: 100%; height: 100%; max-width: 100%; max-height: 100%; object-fit: contain; }
        @media print {
          .toolbar { display: none; }
          .sheet-page { height: calc(100vh - 16mm); }
          .drawing { border: 0; }
          svg { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        }
      </style></head>
      <body><div class="toolbar"><span>${escapeHtml(title)} · One sheet per page. Choose “Save as PDF” in the print dialog.</span><button onclick="window.print()">Print / Save as PDF</button></div>
      ${pages.join("")}
      <script>window.addEventListener("load",()=>setTimeout(()=>window.print(),300),{once:true});</script>
      </body></html>`;

    setPrintError(null);
    try {
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.style.visibility = "hidden";
      iframe.srcdoc = docHtml;
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          downloadRaw("nesting-sheets.html", docHtml);
        }
        window.setTimeout(() => iframe.remove(), 4000);
      };
      document.body.appendChild(iframe);
    } catch {
      downloadRaw("nesting-sheets.html", docHtml);
    }
  };
  return (
    <div className="cad-pane flex flex-1 min-h-0 flex-col overflow-hidden bg-ink-900 dark:bg-[#0b121e]">
      {/* Header bar */}
      <div className="cad-pane-header shrink-0 flex-wrap gap-2 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <Package size={15} className="text-sky-600 dark:text-sky-400 shrink-0" />
          <span className="font-display text-[13px] font-semibold text-ink-100 truncate">Nesting Optimization — Sheet Layouts</span>
          <span className="hidden md:inline-block text-[11px] font-mono tabular-nums text-ink-400">
            · {sheetsTotal} sheet{sheetsTotal === 1 ? "" : "s"} · {(avgUtil * 100).toFixed(1)}% util · clearance {settings.partClearance}mm · margin {settings.sheetMargin}mm
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {prog.running ? (
            <Btn size="sm" variant="danger" onClick={() => {
              stopRef.current = true;
              const w = workerRef.current;
              if (w) {
                w.postMessage({ type: "stop" });
                window.setTimeout(() => {
                  if (workerRef.current === w) {
                    w.terminate();
                    workerRef.current = null;
                    setProg((p) => ({ ...p, running: false, phase: "Stopped — keeping current best" }));
                  }
                }, 400);
              }
            }}>
              <CircleStop size={13} /> Stop (keep best)
            </Btn>
          ) : (
            <>
              <Btn size="sm" variant="primary" onClick={() => start("labels")} title="Optimize sheets and save DXF output">
                <Play size={13} /> Nest + DXF
              </Btn>
              <Btn size="sm" variant="ok" onClick={() => start("nolabel")} title="Optimize and export DXF without part text — fastest for CNC">
                <Play size={13} /> Nest (no label) + DXF
              </Btn>
              <Btn size="sm" onClick={() => start("none")}>Optimize only</Btn>
            </>
          )}
          <Btn size="sm" onClick={() => download("nesting.csv", nestingCsv(cabinets, settings, panels, grain, rotation, skipNest, sizeOverride, cutListOverrides), "text/csv")}>
            <FileSpreadsheet size={13} /> Nesting CSV
          </Btn>
        </div>
      </div>

      {/* Primary CAM toolbar: material filter, search, flags, and batch selection */}
      <div className="cad-toolbar shrink-0 justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {matGroups.length > 1 && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-ink-400">Material:</span>
              <select
                className="inp !w-[200px] !py-1 !px-2 text-[11.5px] rounded-[4px]"
                value={matSelEff}
                onChange={(e) => setMatSel(e.target.value)}
                title="Nest and export ONE material at a time"
              >
                <option value="all">All materials ({parts.reduce((a, p) => a + p.qty, 0)} parts)</option>
                {matGroups.map(([k, e]) => (
                  <option key={k} value={k}>
                    {groupLabel(k)} · {e.count} parts
                  </option>
                ))}
              </select>
              {matSelEff !== "all" && (
                <Chip tone="cobalt">
                  {nestedParts.reduce((a, p) => a + p.qty, 0)} parts
                </Chip>
              )}
            </div>
          )}

          <div className="relative w-56 sm:w-64">
            <Search size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-sky-700 dark:text-sky-300" />
            <input
              className="inp !py-1 !pl-7 !pr-2 text-[11px] rounded-[4px]"
              value={partSearch}
              onChange={(event) => {
                setPartSearch(event.target.value);
                setPartTarget(null);
                setTargetSheetKey(null);
              }}
              placeholder="Find part or cabinet…"
              aria-label="Find a part or cabinet across all nesting sheets"
            />
            {partSearch.trim() && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-auto rounded-[5px] border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-[#090e16] p-1 shadow-xl" role="listbox" aria-label="Matching parts">
                {partSearchResults.length ? partSearchResults.map((part) => {
                  const key = nestingPartKey(part);
                  return (
                    <button
                      type="button"
                      key={key}
                      role="option"
                      aria-selected={partTarget?.key === key}
                      className="block w-full rounded-[4px] px-2 py-1.5 text-left text-[10.5px] text-ink-200 hover:bg-sky-500/10 dark:hover:bg-sky-400/[0.1]"
                      onClick={() => {
                        setPartTarget({
                          key,
                          material: part.material,
                          matId: part.matId ?? null,
                          thickness: part.thickness,
                        });
                        setMatSel(groupKeyOf(part));
                        setTargetSheetKey(null);
                      }}
                    >
                      <span className="font-semibold">{part.name}</span>
                      <span className="text-ink-400"> · {part.cabName} · {partMatName(settings, { material: part.material, matId: part.matId ?? null })} {part.thickness}mm · {part.w}×{part.h}</span>
                    </button>
                  );
                }) : <p className="px-2 py-1.5 text-[10.5px] text-ink-400">No matching parts.</p>}
              </div>
            )}
          </div>

          {setSettings && (
            <div className="flex flex-wrap items-center gap-1.5">
              <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[11px] transition-colors ${
                settings.kickInNesting !== false
                  ? "border-sky-500/45 bg-sky-50 text-sky-900 dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-100 font-medium"
                  : "border-slate-200 dark:border-white/[0.08] bg-white dark:bg-ink-900/60 text-ink-300"
              }`}>
                <input
                  type="checkbox"
                  className="chk !h-3.5 !w-3.5"
                  checked={settings.kickInNesting !== false}
                  onChange={(e) => setSettings({ ...settings, kickInNesting: e.target.checked })}
                />
                Toe Kicks
              </label>
              <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[11px] transition-colors ${
                settings.clampHoles !== false
                  ? "border-sky-500/45 bg-sky-50 text-sky-900 dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-100 font-medium"
                  : "border-slate-200 dark:border-white/[0.08] bg-white dark:bg-ink-900/60 text-ink-300"
              }`} title="10mm vacuum clamps in sheet free areas on DXF">
                <input
                  type="checkbox"
                  className="chk !h-3.5 !w-3.5"
                  checked={settings.clampHoles !== false}
                  onChange={(e) => setSettings({ ...settings, clampHoles: e.target.checked })}
                />
                Clamps
              </label>
              <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[11px] transition-colors ${
                settings.bandMarkers !== false
                  ? "border-teal-500/45 bg-teal-50 text-teal-900 dark:border-teal-400/35 dark:bg-teal-400/12 dark:text-teal-100 font-medium"
                  : "border-slate-200 dark:border-white/[0.08] bg-white dark:bg-ink-900/60 text-ink-300"
              }`} title="Edge-banding triangle arrows on the DXF BANDING layer">
                <input
                  type="checkbox"
                  className="chk !h-3.5 !w-3.5"
                  checked={settings.bandMarkers !== false}
                  onChange={(e) => setSettings({ ...settings, bandMarkers: e.target.checked })}
                />
                Edge Arrows
              </label>
              <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[11px] transition-colors ${
                settings.useSavedOffcuts === true
                  ? "border-emerald-500/45 bg-emerald-50 text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-400/12 dark:text-emerald-100 font-medium"
                  : "border-slate-200 dark:border-white/[0.08] bg-white dark:bg-ink-900/60 text-ink-300"
              }`} title="Pack matching saved remnants from the Offcut Library before opening full stock sheets">
                <input
                  type="checkbox"
                  className="chk !h-3.5 !w-3.5"
                  checked={settings.useSavedOffcuts === true}
                  onChange={(e) => setSettings({ ...settings, useSavedOffcuts: e.target.checked })}
                />
                Use Offcuts ({savedOffcuts.length})
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Btn size="sm" variant="ok" disabled={selectedRefs.length === 0} onClick={() => exportSelected(true)}>
            <Package size={12} /> Selected ({selectedRefs.length}) DXF
          </Btn>
          <Btn size="sm" disabled={selectedRefs.length === 0} onClick={() => exportSelected(false)}>
            No labels
          </Btn>
          <Btn size="sm" onClick={() => setAllSheets(true)}>All</Btn>
          <Btn size="sm" onClick={() => setAllSheets(false)}>Clear</Btn>
          <span className="h-4 w-px bg-slate-300 dark:bg-white/[0.1]" />
          <Btn size="sm" onClick={() => openSheetsPdf(previewRefs, "Nesting sheets")} disabled={previewRefs.length === 0} title="Open every sheet in a separate print-ready page">
            <Printer size={12} /> All PDF
          </Btn>
          <Btn size="sm" onClick={() => openSheetsPdf(previewRefs.filter((ref) => selSheets.has(ref.key)), "Selected nesting sheets")} disabled={selectedRefs.length === 0} title="Open only selected sheets in a separate print-ready page">
            <Printer size={12} /> Sel PDF
          </Btn>
          <Btn size="sm" variant="ok" onClick={exportOffcutInventory} disabled={offcutInventory.length === 0} title="Download stock list of all reusable remnants">
            <FileSpreadsheet size={12} /> Offcuts CSV ({offcutInventory.length})
          </Btn>
        </div>
      </div>

      {/* Live solver progress strip */}
      <div className="shrink-0 flex items-center gap-3 border-b border-slate-200 dark:border-white/[0.07] bg-slate-50/70 dark:bg-[#09101a] px-3 py-1">
        <div className="h-1.5 w-36 sm:w-48 overflow-hidden rounded-[2px] bg-slate-200 dark:bg-ink-700 shrink-0">
          <div
            className={`h-full transition-all duration-300 ${prog.running ? "bg-sky-500" : "bg-teal-500"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="font-mono text-[11px] font-semibold tabular-nums text-ink-200">{pct}%</span>
        <span className="text-[11px] text-ink-300 truncate">{prog.phase}</span>
        {partTarget && targetSheetKey && (
          <span className="ml-auto text-[11px] font-medium text-sky-700 dark:text-sky-300" role="status">
            Located in {partMatName(settings, { material: partTarget.material, matId: partTarget.matId })} {partTarget.thickness}mm · Sheet {Number(targetSheetKey.split("#")[1]) + 1}
          </span>
        )}
        {printError && (
          <span role="alert" className="ml-auto text-[11px] text-red-700 dark:text-red-300">{printError}</span>
        )}
      </div>

      {parts.some((p) => p.sizeOverride) && (
        <div className="shrink-0 flex items-center gap-2 border-b border-amber-500/35 bg-amber-50 dark:bg-amber-400/10 px-3 py-1.5 text-[11.5px] text-amber-900 dark:text-amber-200">
          <TriangleAlert size={14} className="shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <b>Nest-only size overrides active.</b> Nesting &amp; DXF use overridden dimensions while 3D model and drilling keep real geometry.
          </span>
        </div>
      )}

      {/* Docked Workspace Split: Left Summary/Offcuts/Panels | Right Sheets Canvas */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <aside className="lg:w-[320px] xl:w-[340px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-white/[0.08] bg-slate-50/50 dark:bg-[#09101a] overflow-y-auto">
          <div className="cad-pane-header">
            <span>Batch Summary &amp; Offcuts</span>
            <span className="font-mono text-[10.5px] tabular-nums text-ink-400">{sheetsTotal} sheets</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-2.5 border-b border-slate-200 dark:border-white/[0.07]">
            <Stat label="Sheets" value={String(sheetsTotal)} tone="#0284c7" />
            <Stat label="Materials" value={String(groups.length)} />
            <Stat label="Avg util" value={`${(avgUtil * 100).toFixed(1)}%`} tone="#2dd4bf" />
            <Stat
              label="Waste"
              value={(
                (groups.reduce((a, g) => a + g.sheets.reduce((sa, s) => sa + (s.sheetW || settings.sheetW) * (s.sheetH || settings.sheetH), 0), 0) - groups.reduce((a, g) => a + g.totalArea, 0)) / 1e6
              ).toFixed(2)}
              unit="m²"
              tone="#fb7185"
            />
            {unplaced > 0 && <Stat label="Unplaced" value={String(unplaced)} tone="#fb7185" />}
          </div>

          <div className="border-b border-slate-200 dark:border-white/[0.07] px-2.5 py-2 text-[10.5px] leading-relaxed text-ink-400">
            Origin {settings.cncSimulation.origin}: {NEST_ORIGIN_EDGE_CLEARANCE}mm on X0/Y0 clamp edge; {NEST_OTHER_EDGE_CLEARANCE}mm on other edges. Direction {settings.nestDirection}, from &ldquo;{settings.nestFrom}&rdquo;{settings.grainLock ? ", grain locked" : ""}.
          </div>

          {setCutListOverrides && (
            <section className="border-b border-slate-200 dark:border-white/[0.07]" aria-label="Existing nesting part quantities">
              <div className="cad-prop-header">
                <span>Added Standalone Panels ({addedPanelParts.length})</span>
              </div>
              {addedPanelParts.length > 0 ? (
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/[0.05]">
                  {addedPanelParts.map((part) => {
                    const quantity = Math.max(1, Math.round(part.qty));
                    const id = partToggleId(part);
                    return (
                      <div key={id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white dark:bg-[#0b121e]">
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-medium text-ink-100">{part.name}</div>
                          <div className="truncate text-[10px] font-mono tabular-nums text-ink-400">
                            {part.w}×{part.h}mm · {partMatName(settings, { material: part.material, matId: part.matId ?? null })}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1" aria-label={`${part.name} quantity`}>
                          <button
                            type="button"
                            className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-slate-300 dark:border-white/10 text-ink-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-40"
                            aria-label={`Decrease ${part.name} quantity`}
                            disabled={quantity <= 1}
                            onClick={() => setCutListOverrides((current) => ({ ...current, [id]: { ...current[id], qty: quantity - 1 } }))}
                          >
                            <Minus size={11} />
                          </button>
                          <span className="w-6 text-center text-[11.5px] font-semibold tabular-nums text-ink-100" aria-live="polite">{quantity}</span>
                          <button
                            type="button"
                            className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-slate-300 dark:border-white/10 text-ink-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
                            aria-label={`Increase ${part.name} quantity`}
                            onClick={() => setCutListOverrides((current) => ({ ...current, [id]: { ...current[id], qty: quantity + 1 } }))}
                          >
                            <Plus size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="px-2.5 py-2 text-[10.5px] text-ink-400">No standalone panels added.</p>
              )}
            </section>
          )}

          {setSettings && (
            <section className="border-b border-slate-200 dark:border-white/[0.07]" aria-label="Saved offcut stock library">
              <div className="cad-prop-header">
                <span className="flex items-center gap-1"><Recycle size={11} className="text-emerald-600 dark:text-emerald-400" /> Offcut Stock Library ({savedOffcuts.length})</span>
                <span className="font-mono text-[10px] tabular-nums text-ink-400">{settings.useSavedOffcuts ? "ON" : "OFF"}</span>
              </div>
              <div className="p-2 space-y-1.5 bg-white dark:bg-[#0b121e]">
                <div className="flex items-center gap-1">
                  <select className="inp !w-auto !py-1 !px-1.5 text-[10.5px]" value={newOffcutMat} onChange={(e) => setNewOffcutMat(e.target.value as PartMaterial)} aria-label="Offcut material">
                    <option value="plywood">Ply {settings.bodyThk}mm</option>
                    <option value="back">Back {settings.backThk}mm</option>
                    <option value="mdf">MDF {settings.mdfThk}mm</option>
                  </select>
                  <input type="number" min={100} step={10} className="inp !w-16 !py-1 !px-1.5 text-[10.5px] font-mono" value={newOffcutW} onChange={(e) => setNewOffcutW(Math.max(100, Number(e.target.value) || 100))} aria-label="Offcut width mm" />
                  <span className="text-[10px] text-ink-400">×</span>
                  <input type="number" min={100} step={10} className="inp !w-16 !py-1 !px-1.5 text-[10.5px] font-mono" value={newOffcutH} onChange={(e) => setNewOffcutH(Math.max(100, Number(e.target.value) || 100))} aria-label="Offcut height mm" />
                  <Btn size="sm" onClick={() => {
                    const thk = newOffcutMat === "back" ? settings.backThk : newOffcutMat === "mdf" ? settings.mdfThk : settings.bodyThk;
                    const item: OffcutStockItem = {
                      id: uid(),
                      material: newOffcutMat,
                      matId: newOffcutMat === "mdf" ? null : settings.defaultPlyId,
                      thickness: thk,
                      w: Math.round(newOffcutW),
                      h: Math.round(newOffcutH),
                      createdAt: new Date().toISOString().slice(0, 10),
                    };
                    setSettings({ ...settings, offcutLibrary: [...savedOffcuts, item] });
                  }} title="Add remnant stock sheet">
                    <Plus size={11} /> Add
                  </Btn>
                </div>
                {savedOffcuts.length > 0 ? (
                  <div className="max-h-36 overflow-auto divide-y divide-slate-200/70 dark:divide-white/[0.05] rounded-[4px] border border-slate-200 dark:border-white/[0.07]">
                    {savedOffcuts.map((o) => (
                      <div key={o.id} className="flex items-center justify-between gap-1.5 px-2 py-1 text-[10.5px]">
                        <span className="truncate text-ink-200 font-mono tabular-nums">
                          {partMatName(settings, { material: o.material, matId: o.matId })} · {o.thickness}mm · <b>{o.w}×{o.h}</b>
                        </span>
                        <button type="button" className="text-ink-400 hover:text-red-500 p-0.5" aria-label="Remove saved offcut" onClick={() => setSettings({ ...settings, offcutLibrary: savedOffcuts.filter((x) => x.id !== o.id) })}>
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-ink-400">Save detected remnants below or add leftover boards to reuse them first.</p>
                )}
              </div>
            </section>
          )}

          {offcutInventory.length > 0 && (
            <section className="border-b border-slate-200 dark:border-white/[0.07]" aria-label="Reusable offcut inventory">
              <div className="cad-prop-header">
                <span>Detected Remnants ({offcutInventory.length})</span>
                <span className="font-mono text-[10px] tabular-nums text-teal-700 dark:text-teal-300">{(reusableOffcutArea / 1e6).toFixed(2)} m²</span>
              </div>
              {largestOffcut && (
                <div className="px-2.5 py-1.5 text-[10.5px] text-ink-300 border-b border-slate-200/70 dark:border-white/[0.05] bg-white dark:bg-[#0b121e]">
                  Largest remnant: <span className="font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-300">{Math.round(largestOffcut.w)}×{Math.round(largestOffcut.h)} mm</span>
                </div>
              )}
              <div className="max-h-56 overflow-auto">
                <table className="tbl w-full">
                  <thead>
                    <tr>
                      <th>Mat / Sht</th>
                      <th className="!text-right">Size (mm)</th>
                      <th className="!text-right">Save</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankedOffcuts.map(({ group, sheet, offcut }, index) => (
                      <tr key={`${group.key}#${sheet.index}#${index}`}>
                        <td className="!text-[11px]">
                          {groupLabel(group.key)} <span className="text-ink-400">#{sheet.index + 1}</span>
                        </td>
                        <td className="!text-right font-mono !text-[11px]">{offcut.w.toFixed(0)}×{offcut.h.toFixed(0)}</td>
                        <td className="!text-right">
                          {setSettings && (
                            <button
                              type="button"
                              className="rounded-[3px] border border-emerald-500/35 bg-emerald-50/80 dark:bg-emerald-400/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                              title="Save this remnant to the Offcut Stock Library"
                              onClick={() => {
                                const w = Math.round(offcut.w);
                                const h = Math.round(offcut.h);
                                const exists = savedOffcuts.some((x) => x.material === group.material && (x.matId ?? null) === (group.matId ?? null) && x.w === w && x.h === h);
                                if (exists) return;
                                setSettings({
                                  ...settings,
                                  offcutLibrary: [
                                    ...savedOffcuts,
                                    {
                                      id: uid(),
                                      material: group.material,
                                      matId: group.matId,
                                      thickness: group.thickness,
                                      w,
                                      h,
                                      label: `Sheet #${sheet.index + 1}`,
                                      createdAt: new Date().toISOString().slice(0, 10),
                                    },
                                  ],
                                });
                              }}
                            >
                              + Stock
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {unplaced > 0 && (
            <div className="p-2.5 bg-red-50/70 dark:bg-red-400/[0.06]" aria-label="Unplaced parts">
              <div className="flex items-center gap-1.5 mb-2">
                <TriangleAlert size={14} className="text-red-600 dark:text-red-300 shrink-0" />
                <span className="text-[12px] font-semibold text-red-800 dark:text-red-200">Unplaced Parts ({unplaced})</span>
              </div>
              <div className="overflow-x-auto rounded-[4px] border border-red-200 dark:border-white/[0.08]">
                <table className="tbl w-full">
                  <thead>
                    <tr>
                      <th>Part</th>
                      <th className="!text-right">Size</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.flatMap((g) => g.unplacedParts.map((u) => ({ ...u, matId: g.matId }))).map((u, i) => (
                      <tr key={i}>
                        <td className="!text-[11px]">{u.cabName} · {u.name}</td>
                        <td className="!text-right font-mono !text-[11px]">{u.w}×{u.h}</td>
                        <td className="!text-[10.5px] text-red-700 dark:text-red-200/90">{u.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </aside>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 lg:p-4 blueprint-grid">
          {groups.map((g) => (
            <GroupView
              key={g.key}
              g={g}
              S={settings}
              selected={selSheets}
              onToggle={toggleSheet}
              sheetKey={(s) => sheetKey(g, s)}
              targetSheetKey={targetSheetKey}
              targetPartKey={partTarget?.key ?? null}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function GroupView({
  g,
  S,
  selected,
  onToggle,
  sheetKey,
  targetSheetKey,
  targetPartKey,
}: {
  g: NestGroup;
  S: Settings;
  selected: Set<string>;
  onToggle: (k: string) => void;
  sheetKey: (s: Sheet) => string;
  targetSheetKey: string | null;
  targetPartKey: string | null;
}) {
  return (
    <div className="mb-6 last:mb-0">
      <div className="flex items-center gap-2 mb-2.5 flex-wrap rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-white/90 dark:bg-[#0f1826] px-2.5 py-1.5">
        {g.material === "plywood" && <span className="inline-block h-3 w-3 rounded-[2px] border border-black/15" style={{ background: plyMaterialById(S, g.matId).color }} />}
        {g.material === "back" && <span className="inline-block h-3 w-3 rounded-[2px] border border-black/15 opacity-70" style={{ background: plyMaterialById(S, g.matId).color }} />}
        <span className="font-display text-[13px] font-semibold text-ink-100">
          {g.material === "plywood"
            ? plyMaterialById(S, g.matId).name
            : g.material === "back"
              ? partMatName(S, { material: "back", matId: g.matId })
              : MATERIAL_LABEL[g.material]}{" "}
          — {g.thickness}mm
        </span>
        <Chip tone="cobalt">{g.sheets.length} sheet{g.sheets.length > 1 ? "s" : ""}</Chip>
        <Chip>{g.partCount} parts</Chip>
        <Chip tone="green">{(g.totalArea / 1e6).toFixed(2)} m² net</Chip>
        <Chip tone="cyan">{g.strategy}</Chip>
        {g.unplaced > 0 && <Chip tone="red">{g.unplaced} unplaced</Chip>}
      </div>
      <div className="grid gap-3.5 xl:grid-cols-2">
        {g.sheets.map((s) => {
          const k = sheetKey(s);
          return (
            <SheetView
              key={s.index}
              sheet={s}
              S={S}
              selected={selected.has(k)}
              onToggle={() => onToggle(k)}
              sheetKey={k}
              highlighted={targetSheetKey === k}
              targetPartKey={targetSheetKey === k ? targetPartKey : null}
            />
          );
        })}
      </div>
    </div>
  );
}

/** mirror placements for the "nest from" setting (display coordinates: y grows downward like SVG) */
function mirrorForDisplay(pp: PlacedPart, useW: number, useH: number, from: Settings["nestFrom"]): PlacedPart {
  let { x, y } = pp;
  if (from.includes("right")) x = useW - x - pp.w;
  if (from.includes("bottom")) y = useH - y - pp.h;
  return { ...pp, x, y };
}

const SheetView = memo(function SheetView({
  sheet,
  S,
  selected,
  onToggle,
  sheetKey,
  highlighted,
  targetPartKey,
}: {
  sheet: Sheet;
  S: Settings;
  selected: boolean;
  onToggle: () => void;
  sheetKey?: string;
  highlighted: boolean;
  targetPartKey: string | null;
}) {
  const theme = useUiTheme();
  const isDark = theme === "dark";
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const sheetSvgRef = useRef<SVGSVGElement>(null);
  const zoomedSheetRef = useRef<HTMLDivElement>(null);
  const m = 26;
  // per-sheet size (plywood 2440×1220 · MDF possibly 3050×1220)
  const SW = sheet.sheetW || S.sheetW;
  const SH = sheet.sheetH || S.sheetH;
  const useW = SW - 2 * S.sheetMargin;
  const useH = SH - 2 * S.sheetMargin;
  const vw = SW + m * 2;
  const vh = SH + m * 2 + 30;
  const gridX: number[] = [];
  for (let x = 200; x < SW; x += 200) gridX.push(x);
  const gridY: number[] = [];
  for (let y = 200; y < SH; y += 200) gridY.push(y);

  const placed = sheet.placed.map((p) => mirrorForDisplay(p, useW, useH, S.nestFrom));
  const offcuts = sheet.offcuts.map((o) => {
    let { x, y } = o;
    if (S.nestFrom.includes("right")) x = useW - x - o.w;
    if (S.nestFrom.includes("bottom")) y = useH - y - o.h;
    return { ...o, x, y };
  });

  useEffect(() => {
    if (!zoomOpen || !sheetSvgRef.current || !zoomedSheetRef.current) return;
    const zoomedSvg = sheetSvgRef.current.cloneNode(true) as SVGSVGElement;
    zoomedSvg.style.width = `${zoom * 100}%`;
    zoomedSvg.style.height = "auto";
    zoomedSheetRef.current.replaceChildren(zoomedSvg);
  }, [zoomOpen, zoom, theme]);

  useEffect(() => {
    if (!zoomOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoomOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [zoomOpen]);

  return (
    <>
      <div
        id={sheetKey ? `nesting-sheet-${encodeURIComponent(sheetKey)}` : undefined}
        className={`nest-sheet-card relative cursor-pointer rounded-[5px] border p-2 transition-colors ${
          highlighted
            ? "border-sky-500 dark:border-sky-400 bg-sky-50/70 dark:bg-sky-400/[0.08] ring-2 ring-sky-500/40"
            : selected
              ? "border-sky-600 dark:border-sky-400/80 bg-sky-50/50 dark:bg-sky-400/[0.06]"
              : "border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0a0f18] hover:border-slate-300 dark:hover:border-white/[0.18]"
        }`}
        onClick={onToggle}
        title={selected ? "Selected — click to unmark" : "Click to select this board for DXF export"}
      >
        <div
          className={`absolute left-3 top-3 z-10 flex h-5 w-5 items-center justify-center rounded-[3px] border text-[11px] font-bold ${
            selected ? "border-sky-600 bg-sky-600 dark:border-sky-400 dark:bg-sky-400 text-white dark:text-slate-950" : "border-slate-400/70 dark:border-white/30 bg-white/85 dark:bg-black/60 text-transparent"
          }`}
        >
          ✓
        </div>
        <button type="button" onClick={(event) => { event.stopPropagation(); setZoomOpen(true); }}
          className="absolute right-3 top-3 z-10 flex h-7 w-7 items-center justify-center rounded-[4px] border border-slate-300 dark:border-white/20 bg-white/90 dark:bg-black/75 text-slate-700 dark:text-ink-200 hover:border-sky-500 dark:hover:border-sky-400 hover:text-sky-700 dark:hover:text-sky-200"
          aria-label={`Magnify sheet ${sheet.index + 1}`} title="Magnify sheet">
          <Maximize2 size={14} />
        </button>
        <svg
          ref={sheetSvgRef}
          viewBox={`0 0 ${vw} ${vh}`}
          width={vw}
          height={vh}
          className="block h-auto w-full"
          fontFamily="JetBrains Mono, monospace"
          data-nesting-sheet-key={sheetKey}
        >
        <rect x="0" y="0" width={vw} height={vh} fill={isDark ? "#0a0f18" : "#ffffff"} />
        {gridX.map((x) => (
          <g key={x}>
            <line x1={m + x} y1={m} x2={m + x} y2={m + SH} stroke={isDark ? "#152238" : "#e2e8f0"} strokeWidth="1" />
            <text x={m + x} y={m - 6} fill={isDark ? "#33465f" : "#64748b"} fontSize="9" textAnchor="middle">{x}</text>
          </g>
        ))}
        {gridY.map((y) => (
          <g key={y}>
            <line x1={m} y1={m + y} x2={m + SW} y2={m + y} stroke={isDark ? "#152238" : "#e2e8f0"} strokeWidth="1" />
            <text x={m - 5} y={m + y + 3} fill={isDark ? "#33465f" : "#64748b"} fontSize="9" textAnchor="end">{y}</text>
          </g>
        ))}
        {/* sheet board outline only */}
        <rect x={m} y={m} width={SW} height={SH} fill="none" stroke={isDark ? "#3d5878" : "#475569"} strokeWidth="1.6" />
        {/* offcuts */}
        {offcuts.map((o, i) => (
          <rect key={i} x={m + S.sheetMargin + o.x} y={m + S.sheetMargin + o.y} width={o.w} height={o.h} fill={isDark ? "rgba(52,211,153,0.06)" : "rgba(16,185,129,0.08)"} stroke={isDark ? "#34d399" : "#059669"} strokeDasharray="7 5" strokeWidth="1.2" />
        ))}
        {/* parts */}
        {placed.map((pp, i) => {
          const cx = m + S.sheetMargin + pp.x;
          const cy = m + S.sheetMargin + pp.y;
          const pts = pp.part.shape === "poly" ? placedOutline(pp) : null;
          const label = pp.part.name.replace(/ \(row.*\)/, "");
          const isTargetPart = targetPartKey !== null && nestingPartKey(pp.part) === targetPartKey;
          const grainAxis = grainAxisOnSheet(pp.part, pp.rotated);
          const axisSize = grainAxis === "X" ? pp.w : pp.h;
          const arrowLength = Math.min(axisSize * 0.62, 180);
          const arrowHead = Math.min(7, arrowLength * 0.22);
          const grainX1 = grainAxis === "X" ? cx + (pp.w - arrowLength) / 2 : cx + pp.w / 2;
          const grainX2 = grainAxis === "X" ? cx + (pp.w + arrowLength) / 2 : cx + pp.w / 2;
          const grainY1 = grainAxis === "Y" ? cy + (pp.h - arrowLength) / 2 : cy + pp.h / 2;
          const grainY2 = grainAxis === "Y" ? cy + (pp.h + arrowLength) / 2 : cy + pp.h / 2;
          return (
            <g key={i}>
              {pts ? (
                <polygon points={pts.map(([px, py]) => `${cx + px},${cy + py}`).join(" ")} fill={isTargetPart ? "rgba(34,211,238,0.28)" : `${partColor(pp.part)}26`} stroke={isTargetPart ? "#22d3ee" : partColor(pp.part)} strokeWidth={isTargetPart ? "4" : "1.3"} />
              ) : (
                <rect x={cx} y={cy} width={pp.w} height={pp.h} fill={isTargetPart ? "rgba(34,211,238,0.28)" : `${partColor(pp.part)}26`} stroke={isTargetPart ? "#22d3ee" : partColor(pp.part)} strokeWidth={isTargetPart ? "4" : "1.3"} />
              )}
              {pp.part.holes.map((h, hi) => {
                const [hx, hy] = placedFeaturePoint(pp, h.x, h.y);
                return (
                  <circle key={hi} cx={cx + hx} cy={cy + hy} r={Math.max(3.2, h.dia / 2)} fill="rgba(2,132,199,0.14)" stroke="#0284c7" strokeWidth="1.8" opacity="0.95">
                    <title>{`${h.kind} hole · Ø${h.dia} mm`}</title>
                  </circle>
                );
              })}
              {pp.part.grooves.map((groove, gi) => {
                const [x1, y1] = placedFeaturePoint(pp, groove.x1, groove.y1);
                const [x2, y2] = placedFeaturePoint(pp, groove.x2, groove.y2);
                const isSlot = groove.kind === "slot";
                const color = isSlot ? "#e879f9" : "#38bdf8";
                return (
                  <line
                    key={`groove-${gi}`}
                    x1={cx + x1}
                    y1={cy + y1}
                    x2={cx + x2}
                    y2={cy + y2}
                    stroke={color}
                    strokeWidth={Math.max(5, groove.width)}
                    strokeLinecap="round"
                    opacity="0.9"
                  >
                    <title>{`${isSlot ? "Linear slot" : "Drawer groove"} · ${groove.width} mm wide`}</title>
                  </line>
                );
              })}
              {(pp.part.cutouts ?? []).map((cutout) => {
                if (cutout.shape === "circle") {
                  const [x, y] = placedFeaturePoint(pp, cutout.x, cutout.y);
                  return <circle key={cutout.id} cx={cx + x} cy={cy + y} r={(cutout.diameter ?? 0) / 2} fill="rgba(251,146,60,0.12)" stroke="#fb923c" strokeWidth="2"><title>{cutout.label || "Panel cutout"}</title></circle>;
                }
                const width = cutout.width ?? 0;
                const height = cutout.height ?? 0;
                const points = [
                  placedFeaturePoint(pp, cutout.x, cutout.y),
                  placedFeaturePoint(pp, cutout.x + width, cutout.y),
                  placedFeaturePoint(pp, cutout.x + width, cutout.y + height),
                  placedFeaturePoint(pp, cutout.x, cutout.y + height),
                ];
                return <polygon key={cutout.id} points={points.map(([x, y]) => `${cx + x},${cy + y}`).join(" ")} fill="rgba(251,146,60,0.12)" stroke="#fb923c" strokeWidth="2"><title>{cutout.label || "Panel cutout"}</title></polygon>;
              })}
              {grainAxis !== "none" && arrowLength >= 14 && (
                <g aria-label={`Grain axis ${grainAxis} along part length`} pointerEvents="none" opacity="0.95">
                  <line x1={grainX1} y1={grainY1} x2={grainX2} y2={grainY2} stroke={isDark ? "#a3e635" : "#4d7c0f"} strokeWidth="2.4" />
                  {grainAxis === "X" ? (
                    <>
                      <path d={`M ${grainX1 + arrowHead} ${grainY1 - arrowHead / 2} L ${grainX1} ${grainY1} L ${grainX1 + arrowHead} ${grainY1 + arrowHead / 2}`} fill="none" stroke={isDark ? "#a3e635" : "#4d7c0f"} strokeWidth="2.4" />
                      <path d={`M ${grainX2 - arrowHead} ${grainY2 - arrowHead / 2} L ${grainX2} ${grainY2} L ${grainX2 - arrowHead} ${grainY2 + arrowHead / 2}`} fill="none" stroke={isDark ? "#a3e635" : "#4d7c0f"} strokeWidth="2.4" />
                    </>
                  ) : (
                    <>
                      <path d={`M ${grainX1 - arrowHead / 2} ${grainY1 + arrowHead} L ${grainX1} ${grainY1} L ${grainX1 + arrowHead / 2} ${grainY1 + arrowHead}`} fill="none" stroke={isDark ? "#a3e635" : "#4d7c0f"} strokeWidth="2.4" />
                      <path d={`M ${grainX2 - arrowHead / 2} ${grainY2 - arrowHead} L ${grainX2} ${grainY2} L ${grainX2 + arrowHead / 2} ${grainY2 - arrowHead}`} fill="none" stroke={isDark ? "#a3e635" : "#4d7c0f"} strokeWidth="2.4" />
                    </>
                  )}
                </g>
              )}
              <text x={cx + pp.w / 2} y={cy + pp.h / 2 - 5} fill={isDark ? "#dbe2ec" : "#0f172a"} fontSize={Math.min(24, Math.max(11, pp.w / 16))} textAnchor="middle" style={{ userSelect: "none" }}>
                {label}
              </text>
              <text x={cx + pp.w / 2} y={cy + pp.h / 2 + Math.min(20, Math.max(12, pp.w / 18))} fill={isDark ? "#7d8ea6" : "#475569"} fontSize={Math.min(20, Math.max(10, pp.w / 20))} textAnchor="middle" style={{ userSelect: "none" }}>
                {pp.part.w}×{pp.part.h}{pp.rotated ? " ↻" : ""} · {pp.part.cabName}
              </text>
            </g>
          );
        })}
        <text x={m} y={vh - 10} fill={isDark ? "#38bdf8" : "#0284c7"} fontSize="13" fontWeight="700">
          {sheet.isOffcut ? `OFFCUT #${sheet.index + 1}` : `Sheet ${sheet.index + 1}`} · {SW}×{SH}mm · util {(sheet.util * 100).toFixed(1)}% · {sheet.placed.length} parts
          {sheet.offcuts.length > 0 ? ` · ${sheet.offcuts.length} offcut${sheet.offcuts.length > 1 ? "s" : ""}` : ""}
        </text>
        {sheet.placed.some((pp) => pp.part.grain) && (
          <text x={m + SW} y={vh - 10} fill={isDark ? "#a3e635" : "#4d7c0f"} fontSize="11" textAnchor="end">
            Green arrows = grain axis along part length
          </text>
        )}
        </svg>
      </div>
      {zoomOpen && createPortal(
        <div className="fixed inset-0 z-[100] flex flex-col bg-slate-900/75 dark:bg-[#070b12]/95 p-3 sm:p-5" role="dialog" aria-modal="true" aria-label={`Magnified sheet ${sheet.index + 1}`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0a0f18] p-2.5 shadow-lg dark:shadow-none">
            <div className="text-sm font-semibold text-ink-100">Sheet {sheet.index + 1} · {SW} × {SH} mm</div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setZoom((value) => Math.max(1, value - 0.25))} disabled={zoom <= 1}
                className="rounded border border-slate-300 dark:border-white/15 p-2 text-ink-200 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-40" aria-label="Zoom out">
                <ZoomOut size={16} />
              </button>
              <span className="min-w-12 text-center text-xs text-ink-300">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((value) => Math.min(4, value + 0.25))} disabled={zoom >= 4}
                className="rounded border border-slate-300 dark:border-white/15 p-2 text-ink-200 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-40" aria-label="Zoom in">
                <ZoomIn size={16} />
              </button>
              <button type="button" onClick={() => setZoom(1)} className="rounded border border-slate-300 dark:border-white/15 px-2 py-2 text-xs text-ink-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06]">Fit</button>
              <button type="button" onClick={() => setZoomOpen(false)} className="rounded border border-slate-300 dark:border-white/15 p-2 text-ink-200 hover:text-slate-950 dark:hover:text-white" aria-label="Close magnified sheet">
                <X size={16} />
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0a0f18] p-2">
            <div ref={zoomedSheetRef} className="min-h-full min-w-full" />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
});
