import { useMemo, useRef, useEffect, useState, Fragment, type ReactNode } from "react";
import { CheckCircle2, Columns2, Copy, FileCode2, HelpCircle, Search, AlertTriangle } from "lucide-react";
import type { CncController, CncWorkOffset } from "../../types";
import type { CncSimTimeline } from "./cncTypes";
import type { CncValidationReport } from "../../lib/cncValidation";
import {
  K4_GOLDEN_REFERENCE,
  SYNTEC_CAPABILITY_MATRIX,
  type SyntecVerificationStatus,
} from "../../lib/syntecPostProcessor";
import { Btn } from "../ui";

function renderSyntaxLine(text: string): ReactNode {
  const trimmed = text.trim();
  if (!trimmed) return <span className="text-slate-600">&nbsp;</span>;
  if (trimmed.startsWith("(") || trimmed.startsWith("%") || trimmed.startsWith(";")) {
    return <span className="text-teal-300/85">{text}</span>;
  }

  // Tokenize G-code blocks cleanly for scannable industrial syntax coloring
  const tokens = text.split(/(\([^)]*\)|[GMTXYZIJKFSQHR]-?\d+(?:\.\d+)?|\s+)/g).filter(Boolean);
  return (
    <>
      {tokens.map((tok, i) => {
        if (/^\s+$/.test(tok)) return <Fragment key={i}>{tok}</Fragment>;
        if (tok.startsWith("(")) return <span key={i} className="text-teal-300/85">{tok}</span>;
        if (/^G0\b|^G00\b/.test(tok)) return <span key={i} className="font-semibold text-amber-300">{tok}</span>;
        if (/^G1\b|^G01\b/.test(tok)) return <span key={i} className="font-semibold text-sky-300">{tok}</span>;
        if (/^G[23]\b/.test(tok)) return <span key={i} className="font-semibold text-violet-300">{tok}</span>;
        if (/^G\d+/.test(tok)) return <span key={i} className="text-sky-200">{tok}</span>;
        if (/^T\d+|^H\d+/.test(tok)) return <span key={i} className="font-semibold text-emerald-300">{tok}</span>;
        if (/^M\d+/.test(tok)) return <span key={i} className="font-semibold text-rose-300">{tok}</span>;
        if (/^S\d+/.test(tok)) return <span key={i} className="text-cyan-300">{tok}</span>;
        if (/^F\d+/.test(tok)) return <span key={i} className="text-lime-300">{tok}</span>;
        if (/^Z-?\d/.test(tok)) return <span key={i} className="text-amber-200">{tok}</span>;
        if (/^[IJ]-?\d/.test(tok)) return <span key={i} className="text-violet-200">{tok}</span>;
        return <span key={i} className="text-slate-100">{tok}</span>;
      })}
    </>
  );
}

const STATUS_BADGE: Record<SyntecVerificationStatus, { label: string; cls: string }> = {
  confirmed: {
    label: "CONFIRMED",
    cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  configured: {
    label: "CONFIGURED",
    cls: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  unverified: {
    label: "UNVERIFIED",
    cls: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
};

export function CncCodeViewer({
  program,
  extension,
  controller,
  workOffset,
  simTimeline,
  activeLineNumber,
  onJumpToCodeLine,
  validationReport,
  initialCompareOpen = false,
}: {
  program: string;
  extension: string;
  controller: CncController;
  workOffset: CncWorkOffset;
  simTimeline: CncSimTimeline;
  activeLineNumber: number | null;
  onJumpToCodeLine: (lineNumber: number) => void;
  validationReport?: CncValidationReport;
  initialCompareOpen?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [compareK4, setCompareK4] = useState(initialCompareOpen);
  const [copied, setCopied] = useState(false);

  const preRef = useRef<HTMLPreElement>(null);
  const activeElRef = useRef<HTMLSpanElement | null>(null);

  const lines = useMemo(() => (program ? program.replace(/\r\n/g, "\n").split("\n") : []), [program]);
  const refLines = useMemo(() => K4_GOLDEN_REFERENCE.replace(/\r\n/g, "\n").trimEnd().split("\n"), []);

  const matchingLines = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return lines.map((text, index) => ({ text, index }));
    return lines.map((text, index) => ({ text, index })).filter(({ text }) => text.toLowerCase().includes(q));
  }, [lines, search]);

  useEffect(() => {
    if (activeElRef.current && preRef.current) {
      activeElRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [activeLineNumber]);

  const isSyntec = controller === "syntec-atc" || controller === "artcam-atc";

  const handleCopy = () => {
    if (!program) return;
    navigator.clipboard?.writeText(program).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="flex h-full w-full flex-col rounded-[4px] border border-slate-300 dark:border-white/[0.1] bg-[#070d16] overflow-hidden text-slate-200">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0b1320] px-3 py-1.5 text-[10.5px]">
        <div className="flex flex-wrap items-center gap-2 font-mono">
          <FileCode2 size={13} className="text-sky-400 shrink-0" />
          <span className="font-semibold text-slate-100">{lines.length} lines</span>
          <span className="rounded-[3px] border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 text-[9.5px] text-sky-300">
            {isSyntec ? "Syntec-MM-Arcs-ATC (*.TXT)" : controller.toUpperCase()} · {extension}
          </span>
          {isSyntec && (
            <span className="text-[9.5px] text-slate-400">
              CRLF · {workOffset} · Bottom Z0 · 4-dec
            </span>
          )}
          {validationReport && validationReport.errors.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-[3px] border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] text-rose-300">
              <AlertTriangle size={10} /> {validationReport.errors.length} Error{validationReport.errors.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <label className="relative flex items-center">
            <Search size={11} className="pointer-events-none absolute left-2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find in NC code…"
              className="w-36 rounded-[3px] border border-white/[0.12] bg-black/40 pl-6 pr-2 py-0.5 text-[10.5px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </label>
          <Btn
            size="sm"
            variant={compareK4 ? "primary" : "ghost"}
            className="!py-0.5 text-[10px]"
            onClick={() => setCompareK4((v) => !v)}
            title="Compare generated output side-by-side against K4.TXT machine reference"
          >
            <Columns2 size={11} /> {compareK4 ? "Hide K4 Compare" : "Compare K4.TXT"}
          </Btn>
          <Btn size="sm" variant="ghost" className="!py-0.5 text-[10px] text-slate-300" onClick={() => setShowLineNumbers((v) => !v)}>
            {showLineNumbers ? "Hide #" : "Show #"}
          </Btn>
          <Btn size="sm" variant="ghost" className="!py-0.5 text-[10px] text-slate-300" onClick={handleCopy} disabled={!program}>
            <Copy size={11} /> {copied ? "Copied" : "Copy"}
          </Btn>
        </div>
      </div>

      {/* Main Viewer Split (Generated vs Optional K4 Reference) */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <pre ref={preRef} className={`overflow-auto p-3 font-mono text-[10.5px] leading-relaxed ${compareK4 ? "w-1/2 border-r border-white/[0.08]" : "flex-1"}`}>
          {program ? (
            matchingLines.map(({ text, index }) => {
              const ln = index + 1;
              const isCur = activeLineNumber != null && ln === activeLineNumber;
              const isJumpable = simTimeline.lineStartPct.has(ln) || simTimeline.lineStops.some((s) => s.lineNumber >= ln);
              return (
                <span
                  key={index}
                  ref={isCur ? (el) => { activeElRef.current = el; } : undefined}
                  onClick={() => isJumpable && onJumpToCodeLine(ln)}
                  className={`block rounded-[2px] px-1 ${isJumpable ? "cursor-pointer hover:bg-white/[0.07]" : ""} ${
                    isCur ? "bg-amber-400/25 font-semibold ring-1 ring-amber-400/60" : ""
                  }`}
                >
                  {showLineNumbers && <span className="mr-3 inline-block w-9 select-none text-right text-slate-500 tabular-nums">{ln}</span>}
                  {renderSyntaxLine(text)}
                </span>
              );
            })
          ) : (
            <span className="text-slate-400">Resolve validation errors to generate valid NC G-code.</span>
          )}
        </pre>

        {compareK4 && (
          <div className="flex w-1/2 flex-col overflow-hidden bg-[#050911]">
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0a121d] px-3 py-1 text-[10px]">
              <span className="font-mono font-semibold text-emerald-300">
                <CheckCircle2 size={11} className="inline mr-1" />
                Reference: K4.TXT (Real Syntec E60 Single-Tool Program · 35 lines CRLF)
              </span>
              <span className="font-mono text-[9px] text-slate-400">T4 Ø4.0mm · G54 · Z0=Table</span>
            </div>
            <pre className="flex-1 overflow-auto p-3 font-mono text-[10.5px] leading-relaxed border-b border-white/[0.08]">
              {refLines.map((line, i) => (
                <span key={i} className="block px-1">
                  {showLineNumbers && <span className="mr-3 inline-block w-7 select-none text-right text-slate-600 tabular-nums">{i + 1}</span>}
                  {renderSyntaxLine(line)}
                </span>
              ))}
            </pre>
            <div className="max-h-44 overflow-y-auto p-2.5 space-y-1.5 bg-[#08101a]">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                <HelpCircle size={11} className="text-sky-400" />
                Syntec E60 Verification Breakdown
              </div>
              {SYNTEC_CAPABILITY_MATRIX.map((item) => {
                const badge = STATUS_BADGE[item.status];
                return (
                  <div key={item.id} className="rounded-[3px] border border-white/[0.07] bg-black/30 px-2 py-1 text-[9.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-100">{item.label}</span>
                      <span className={`shrink-0 rounded-[2px] border px-1 py-0.5 font-mono text-[8.5px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-400 leading-snug">{item.detail}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
