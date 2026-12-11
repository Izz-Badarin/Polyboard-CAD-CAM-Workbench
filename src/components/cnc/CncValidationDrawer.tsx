import { AlertCircle, AlertTriangle, CheckCircle2, Info, X, ArrowRight } from "lucide-react";
import type { CncValidationIssue, CncValidationReport } from "../../lib/cncValidation";
import type { CncStepId } from "./cncTypes";
import { Btn } from "../ui";

export function CncValidationDrawer({
  open,
  onClose,
  report,
  onJumpToIssue,
}: {
  open: boolean;
  onClose: () => void;
  report: CncValidationReport;
  onJumpToIssue: (issue: CncValidationIssue) => void;
}) {
  if (!open) return null;

  const groups: { label: string; severity: "error" | "warning" | "info"; items: CncValidationIssue[] }[] = [
    { label: `Errors · Blocking Export (${report.errors.length})`, severity: "error", items: report.errors },
    { label: `Warnings · Review Recommended (${report.warnings.length})`, severity: "warning", items: report.warnings },
    { label: `Info (${report.infos.length})`, severity: "info", items: report.infos },
  ];

  return (
    <div className="shrink-0 max-h-60 border-t border-slate-300 dark:border-white/[0.12] bg-white dark:bg-[#09101a] flex flex-col overflow-hidden" role="region" aria-label="CNC Validation Report">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.08] bg-slate-100/80 dark:bg-[#0d1524] px-3 py-1.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-ink-100">
          {report.canExport ? (
            <CheckCircle2 size={14} className="text-teal-600 dark:text-teal-400" />
          ) : (
            <AlertCircle size={14} className="text-red-600 dark:text-red-400" />
          )}
          <span>
            {report.canExport
              ? "Validation Passed · Safe to Export"
              : `Export Blocked · ${report.errors.length} Error${report.errors.length === 1 ? "" : "s"} Must Be Resolved`}
          </span>
        </div>
        <Btn size="sm" variant="ghost" onClick={onClose} ariaLabel="Close validation panel"><X size={13} /></Btn>
      </div>
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {report.issues.length === 0 ? (
          <p className="text-xs text-teal-700 dark:text-teal-300 px-1">All toolpath, tool reach, bed envelope, and post-processor checks passed.</p>
        ) : (
          groups.map((g) =>
            g.items.length ? (
              <div key={g.severity} className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-400 px-1">{g.label}</div>
                {g.items.map((issue) => (
                  <div
                    key={issue.id}
                    className={`flex items-start justify-between gap-2 rounded-[4px] border px-2.5 py-1.5 text-[11px] ${
                      issue.severity === "error"
                        ? "border-red-500/35 bg-red-50/70 dark:bg-red-500/[0.08] text-red-900 dark:text-red-200"
                        : issue.severity === "warning"
                          ? "border-amber-500/35 bg-amber-50/70 dark:bg-amber-500/[0.08] text-amber-900 dark:text-amber-200"
                          : "border-sky-500/30 bg-sky-50/70 dark:bg-sky-500/[0.08] text-sky-900 dark:text-sky-200"
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      {issue.severity === "error" ? (
                        <AlertCircle size={13} className="mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
                      ) : issue.severity === "warning" ? (
                        <AlertTriangle size={13} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <Info size={13} className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400" />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold">{issue.title}</div>
                        <div className="text-[10.5px] opacity-90">{issue.message}</div>
                      </div>
                    </div>
                    <Btn size="sm" variant="ghost" className="shrink-0 !py-0.5 text-[10px]" onClick={() => onJumpToIssue(issue)}>
                      Step {issue.stepTarget as CncStepId} <ArrowRight size={11} />
                    </Btn>
                  </div>
                ))}
              </div>
            ) : null,
          )
        )}
      </div>
    </div>
  );
}
