import { useState } from "react";
import { Children, cloneElement, Fragment, isValidElement, useId, type ReactNode } from "react";
import { Inbox } from "lucide-react";
import { useUiTheme } from "../lib/theme";
import { cn } from "../utils/cn";

export function Btn({
  children,
  onClick,
  variant = "default",
  size = "md",
  className,
  title,
  disabled,
  type = "button",
  ariaLabel,
  ariaPressed,
  ariaExpanded,
  ariaControls,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "default" | "primary" | "ok" | "warn" | "danger" | "ghost";
  size?: "sm" | "md";
  className?: string;
  title?: string;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  ariaLabel?: string;
  ariaPressed?: boolean;
  ariaExpanded?: boolean;
  ariaControls?: string;
}) {
  const base =
    "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_6px_14px_-8px_rgba(15,23,42,0.35)] dark:hover:shadow-[0_8px_18px_-10px_rgba(15,23,42,0.8)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 disabled:opacity-40 disabled:pointer-events-none select-none";
  const sizes = { sm: "px-2.5 py-1.5 text-[12px]", md: "px-4 py-2 text-[13px]" };
  const variants = {
    default: "bg-ink-900 dark:bg-ink-700 text-ink-100 hover:bg-ink-800 dark:hover:bg-ink-600 border border-slate-200 dark:border-white/[0.08]",
    primary:
      "bg-gradient-to-b from-sky-500 to-sky-700 dark:from-sky-400 dark:to-sky-500 text-white dark:text-slate-950 font-semibold shadow-[0_2px_10px_-3px_rgba(2,132,199,0.45)] hover:brightness-105",
    ok: "bg-gradient-to-b from-teal-500 to-teal-700 dark:from-teal-400 dark:to-teal-500 text-white dark:text-slate-950 font-semibold hover:brightness-105 shadow-[0_2px_10px_-4px_rgba(15,118,110,0.45)]",
    warn: "bg-gradient-to-b from-orange-500 to-amber-600 text-white font-semibold hover:brightness-105",
    danger: "bg-red-50 dark:bg-ink-700 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-500/30 hover:bg-red-100 dark:hover:bg-red-500/15",
    ghost: "text-ink-300 hover:text-ink-100 hover:bg-slate-900/[0.05] dark:hover:bg-white/5",
  };
  return (
    <button
      type={type}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      disabled={disabled}
      className={cn(base, sizes[size], variants[variant], className)}
    >
      {children}
    </button>
  );
}

function countFormControls(node: ReactNode): number {
  let count = 0;
  Children.forEach(node, (child) => {
    if (!isValidElement<Record<string, unknown>>(child)) return;
    if (child.type === Num || (typeof child.type === "string" && ["input", "select", "textarea"].includes(child.type))) {
      count++;
    } else if (typeof child.type === "string" || child.type === Fragment) {
      count += countFormControls(child.props.children as ReactNode);
    }
  });
  return count;
}

function labelFormControl(node: ReactNode, id: string, labelId: string, descriptionId?: string): ReactNode {
  return Children.map(node, (child) => {
    if (!isValidElement<Record<string, unknown>>(child)) return child;
    if (child.type === Num || (typeof child.type === "string" && ["input", "select", "textarea"].includes(child.type))) {
      return cloneElement(child, {
        id: (child.props.id as string | undefined) ?? id,
        "aria-labelledby": (child.props["aria-labelledby"] as string | undefined) ?? labelId,
        "aria-describedby": (child.props["aria-describedby"] as string | undefined) ?? descriptionId,
      });
    }
    if (typeof child.type === "string" || child.type === Fragment) {
      return cloneElement(child, {}, labelFormControl(child.props.children as ReactNode, id, labelId, descriptionId));
    }
    return child;
  });
}

export function Field({
  label,
  children,
  className,
  description,
}: {
  label: string;
  children: ReactNode;
  className?: string;
  description?: string;
}) {
  const fieldId = useId();
  const labelId = `${fieldId}-label`;
  const descriptionId = description ? `${fieldId}-description` : undefined;
  const hasSingleControl = countFormControls(children) === 1;
  const labeledChildren = hasSingleControl ? labelFormControl(children, fieldId, labelId) : children;
  return (
    <div className={className}>
      <label id={labelId} htmlFor={hasSingleControl ? fieldId : undefined} className="field-label">{label}</label>
      {description && <span id={descriptionId} className="mb-1 block text-[10px] text-ink-400">{description}</span>}
      {labeledChildren}
    </div>
  );
}

export function Num({
  value,
  onChange,
  min,
  max,
  step = 1,
  className,
  id,
  name,
  disabled,
  required,
  "aria-labelledby": ariaLabelledBy,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  "aria-labelledby"?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
}) {
  // Draft typing: while the user edits, the raw text is kept locally so clearing
  // the field does NOT immediately write 0 into the cabinet (which used to fire
  // re-nesting / validation on garbage mid-typing). Valid numbers commit live;
  // an empty/invalid draft reverts to the previous value on blur.
  const [draft, setDraft] = useState<string | null>(null);
  const canonical = Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "0";
  return (
    <input
      type="number"
      id={id}
      name={name}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      required={required}
      inputMode="decimal"
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-invalid={draft !== null && draft.trim() !== "" && !Number.isFinite(Number(draft))}
      className={cn("inp", className)}
      value={draft !== null ? draft : canonical}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const v = parseFloat(raw);
        // commit only complete numbers — an empty box or a lone "-" stays local
        if (raw.trim() !== "" && Number.isFinite(v)) onChange(v);
      }}
      onBlur={() => {
        if (draft !== null) {
          const v = parseFloat(draft);
          if (!Number.isFinite(v)) onChange(value); // restore the previous value
          setDraft(null);
        }
      }}
    />
  );
}

export function Chip({ children, tone = "slate", className }: { children: ReactNode; tone?: "slate" | "amber" | "green" | "red" | "cyan" | "cobalt"; className?: string }) {
  const tones = {
    slate: "bg-slate-100 dark:bg-white/[0.05] text-ink-200 border-slate-200 dark:border-white/[0.07]",
    amber: "bg-amber-50 dark:bg-amber-400/10 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-400/25",
    cobalt: "bg-sky-50 dark:bg-sky-400/12 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-400/25",
    green: "bg-teal-50 dark:bg-teal-400/10 text-teal-800 dark:text-teal-300 border-teal-300 dark:border-teal-400/25",
    red: "bg-red-50 dark:bg-red-400/10 text-red-700 dark:text-red-300 border-red-300 dark:border-red-400/25",
    cyan: "bg-sky-50 dark:bg-cyan-400/10 text-sky-800 dark:text-cyan-300 border-sky-300 dark:border-cyan-400/25",
  };
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium font-mono", tones[tone], className)}>
      {children}
    </span>
  );
}

export function Empty({ title, sub, icon }: { title: string; sub?: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
      <div className="rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-ink-800/80 dark:bg-ink-800/70 p-4 text-ink-400">{icon ?? <Inbox size={26} />}</div>
      <div className="font-display text-sm font-semibold text-ink-200 mt-1">{title}</div>
      {sub && <div className="text-xs text-ink-400 max-w-[300px]">{sub}</div>}
    </div>
  );
}

const LIGHT_STAT_TONES: Record<string, string> = {
  "#0284c7": "#0369a1",
  "#38bdf8": "#0284c7",
  "#2dd4bf": "#0f766e",
  "#0f766e": "#0f766e",
  "#c2590b": "#c2410c",
  "#f5b33c": "#b45309",
  "#fbbf24": "#b45309",
  "#fb923c": "#c2410c",
  "#94a3b8": "#475569",
  "#6ee7b7": "#0f766e",
  "#fb7185": "#be123c",
  "#f0abfc": "#a21caf",
  "#7dd3fc": "#0369a1",
  "#67e8f9": "#0e7490",
  "#a3e635": "#4d7c0f",
};

export function Stat({ label, value, unit, tone }: { label: string; value: string; unit?: string; tone?: string }) {
  const theme = useUiTheme();
  const resolvedTone = tone ? (theme === "light" ? LIGHT_STAT_TONES[tone.toLowerCase()] ?? tone : tone) : undefined;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/[0.06] bg-ink-850 dark:bg-ink-900/70 px-3.5 py-2.5 min-w-[110px]">
      <div className="text-[10px] uppercase tracking-[0.14em] text-ink-400 font-semibold">{label}</div>
      <div className="font-mono text-lg font-semibold mt-0.5 text-ink-100" style={resolvedTone ? { color: resolvedTone } : undefined}>
        {value}
        {unit && <span className="text-[11px] text-ink-400 ml-1">{unit}</span>}
      </div>
    </div>
  );
}
