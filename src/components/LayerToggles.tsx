export const LAYERS: { key: string; label: string }[] = [
  { key: "door", label: "Doors" },
  { key: "drawer", label: "Drawers" },
  { key: "shelf", label: "Shelves" },
  { key: "back", label: "Backs" },
  { key: "handle", label: "Handles" },
  { key: "panel", label: "Panels" },
  { key: "kick", label: "Kick" },
];

export function LayerToggles({
  vis,
  onChange,
}: {
  vis: Record<string, boolean>;
  onChange: (key: string, v: boolean) => void;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
      {LAYERS.map((l) => (
        <label
          key={l.key}
          className="flex items-center gap-2 rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0a1322] px-2 py-1 text-[11.5px] text-ink-200 cursor-pointer hover:border-sky-500/45 dark:hover:border-sky-400/40 transition-colors"
        >
          <input
            type="checkbox"
            className="chk !h-3.5 !w-3.5"
            checked={vis[l.key] !== false}
            onChange={(e) => onChange(l.key, e.target.checked)}
          />
          <span>{l.label}</span>
        </label>
      ))}
    </div>
  );
}
