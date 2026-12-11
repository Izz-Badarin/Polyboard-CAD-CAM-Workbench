import { Plus, RotateCcw, Save, Settings2, Palette, Trash2, MoveVertical, Sparkles, HardDrive, ShieldCheck, WifiOff, Download, Trash, Upload, Users as UsersIcon, UserRound, Search, X, ChevronDown, CircleCheck, CircleAlert, Wrench, Check, Pencil } from "lucide-react";
import { useState, useEffect, useRef, type ChangeEvent, type FormEvent } from "react";
import type { CncController, MachineToolProfile, MachineToolSlot, PlywoodMaterial, Settings, User } from "../types";
import { DEFAULT_SETTINGS, AVAILABLE_DRAWER_DEPTHS, SETTINGS_META, plyMaterialsOf, uid, SETTINGS_VERSION, updateSlideHolePattern, validateSettings } from "../lib/defaults";
import { Btn, Chip, Field, Num } from "../components/ui";
import { storageInfo, listBackups, loadRaw, saveRaw, safeParse, rotateBackups } from "../lib/storage";
import { userStorageKey } from "../lib/users";
import { UserSelectModal } from "../components/UserSelectModal";
import { DrawerHardwareCard } from "../components/DrawerHardwareCard";
import { ATC_MM_PER_SECOND_TO_MM_PER_MINUTE, ATC_OPERATION_TOOLING_RULES_ID, ATC_T4_CUT_TOOL_NUMBER, ATC_TDB_GROUP_NOTES, ATC_TDB_TOOL_LIBRARY_ID, createSyntecAtcProfile } from "../lib/atcTools";
import { ARTCAM_TDB_TOOL_LIBRARY_ID, createArtcamTdbProfile, parseArtcamTdb, type ArtcamTdbGroup } from "../lib/artcamTdb";
import { cncProgramFormatLabel } from "../lib/gcode";

const MATERIALS: { color: keyof Settings; opacity: keyof Settings; label: string }[] = [
  { color: "colorPlywood", opacity: "opacityPlywood", label: "Plywood / carcass" },
  { color: "colorMdf", opacity: "opacityMdf", label: "MDF fronts" },
  { color: "colorBack", opacity: "opacityBack", label: "Back panel" },
  { color: "colorKick", opacity: "opacityKick", label: "Toe kick" },
];

function flattenTdbGroups(groups: ArtcamTdbGroup[], prefix = ""): { path: string; group: ArtcamTdbGroup }[] {
  return groups.flatMap((group, index) => {
    const path = prefix ? `${prefix}.${index}` : String(index);
    return [{ path, group }, ...flattenTdbGroups(group.groups, path)];
  });
}

export function SettingsTab({
  settings,
  setSettings,
  onSaveSettings,
  users,
  activeUserId,
  onSwitchUser,
  onCreateUser,
  onRenameUser,
  onDeleteUser,
}: {
  settings: Settings;
  setSettings: (s: Settings) => void;
  onSaveSettings?: () => { ok: boolean; error?: string };
  /** optional user management — rendered when provided by App */
  users?: User[];
  activeUserId?: string;
  onSwitchUser?: (id: string) => boolean | void;
  onCreateUser?: (name: string) => boolean | void;
  onRenameUser?: (id: string, name: string) => void;
  onDeleteUser?: (id: string) => void;
}) {
  const [patDepth, setPatDepth] = useState("50");
  const [search, setSearch] = useState("");
  const [activeSection, setActiveSection] = useState("build");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ Materials: true });
  const [saveResult, setSaveResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [resetGroupArmed, setResetGroupArmed] = useState<string | null>(null);
  const [resetAllArmed, setResetAllArmed] = useState(false);
  const [tdbGroups, setTdbGroups] = useState<ArtcamTdbGroup[]>([]);
  const [selectedTdbGroup, setSelectedTdbGroup] = useState("");
  const [tdbFileName, setTdbFileName] = useState("");
  const [tdbImportMessage, setTdbImportMessage] = useState("");
  const groups = [...new Set(SETTINGS_META.map((m) => m.group))];
  const activeUser = users?.find((user) => user.id === activeUserId);
  const settingsIssues = validateSettings(settings);
  const blockingIssues = settingsIssues.filter((issue) => issue.level === "error");
  const groupId = (g: string) => `settings-group-${g.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const sections = [
    { id: "build", label: "Build", icon: <Settings2 size={14} /> },
    { id: "slides", label: "Drawer slides", icon: <Wrench size={14} /> },
    { id: "appearance", label: "Appearance", icon: <Palette size={14} /> },
    { id: "workshop", label: "Workshop", icon: <MoveVertical size={14} /> },
    ...(users ? [{ id: "accounts", label: "Users & storage", icon: <UsersIcon size={14} /> }] : []),
  ];

  const save = () => {
    if (blockingIssues.length) {
      setSaveResult({ ok: false, message: `Fix ${blockingIssues.length} invalid setting${blockingIssues.length === 1 ? "" : "s"} before saving.` });
      return;
    }
    setSettings({ ...settings });
    try {
      if (onSaveSettings) {
        const result = onSaveSettings();
        if (!result.ok) throw new Error(result.error || "Browser storage rejected the save.");
      } else if (activeUserId) {
        const key = userStorageKey(activeUserId, SETTINGS_VERSION);
        const blob = safeParse<any>(loadRaw(key)) ?? {};
        const result = saveRaw(key, JSON.stringify({ ...blob, settings }));
        if (!result.ok) throw new Error(result.error || "Browser storage rejected the save.");
      }
      setSaveResult({ ok: true, message: "Saved to this browser" });
    } catch (error) {
      setSaveResult({ ok: false, message: `Save failed: ${String((error as Error)?.message || error)}` });
    }
    window.setTimeout(() => setSaveResult(null), 5000);
  };

  const num = (k: keyof Settings) => (typeof settings[k] === "number" ? (settings[k] as number) : 0);
  const pct = (k: keyof Settings) => Math.round(((settings[k] as number) ?? 1) * 100);

  /* ---- plywood material library ---- */
  const patchPly = (id: string, p: Partial<PlywoodMaterial>) =>
    setSettings({ ...settings, plyMaterials: plyMaterialsOf(settings).map((m) => (m.id === id ? { ...m, ...p } : m)) });
  const addPly = () => {
    const lib = plyMaterialsOf(settings);
    setSettings({
      ...settings,
      plyMaterials: [
        ...lib,
        { id: uid(), name: `Plywood ${lib.length + 1}`, color: lib[0]?.color ?? "#b78a58", opacity: 1 },
      ],
    });
  };
  const removePly = (id: string) => {
    const lib = plyMaterialsOf(settings).filter((m) => m.id !== id);
    if (!lib.length) return;
    const defaultPlyId = settings.defaultPlyId === id ? lib[0].id : settings.defaultPlyId;
    setSettings({ ...settings, plyMaterials: lib, defaultPlyId });
  };
  const patchMachineProfile = (id: string, patch: Partial<MachineToolProfile>) =>
    setSettings({ ...settings, machineProfiles: settings.machineProfiles.map((profile) => profile.id === id ? { ...profile, ...patch } : profile) });
  const patchMachineTool = (profileId: string, toolNumber: number, patch: Partial<MachineToolSlot>) =>
    setSettings({
      ...settings,
      machineProfiles: settings.machineProfiles.map((profile) => {
        if (profile.id !== profileId) return profile;
        const tools = profile.tools.map((tool) => tool.toolNumber === toolNumber ? { ...tool, ...patch } : tool);
        const updatedTool = tools.find((tool) => tool.toolNumber === toolNumber)!;
        if ((patch.enabled === false || patch.kind) &&
          (!tools.some((tool) => tool.enabled && tool.kind === "router") ||
            (profile.activeDrillToolNumber !== 0 && !tools.some((tool) => tool.enabled && tool.kind === "drill")))) {
          return profile;
        }
        return {
          ...profile,
          tools,
          ...(toolNumber === 1 ? {
            toolDiameter: updatedTool.diameter,
            maxStepDown: updatedTool.maxStepDown,
            feedRate: updatedTool.feedRate,
            plungeRate: updatedTool.plungeRate,
          } : {}),
          ...(toolNumber === profile.activeCutToolNumber && patch.spindleSpeed !== undefined
            ? {
              spindleSpeed: updatedTool.spindleSpeed,
              spindleSpeedConfigured: Number.isFinite(updatedTool.spindleSpeed) && updatedTool.spindleSpeed > 0,
            }
            : {}),
          ...(patch.enabled === false && profile.activeCutToolNumber === toolNumber
            ? { activeCutToolNumber: tools.find((tool) => tool.enabled && tool.kind === "router" && tool.toolNumber !== toolNumber)?.toolNumber ?? toolNumber }
            : {}),
          ...(patch.enabled === false && profile.activeDrillToolNumber === toolNumber
            ? { activeDrillToolNumber: tools.find((tool) => tool.enabled && tool.kind === "drill" && tool.toolNumber !== toolNumber)?.toolNumber ?? 0 }
            : {}),
          ...(patch.kind === "drill" && profile.activeCutToolNumber === toolNumber
            ? { activeCutToolNumber: tools.find((tool) => tool.enabled && tool.kind === "router")?.toolNumber ?? toolNumber }
            : {}),
          ...(patch.kind === "router" && profile.activeDrillToolNumber === toolNumber
            ? { activeDrillToolNumber: tools.find((tool) => tool.enabled && tool.kind === "drill")?.toolNumber ?? 0 }
            : {}),
        };
      }),
    });
  const addSyntecAtcProfile = () => {
    const profile = createSyntecAtcProfile(uid());
    setSettings({ ...settings, machineProfiles: [...settings.machineProfiles, profile], activeMachineProfileId: profile.id });
  };
  const tdbGroupOptions = flattenTdbGroups(tdbGroups);
  const readArtcamTdb = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const groups = parseArtcamTdb(await file.arrayBuffer());
      const options = flattenTdbGroups(groups);
      if (!options.length) throw new Error("No tool groups were found in this ArtCAM database.");
      const preferred = options.find(({ group }) => group.name.trim().toUpperCase() === "ATC TOOLS" && group.tools.length) ??
        options.find(({ group }) => group.tools.length) ?? options[0];
      setTdbGroups(groups);
      setSelectedTdbGroup(preferred.path);
      setTdbFileName(file.name);
      setTdbImportMessage(`Read ${file.name}. Select a group to preview its slot assignments before importing.`);
    } catch (error) {
      setTdbGroups([]);
      setSelectedTdbGroup("");
      setTdbFileName("");
      setTdbImportMessage(`TDB import failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      input.value = "";
    }
  };
  const importArtcamTdbGroup = () => {
    const selected = tdbGroupOptions.find(({ path }) => path === selectedTdbGroup);
    if (!selected) {
      setTdbImportMessage("Select a readable ArtCAM tool group first.");
      return;
    }
    try {
      const profile = createArtcamTdbProfile(selected.group, uid(), tdbFileName);
      setSettings({
        ...settings,
        machineProfiles: [...settings.machineProfiles, profile],
        activeMachineProfileId: profile.id,
      });
      setTdbImportMessage(`Imported ${profile.name}. Confirm physical slots and complete all CNC cutting values before export.`);
      setTdbGroups([]);
      setSelectedTdbGroup("");
    } catch (error) {
      setTdbImportMessage(`TDB import failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const removeMachineProfile = (id: string) => {
    const profiles = settings.machineProfiles.filter((profile) => profile.id !== id);
    if (!profiles.length) return;
    setSettings({
      ...settings,
      machineProfiles: profiles,
      activeMachineProfileId: settings.activeMachineProfileId === id ? profiles[0].id : settings.activeMachineProfileId,
    });
  };

  const restoreGroupDefaults = (group: string) => {
    const numericDefaults = Object.fromEntries(
      SETTINGS_META.filter((meta) => meta.group === group).map((meta) => [meta.key, DEFAULT_SETTINGS[meta.key]]),
    );
    const additionalDefaults: Partial<Settings> = {};
    if (group === "Materials") additionalDefaults.mdfFinish = DEFAULT_SETTINGS.mdfFinish;
    if (group === "Nesting") Object.assign(additionalDefaults, {
      grainLock: DEFAULT_SETTINGS.grainLock,
      kickInNesting: DEFAULT_SETTINGS.kickInNesting,
      nestFrom: DEFAULT_SETTINGS.nestFrom,
      nestDirection: DEFAULT_SETTINGS.nestDirection,
      mdfSheet: DEFAULT_SETTINGS.mdfSheet,
      materialSheets: DEFAULT_SETTINGS.materialSheets,
      useSavedOffcuts: DEFAULT_SETTINGS.useSavedOffcuts,
      bandMarkers: DEFAULT_SETTINGS.bandMarkers,
    });
    if (group === "Drilling") additionalDefaults.slideHolePatterns = DEFAULT_SETTINGS.slideHolePatterns;
    const restored = { ...settings, ...numericDefaults, ...additionalDefaults };
    if (group === "Drilling") {
      let drillingSettings = restored;
      for (const depth of AVAILABLE_DRAWER_DEPTHS) {
        const key = String(depth);
        drillingSettings = updateSlideHolePattern(drillingSettings, key, DEFAULT_SETTINGS.slideHolePatterns[key]);
      }
      drillingSettings = updateSlideHolePattern(drillingSettings, "kitchen", DEFAULT_SETTINGS.slideHolePatterns.kitchen);
      setSettings(drillingSettings);
    } else {
      setSettings(restored);
    }
    setResetGroupArmed(null);
  };

  return (
    <div className="anim-rise max-w-[1280px] space-y-3">
      <div className="cad-pane rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
        <div className="cad-pane-header flex-wrap">
          <div className="flex items-center gap-2">
            <Settings2 size={15} className="text-sky-600 dark:text-sky-400" />
            <span className="font-display text-[13px] font-semibold text-ink-100">Shop settings</span>
            {activeUser && <Chip tone="cobalt">Active: {activeUser.name}</Chip>}
          </div>
          <div className="flex items-center gap-2">
            {saveResult && (
              <span className={`inline-flex items-center gap-1.5 text-[11px] ${saveResult.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`} role="status">
                {saveResult.ok ? <CircleCheck size={14} /> : <CircleAlert size={14} />}
                {saveResult.message}
              </span>
            )}
            <Btn size="sm" variant="primary" onClick={save} disabled={blockingIssues.length > 0} title={blockingIssues.length ? "Correct settings errors before saving" : "Save the active user's settings and project now"}><Save size={13} /> Save now</Btn>
          </div>
        </div>
        <div className="p-3.5">
          <p className="hint">Machine rules, materials and output preferences. Changes apply immediately and auto-save for the active user.</p>
          {settingsIssues.length > 0 && (
            <div className={`mt-2.5 max-w-2xl rounded-[4px] border px-3 py-2 text-[11px] ${blockingIssues.length ? "border-red-500/35 dark:border-red-400/25 bg-red-50 dark:bg-red-400/[0.05] text-red-800 dark:text-red-200" : "border-amber-500/35 dark:border-amber-400/20 bg-amber-50 dark:bg-amber-400/[0.04] text-amber-900 dark:text-amber-200"}`} role={blockingIssues.length ? "alert" : "status"}>
              <b>{blockingIssues.length ? `${blockingIssues.length} setting error${blockingIssues.length === 1 ? "" : "s"}` : `${settingsIssues.length} setting warning${settingsIssues.length === 1 ? "" : "s"}`}</b>
              <ul className="mt-1 space-y-0.5">
                {settingsIssues.slice(0, 3).map((issue, index) => <li key={`${issue.message}-${index}`}>{issue.message}</li>)}
              </ul>
              {settingsIssues.length > 3 && <div className="mt-1 text-[10px]">and {settingsIssues.length - 3} more</div>}
            </div>
          )}
        </div>
      </div>

      <div className="cad-pane rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
        <div className="cad-toolbar">
          <div className="relative min-w-[210px] flex-1 sm:max-w-[300px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              className="inp !py-1 !pl-9 !pr-8 text-[12px]"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (e.target.value.trim()) setActiveSection("build");
              }}
              placeholder="Search parameters..."
              aria-label="Search settings parameters"
            />
            {search && <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-400 hover:text-ink-100" onClick={() => setSearch("")} aria-label="Clear search"><X size={13} /></button>}
          </div>
          <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto" role="tablist" aria-label="Settings categories">
            {sections.map((section, index) => (
              <button
                key={section.id}
                id={`settings-tab-${section.id}`}
                type="button"
                role="tab"
                aria-selected={activeSection === section.id}
                aria-controls={`settings-panel-${section.id}`}
                tabIndex={activeSection === section.id ? 0 : -1}
                className={`cad-toolbtn border ${activeSection === section.id ? "active" : "border-transparent text-ink-400"}`}
                onClick={() => {
                  setActiveSection(section.id);
                  setSearch("");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onKeyDown={(event) => {
                  const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                  if (!step) return;
                  event.preventDefault();
                  const nextIndex = (index + step + sections.length) % sections.length;
                  const next = sections[nextIndex];
                  setActiveSection(next.id);
                  setSearch("");
                  document.getElementById(`settings-tab-${next.id}`)?.focus();
                }}
              >
                {section.icon}{section.label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {activeSection === "build" && <div id="settings-panel-build" role="tabpanel" aria-labelledby="settings-tab-build" tabIndex={0} className="cad-pane rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden focus:outline-none">
        <div className="cad-pane-header">
          <span className="flex items-center gap-1.5 font-display text-[12.5px] font-semibold text-ink-100">
            <Settings2 size={14} className="text-sky-600 dark:text-sky-400" /> Build rules &amp; plywood materials
          </span>
        </div>
        <div className="p-4">
        {/* ---- plywood material library ---- */}
        {!search.trim() && (
        <div id="settings-plywood" className="scroll-mt-24 rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-50/60 dark:bg-[#09101a] p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.12em] font-semibold text-sky-700 dark:text-sky-300 mb-1">
            Plywood materials
          </div>
          <p className="hint">
            All {num("bodyThk")}mm plywood — same thickness, different name/color. Pick one per cabinet in Edit Cabinet;
            the <b>Default</b> is used for new cabinets and any drawer boxes / kicks. <b>Solid</b> renders as a flat
            laminated color (e.g. white melamine) · <b>Grain</b> shows the wood-grain texture.
          </p>
          <div className="mt-3 space-y-2">
            {plyMaterialsOf(settings).map((m) => (
              <div key={m.id} className="flex items-center gap-2 flex-wrap rounded-[4px] border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#0b121e] px-2 py-1.5">
                <label className="flex items-center gap-1.5 text-[11.5px] text-ink-300 cursor-pointer" title="New / unspecified cabinets use this plywood">
                  <input type="radio" className="chk" checked={settings.defaultPlyId === m.id} onChange={() => setSettings({ ...settings, defaultPlyId: m.id })} />
                  Default
                </label>
                <input
                  className="inp !w-[170px] !py-1 !px-2 text-[12px]"
                  value={m.name}
                  onChange={(e) => patchPly(m.id, { name: e.target.value })}
                />
                <input
                  type="color"
                  className="h-6 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
                  value={m.color}
                  title="3D render color"
                  onChange={(e) => patchPly(m.id, { color: e.target.value })}
                />
                <span className="flex overflow-hidden rounded-[4px] border border-slate-300 dark:border-white/10" title="Solid = flat laminated color · Grain = wood texture">
                  <button
                    type="button"
                    className={`px-2 py-0.5 text-[10.5px] font-medium ${!m.solid ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 font-semibold" : "bg-white dark:bg-[#09101a] text-ink-400 hover:text-ink-200"}`}
                    onClick={() => patchPly(m.id, { solid: false })}
                  >
                    Grain
                  </button>
                  <button
                    type="button"
                    className={`px-2 py-0.5 text-[10.5px] font-medium ${m.solid ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 font-semibold" : "bg-white dark:bg-[#09101a] text-ink-400 hover:text-ink-200"}`}
                    onClick={() => patchPly(m.id, { solid: true })}
                  >
                    Solid
                  </button>
                </span>
                {!m.solid && (
                  <span className="flex overflow-hidden rounded-[4px] border border-slate-300 dark:border-white/10" title="Wood grain direction in the 3D view">
                    <button
                      type="button"
                      className={`px-2 py-0.5 text-[10.5px] font-mono font-medium ${m.grainRot !== 90 ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 font-semibold" : "bg-white dark:bg-[#09101a] text-ink-400 hover:text-ink-200"}`}
                      onClick={() => patchPly(m.id, { grainRot: 0 })}
                    >
                      0°
                    </button>
                    <button
                      type="button"
                      className={`px-2 py-0.5 text-[10.5px] font-mono font-medium ${m.grainRot === 90 ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 font-semibold" : "bg-white dark:bg-[#09101a] text-ink-400 hover:text-ink-200"}`}
                      onClick={() => patchPly(m.id, { grainRot: 90 })}
                    >
                      90°
                    </button>
                  </span>
                )}
                <Num
                  className="!w-[62px] !py-1 !px-2"
                  value={m.opacity * 100}
                  min={5}
                  max={100}
                  step={5}
                  onChange={(v) => patchPly(m.id, { opacity: Math.min(1, Math.max(0.05, v / 100)) })}
                />
                <span className="text-[11px] text-ink-400">% opacity</span>
                {plyMaterialsOf(settings).length > 1 && (
                  <Btn size="sm" variant="danger" className="ml-auto" onClick={() => removePly(m.id)}>
                    <Trash2 size={11} /> Remove
                  </Btn>
                )}
              </div>
            ))}
          </div>
          <Btn size="sm" onClick={addPly} className="mt-2">
            <Plus size={13} /> Add plywood material
          </Btn>
        </div>
        )}

        {groups.map((g) => {
          const query = search.trim().toLowerCase();
          const matchingSettings = SETTINGS_META.filter((m) => m.group === g && (!query || `${m.label} ${m.unit} ${m.group}`.toLowerCase().includes(query)));
          if (query && matchingSettings.length === 0) return null;
          return (
          <details
            key={g}
            id={groupId(g)}
            className="group mt-3 scroll-mt-24 rounded-[4px] border border-slate-200 dark:border-white/[0.08] overflow-hidden"
            open={query ? true : openGroups[g] === true}
            onToggle={(e) => {
              const isOpen = e.currentTarget.open;
              setOpenGroups((prev) => ({ ...prev, [g]: isOpen }));
            }}
          >
            <summary className="flex cursor-pointer list-none items-center gap-2 bg-slate-50/90 dark:bg-[#0f1826] px-3 py-2 hover:bg-slate-100/90 dark:hover:bg-[#142033] [&::-webkit-details-marker]:hidden">
              <ChevronDown size={14} className="shrink-0 text-sky-600 dark:text-sky-400 transition-transform group-open:rotate-180" />
              <span className="font-display text-[12.5px] font-semibold text-ink-100">{g}</span>
              <span className="font-mono text-[10px] tabular-nums text-ink-500">{matchingSettings.length} parameters</span>
            </summary>
            {!query && (
              <div className="flex items-center justify-between gap-2 px-2 pb-2">
                <span className="text-[10px] text-ink-500">Section defaults are independent from other settings.</span>
                <div className="flex items-center gap-1.5">
                  {resetGroupArmed === g && <button type="button" className="rounded-md px-2 py-1 text-[10px] text-ink-400 hover:bg-slate-100 dark:hover:bg-white/[0.04]" onClick={() => setResetGroupArmed(null)}>Cancel</button>}
                  <button
                    type="button"
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] ${resetGroupArmed === g ? "border-red-500/35 dark:border-red-400/30 text-red-700 dark:text-red-200 hover:bg-red-500/10" : "border-slate-200 dark:border-white/[0.07] text-ink-400 hover:text-ink-200"}`}
                    onClick={() => resetGroupArmed === g ? restoreGroupDefaults(g) : setResetGroupArmed(g)}
                  >
                    <RotateCcw size={10} /> {resetGroupArmed === g ? "Confirm reset" : "Restore section"}
                  </button>
                </div>
              </div>
            )}
            <div className="grid gap-x-7 gap-y-1 px-2 pb-3 sm:grid-cols-2">
              {matchingSettings.map((m) => (
                <label key={m.key} className="flex min-w-0 items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/[0.035] py-2">
                  <span className="min-w-0 text-[12px] leading-snug text-ink-200">
                    {m.label}<span className="ml-1.5 font-mono text-[10px] text-ink-500">{m.unit}</span>
                  </span>
                  <Num className="!w-[112px] shrink-0 !py-1.5 text-right text-[12px]" value={num(m.key)} onChange={(v) => setSettings({ ...settings, [m.key]: v })} />
                </label>
              ))}
              {!query && g === "Nesting" && (
                <>
                  <Field label="Grain lock">
                    <label className="flex items-center gap-2 inp !py-2 cursor-pointer text-[13px] text-ink-200">
                      <input type="checkbox" className="chk" checked={settings.grainLock} onChange={(e) => setSettings({ ...settings, grainLock: e.target.checked })} />
                      No rotation
                    </label>
                  </Field>
                  <Field label="Toe kick in nesting">
                    <label className="flex items-center gap-2 inp !py-2 cursor-pointer text-[13px] text-ink-200">
                      <input type="checkbox" className="chk" checked={settings.kickInNesting !== false} onChange={(e) => setSettings({ ...settings, kickInNesting: e.target.checked })} />
                      Include toe kick parts
                    </label>
                  </Field>
                  <Field label="Nesting from">
                    <select className="inp" value={settings.nestFrom} onChange={(e) => setSettings({ ...settings, nestFrom: e.target.value as Settings["nestFrom"] })}>
                      {["bottom left", "top left", "bottom right", "top right"].map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Nesting direction">
                    <select className="inp" value={settings.nestDirection} onChange={(e) => setSettings({ ...settings, nestDirection: e.target.value as Settings["nestDirection"] })}>
                      <option value="X">X (horizontal shelves)</option>
                      <option value="Y">Y (transposed, vertical sheets)</option>
                    </select>
                  </Field>
                  <Field label="MDF sheet mode">
                    <select className="inp" value={settings.mdfSheet} onChange={(e) => setSettings({ ...settings, mdfSheet: e.target.value as Settings["mdfSheet"] })}>
                      <option value="auto">Auto (2440/custom base · 3050 for tall doors)</option>
                      <option value="3050x1220">3050 × 1220 (long doors fit)</option>
                      <option value="2440x1220">2440 × 1220 / custom base</option>
                    </select>
                  </Field>
                  <Field label="Plywood stock sheet (W × H mm)">
                    <div className="flex items-center gap-1.5">
                      <Num className="!w-24" min={200} step={10} value={settings.materialSheets?.plywood?.w ?? 2440} onChange={(v) => setSettings({ ...settings, materialSheets: { plywood: { w: Math.max(200, Math.round(v)), h: settings.materialSheets?.plywood?.h ?? 1220 }, back: settings.materialSheets?.back ?? { w: 2440, h: 1220 }, mdf: settings.materialSheets?.mdf ?? { w: 2440, h: 1220 } } })} />
                      <span className="text-ink-400">×</span>
                      <Num className="!w-24" min={200} step={10} value={settings.materialSheets?.plywood?.h ?? 1220} onChange={(v) => setSettings({ ...settings, materialSheets: { plywood: { w: settings.materialSheets?.plywood?.w ?? 2440, h: Math.max(200, Math.round(v)) }, back: settings.materialSheets?.back ?? { w: 2440, h: 1220 }, mdf: settings.materialSheets?.mdf ?? { w: 2440, h: 1220 } } })} />
                    </div>
                  </Field>
                  <Field label="Veneer back sheet (W × H mm)">
                    <div className="flex items-center gap-1.5">
                      <Num className="!w-24" min={200} step={10} value={settings.materialSheets?.back?.w ?? 2440} onChange={(v) => setSettings({ ...settings, materialSheets: { plywood: settings.materialSheets?.plywood ?? { w: 2440, h: 1220 }, back: { w: Math.max(200, Math.round(v)), h: settings.materialSheets?.back?.h ?? 1220 }, mdf: settings.materialSheets?.mdf ?? { w: 2440, h: 1220 } } })} />
                      <span className="text-ink-400">×</span>
                      <Num className="!w-24" min={200} step={10} value={settings.materialSheets?.back?.h ?? 1220} onChange={(v) => setSettings({ ...settings, materialSheets: { plywood: settings.materialSheets?.plywood ?? { w: 2440, h: 1220 }, back: { w: settings.materialSheets?.back?.w ?? 2440, h: Math.max(200, Math.round(v)) }, mdf: settings.materialSheets?.mdf ?? { w: 2440, h: 1220 } } })} />
                    </div>
                  </Field>
                  <Field label="MDF base sheet (W × H mm)">
                    <div className="flex items-center gap-1.5">
                      <Num className="!w-24" min={200} step={10} value={settings.materialSheets?.mdf?.w ?? 2440} onChange={(v) => setSettings({ ...settings, materialSheets: { plywood: settings.materialSheets?.plywood ?? { w: 2440, h: 1220 }, back: settings.materialSheets?.back ?? { w: 2440, h: 1220 }, mdf: { w: Math.max(200, Math.round(v)), h: settings.materialSheets?.mdf?.h ?? 1220 } } })} />
                      <span className="text-ink-400">×</span>
                      <Num className="!w-24" min={200} step={10} value={settings.materialSheets?.mdf?.h ?? 1220} onChange={(v) => setSettings({ ...settings, materialSheets: { plywood: settings.materialSheets?.plywood ?? { w: 2440, h: 1220 }, back: settings.materialSheets?.back ?? { w: 2440, h: 1220 }, mdf: { w: settings.materialSheets?.mdf?.w ?? 2440, h: Math.max(200, Math.round(v)) } } })} />
                    </div>
                  </Field>
                  <Field label="Edge arrows (banding) in DXF">
                    <label className="flex items-center gap-2 inp !py-2 cursor-pointer text-[13px] text-ink-200">
                      <input type="checkbox" className="chk" checked={settings.bandMarkers !== false} onChange={(e) => setSettings({ ...settings, bandMarkers: e.target.checked })} />
                      Draw edge-banding triangle arrows
                    </label>
                  </Field>
                </>
              )}
              {!query && g === "Drilling" && (
                <Field label={`Drawer slide-hole X pattern — ${patDepth === "kitchen" ? "Kitchen" : patDepth + "cm"} (mm from front)`}>
                  <div className="flex gap-2">
                    <select
                      className="inp !w-[104px] shrink-0"
                      value={patDepth}
                      onChange={(e) => setPatDepth(e.target.value)}
                      title="Slide depth to edit"
                    >
                      {AVAILABLE_DRAWER_DEPTHS.map((d) => (
                        <option key={d} value={d}>{d} cm</option>
                      ))}
                      <option value="kitchen">Kitchen</option>
                    </select>
                    <input
                      className="inp flex-1"
                      value={(settings.slideHolePatterns?.[patDepth] ?? []).join(", ")}
                      onChange={(e) => {
                        const nums = (e.target.value.match(/\d+(\.\d+)?/g) ?? []).map((n) => parseFloat(n));
                        setSettings(updateSlideHolePattern(settings, patDepth, nums));
                      }}
                      placeholder="39, 71, 167, 231"
                    />
                  </div>
                  <p className="hint mt-1 text-[11px]">
                    This table drives drawers using “Legacy · Settings drilling table” and stays synchronized with the built-in DOMICILE profile. Other slide profiles keep their own per-length patterns.
                  </p>
                </Field>
              )}
              {!query && g === "Drilling" && (
                <>
                  <Field label="Linear slot from front (global, mm)">
                    <Num value={settings.slotFromFront} onChange={(v)=> setSettings({...settings, slotFromFront: Math.max(10,Math.round(v))})} />
                  </Field>
                  <p className="hint mt-1 text-[12px] bg-slate-100/80 dark:bg-white/[0.03] rounded-md px-3 py-2 col-span-full">
                    Hinges: universal 35mm — the Ø35 cup is bored in the DOOR, never in the plywood, and is never exported to DXF.
                    Shelf pins Ø{settings.holeDiameter}mm · slide holes Ø{settings.slideHoleDiameter}mm · linear slot {settings.slotWidth}mm wide @ {settings.slotFromFront}mm from front (editable per cabinet too).
                  </p>
                </>
              )}
              {!query && g === "Materials" && (
                <Field label="Default MDF finish (doors & covers)">
                  <div className="flex gap-2">
                    {(["white", "oak"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={`flex-1 rounded-[4px] px-2 py-1.5 text-[12px] font-semibold capitalize transition-colors ${
                          (settings.mdfFinish ?? "white") === f
                            ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950"
                            : "border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#09101a] text-ink-300 hover:text-ink-100"
                        }`}
                        onClick={() => setSettings({ ...settings, mdfFinish: f })}
                      >
                        {f === "oak" ? "Oak (banded)" : "White (no banding)"}
                      </button>
                    ))}
                  </div>
                </Field>
              )}
            </div>
          </details>
        );
        })}
        {search.trim() && groups.every((g) => !SETTINGS_META.some((m) => m.group === g && `${m.label} ${m.unit} ${m.group}`.toLowerCase().includes(search.trim().toLowerCase()))) && (
          <div className="py-8 text-center text-[12px] text-ink-400">No numeric settings match “{search}”. Try a label such as “shelf” or “drawer”.</div>
        )}

        <hr className="sep" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="hint">Settings are saved locally for this browser and active user.</p>
          <div className="flex items-center gap-1.5">
            {resetAllArmed && <Btn size="sm" variant="ghost" onClick={() => setResetAllArmed(false)}>Cancel</Btn>}
            <Btn size="sm" variant="danger" onClick={() => {
              if (!resetAllArmed) setResetAllArmed(true);
              else { setSettings({ ...DEFAULT_SETTINGS }); setResetAllArmed(false); }
            }}><RotateCcw size={13} /> {resetAllArmed ? "Confirm restore" : "Restore all defaults"}</Btn>
          </div>
        </div>
        </div>
      </div>}

      {/* per-material colour + opacity */}
      {activeSection === "appearance" && <div id="settings-panel-appearance" role="tabpanel" aria-labelledby="settings-tab-appearance" tabIndex={0} className="space-y-3 focus:outline-none">
      <div id="settings-appearance" className="cad-pane scroll-mt-24 rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
        <div className="cad-pane-header">
          <span className="flex items-center gap-1.5 font-display text-[12.5px] font-semibold text-ink-100">
            <Palette size={15} className="text-sky-600 dark:text-sky-400" /> Material colours &amp; opacity
          </span>
        </div>
        <div className="p-4">
        <p className="hint">
          Each material has its own colour and opacity. Lower the opacity of a material to look inside the cabinet.
        </p>

        <div className="grid gap-3.5 sm:grid-cols-2 mt-4">
          {MATERIALS.map((m) => (
            <div key={m.color} className="rounded-[4px] border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-[#09101a] p-3">
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  value={String(settings[m.color])}
                  onChange={(e) => setSettings({ ...settings, [m.color]: e.target.value })}
                  className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-medium text-ink-100">{m.label}</div>
                  <input
                    className="w-full bg-transparent border-0 outline-none font-mono text-[11px] text-ink-400"
                    value={String(settings[m.color])}
                    onChange={(e) => setSettings({ ...settings, [m.color]: e.target.value })}
                  />
                </div>
                <span className="font-mono text-[12px] tabular-nums font-semibold text-sky-700 dark:text-sky-300">{pct(m.opacity)}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={pct(m.opacity)}
                onChange={(e) => setSettings({ ...settings, [m.opacity]: parseInt(e.target.value) / 100 })}
                className="w-full accent-sky-600 dark:accent-sky-400 cursor-pointer mt-2.5"
              />
              <div className="flex gap-1.5 mt-2">
                {[100, 60, 30].map((p) => (
                  <Btn key={p} size="sm" onClick={() => setSettings({ ...settings, [m.opacity]: p / 100 })}>{p}%</Btn>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex gap-2 flex-wrap">
          <Btn
            size="sm"
            onClick={() => setSettings({ ...settings, opacityPlywood: 1, opacityMdf: 1, opacityBack: 1, opacityKick: 1 })}
          >
            All solid
          </Btn>
          <Btn
            size="sm"
            onClick={() => setSettings({ ...settings, opacityPlywood: 0.35, opacityMdf: 0.25, opacityBack: 0.3, opacityKick: 0.35 })}
          >
            X-ray view
          </Btn>
          <Btn
            size="sm"
            title="Hide the fronts so the interior is visible"
            onClick={() => setSettings({ ...settings, opacityPlywood: 1, opacityMdf: 0.15, opacityBack: 1, opacityKick: 1 })}
          >
            See through fronts
          </Btn>
        </div>

        <div className="mt-4">
          <Field label="Edge banding colour">
            <div className="flex items-center gap-2 inp !py-1.5 max-w-[260px]">
              <input
                type="color"
                value={settings.colorEdge}
                onChange={(e) => setSettings({ ...settings, colorEdge: e.target.value })}
                className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <input
                className="flex-1 bg-transparent border-0 outline-none font-mono text-[12px] text-ink-100"
                value={settings.colorEdge}
                onChange={(e) => setSettings({ ...settings, colorEdge: e.target.value })}
              />
            </div>
          </Field>
        </div>
        </div>
      </div>
      <div id="settings-glass" className="cad-pane scroll-mt-24 rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
        <div className="cad-pane-header">
          <span className="flex items-center gap-1.5 font-display text-[12.5px] font-semibold text-ink-100">
            <Sparkles size={15} className="text-sky-600 dark:text-sky-400" /> Glass door appearance
          </span>
        </div>
        <div className="p-4">
        <p className="hint">Used by the 3D view and 2D front view for Glass / Alu doors, which produce no cut part.</p>
        <div className="grid gap-4 sm:grid-cols-3 mt-4">
          <Field label="Glass colour">
            <div className="flex items-center gap-2 inp !py-1.5">
              <input type="color" value={settings.glassColor} onChange={(e) => setSettings({ ...settings, glassColor: e.target.value })} className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0" />
              <input className="flex-1 bg-transparent border-0 outline-none font-mono text-[12px] text-ink-100" value={settings.glassColor} onChange={(e) => setSettings({ ...settings, glassColor: e.target.value })} />
            </div>
          </Field>
          <Field label="Glass opacity">
            <Num className="!w-full" value={Math.round(settings.glassOpacity * 100)} min={5} max={100} step={5} onChange={(v) => setSettings({ ...settings, glassOpacity: Math.min(1, Math.max(0.05, v / 100)) })} />
            <span className="text-[11px] text-ink-400">%</span>
          </Field>
          <Field label="Aluminium frame colour">
            <div className="flex items-center gap-2 inp !py-1.5">
              <input type="color" value={settings.frameColor} onChange={(e) => setSettings({ ...settings, frameColor: e.target.value })} className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0" />
              <input className="flex-1 bg-transparent border-0 outline-none font-mono text-[12px] text-ink-100" value={settings.frameColor} onChange={(e) => setSettings({ ...settings, frameColor: e.target.value })} />
            </div>
          </Field>
        </div>
        </div>
      </div>
      </div>}

      {activeSection === "slides" && (
        <div id="settings-panel-slides" role="tabpanel" aria-labelledby="settings-tab-slides" tabIndex={0} className="scroll-mt-24 focus:outline-none"><DrawerHardwareCard settings={settings} setSettings={setSettings} /></div>
      )}

      {activeSection === "workshop" && <div id="settings-panel-workshop" role="tabpanel" aria-labelledby="settings-tab-workshop" tabIndex={0} className="space-y-3 focus:outline-none">
      <div className="cad-pane scroll-mt-24 rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
        <div className="cad-pane-header flex-wrap">
          <span className="flex items-center gap-1.5 font-display text-[12.5px] font-semibold text-ink-100">
            <Wrench size={15} className="text-sky-600 dark:text-sky-400" /> CNC tool profiles
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 rounded border border-violet-300 bg-violet-50 px-2 py-1 text-[10px] font-semibold text-violet-800 hover:bg-violet-100 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-200">
              <Upload size={12} /> Import ArtCAM 2018 TDB
              <input className="sr-only" type="file" accept=".tdb" aria-label="Import ArtCAM 2018 TDB file" onChange={readArtcamTdb} />
            </label>
            <Btn size="sm" onClick={addSyntecAtcProfile}><Plus size={12} /> Add Syntec ATC profile</Btn>
          </div>
        </div>
        <div className="p-4">
        <p className="hint">Used only for the visual toolpath preview and rough time estimate. These values do not configure or certify a CNC controller.</p>
        {tdbGroups.length > 0 && (
          <div className="mt-3 rounded border border-violet-300 bg-violet-50 p-3 dark:border-violet-400/25 dark:bg-violet-400/[0.07]">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <label className="text-[10px] font-semibold text-violet-900 dark:text-violet-100">
                ArtCAM group from {tdbFileName}
                <select className="inp mt-1 !py-1.5 text-[11px]" value={selectedTdbGroup} onChange={(event) => setSelectedTdbGroup(event.target.value)}>
                  {tdbGroupOptions.map(({ path, group }) => (
                    <option key={path} value={path}>{group.name} · {group.tools.length} tools</option>
                  ))}
                </select>
              </label>
              <Btn size="sm" variant="primary" onClick={importArtcamTdbGroup}>Import selected group</Btn>
            </div>
            {(() => {
              const selected = tdbGroupOptions.find(({ path }) => path === selectedTdbGroup)?.group;
              return selected ? (
                <div className="mt-2 text-[9.5px] text-violet-900 dark:text-violet-100/85">
                  <p>{selected.notes || "No group notes."}</p>
                  <p className="mt-1">Tool records: {selected.tools.map((tool) => `${tool.slotNumber == null ? "No slot" : `T${tool.slotNumber}`} ${tool.name} · Ø${tool.diameter ?? "?"}mm · ${tool.stepOverMm ?? "?"}mm stepover`).join(" · ") || "none detected"}</p>
                  <p className="mt-1 text-amber-800 dark:text-amber-200">Slot, cutter shape, stepover, spindle, feed and plunge are read from the TDB. Confirm the physical tools; set safe step-down and machine rapid rate separately.</p>
                </div>
              ) : null;
            })()}
          </div>
        )}
        {tdbImportMessage && <p role="status" className="mt-2 text-[10px] text-violet-800 dark:text-violet-200">{tdbImportMessage}</p>}
        <label className="mt-3 block max-w-sm text-[11px] text-ink-400">
          Active preview profile
          <select className="inp mt-1 !py-1.5" value={settings.activeMachineProfileId} onChange={(event) => setSettings({ ...settings, activeMachineProfileId: event.target.value })}>
            {settings.machineProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
          </select>
        </label>
        <div className="mt-3 space-y-3">
          {settings.machineProfiles.map((profile) => (
            <div key={profile.id} className={`rounded-[4px] border p-3 ${profile.id === settings.activeMachineProfileId ? "border-sky-500/45 dark:border-sky-400/35 bg-sky-50/70 dark:bg-sky-400/[0.05]" : "border-slate-200 dark:border-white/[0.07]"}`}>
              <div className="flex items-center gap-2">
                <input className="inp min-w-0 flex-1 !py-1.5 text-[12px]" aria-label="Machine profile name" value={profile.name} onChange={(event) => patchMachineProfile(profile.id, { name: event.target.value })} />
                <Btn size="sm" variant="danger" disabled={settings.machineProfiles.length <= 1} onClick={() => removeMachineProfile(profile.id)} title="Remove profile"><Trash2 size={12} /></Btn>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-4">
                <label className="text-[10px] text-ink-400">Default G-code post-processor (metric units)
                  <select
                    className="inp mt-1 !py-1.5 text-[11px]"
                    aria-label="CNC controller post-processor"
                    value={settings.cncSimulation.controller ?? "syntec-atc"}
                    onChange={(event) => setSettings({ ...settings, cncSimulation: { ...settings.cncSimulation, controller: event.target.value as CncController } })}
                  >
                    {(["syntec-atc", "artcam-atc", "iso-tap", "grbl", "mach3", "linuxcnc"] as const).map((ctrl) => (
                      <option key={ctrl} value={ctrl}>{cncProgramFormatLabel(ctrl)}</option>
                    ))}
                  </select>
                </label>
                <label className="text-[10px] text-ink-400">Active cutter tool
                  {profile.operationToolingId === ATC_OPERATION_TOOLING_RULES_ID ? (
                    <input className="inp mt-1 !py-1.5 text-[11px]" value={`T${ATC_T4_CUT_TOOL_NUMBER} · Fixed for Syntec cutting`} readOnly />
                  ) : (
                    <select className="inp mt-1 !py-1.5 text-[11px]" value={profile.activeCutToolNumber} onChange={(event) => patchMachineProfile(profile.id, { activeCutToolNumber: Number(event.target.value) })}>
                      {profile.tools.filter((tool) => tool.enabled && tool.kind === "router").map((tool) => <option key={tool.toolNumber} value={tool.toolNumber}>T{tool.toolNumber} · {tool.name} · Ø{tool.diameter}mm</option>)}
                    </select>
                  )}
                </label>
                <label className="text-[10px] text-ink-400">Hole operations
                  <input className="inp mt-1 !py-1.5 text-[11px]" value={profile.operationToolingId === ATC_OPERATION_TOOLING_RULES_ID ? "T4 for features · T5 for grooves · verified Ø10 drill for clamps" : "Route with active TDB cutter"} readOnly />
                </label>
                <label className="text-[10px] text-ink-400">Rapid rate (mm/min)
                  <input className="inp mt-1 !py-1.5 text-[11px]" type="number" min="0.1" step="0.1" value={profile.rapidRate} onChange={(event) => patchMachineProfile(profile.id, { rapidRate: event.target.value === "" ? 0 : Number(event.target.value) })} />
                </label>
                <label className="text-[10px] text-ink-400">Fallback spindle speed (RPM)
                  <input className="inp mt-1 !py-1.5 text-[11px]" type="number" min="1" step="100" value={profile.spindleSpeed}
                    onChange={(event) => {
                      const spindleSpeed = event.target.value === "" ? 0 : Number(event.target.value);
                      patchMachineProfile(profile.id, { spindleSpeed, spindleSpeedConfigured: Number.isFinite(spindleSpeed) && spindleSpeed > 0 });
                    }} />
                </label>
              </div>
              <div className="mt-3 overflow-x-auto">
                {profile.toolLibraryId === ATC_TDB_TOOL_LIBRARY_ID && (
                  <p className="mb-2 text-[10px] text-ink-400">
                    Source group: <b>ATC TOOLS</b> · group notes: {ATC_TDB_GROUP_NOTES}. Tool shapes and machining values are read from the supplied local profile.
                    The TDB records contain per-tool stepover, spindle, feed and plunge values; maximum step-down and rapid rate are not stored in these tool records.
                  </p>
                )}
                {profile.toolLibraryId === ARTCAM_TDB_TOOL_LIBRARY_ID && (
                  <div className="mb-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[10px] text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/[0.07] dark:text-amber-100">
                    Imported group: <b>{profile.sourceTdbGroup ?? "unknown"}</b>. ArtCAM slot, shape, stepover, spindle, feed and plunge values are retained. Verify the physical ATC slots; set a safe step-down and machine rapid rate before export.
                    {profile.sourceTdbWarnings?.length ? <span className="block mt-1">{profile.sourceTdbWarnings.join(" ")}</span> : null}
                  </div>
                )}
                <table className="tbl w-full min-w-[1020px] text-left text-[10px]">
                  <thead className="text-[9px] uppercase tracking-wide text-ink-500">
                    <tr><th className="py-1.5">Tool</th><th>Use</th><th>Name</th><th>ArtCAM shape</th><th>TDB description</th><th>Path type</th><th>Ø mm</th><th>TDB stepover mm</th><th>Step-down mm</th><th>Step-over % / mm</th><th>Spindle RPM</th><th>Feed mm/sec</th><th>Plunge mm/sec</th></tr>
                  </thead>
                  <tbody>
                    {profile.tools.map((tool) => (
                      <tr key={tool.toolNumber} className={`border-t border-slate-200 dark:border-white/[0.05] ${tool.enabled ? "text-ink-200" : "text-ink-500"}`}>
                        <td className="py-1.5 font-mono font-semibold text-sky-700 dark:text-sky-300">T{tool.toolNumber}</td>
                        <td><input type="checkbox" className="chk !h-3 !w-3" checked={tool.enabled} aria-label={`Enable tool T${tool.toolNumber}`} onChange={(event) => patchMachineTool(profile.id, tool.toolNumber, { enabled: event.target.checked })} /></td>
                        <td><input className="inp !py-1 text-[10px]" aria-label={`T${tool.toolNumber} name`} value={tool.name} readOnly /></td>
                        <td className="whitespace-nowrap capitalize" title={tool.sourceRecordType}>{tool.toolShape?.replace(/-/g, " ") ?? "—"}{tool.sourceFluteCount ? ` · ${tool.sourceFluteCount} flutes` : ""}</td>
                        <td className="max-w-64 text-[9px] text-ink-400" title={tool.sourceDescription}>{tool.sourceDescription ?? "—"}</td>
                        <td>
                          <select className="inp !py-1 text-[10px]" aria-label={`T${tool.toolNumber} path type`} value={tool.kind}
                            onChange={(event) => patchMachineTool(profile.id, tool.toolNumber, { kind: event.target.value as MachineToolSlot["kind"] })}>
                            <option value="router">Router</option>
                            <option value="drill">Drill</option>
                          </select>
                        </td>
                        <td>
                          <input className="inp w-20 !py-1 text-[10px] font-mono" aria-label={`T${tool.toolNumber} diameter (mm)`}
                            type="number" min="0.1" step="0.1" value={tool.diameter}
                            onChange={(event) => patchMachineTool(profile.id, tool.toolNumber, { diameter: event.target.value === "" ? 0 : Number(event.target.value) })} />
                        </td>
                        <td className="font-mono text-ink-400">
                          {tool.sourceStepOverMm ?? "—"}
                        </td>
                        {([
                          ["maxStepDown", tool.maxStepDown],
                          ["stepOverPercent", tool.stepOverPercent],
                          ["spindleSpeed", tool.spindleSpeed],
                          ["feedRate", tool.feedRate],
                          ["plungeRate", tool.plungeRate],
                        ] as const).map(([key, value]) => (
                          <td key={key}>
                            {(() => {
                              const isLinearRate = key === "feedRate" || key === "plungeRate";
                              const displayValue = isLinearRate ? value / ATC_MM_PER_SECOND_TO_MM_PER_MINUTE : value;
                              return (
                            <input className="inp w-24 !py-1 text-[10px]" type="number"
                              min={key === "stepOverPercent" ? 1 : 0.1}
                              max={key === "stepOverPercent" ? 100 : undefined}
                              step={key === "stepOverPercent" ? 1 : key === "spindleSpeed" ? 100 : 0.1}
                              aria-label={`T${tool.toolNumber} ${key}`} value={displayValue}
                              onChange={(event) => {
                                const nextValue = event.target.value === "" ? 0 : Number(event.target.value);
                                patchMachineTool(profile.id, tool.toolNumber, {
                                  [key]: isLinearRate ? nextValue * ATC_MM_PER_SECOND_TO_MM_PER_MINUTE : nextValue,
                                });
                              }} />
                              );
                            })()}
                            {key === "stepOverPercent" && (
                              <span className="block text-[9px] text-ink-500">{(tool.diameter * tool.stepOverPercent / 100).toFixed(2)} mm</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-1 text-[9px] text-ink-500">
                  TDB stepover is read-only source data; step-down is machine-specific and must be configured before export.
                </p>
              </div>
            </div>
          ))}
        </div>
        <p className="hint mt-3">Imported ArtCAM records retain their assigned slots, cutter shapes, stepover, spindle, feed and plunge values. Feed and plunge are shown in mm/sec; generated G-code converts them to mm/min. Maximum step-down and machine rapid rate are not inferred. Special shapes such as roundover, ball-nose and V-bit are identified for reference; verify their use and physical dimensions in the Syntec preview and dry-run before cutting.</p>
        </div>
      </div>
      {/* ---- hanging rail heights (suits / dresses) ---- */}
      <div id="settings-rails" className="cad-pane scroll-mt-24 rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
        <div className="cad-pane-header">
          <span className="flex items-center gap-1.5 font-display text-[12.5px] font-semibold text-ink-100">
            <MoveVertical size={15} className="text-sky-600 dark:text-sky-400" /> Hanging rail heights
          </span>
        </div>
        <div className="p-4">
        <p className="hint">
          Center height of the rail measured from the <b>section bottom</b> (the row the rail lives in). The rail is hardware — no cut part is generated.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 mt-4">
          <Field label="Suits rail height (mm)">
            <Num className="!w-full" value={settings.railSuitsH} onChange={(v) => setSettings({ ...settings, railSuitsH: Math.max(0, Math.round(v)) })} />
          </Field>
          <Field label="Dresses rail height (mm)">
            <Num className="!w-full" value={settings.railDressesH} onChange={(v) => setSettings({ ...settings, railDressesH: Math.max(0, Math.round(v)) })} />
          </Field>
          <Field label="Double rail — lower (mm)">
            <Num className="!w-full" value={settings.railDouble1} onChange={(v) => setSettings({ ...settings, railDouble1: Math.max(0, Math.round(v)) })} />
          </Field>
          <Field label="Double rail — upper (mm)">
            <Num className="!w-full" value={settings.railDouble2} onChange={(v) => setSettings({ ...settings, railDouble2: Math.max(0, Math.round(v)) })} />
          </Field>
          <Field label="Auto shelves above rail — min gap (mm)">
            <Num className="!w-full" value={settings.railShelfMinGap} onChange={(v) => setSettings({ ...settings, railShelfMinGap: Math.max(50, Math.round(v)) })} />
          </Field>
        </div>
        <p className="hint mt-3">
          AUTO mode (default) fits as many shelves above the rail as possible while keeping EVERY gap — rail → shelf, shelf → shelf and shelf → top — at
          least this value, then spaces them evenly. MANUAL mode in a column's editor sets exact Y positions.
        </p>
        </div>
      </div>

      <div id="settings-rules" className="cad-pane scroll-mt-24 rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
        <div className="cad-pane-header">
          <span className="font-display text-[12.5px] font-semibold text-ink-100">Panel size rules</span>
        </div>
        <div className="p-4">
        <ul className="space-y-1.5 text-[12.5px] text-ink-300 font-mono">
          <li>• Carcass depth <span className="text-sky-700 dark:text-sky-300">D = depth − front thk − back thk</span></li>
          <li>• Side panel L / R <span className="text-sky-700 dark:text-sky-300">D × box height</span> (mirrored)</li>
          <li>• Top / Bottom / Row section <span className="text-sky-700 dark:text-sky-300">(width − 2×{settings.bodyThk}) × D</span></li>
          <li>• Shelf <span className="text-sky-700 dark:text-sky-300">column width − {settings.shelfIncrease} × (D − {settings.shelfFrontSetback})</span></li>
          <li>• Vertical divider <span className="text-sky-700 dark:text-sky-300">D × (row height − {settings.dividerDeduct})</span></li>
          <li>• Hidden drawer front <span className="text-sky-700 dark:text-sky-300">section width − {settings.hiddenFrontDeduct}</span>, inlaid {settings.hiddenFrontInset}mm</li>
          <li>• Drawer box (standard) <span className="text-sky-700 dark:text-sky-300">outer W − 33 − 49</span> · (hidden) <span className="text-sky-700 dark:text-sky-300">− 50 more</span></li>
          <li>• Drawer groove <span className="text-sky-700 dark:text-sky-300">{settings.grooveWidth}mm × (slider − {settings.grooveShorter}mm), {settings.grooveFromBottom}mm from bottom</span></li>
          <li>• Shelf pins <span className="text-sky-700 dark:text-sky-300">Ø{settings.holeDiameter}</span> · slide holes <span className="text-sky-700 dark:text-sky-300">Ø{settings.slideHoleDiameter}</span></li>
          <li>• Hanging rail: <span className="text-sky-700 dark:text-sky-300">2× Ø{settings.bitDiameter} pilot</span> per rail (one per rail end, at rail center height)</li>
          <li>• Hinge auto: <span className="text-sky-700 dark:text-sky-300">&lt;900→2 · 900-1799→3 · 1800-2399→4 · 2400-2999→5 · ≥3000→6</span> · cups 140mm from top &amp; bottom</li>
          <li>• Cover thickness: <span className="text-sky-700 dark:text-sky-300">0 = auto</span> (plywood {settings.bodyThk}mm / MDF {settings.mdfThk}mm)</li>
          <li>• New cabinets: <span className="text-sky-700 dark:text-sky-300">600 × 720 × 560</span>, toe kick OFF, MDF fronts OFF</li>
          <li>• Cut list: span panels + backs keep <span className="text-sky-700 dark:text-sky-300">grain along the length</span>, every other piece is <span className="text-sky-700 dark:text-sky-300">rotated once (L↔W)</span>, then grain lock applies</li>
        </ul>
        </div>
      </div>
      </div>}

      {activeSection === "accounts" && <div id="settings-panel-accounts" role="tabpanel" aria-labelledby="settings-tab-accounts" tabIndex={0} className="space-y-3 focus:outline-none">
      {users && activeUserId && onSwitchUser && onCreateUser && onRenameUser && onDeleteUser && (
        <div id="settings-users" className="scroll-mt-24">
          <UsersCard
            users={users}
            activeUserId={activeUserId}
            settings={settings}
            onSwitchUser={onSwitchUser}
            onCreateUser={onCreateUser}
            onRenameUser={onRenameUser}
            onDeleteUser={onDeleteUser}
          />
        </div>
      )}

      <div id="settings-storage" className="scroll-mt-24"><OfflineStoragePanel userId={activeUserId} onSaveCurrent={onSaveSettings} /></div>
      </div>}
    </div>
  );
}

/** user management card — per-user settings/projects + raw storage export & import */
function UsersCard({
  users,
  activeUserId,
  settings,
  onSwitchUser,
  onCreateUser,
  onRenameUser,
  onDeleteUser,
}: {
  users: User[];
  activeUserId: string;
  settings: Settings;
  onSwitchUser: (id: string) => boolean | void;
  onCreateUser: (name: string) => boolean | void;
  onRenameUser: (id: string, name: string) => void;
  onDeleteUser: (id: string) => void;
}) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState("");
  const [renameError, setRenameError] = useState("");
  const [deleteCandidate, setDeleteCandidate] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingImport, setPendingImport] = useState<{ json: string; fileName: string } | null>(null);
  const active = users.find((u) => u.id === activeUserId);

  const saveRename = (event: FormEvent) => {
    event.preventDefault();
    const name = renameName.trim();
    if (!name) { setRenameError("Enter a user name."); return; }
    if (users.some((user) => user.id !== renameId && user.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setRenameError("A user with this name already exists.");
      return;
    }
    if (renameId) onRenameUser(renameId, name);
    setRenameId(null);
    setRenameError("");
  };

  const handleImportFile = (f: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result ?? ""));
        if (!data || typeof data !== "object" || (!data.settings && !data.cabinets && !data.project)) {
          setStorageNotice({ ok: false, text: "This file doesn't look like a CNC-PRO storage backup (expected settings / cabinets / project)." });
          return;
        }
        setPendingImport({ json: JSON.stringify(data), fileName: f.name });
        setStorageNotice(null);
      } catch (err) {
        setStorageNotice({ ok: false, text: "Could not read the backup file: " + (err as Error).message });
      }
    };
    reader.readAsText(f);
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    const res = saveRaw(userStorageKey(activeUserId, SETTINGS_VERSION), pendingImport.json);
    if (!res.ok) {
      setStorageNotice({ ok: false, text: `Import failed: ${res.error}` });
      setPendingImport(null);
      return;
    }
    setStorageNotice({ ok: true, text: `Imported into "${active?.name ?? "user"}". Reloading…` });
    setPendingImport(null);
    window.location.reload();
  };

  return (
    <div className="cad-pane rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
      <div className="cad-pane-header">
        <span className="flex items-center gap-1.5 font-display text-[12.5px] font-semibold text-ink-100">
          <UsersIcon size={15} className="text-sky-600 dark:text-sky-400" /> Users
        </span>
        <Btn size="sm" onClick={() => setSwitcherOpen(true)}><UserRound size={12} /> Switch user</Btn>
      </div>
      <div className="p-4">
      <p className="hint">
        Every user keeps their <b>own settings, cabinets, projects, customers and library</b> on this device. Switching users loads that user's
        saved data — changing a setting saves it to the <b>active user</b>.
      </p>
      <div className="mt-3 space-y-1.5">
        {users.map((u) => {
          const isActive = u.id === activeUserId;
          const savedSettings = isActive
            ? settings
            : safeParse<{ settings?: Partial<Settings> }>(loadRaw(userStorageKey(u.id, SETTINGS_VERSION)))?.settings;
          const profileCount = savedSettings?.drawerProfiles?.length ?? 0;
          const lengthCount = savedSettings?.drawerProfiles?.reduce((count, profile) => count + (profile.lengthsCm?.length ?? 0), 0) ?? 0;
          const ini =
            u.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => (w[0] ?? "").toUpperCase())
              .join("") || "?";
          return (
            <div key={u.id} className={`flex items-center gap-2.5 rounded-[4px] border px-3 py-2 ${isActive ? "border-sky-500/45 dark:border-sky-400/40 bg-sky-50/70 dark:bg-sky-400/10" : "border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#09101a]"}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] font-display text-[12px] font-bold ${isActive ? "bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950" : "bg-slate-200 dark:bg-[#142033] text-ink-200"}`}>{ini}</span>
              <div className="min-w-0 flex-1">
                {renameId === u.id ? (
                  <form onSubmit={saveRename} className="flex min-w-0 items-center gap-1.5">
                    <input
                      autoFocus
                      className="inp !py-1 !px-2 text-[12px]"
                      aria-label={`Rename ${u.name}`}
                      value={renameName}
                      maxLength={48}
                      onChange={(e) => { setRenameName(e.target.value); setRenameError(""); }}
                    />
                    <button type="submit" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950" aria-label="Save user name" title="Save"><Check size={14} /></button>
                    <button type="button" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] text-ink-400 hover:bg-slate-200 dark:hover:bg-white/[0.05]" aria-label="Cancel rename" title="Cancel" onClick={() => { setRenameId(null); setRenameError(""); }}><X size={14} /></button>
                    {renameError && <span className="text-[10px] text-red-700 dark:text-red-300" role="alert">{renameError}</span>}
                  </form>
                ) : (
                  <>
                    <div className={`truncate text-[13px] font-semibold ${isActive ? "text-sky-900 dark:text-sky-200" : "text-ink-100"}`}>{u.name}</div>
                    <div className="font-mono text-[10px] tabular-nums text-ink-400">
                      {savedSettings ? `${savedSettings.bodyThk ?? "?"}mm board · ${profileCount} slide profiles · ${lengthCount} lengths` : "No saved setup yet"}
                      {!isActive && ` · last used ${new Date(u.lastActive).toLocaleDateString()}`}
                    </div>
                  </>
                )}
              </div>
              {isActive ? (
                <Chip tone="cobalt">Active</Chip>
              ) : (
                <Btn size="sm" onClick={() => onSwitchUser(u.id)} title={`Open ${u.name}'s data`}>Open</Btn>
              )}
              <Btn
                size="sm"
                title={`Rename ${u.name}`}
                onClick={() => { setRenameId(u.id); setRenameName(u.name); setRenameError(""); setDeleteCandidate(null); }}
              >
                <Pencil size={12} /> Rename
              </Btn>
              {deleteCandidate === u.id && <span className="text-[10px] text-red-700 dark:text-red-200">Deletes this user’s saved data.</span>}
              <Btn
                size="sm"
                variant="danger"
                title={`Delete ${u.name} and its saved data`}
                onClick={() => {
                  if (deleteCandidate === u.id) { onDeleteUser(u.id); setDeleteCandidate(null); }
                  else { setDeleteCandidate(u.id); setRenameId(null); }
                }}
              >
                <Trash2 size={12} /> {deleteCandidate === u.id ? "Confirm" : "Delete"}
              </Btn>
              {deleteCandidate === u.id && <Btn size="sm" variant="ghost" onClick={() => setDeleteCandidate(null)}>Cancel</Btn>}
            </div>
          );
        })}
      </div>
      <Btn size="sm" className="mt-3" onClick={() => setSwitcherOpen(true)}>
        <Plus size={13} /> New user
      </Btn>
      <UserSelectModal
        open={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
        users={users}
        activeUserId={activeUserId}
        onSelect={(id) => onSwitchUser(id)}
        onCreate={(name) => onCreateUser(name)}
      />
      <div className="mt-4 flex gap-2 flex-wrap">
        <Btn size="sm" title="Download this user's raw saved data as .json" onClick={() => {
          const ok = exportRawStorage(active?.name ?? "user", activeUserId);
          if (!ok) setStorageNotice({ ok: false, text: "No saved data found for this user yet." });
          else setStorageNotice(null);
        }}>
          <Download size={12} /> Export this user's storage
        </Btn>
        <Btn size="sm" title="Import a previously exported user-storage .json — replaces the active user's saved data" onClick={() => importRef.current?.click()}>
          <Upload size={12} /> Import storage backup
        </Btn>
        <input
          ref={importRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImportFile(f);
            e.target.value = "";
          }}
        />
      </div>
      {pendingImport && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-amber-400/50 bg-amber-50 dark:bg-amber-400/10 px-3 py-2 text-[11.5px] text-amber-900 dark:text-amber-200">
          <span>Replace “{active?.name ?? "user"}”'s saved data with <b>{pendingImport.fileName}</b>?</span>
          <div className="flex items-center gap-1.5">
            <Btn size="sm" variant="ghost" onClick={() => setPendingImport(null)}>Cancel</Btn>
            <Btn size="sm" variant="warn" onClick={confirmImport}>Confirm import</Btn>
          </div>
        </div>
      )}
      {storageNotice && (
        <div className={`mt-2.5 flex items-center justify-between gap-2 rounded-[4px] border px-3 py-2 text-[11.5px] ${storageNotice.ok ? "border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-200" : "border-red-300 bg-red-50 text-red-800 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-200"}`} role="status">
          <span>{storageNotice.text}</span>
          <button type="button" className="text-[11px] font-semibold underline" onClick={() => setStorageNotice(null)}>Dismiss</button>
        </div>
      )}
      </div>
    </div>
  );
}

/** export only the ACTIVE user's raw storage blob */
function exportRawStorage(userName: string, activeUserId: string): boolean {
  try {
    const data = loadRaw(userStorageKey(activeUserId, SETTINGS_VERSION));
    if (!data) return false;
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cnc-user-${userName.replace(/[^\w\- ]+/g, "")}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return true;
  } catch {
    return false;
  }
}

function OfflineStoragePanel({ userId, onSaveCurrent }: { userId?: string; onSaveCurrent?: () => { ok: boolean; error?: string } }) {
  const [info, setInfo] = useState(() => storageInfo());
  const [backs, setBacks] = useState(() => listBackups(SETTINGS_VERSION, userId));
  const [restoreCandidate, setRestoreCandidate] = useState<string | null>(null);
  const [restoreMessage, setRestoreMessage] = useState("");
  const [clearBackupsArmed, setClearBackupsArmed] = useState(false);
  const [diagNotice, setDiagNotice] = useState<string | null>(null);
  const [log, setLog] = useState(() => {
    try {
      return localStorage.getItem("cnc-error-log") || "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    const id = setInterval(() => {
      setInfo(storageInfo());
      setBacks(listBackups(SETTINGS_VERSION, userId));
      try {
        setLog(localStorage.getItem("cnc-error-log") || "");
      } catch {}
    }, 3000);
    return () => clearInterval(id);
  }, [userId]);
  const userBackupPrefix = userId ? `cnc-backup-v${SETTINGS_VERSION}-u-${userId}-` : "";
  const restorableBackups = userId ? backs.filter((backup) => backup.key.startsWith(userBackupPrefix)) : backs;
  const clearableBackups = userId ? restorableBackups : backs;
  const restoreBackup = (backupKey: string) => {
    const raw = loadRaw(backupKey);
    const data = safeParse<Record<string, unknown>>(raw);
    if (!raw || !data || !(data.settings || data.cabinets || data.project)) {
      setRestoreMessage("This backup cannot be read as a CNC-PRO project.");
      return;
    }
    const saved = onSaveCurrent?.();
    if (saved && !saved.ok) {
      setRestoreMessage(`Restore stopped because the current state could not be saved: ${saved.error || "storage unavailable"}`);
      return;
    }
    const currentKey = userId ? userStorageKey(userId, SETTINGS_VERSION) : `cnc-cabinet-designer-pro-v${SETTINGS_VERSION}`;
    const current = loadRaw(currentKey);
    if (current && userId) rotateBackups(SETTINGS_VERSION, current, userId);
    const result = saveRaw(currentKey, raw);
    if (!result.ok) {
      setRestoreMessage(`Restore failed: ${result.error || "browser storage rejected the backup"}`);
      return;
    }
    window.location.reload();
  };
  return (
    <div className="cad-pane rounded-[5px] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
      <div className="cad-pane-header">
        <span className="flex items-center gap-1.5 font-display text-[12.5px] font-semibold text-ink-100">
          <HardDrive size={15} className="text-sky-600 dark:text-sky-400" /> Offline &amp; Plane Mode — Storage Diagnostics
        </span>
      </div>
      <div className="p-4">
      <p className="hint">100% offline — no CDN, no fonts, no cloud. Works file://, PWA, plane mode. Auto-migration, quota handling, IndexedDB fallback, backup rotation.</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-[#09101a] p-3">
          <div className="text-[10.5px] uppercase tracking-wide font-semibold text-ink-400">LocalStorage used</div>
          <div className="mt-1 font-mono text-[18px] font-bold tabular-nums text-sky-700 dark:text-sky-300">{Math.round(info.used / 1024)} KB</div>
          <div className="text-[11px] font-mono tabular-nums text-ink-400">{info.percent}% of ~5MB • {info.count} keys</div>
          <div className="mt-2 h-1.5 rounded-[3px] bg-slate-200 dark:bg-ink-700 overflow-hidden"><div className={`h-full ${info.percent > 85 ? "bg-red-500 dark:bg-red-400" : info.percent > 70 ? "bg-amber-500 dark:bg-amber-400" : "bg-emerald-500 dark:bg-emerald-400"}`} style={{ width: `${Math.min(100, info.percent)}%` }} /></div>
        </div>
        <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-[#09101a] p-3">
          <div className="text-[10.5px] uppercase tracking-wide font-semibold text-ink-400">Offline mode</div>
          <div className="mt-1 flex items-center gap-2">
            {typeof navigator !== "undefined" && !navigator.onLine ? <WifiOff size={15} className="text-amber-600 dark:text-amber-300" /> : <ShieldCheck size={15} className="text-emerald-600 dark:text-emerald-400" />}
            <span className="font-mono text-[12.5px] text-ink-100">{location.protocol === "file:" ? "FILE:// SINGLE-FILE" : typeof navigator !== "undefined" && navigator.onLine ? "ONLINE (offline-ready)" : "OFFLINE / PLANE MODE"}</span>
          </div>
          <div className="text-[11px] text-ink-400 mt-1">SW: {"serviceWorker" in navigator ? (location.protocol === "file:" ? "N/A file:// (single-file works)" : "supported — v18 offline cache") : "not supported"}</div>
        </div>
        <div className="rounded-[4px] border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-[#09101a] p-3">
          <div className="text-[10.5px] uppercase tracking-wide font-semibold text-ink-400">Backups (last 5 kept)</div>
          <div className="mt-1 font-mono text-[13px] tabular-nums text-ink-100">{userId ? restorableBackups.length : backs.length} backups</div>
          <div className="text-[11px] text-ink-400">Auto every 60s • rotation • IndexedDB fallback</div>
          <div className="mt-2 flex gap-1.5 flex-wrap">
            {(userId ? restorableBackups : backs).slice(0, 3).map((b) => (
              <span key={b.key} className="rounded-[3px] bg-slate-200/80 dark:bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-mono tabular-nums text-ink-400">{b.date.slice(0, 19)} {Math.round(b.size / 1024)}KB</span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-[4px] border border-slate-200 dark:border-white/[0.07] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[12px] font-semibold text-ink-200">Restore this user’s backup</div>
            <div className="text-[10.5px] text-ink-500">Restoring saves the current state as a recovery point first.</div>
          </div>
          {restoreMessage && <span className="text-[10.5px] text-red-700 dark:text-red-300" role="alert">{restoreMessage}</span>}
        </div>
        {restorableBackups.length ? (
          <div className="mt-2 space-y-1">
            {restorableBackups.map((backup) => (
              <div key={backup.key} className="flex items-center justify-between gap-2 rounded-[4px] bg-slate-50 dark:bg-[#09101a] border border-slate-200/70 dark:border-white/[0.05] px-2.5 py-1.5">
                <span className="min-w-0 truncate font-mono text-[10.5px] tabular-nums text-ink-300">{backup.date} · {Math.max(1, Math.round(backup.size / 1024))} KB</span>
                <div className="flex shrink-0 items-center gap-1">
                  {restoreCandidate === backup.key && <Btn size="sm" variant="ghost" onClick={() => setRestoreCandidate(null)}>Cancel</Btn>}
                  <Btn
                    size="sm"
                    variant={restoreCandidate === backup.key ? "warn" : "default"}
                    onClick={() => {
                      if (restoreCandidate === backup.key) restoreBackup(backup.key);
                      else { setRestoreMessage(""); setRestoreCandidate(backup.key); }
                    }}
                  >
                    {restoreCandidate === backup.key ? "Confirm restore" : "Restore"}
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-[11px] text-ink-500">No backups exist for this user yet.</p>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2 flex-wrap">
        <Btn size="sm" onClick={() => { setInfo(storageInfo()); setBacks(listBackups(SETTINGS_VERSION, userId)); setDiagNotice(null); }}><HardDrive size={12} /> Refresh</Btn>
        {clearBackupsArmed && <Btn size="sm" variant="ghost" onClick={() => setClearBackupsArmed(false)}>Cancel</Btn>}
        <Btn size="sm" variant="danger" disabled={!clearableBackups.length} onClick={() => {
          if (!clearBackupsArmed) { setClearBackupsArmed(true); return; }
          clearableBackups.forEach((b) => { try { localStorage.removeItem(b.key); } catch {} });
          setBacks(listBackups(SETTINGS_VERSION, userId));
          setClearBackupsArmed(false);
          setDiagNotice(`Cleared ${clearableBackups.length} backup${clearableBackups.length === 1 ? "" : "s"} for this user.`);
        }}><Trash size={12} /> {clearBackupsArmed ? `Confirm clear (${clearableBackups.length})` : "Clear backups"}</Btn>
        <Btn size="sm" onClick={() => {
          try {
            const data = loadRaw(userId ? userStorageKey(userId, SETTINGS_VERSION) : `cnc-cabinet-designer-pro-v${SETTINGS_VERSION}`);
            if (!data) { setDiagNotice("No saved project found in storage."); return; }
            const blob = new Blob([data], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `cnc-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            setDiagNotice(null);
          } catch {}
        }}><Download size={12} /> Export raw storage</Btn>
        <Btn size="sm" onClick={() => {
          try {
            localStorage.removeItem("cnc-error-log");
            setLog("");
          } catch {}
        }}>Clear error log</Btn>
      </div>
      {diagNotice && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-[4px] border border-sky-300 bg-sky-50 px-3 py-1.5 text-[11px] text-sky-900 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-200">
          <span>{diagNotice}</span>
          <button type="button" className="font-semibold underline" onClick={() => setDiagNotice(null)}>Dismiss</button>
        </div>
      )}

      {log && (
        <div className="mt-4 rounded-[4px] border border-red-500/30 dark:border-red-400/20 bg-red-50 dark:bg-red-400/[0.04] p-3">
          <div className="text-[11px] uppercase tracking-wide text-red-700 dark:text-red-300 mb-1">Error log (last 20KB, plane-mode debug)</div>
          <pre className="max-h-[120px] overflow-auto text-[10px] font-mono text-red-800 dark:text-red-200/80 whitespace-pre-wrap">{log.slice(-3000)}</pre>
        </div>
      )}

      <div className="mt-4 rounded-[4px] border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-white/[0.02] p-3 text-[11px] text-ink-400 leading-relaxed">
        <b className="text-ink-200">Plane mode checklist:</b> No external URLs in build (verified) • Worker inline blob works file:// • Textures procedural canvas • Downloads via Blob+fallback • Hash share links offline • 3D PNG screenshot in localStorage for BOM report • Drag-drop .json works offline • PWA manifest v2 with shortcuts • SW v2 cache-first + navigation fallback • Beforeunload dirty guard • Backup rotation + IndexedDB fallback when quota full.
      </div>
      </div>
    </div>
  );
}
