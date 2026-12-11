import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Cloud, QrCode, Printer, Search, Wrench } from "lucide-react";
import type { User as FirebaseUser } from "firebase/auth";
import type { Cabinet, PanelItem, ProjectInfo, Settings } from "../types";
import {
  allPartsMerged,
  canonicalPartId,
  type CutListOverrides,
  type GrainOverrides,
  type RotationOverrides,
  type SizeOverrides,
  type SkipNestOverrides,
} from "../lib/model";
import { partMatName } from "../lib/defaults";
import { listShopLabelStages, saveShopLabelStage, type ShopLabelStage } from "../lib/firebase";
import { Btn, Empty } from "../components/ui";

const STAGE_ORDER: ShopLabelStage[] = ["pending", "cut", "banded", "drilled", "assembled"];

const STAGE_LABEL: Record<ShopLabelStage, string> = {
  pending: "Queued",
  cut: "CNC Cut",
  banded: "Edge Banded",
  drilled: "Bored",
  assembled: "Assembled",
};

const STAGE_BADGE: Record<ShopLabelStage, string> = {
  pending: "border-slate-300 bg-slate-100 text-slate-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300",
  cut: "border-sky-400/50 bg-sky-50 text-sky-800 dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200",
  banded: "border-amber-400/50 bg-amber-50 text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-200",
  drilled: "border-purple-400/50 bg-purple-50 text-purple-800 dark:border-purple-400/35 dark:bg-purple-400/15 dark:text-purple-200",
  assembled: "border-emerald-400/50 bg-emerald-50 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-200",
};

function MatrixBarcodeSvg({ value, size = 58 }: { value: string; size?: number }) {
  const grid = 9;
  const cells: boolean[] = [];
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const isCorner = (r < 3 && c < 3) || (r < 3 && c >= grid - 3) || (r >= grid - 3 && c < 3);
      if (isCorner) {
        const outer = r === 0 || c === 0 || r === grid - 1 || c === grid - 1 || r === 2 || c === 2 || r === grid - 3 || c === grid - 3;
        cells.push(outer);
      } else {
        const bit = ((hash >>> ((r * grid + c) % 24)) ^ (r * 7 + c * 13)) & 1;
        cells.push(bit === 1);
      }
    }
  }
  const cellSize = size / grid;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 rounded bg-white p-1 border border-slate-200" aria-label={`QR label ${value}`}>
      {cells.map((on, idx) => {
        if (!on) return null;
        const r = Math.floor(idx / grid);
        const c = idx % grid;
        return <rect key={idx} x={c * cellSize} y={r * cellSize} width={cellSize} height={cellSize} fill="#0f172a" />;
      })}
    </svg>
  );
}

export function ShopFloorTab({
  cabinets,
  settings,
  project,
  panels,
  grain,
  rotation,
  skipNest,
  sizeOverride,
  cutListOverrides,
  firebaseUser,
}: {
  cabinets: Cabinet[];
  settings: Settings;
  project: ProjectInfo;
  panels: PanelItem[];
  grain: GrainOverrides;
  rotation: RotationOverrides;
  skipNest: SkipNestOverrides;
  sizeOverride: SizeOverrides;
  cutListOverrides: CutListOverrides;
  firebaseUser?: FirebaseUser | null;
}) {
  const parts = useMemo(
    () => allPartsMerged(cabinets, settings, grain, panels, rotation, skipNest, sizeOverride, cutListOverrides),
    [cabinets, settings, grain, panels, rotation, skipNest, sizeOverride, cutListOverrides],
  );

  const storageKey = `cnc-shop-labels:${project.name || "default"}`;
  const [stageMap, setStageMap] = useState<Record<string, ShopLabelStage>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, ShopLabelStage>) : {};
    } catch {
      return {};
    }
  });
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<ShopLabelStage | "all">("all");
  const [cabFilter, setCabFilter] = useState<string>("all");
  const [syncNotice, setSyncNotice] = useState<string>("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setStageMap(raw ? (JSON.parse(raw) as Record<string, ShopLabelStage>) : {});
    } catch {
      setStageMap({});
    }
  }, [storageKey]);

  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    void listShopLabelStages(firebaseUser, project.name || "Untitled Project")
      .then((remote) => {
        if (!cancelled && Object.keys(remote).length > 0) {
          setStageMap((prev) => ({ ...prev, ...remote }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, project.name]);

  const setPartStage = (partKey: string, nextStage: ShopLabelStage) => {
    setStageMap((prev) => {
      const updated = { ...prev, [partKey]: nextStage };
      try {
        localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {}
      return updated;
    });
    if (firebaseUser) {
      setSyncNotice("Syncing to cloud…");
      void saveShopLabelStage(firebaseUser, project.name || "Untitled Project", partKey, nextStage)
        .then(() => setSyncNotice("Synced to cloud"))
        .catch(() => setSyncNotice("Saved locally"));
    }
  };

  const cyclePartStage = (partKey: string, current: ShopLabelStage) => {
    const idx = STAGE_ORDER.indexOf(current);
    const next = STAGE_ORDER[(idx + 1) % STAGE_ORDER.length];
    setPartStage(partKey, next);
  };

  const enriched = useMemo(
    () =>
      parts.map((part, idx) => {
        const key = canonicalPartId(part) || `${part.cabId}:${part.name}:${idx}`;
        const stage = stageMap[key] ?? "pending";
        const edges = [
          part.band.top ? "T" : "",
          part.band.bottom ? "B" : "",
          part.band.left ? "L" : "",
          part.band.right ? "R" : "",
        ]
          .filter(Boolean)
          .join("");
        return { part, key, stage, edges, index: idx + 1 };
      }),
    [parts, stageMap],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter((row) => {
      if (stageFilter !== "all" && row.stage !== stageFilter) return false;
      if (cabFilter !== "all" && row.part.cabName !== cabFilter) return false;
      if (!q) return true;
      return `${row.part.name} ${row.part.cabName} ${row.part.note}`.toLowerCase().includes(q);
    });
  }, [enriched, query, stageFilter, cabFilter]);

  const counts = useMemo(() => {
    const map: Record<ShopLabelStage, number> = {
      pending: 0,
      cut: 0,
      banded: 0,
      drilled: 0,
      assembled: 0,
    };
    for (const item of enriched) map[item.stage] += 1;
    return map;
  }, [enriched]);

  const cabinetProgress = useMemo(() => {
    return cabinets.map((c) => {
      const items = enriched.filter((r) => r.part.cabId === c.id || r.part.cabName === c.name);
      const done = items.filter((r) => r.stage === "assembled").length;
      return { cab: c, total: items.length, done };
    });
  }, [cabinets, enriched]);

  if (!parts.length) {
    return (
      <div className="cad-pane flex flex-1 min-h-0 items-center justify-center p-6">
        <Empty
          title="No production parts yet"
          sub="Add cabinets in Design Studio to generate shop-floor QR labels and assembly tracking."
          icon={<QrCode size={26} />}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8 anim-rise">
      {/* Header & Stage Progress Strip */}
      <div className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[16px] font-bold text-ink-100 flex items-center gap-2">
              <QrCode size={17} className="text-sky-600 dark:text-sky-400" />
              Shop-Floor Tablet Labels &amp; Assembly Tracker
            </h2>
            <p className="text-[12px] text-ink-400 mt-0.5">
              Tap any panel card to advance station status ({STAGE_ORDER.map((s) => STAGE_LABEL[s]).join(" → ")}).
            </p>
          </div>
          <div className="flex items-center gap-2">
            {firebaseUser && (
              <span className="inline-flex items-center gap-1 rounded-[4px] border border-emerald-400/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <Cloud size={12} /> {syncNotice || "Cloud sync active"}
              </span>
            )}
            <Btn size="sm" onClick={() => window.print()}>
              <Printer size={12} /> Print Labels
            </Btn>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STAGE_ORDER.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter((cur) => (cur === st ? "all" : st))}
              className={`rounded-[5px] border px-3 py-2 text-left transition-colors ${
                stageFilter === st
                  ? "border-sky-500 bg-sky-50 dark:border-sky-400 dark:bg-sky-400/10"
                  : "border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02]"
              }`}
            >
              <div className="text-[10.5px] uppercase tracking-wider text-ink-400 font-semibold">{STAGE_LABEL[st]}</div>
              <div className="font-mono text-[18px] font-bold text-ink-100 tabular-nums">{counts[st]}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Filters + Cabinet Assembly Readiness */}
      <div className="card p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative flex-1 min-w-[200px]">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              className="inp !pl-8 !py-1.5 text-[12px]"
              placeholder="Scan barcode or search part / cabinet…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            className="inp !w-auto min-w-[160px] !py-1.5 text-[12px]"
            value={cabFilter}
            onChange={(e) => setCabFilter(e.target.value)}
          >
            <option value="all">All Cabinets ({cabinets.length})</option>
            {cabinets.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
          <select
            className="inp !w-auto min-w-[130px] !py-1.5 text-[12px]"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as ShopLabelStage | "all")}
          >
            <option value="all">All Stations</option>
            {STAGE_ORDER.map((s) => (
              <option key={s} value={s}>{STAGE_LABEL[s]}</option>
            ))}
          </select>
        </div>

        {cabinetProgress.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-white/[0.06]">
            <span className="text-[11px] font-semibold text-ink-400 flex items-center gap-1">
              <Wrench size={12} /> Assembly Checklist:
            </span>
            {cabinetProgress.map(({ cab, total, done }) => (
              <button
                key={cab.id}
                type="button"
                onClick={() => setCabFilter((cur) => (cur === cab.name ? "all" : cab.name))}
                className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[11px] font-medium transition-colors ${
                  cabFilter === cab.name
                    ? "border-sky-500 bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-400/15 dark:text-sky-200"
                    : "border-slate-200 dark:border-white/[0.08] text-ink-200"
                }`}
              >
                {done === total && total > 0 && <CheckCircle2 size={12} className="text-emerald-500" />}
                <span>{cab.name}</span>
                <span className="font-mono text-[10px] text-ink-400">{done}/{total}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Label Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filtered.map(({ part, key, stage, edges, index }) => {
          const matLabel = partMatName(settings, { material: part.material, matId: part.matId });
          const qrPayload = `${project.name || "PRJ"}|${part.cabName}|P${part.partNumber ?? index}|${Math.round(part.w)}x${Math.round(part.h)}`;
          return (
            <div
              key={key}
              className="rounded-md border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0d1524] p-3 flex flex-col justify-between gap-2.5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-[10.5px] font-bold text-sky-700 dark:text-sky-300">
                      #{part.partNumber ?? index}
                    </span>
                    <span className="text-[11px] font-medium text-ink-400 truncate">{part.cabName}</span>
                    <span className={`ml-auto rounded-[3px] border px-1.5 py-0.5 text-[10px] font-semibold ${STAGE_BADGE[stage]}`}>
                      {STAGE_LABEL[stage]}
                    </span>
                  </div>
                  <div className="font-display text-[13.5px] font-bold text-ink-100 truncate mt-1">
                    {part.name}
                  </div>
                  <div className="font-mono text-[12px] text-ink-200 tabular-nums mt-0.5">
                    {Math.round(part.w)} × {Math.round(part.h)} × {part.thickness} mm
                    <span className="ml-2 text-ink-400">Qty {part.qty}</span>
                  </div>
                  <div className="text-[11px] text-ink-400 mt-1 flex flex-wrap gap-x-2">
                    <span>{matLabel}</span>
                    <span>Edge: {edges || "None"}{part.edgeThicknessMm ? ` (${part.edgeThicknessMm}mm)` : ""}</span>
                    {part.holes.length > 0 && <span>{part.holes.length} bores</span>}
                  </div>
                </div>
                <MatrixBarcodeSvg value={qrPayload} size={60} />
              </div>

              <div className="flex items-center justify-between gap-1.5 border-t border-slate-100 dark:border-white/[0.06] pt-2">
                <select
                  aria-label={`Station stage for ${part.name}`}
                  className="inp !w-auto !py-1 !px-2 text-[11px]"
                  value={stage}
                  onChange={(e) => setPartStage(key, e.target.value as ShopLabelStage)}
                >
                  {STAGE_ORDER.map((s) => (
                    <option key={s} value={s}>{STAGE_LABEL[s]}</option>
                  ))}
                </select>
                <Btn size="sm" variant="primary" onClick={() => cyclePartStage(key, stage)}>
                  Advance →
                </Btn>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
