import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Crosshair,
  FilePlus2,
  FolderDown,
  FolderKanban,
  FolderOpen,
  HardDrive,
  Layers2,
  LayoutList,
  Link2,
  LogOut,
  Moon,
  Move3d,
  Package,
  PencilRuler,
  Plus,
  Save,
  Settings2,
  Sparkles,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import type { Cabinet, ColumnSpec, Customer, PanelItem, ProjectInfo, ProjectStatus, Settings, User } from "./types";
import { normalizeBomCurrency, sanitizeBomUnitCosts } from "./lib/bomCosting";
import {
  DEFAULT_SETTINGS,
  PROJECT_TYPES,
  SETTINGS_VERSION,
  builtinLibrary,
  duplicateCabinet,
  makeCabinet,
  migrateCabinet,
  migratePanel,
  migrateSettings,
  nextCopyName,
  type LibraryItem,
} from "./lib/defaults";
import {
  allParts,
  validateCabinet,
  type CutListOverrides,
  type GrainOverrides,
  type RotationOverrides,
  type SizeOverrides,
  type SkipNestOverrides,
} from "./lib/model";
import { download, readProjectFile } from "./lib/export";
import { buildShareUrl, clearShareParam, decodeProject, shareParamFromUrl } from "./lib/share";
import { findLatestPersistedKey, loadRaw, saveRaw, rotateBackups, idbSet, idbGet, storageInfo, safeParse, listBackups } from "./lib/storage";
import { createUser, deleteUser, ensureActiveUser, listUsers, renameUser, setActiveUserId, userStorageKey } from "./lib/users";
import { collectProductionIssues, summarizeProductionIssues, type ProductionIssue } from "./lib/preflight";
import { useDebounced } from "./lib/useDebounced";
import { toggleUiTheme, useUiTheme } from "./lib/theme";
import { Btn, Empty } from "./components/ui";
import { OfflineBadge } from "./components/OfflineBadge";
import { UserSelectModal, SKIP_USER_GATE_KEY } from "./components/UserSelectModal";
import { ProjectExplorer, type ZoneSelection } from "./components/ProjectExplorer";
import { QuickAddWizardModal } from "./components/QuickAddWizardModal";
import { buildFromCatalogPreset, CATALOG_DRAG_MIME, findCatalogPreset, type CatalogDragPayload } from "./lib/catalog";
import { layoutCabs } from "./lib/layout2d";
import { ProjectTab } from "./tabs/ProjectTab";
import { EditTab } from "./tabs/EditTab";
import { View3DTab } from "./tabs/View3DTab";
import { View2DTab } from "./tabs/View2DTab";
import { CutListTab } from "./tabs/CutListTab";
import { NestingTab } from "./tabs/NestingTab";
import { DrillTab } from "./tabs/DrillTab";
import { CncTab } from "./tabs/CncTab";
import { DxfTab } from "./tabs/DxfTab";
import { SettingsTab } from "./tabs/SettingsTab";
import { BomTab } from "./tabs/BomTab";
import { PlanTab } from "./tabs/PlanTab";

type LegacyTabId = "project" | "edit" | "view3d" | "view2d" | "plan" | "cut" | "nest" | "drill" | "cnc" | "dxf" | "bom" | "settings";
type StageId = "design" | "layout" | "nest" | "cam";
type DesignView = "studio" | "project" | "settings";
type LayoutView = "view3d" | "view2d" | "plan";
type NestView = "cut" | "nest" | "bom";
type CamView = "drill" | "cnc" | "dxf";

const EMPTY_PANELS: PanelItem[] = [];

type CachedCabMetrics = { partCount: number; holeCount: number; err: number; warn: number };
const CAB_METRICS_CACHE = new WeakMap<Settings, WeakMap<Cabinet, CachedCabMetrics>>();

function getCabinetMetrics(cab: Cabinet, S: Settings): CachedCabMetrics {
  let byCab = CAB_METRICS_CACHE.get(S);
  if (!byCab) {
    byCab = new WeakMap();
    CAB_METRICS_CACHE.set(S, byCab);
  }
  const hit = byCab.get(cab);
  if (hit) return hit;

  const cabParts = allParts([cab], S);
  let partCount = 0;
  let holeCount = 0;
  for (const p of cabParts) {
    partCount += p.qty;
    holeCount += p.qty * p.holes.length;
  }
  const issues = validateCabinet(cab, S);
  const metrics: CachedCabMetrics = {
    partCount,
    holeCount,
    err: issues.filter((i) => i.level === "err").length,
    warn: issues.filter((i) => i.level === "warn").length,
  };
  byCab.set(cab, metrics);
  return metrics;
}

const STAGES: { id: StageId; label: string; icon: React.ReactNode }[] = [
  { id: "design", label: "Design", icon: <PencilRuler size={14} /> },
  { id: "layout", label: "Layout", icon: <Move3d size={14} /> },
  { id: "nest", label: "Nest & Cut", icon: <Package size={14} /> },
  { id: "cam", label: "CAM & Output", icon: <Cpu size={14} /> },
];

const LS_KEY = `cnc-cabinet-designer-pro-v${SETTINGS_VERSION}`;

interface PersistState {
  settings: Settings;
  cabinets: Cabinet[];
  project: ProjectInfo;
  customers: Customer[];
  library: LibraryItem[];
  grain: GrainOverrides;
  rotation: RotationOverrides;
  skipNest: SkipNestOverrides;
  sizeOverride: SizeOverrides;
  cutListOverrides: CutListOverrides;
}

const defaultProject = (): ProjectInfo => ({
  name: "Untitled Project",
  type: PROJECT_TYPES[0],
  customerId: null,
  status: "draft",
  notes: "",
  bomCurrency: "USD",
  bomUnitCosts: {},
  panels: [],
});

const sanitizeProject = (p: ProjectInfo): ProjectInfo => ({
  ...p,
  bomCurrency: normalizeBomCurrency(p.bomCurrency),
  bomUnitCosts: sanitizeBomUnitCosts(p.bomUnitCosts),
  panels: (p.panels ?? []).map(migratePanel),
});

function demoCabinets(settings: Settings = DEFAULT_SETTINGS): Cabinet[] {
  return [
    makeCabinet("base", 600, 720, 560, "Base-01", settings),
    makeCabinet("wall", 800, 720, 350, "Wall-01", settings),
    makeCabinet("custom", 900, 720, 560, "Custom-01", settings),
  ];
}

function parsePersisted(raw: string | null): PersistState | null {
  if (!raw) return null;
  try {
    const data = safeParse<any>(raw);
    if (!data) return null;
    const saved: LibraryItem[] = Array.isArray(data.library) ? data.library.filter((l: LibraryItem) => !l.builtin) : [];
    return {
      settings: migrateSettings(data.settings),
      cabinets: (Array.isArray(data.cabinets) ? data.cabinets : []).map(migrateCabinet),
      project: sanitizeProject({ ...defaultProject(), ...(data.project ?? {}) }),
      customers: Array.isArray(data.customers) ? data.customers : [],
      library: [...builtinLibrary(migrateSettings(data.settings)), ...saved],
      grain: data.grain && typeof data.grain === "object" ? data.grain : {},
      rotation: data.rotation && typeof data.rotation === "object" ? data.rotation : {},
      skipNest: data.skipNest && typeof data.skipNest === "object" ? data.skipNest : {},
      sizeOverride: data.sizeOverride && typeof data.sizeOverride === "object" ? data.sizeOverride : {},
      cutListOverrides: data.cutListOverrides && typeof data.cutListOverrides === "object" ? data.cutListOverrides : {},
    };
  } catch {
    return null;
  }
}

const freshState = (): PersistState => ({
  settings: { ...DEFAULT_SETTINGS },
  cabinets: demoCabinets(),
  project: defaultProject(),
  customers: [],
  library: builtinLibrary(DEFAULT_SETTINGS),
  grain: {},
  rotation: {},
  skipNest: {},
  sizeOverride: {},
  cutListOverrides: {},
});

function loadPersistedForUser(userId: string): PersistState {
  const raw = loadRaw(userStorageKey(userId, SETTINGS_VERSION));
  if (raw) {
    const parsed = parsePersisted(raw);
    if (parsed) return parsed;
    try {
      rotateBackups(SETTINGS_VERSION, raw, `corrupt-${userId}`);
    } catch {}
  }
  return freshState();
}

export default function App() {
  const [boot] = useState(() => {
    const legacyRaw = loadRaw(findLatestPersistedKey(SETTINGS_VERSION) || LS_KEY) || loadRaw(LS_KEY);
    const res = ensureActiveUser(SETTINGS_VERSION, !!legacyRaw);
    if (res.migratedFromLegacy && legacyRaw && !loadRaw(userStorageKey(res.user.id, SETTINGS_VERSION))) {
      saveRaw(userStorageKey(res.user.id, SETTINGS_VERSION), legacyRaw);
    }
    return { user: res.user, users: res.users, state: loadPersistedForUser(res.user.id) };
  });

  const [activeUserId, setActiveUserIdState] = useState<string>(boot.user.id);
  const [users, setUsers] = useState<User[]>(boot.users);
  const [settings, setSettingsState] = useState<Settings>(boot.state.settings);
  const [cabinets, setCabinetsState] = useState<Cabinet[]>(boot.state.cabinets);
  const [project, setProjectState] = useState<ProjectInfo>(boot.state.project);
  const [customers, setCustomersState] = useState<Customer[]>(boot.state.customers);
  const [library, setLibraryState] = useState<LibraryItem[]>(boot.state.library);
  const [grain, setGrainState] = useState<GrainOverrides>(boot.state.grain);
  const [rotation, setRotationState] = useState<RotationOverrides>(boot.state.rotation);
  const [skipNest, setSkipNestState] = useState<SkipNestOverrides>(boot.state.skipNest);
  const [sizeOverride, setSizeOverrideState] = useState<SizeOverrides>(boot.state.sizeOverride);
  const [cutListOverrides, setCutListOverridesState] = useState<CutListOverrides>(boot.state.cutListOverrides);

  const panels = project.panels ?? EMPTY_PANELS;
  const setPanels = useCallback((fn: (p: PanelItem[]) => PanelItem[]) => {
    setProjectState((p) => ({ ...p, panels: fn(p.panels ?? []) }));
  }, []);

  const [stage, setStage] = useState<StageId>("design");
  const [designView, setDesignView] = useState<DesignView>(boot.state.cabinets.length > 0 ? "studio" : "project");
  const [layoutView, setLayoutView] = useState<LayoutView>("view3d");
  const [nestView, setNestView] = useState<NestView>("cut");
  const [camView, setCamView] = useState<CamView>("drill");

  const [selectedId, setSelectedId] = useState<string | null>(boot.state.cabinets[0]?.id ?? null);
  const [selectedZone, setSelectedZone] = useState<ZoneSelection | null>(null);
  const [explorerCollapsed, setExplorerCollapsed] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const [saveFlash, setSaveFlash] = useState(false);
  const [shareFlash, setShareFlash] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(new Date());
  const [quotaWarn, setQuotaWarn] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [nestSummary, setNestSummary] = useState<{ sheets: number; avgUtil: number } | null>(null);
  const uiTheme = useUiTheme();

  const showToast = useCallback((text: string, tone: "ok" | "warn" | "err" = "ok") => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const [gateOpen, setGateOpen] = useState(() => {
    try {
      return localStorage.getItem(SKIP_USER_GATE_KEY) !== "1";
    } catch {
      return true;
    }
  });
  const [gateClosable, setGateClosable] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastFileRef = useRef<string | null>(null);
  const [clipboard, setClipboard] = useState<{ kind: "column"; col: ColumnSpec } | null>(null);
  const dirtyRef = useRef(false);

  const handleStageKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentStage: StageId) => {
    const currentIndex = STAGES.findIndex((item) => item.id === currentStage);
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % STAGES.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + STAGES.length) % STAGES.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = STAGES.length - 1;
    else return;
    event.preventDefault();
    const nextStage = STAGES[nextIndex].id;
    setStage(nextStage);
    document.getElementById(`app-stage-${nextStage}`)?.focus();
  };

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    const p = shareParamFromUrl();
    if (!p) return;
    void decodeProject(p).then((data) => {
      if (!data) return;
      if (data.settings) setSettingsState(migrateSettings(data.settings as Partial<Settings>));
      if (Array.isArray(data.cabinets)) setCabinetsState((data.cabinets as Cabinet[]).map(migrateCabinet));
      if (data.project) setProjectState(sanitizeProject({ ...defaultProject(), ...(data.project as object) }));
      if (Array.isArray(data.customers)) setCustomersState(data.customers as Customer[]);
      if (Array.isArray(data.library))
        setLibraryState([...builtinLibrary(settings), ...(data.library as LibraryItem[]).filter((l) => !l.builtin)]);
      if (data.grain && typeof data.grain === "object") setGrainState(data.grain as GrainOverrides);
      if (data.rotation && typeof data.rotation === "object") setRotationState(data.rotation as RotationOverrides);
      if (data.skipNest && typeof data.skipNest === "object") setSkipNestState(data.skipNest as SkipNestOverrides);
      if (data.sizeOverride && typeof data.sizeOverride === "object") setSizeOverrideState(data.sizeOverride as SizeOverrides);
      setCutListOverridesState(data.cutListOverrides && typeof data.cutListOverrides === "object" ? (data.cutListOverrides as CutListOverrides) : {});
      clearShareParam();
      showToast("Shared project loaded from link.", "ok");
    });
  }, [settings, showToast]);

  const userLsKey = userStorageKey(activeUserId, SETTINGS_VERSION);

  useEffect(() => {
    dirtyRef.current = true;
    setIsDirty(true);
    const t = setTimeout(() => {
      try {
        const payload = JSON.stringify({
          settings,
          cabinets,
          project,
          customers,
          library: library.filter((l) => !l.builtin),
          grain,
          rotation,
          skipNest,
          sizeOverride,
          cutListOverrides,
        });
        const res = saveRaw(userLsKey, payload);
        if (!res.ok) {
          if (res.quota) {
            setQuotaWarn(`Storage full (${storageInfo().percent}%). Export your project as .json to free space.`);
            const backs = listBackups(SETTINGS_VERSION, activeUserId);
            if (backs.length > 2) {
              try {
                const oldest = backs[backs.length - 1];
                localStorage.removeItem(oldest.key);
                const retry = saveRaw(userLsKey, payload);
                if (retry.ok) setQuotaWarn(null);
              } catch {}
            }
            void idbSet(userLsKey, payload);
          } else {
            setQuotaWarn(`Save failed: ${res.error}`);
            void idbSet(userLsKey, payload).then((ok) => {
              if (ok) setQuotaWarn("Save failed — a copy was kept in offline fallback storage (IndexedDB).");
            });
          }
        } else {
          setQuotaWarn(null);
          try {
            const last = localStorage.getItem("cnc-last-backup-ts");
            const now = Date.now();
            if (!last || now - parseInt(last, 10) > 60000) {
              rotateBackups(SETTINGS_VERSION, payload, activeUserId);
              localStorage.setItem("cnc-last-backup-ts", String(now));
            }
          } catch {}
          dirtyRef.current = false;
          setIsDirty(false);
          setLastSavedAt(new Date());
        }
      } catch (e: any) {
        setQuotaWarn(`Autosave error: ${String(e?.message || e).slice(0, 200)}`);
        try {
          void idbSet(
            userLsKey,
            JSON.stringify({
              settings,
              cabinets,
              project,
              customers,
              library: library.filter((l) => !l.builtin),
              grain,
              rotation,
              skipNest,
              sizeOverride,
              cutListOverrides,
            }),
          );
        } catch {}
      }
    }, 400);
    return () => clearTimeout(t);
  }, [settings, cabinets, project, customers, library, grain, rotation, skipNest, sizeOverride, cutListOverrides, userLsKey, activeUserId]);

  const idbRecoveredRef = useRef<string | null>(null);
  useEffect(() => {
    if (idbRecoveredRef.current === userLsKey) return;
    idbRecoveredRef.current = userLsKey;
    void (async () => {
      try {
        if (loadRaw(userLsKey)) return;
        const fb = await idbGet(userLsKey);
        if (!fb) return;
        const parsed = parsePersisted(fb);
        if (!parsed || parsed.cabinets.length === 0) return;
        if (saveRaw(userLsKey, fb).ok) {
          setSettingsState(parsed.settings);
          setCabinetsState(parsed.cabinets);
          setProjectState(parsed.project);
          setCustomersState(parsed.customers);
          setLibraryState(parsed.library);
          setGrainState(parsed.grain);
          setRotationState(parsed.rotation);
          setSkipNestState(parsed.skipNest);
          setSizeOverrideState(parsed.sizeOverride);
          setCutListOverridesState(parsed.cutListOverrides);
          setSelectedId(parsed.cabinets[0]?.id ?? null);
          setQuotaWarn("Recovered your project from offline fallback storage.");
        }
      } catch {}
    })();
  }, [userLsKey]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  const setCabinets = useCallback((fn: (c: Cabinet[]) => Cabinet[]) => setCabinetsState(fn), []);
  const updateCabinet = useCallback(
    (id: string, fn: (c: Cabinet) => Cabinet) => setCabinetsState((prev) => prev.map((c) => (c.id === id ? fn(c) : c))),
    [],
  );
  const setCustomers = useCallback((fn: (c: Customer[]) => Customer[]) => setCustomersState(fn), []);

  const stateRef = useRef({
    settings,
    cabinets,
    project,
    customers,
    library,
    grain,
    rotation,
    skipNest,
    sizeOverride,
    cutListOverrides,
  });
  stateRef.current = { settings, cabinets, project, customers, library, grain, rotation, skipNest, sizeOverride, cutListOverrides };

  const deletedUserIdsRef = useRef<Set<string>>(new Set());

  const saveActiveUserNow = useCallback(() => {
    if (deletedUserIdsRef.current.has(activeUserId)) return { ok: false, quota: false, error: "This user was deleted." };
    try {
      const s = stateRef.current;
      const result = saveRaw(
        userStorageKey(activeUserId, SETTINGS_VERSION),
        JSON.stringify({ ...s, library: s.library.filter((l) => !l.builtin) }),
      );
      if (result.ok) dirtyRef.current = false;
      return result;
    } catch (error) {
      return { ok: false, quota: false, error: String((error as Error)?.message || error) };
    }
  }, [activeUserId]);

  const switchToUser = useCallback(
    (id: string) => {
      if (id === activeUserId) return true;
      const saveResult = saveActiveUserNow();
      if (!saveResult.ok && !deletedUserIdsRef.current.has(activeUserId)) {
        setActiveUserId(activeUserId, SETTINGS_VERSION);
        setUsers(listUsers(SETTINGS_VERSION));
        setQuotaWarn(`Cannot switch users because the current user's data could not be saved: ${saveResult.error || "browser storage is unavailable"}`);
        return false;
      }
      setActiveUserId(id, SETTINGS_VERSION);
      const st = loadPersistedForUser(id);
      setActiveUserIdState(id);
      setUsers(listUsers(SETTINGS_VERSION));
      setSettingsState(st.settings);
      setCabinetsState(st.cabinets);
      setProjectState(st.project);
      setCustomersState(st.customers);
      setLibraryState(st.library);
      setGrainState(st.grain);
      setRotationState(st.rotation);
      setSkipNestState(st.skipNest);
      setSizeOverrideState(st.sizeOverride);
      setCutListOverridesState(st.cutListOverrides);
      setSelectedId(st.cabinets[0]?.id ?? null);
      setSelectedZone(null);
      setStage("design");
      setDesignView(st.cabinets.length > 0 ? "studio" : "project");
      lastFileRef.current = null;
      dirtyRef.current = false;
      setQuotaWarn(null);
      return true;
    },
    [activeUserId, saveActiveUserNow],
  );

  const handleCreateUser = useCallback(
    (name: string) => {
      const u = createUser(name, SETTINGS_VERSION);
      setUsers(listUsers(SETTINGS_VERSION));
      return switchToUser(u.id);
    },
    [switchToUser],
  );

  const handleRenameUser = useCallback((id: string, name: string) => {
    renameUser(id, name, SETTINGS_VERSION);
    setUsers(listUsers(SETTINGS_VERSION));
  }, []);

  const handleDeleteUser = useCallback(
    (id: string) => {
      deletedUserIdsRef.current.add(id);
      deleteUser(id, SETTINGS_VERSION);
      const rest = listUsers(SETTINGS_VERSION);
      if (rest.length === 0) {
        const u = createUser("Default", SETTINGS_VERSION);
        setUsers(listUsers(SETTINGS_VERSION));
        switchToUser(u.id);
        return;
      }
      setUsers(rest);
      if (id === activeUserId) switchToUser(rest[0].id);
    },
    [activeUserId, switchToUser],
  );

  const logout = useCallback(() => {
    const saveResult = saveActiveUserNow();
    if (!saveResult.ok) {
      setQuotaWarn(`Cannot switch users because the current user's data could not be saved: ${saveResult.error || "browser storage is unavailable"}`);
      return;
    }
    dirtyRef.current = false;
    setGateClosable(true);
    setGateOpen(true);
  }, [saveActiveUserNow]);

  const settledCabinets = useDebounced(cabinets, 240);
  const settledSettings = useDebounced(settings, 240);
  const settledPanels = useDebounced(panels, 240);
  const settledSizeOverride = useDebounced(sizeOverride, 240);
  const checksPending =
    settledCabinets !== cabinets ||
    settledSettings !== settings ||
    settledPanels !== panels ||
    settledSizeOverride !== sizeOverride;

  const projectPreflight = useMemo(
    () => summarizeProductionIssues(collectProductionIssues(settledCabinets, settledSettings, settledPanels, settledSizeOverride, grain, rotation, skipNest, cutListOverrides)),
    [settledCabinets, settledSettings, settledPanels, settledSizeOverride, grain, rotation, skipNest, cutListOverrides],
  );

  const confirmProjectAction = useCallback(
    (label: string) => {
      const currentPreflight = checksPending
        ? summarizeProductionIssues(collectProductionIssues(cabinets, settings, panels, sizeOverride, grain, rotation, skipNest, cutListOverrides))
        : projectPreflight;
      if (currentPreflight.blocking === 0) return true;
      return window.confirm(`${label} is blocked by ${currentPreflight.blocking} preflight error${currentPreflight.blocking === 1 ? "" : "s"}. Review the issues and continue anyway?`);
    },
    [cabinets, checksPending, cutListOverrides, grain, panels, projectPreflight, rotation, settings, sizeOverride, skipNest],
  );

  const navigateToLegacyTab = useCallback((target: LegacyTabId) => {
    if (target === "project") {
      setStage("design");
      setDesignView("project");
    } else if (target === "edit") {
      setStage("design");
      setDesignView("studio");
    } else if (target === "settings") {
      setStage("design");
      setDesignView("settings");
    } else if (target === "view3d" || target === "view2d" || target === "plan") {
      setStage("layout");
      setLayoutView(target);
    } else if (target === "cut" || target === "nest" || target === "bom") {
      setStage("nest");
      setNestView(target);
    } else {
      setStage("cam");
      setCamView(target);
    }
  }, []);

  const navigateToProductionIssue = useCallback(
    (issue: ProductionIssue) => {
      if (issue.cabinetId && cabinets.some((cabinet) => cabinet.id === issue.cabinetId)) {
        setSelectedId(issue.cabinetId);
      }
      if (issue.targetTab) navigateToLegacyTab(issue.targetTab);
    },
    [cabinets, navigateToLegacyTab],
  );

  const { stats, healthByCab } = useMemo(() => {
    const health = new Map<string, { err: number; warn: number }>();
    let parts = 0;
    let holes = 0;
    let units = 0;
    for (const c of settledCabinets) {
      const m = getCabinetMetrics(c, settledSettings);
      parts += m.partCount;
      holes += m.holeCount;
      units += Math.max(1, c.qty);
      health.set(c.id, { err: m.err, warn: m.warn });
    }
    return {
      stats: { cabs: settledCabinets.length, parts, holes, units },
      healthByCab: health,
    };
  }, [settledCabinets, settledSettings]);

  useEffect(() => {
    if (cabinets.length === 0 && panels.length === 0) setNestSummary(null);
  }, [cabinets.length, panels.length]);

  const handleDuplicateCabinet = useCallback(
    (id: string) => {
      const src = cabinets.find((c) => c.id === id);
      if (!src) return;
      const dup = duplicateCabinet(src, nextCopyName(src.name, cabinets.map((c) => c.name)));
      setCabinetsState((cs) => [...cs, dup]);
      setSelectedId(dup.id);
      setSelectedZone(null);
    },
    [cabinets],
  );

  const handleDeleteCabinet = useCallback(
    (id: string) => {
      const target = cabinets.find((c) => c.id === id);
      if (!target) return;
      if (!window.confirm(`Delete cabinet "${target.name}"?`)) return;
      const next = cabinets.filter((c) => c.id !== id);
      setCabinetsState(next);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
        setSelectedZone(null);
      }
    },
    [cabinets, selectedId],
  );

  const addCabinetFromCatalog = useCallback(
    (payload: CatalogDragPayload, opts?: { openStudio?: boolean; placeInLayout?: boolean }) => {
      const cab = buildFromCatalogPreset(payload.presetId, payload, cabinets, settings);
      if (!cab) return;
      if (opts?.placeInLayout) {
        const anyLayout = cabinets.some((c) => c.layout);
        const anyPlan = cabinets.some((c) => c.plan);
        if (anyLayout) {
          const pos = layoutCabs(cabinets);
          const rightX = pos.length ? Math.max(...pos.map((p) => p.x + p.cab.width)) + 4 : 0;
          const isWallType = cab.type === "wall" || cab.type === "openWall" || cab.type === "cornerWall";
          cab.layout = { x: Math.round(rightX), y: isWallType ? 1400 : 0 };
        }
        if (anyPlan) {
          const maxPlanX = cabinets.reduce((mx, c) => {
            const px = c.plan ? c.plan.x : c.layout ? c.layout.x : 0;
            return Math.max(mx, px + c.width);
          }, 0);
          cab.plan = { x: Math.round(maxPlanX + (cabinets.length > 0 ? 40 : 0)), z: 0 };
        }
      }
      setCabinetsState((cs) => [...cs, cab]);
      setSelectedId(cab.id);
      setSelectedZone(null);
      if (opts?.openStudio) {
        setStage("design");
        setDesignView("studio");
      }
      showToast(`Added ${cab.name} (${cab.width}×${cab.height}×${cab.depth} mm)`, "ok");
    },
    [cabinets, settings, showToast],
  );

  const handleWizardCreate = useCallback(
    (cab: Cabinet) => {
      setCabinetsState((cs) => [...cs, cab]);
      setSelectedId(cab.id);
      setSelectedZone(null);
      setStage("design");
      setDesignView("studio");
      showToast(`Created ${cab.name} (${cab.width}×${cab.height}×${cab.depth} mm)`, "ok");
    },
    [showToast],
  );

  const newProject = () => {
    const hasWork = cabinets.length > 0 || (project.name && project.name !== "Untitled Project") || panels.length > 0;
    if (hasWork && !window.confirm("Start a new project? Unsaved editor changes will be cleared. The current project will be kept in browser backup history.")) return;
    if (hasWork) {
      try {
        rotateBackups(
          SETTINGS_VERSION,
          JSON.stringify({
            version: SETTINGS_VERSION,
            settings,
            cabinets,
            project,
            customers,
            library: library.filter((l) => !l.builtin),
            grain,
            rotation,
            skipNest,
            sizeOverride,
            cutListOverrides,
          }),
          activeUserId,
        );
      } catch {}
    }
    setCabinetsState([]);
    setProjectState(defaultProject());
    setGrainState({});
    setRotationState({});
    setSkipNestState({});
    setSizeOverrideState({});
    setCutListOverridesState({});
    setSelectedId(null);
    setSelectedZone(null);
    setStage("design");
    setDesignView("project");
    lastFileRef.current = null;
    dirtyRef.current = false;
    setIsDirty(false);
    setLastSavedAt(new Date());
    setMenuOpen(false);
  };

  const saveProject = (asNew = false) => {
    if (!confirmProjectAction("Saving this project")) return;
    let name = ((lastFileRef.current ?? "").replace(/\.json$/i, "") || project.name || "cabinet-project").replace(/[^\w\- ]+/g, "").trim() || "cabinet-project";
    const untitled = !project.name || project.name.trim() === "Untitled Project";
    if (asNew || (untitled && !lastFileRef.current)) {
      const input = window.prompt(asNew ? "Save project as…" : "Name this project…", project.name && !untitled ? project.name : "cabinet-project");
      if (input === null) return;
      const trimmed = input.trim();
      if (trimmed) {
        name = trimmed.replace(/[^\w\- ]+/g, "").trim() || name;
        setProjectState((p) => ({ ...p, name: trimmed }));
      }
    }
    const fname = `${name}.json`;
    download(
      fname,
      JSON.stringify(
        {
          version: SETTINGS_VERSION,
          settings,
          cabinets,
          project: { ...project, name },
          customers,
          library: library.filter((l) => !l.builtin),
          grain,
          rotation,
          skipNest,
          sizeOverride,
          cutListOverrides,
        },
        null,
        2,
      ),
      "application/json",
    );
    lastFileRef.current = fname;
    dirtyRef.current = false;
    setIsDirty(false);
    setLastSavedAt(new Date());
    setSaveFlash(true);
    setTimeout(() => setSaveFlash(false), 1400);
    setMenuOpen(false);
    showToast(`Exported ${fname}`, "ok");
  };

  const shareLink = async () => {
    if (!confirmProjectAction("Sharing this project")) return;
    const url = await buildShareUrl({
      settings,
      cabinets,
      project,
      customers,
      library: library.filter((l) => !l.builtin),
      grain,
      rotation,
      skipNest,
      sizeOverride,
      cutListOverrides,
    });
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setShareFlash(true);
    setTimeout(() => setShareFlash(false), 1800);
    setMenuOpen(false);
    showToast("Offline project link copied to clipboard.", "ok");
  };

  const loadProject = async (f: File) => {
    try {
      const data = (await readProjectFile(f)) as {
        cabinets: Cabinet[];
        settings?: Settings;
        project?: ProjectInfo;
        customers?: Customer[];
        grain?: GrainOverrides;
        rotation?: RotationOverrides;
        skipNest?: SkipNestOverrides;
        sizeOverride?: SizeOverrides;
        cutListOverrides?: CutListOverrides;
        library?: LibraryItem[];
      };
      const loadedCabs = (data.cabinets ?? []).map(migrateCabinet);
      setCabinetsState(loadedCabs);
      setSettingsState(migrateSettings(data.settings ?? DEFAULT_SETTINGS));
      setProjectState(sanitizeProject({ ...defaultProject(), ...(data.project ?? {}) }));
      setCustomersState(data.customers ?? []);
      setGrainState((data.grain ?? {}) as GrainOverrides);
      setRotationState((data.rotation ?? {}) as RotationOverrides);
      setSkipNestState((data.skipNest ?? {}) as SkipNestOverrides);
      setSizeOverrideState((data.sizeOverride ?? {}) as SizeOverrides);
      setCutListOverridesState((data.cutListOverrides ?? {}) as CutListOverrides);
      setLibraryState([...builtinLibrary(settings), ...((data.library ?? []) as LibraryItem[]).filter((l) => !l.builtin)]);
      setSelectedId(loadedCabs[0]?.id ?? null);
      setSelectedZone(null);
      lastFileRef.current = f.name;
      dirtyRef.current = false;
      setIsDirty(false);
      setLastSavedAt(new Date());
      setMenuOpen(false);
      showToast(`Loaded ${f.name}`, "ok");
    } catch (e) {
      showToast("Could not load project file: " + (e as Error).message, "err");
    }
  };

  const activeUserName = users.find((u) => u.id === activeUserId)?.name ?? "User";
  const lastSavedLabel = lastSavedAt ? lastSavedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";
  const showExplorer = stage === "design" || stage === "layout";

  return (
    <div
      className="min-h-full flex flex-col bg-ink-950"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(CATALOG_DRAG_MIME) || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false);
      }}
      onDrop={(e) => {
        setDragOver(false);
        if (e.dataTransfer.types.includes(CATALOG_DRAG_MIME)) return;
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f && f.name.endsWith(".json")) void loadProject(f);
      }}
    >
      <UserSelectModal
        open={gateOpen}
        onClose={() => {
          setGateOpen(false);
          setGateClosable(false);
        }}
        users={users}
        activeUserId={activeUserId}
        launchMode
        closable={gateClosable}
        onSelect={switchToUser}
        onCreate={handleCreateUser}
      />

      <QuickAddWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        existingCabinets={cabinets}
        settings={settings}
        onCreateCabinet={handleWizardCreate}
      />

      {dragOver && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-white/90 dark:bg-ink-950/85 pointer-events-none">
          <div className="rounded-2xl border-2 border-dashed border-amber-500 bg-amber-500/10 px-10 py-12 text-center">
            <FolderOpen size={32} className="mx-auto text-amber-600 dark:text-amber-400 mb-3" />
            <p className="font-display font-bold text-amber-900 dark:text-amber-100">Drop project .json to load</p>
            <p className="text-[11px] text-ink-400 mt-1">Works offline — plane mode safe</p>
          </div>
        </div>
      )}

      {/* FIXED SINGLE-ROW TOP STUDIO BAR */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-white/[0.07] bg-white/95 dark:bg-ink-950/95">
        <div className="mx-auto flex max-w-[1760px] flex-wrap items-center justify-between gap-3 px-3 py-2 lg:px-5">
          {/* Brand + Inline Project Name */}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-600 shadow-[0_4px_14px_-6px_rgba(245,179,60,0.7)]">
              <Box size={17} className="text-slate-950" strokeWidth={2.4} />
            </div>
            <span className="hidden xl:inline font-display text-[13.5px] font-bold tracking-wide text-ink-100 whitespace-nowrap">
              CNC <span className="text-amber-600 dark:text-amber-400">Designer</span>
            </span>
            <span className="hidden xl:inline text-ink-500">/</span>
            <input
              aria-label="Project name"
              className="inp !w-[160px] sm:!w-[200px] !py-1 !px-2.5 text-[12.5px] font-medium"
              value={project.name}
              onChange={(e) => setProjectState({ ...project, name: e.target.value })}
            />
            <select
              aria-label="Project status"
              className="inp hidden sm:block !w-[106px] !py-1 !px-2 text-[11.5px] capitalize text-ink-200"
              value={project.status}
              onChange={(e) => setProjectState({ ...project, status: e.target.value as ProjectStatus })}
            >
              {(["draft", "quoted", "production", "done"] as const).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {/* Primary 4 Stage Modes */}
          <nav
            role="tablist"
            aria-label="Workbench stages"
            className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/[0.07] bg-slate-100/90 dark:bg-ink-900/90 p-1 overflow-x-auto"
            style={{ scrollbarWidth: "none" }}
          >
            {STAGES.map((s) => (
              <button
                key={s.id}
                id={`app-stage-${s.id}`}
                type="button"
                role="tab"
                aria-selected={stage === s.id}
                tabIndex={stage === s.id ? 0 : -1}
                onClick={() => setStage(s.id)}
                onKeyDown={(e) => handleStageKeyDown(e, s.id)}
                className={`stage-btn ${stage === s.id ? "active" : ""}`}
              >
                {s.icon}
                <span>{s.label}</span>
              </button>
            ))}
          </nav>

          {/* Right Actions: Preflight + Theme Switch + Save + Project Menu */}
          <div className="flex items-center gap-2">
            {projectPreflight.state !== "ready" && (
              <button
                type="button"
                onClick={() => {
                  setStage("cam");
                  setCamView("dxf");
                }}
                title="Review preflight issues before production"
                className={`hidden md:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                  projectPreflight.blocking > 0
                    ? "border-red-300 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-400/35 dark:bg-red-500/12 dark:text-red-200 dark:hover:bg-red-500/20"
                    : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/35 dark:bg-amber-500/12 dark:text-amber-200 dark:hover:bg-amber-500/20"
                }`}
              >
                <AlertTriangle size={13} />
                <span>
                  {projectPreflight.blocking > 0
                    ? `${projectPreflight.blocking} Blocking`
                    : `${projectPreflight.warningCount} Warning${projectPreflight.warningCount === 1 ? "" : "s"}`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleUiTheme}
              title={uiTheme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label={uiTheme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="btn !px-2 !py-1.5 whitespace-nowrap shrink-0"
            >
              {uiTheme === "dark" ? <Sun size={14} className="text-amber-300" /> : <Moon size={14} className="text-slate-700" />}
            </button>

            <Btn
              size="sm"
              variant="ok"
              onClick={() => saveProject(false)}
              title="Export project JSON file"
            >
              <Save size={14} /> {saveFlash ? "Saved" : "Save"}
            </Btn>

            <div className="relative" ref={menuRef}>
              <Btn
                size="sm"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
              >
                <span>File & Shop</span>
                <ChevronDown size={13} />
              </Btn>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-[250px] rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0a111c] p-1.5 shadow-2xl z-50"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.06] px-2.5 py-2 mb-1">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink-100 truncate">
                        <UserRound size={12} className="text-amber-700 dark:text-amber-300 shrink-0" />
                        <span className="truncate">{activeUserName}</span>
                      </div>
                      <div className="text-[10.5px] text-ink-400 mt-0.5 font-mono tabular-nums">
                        {isDirty ? "Autosaving…" : `Saved ${lastSavedLabel}`}
                      </div>
                    </div>
                    <OfflineBadge />
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={newProject}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <FilePlus2 size={14} className="text-ink-400" /> New Project
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => saveProject(true)}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <Save size={14} className="text-ink-400" /> Save As…
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => fileRef.current?.click()}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <FolderOpen size={14} className="text-ink-400" /> Open .json…
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void shareLink()}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <Link2 size={14} className="text-ink-400" /> {shareFlash ? "Link Copied!" : "Copy Share Link"}
                  </button>

                  <div className="my-1 border-t border-slate-200 dark:border-white/[0.06]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStage("design");
                      setDesignView("project");
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <FolderKanban size={14} className="text-amber-700 dark:text-amber-300" /> Project, Library & Panels
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStage("design");
                      setDesignView("settings");
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <Settings2 size={14} className="text-ink-400" /> Machine & Shop Settings
                  </button>

                  <div className="my-1 border-t border-slate-200 dark:border-white/[0.06]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-red-700 dark:hover:text-red-200"
                  >
                    <LogOut size={14} className="text-ink-400" /> Switch User / Logout
                  </button>

                  {installPrompt && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        try {
                          installPrompt.prompt();
                          const choice = await installPrompt.userChoice;
                          if (choice.outcome === "accepted") setInstallPrompt(null);
                        } catch {}
                        setMenuOpen(false);
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg bg-amber-500/12 px-2.5 py-1.5 text-left text-[12px] font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-500/20"
                    >
                      <HardDrive size={14} /> Install Offline PWA
                    </button>
                  )}
                </div>
              )}
            </div>

            <input
              ref={fileRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void loadProject(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </header>

      {/* NON-BLOCKING BANNERS / TOAST */}
      {(quotaWarn || toast) && (
        <div className="mx-auto w-full max-w-[1760px] px-3 pt-2.5 lg:px-5 space-y-2">
          {quotaWarn && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
              <AlertTriangle size={14} />
              <span>{quotaWarn}</span>
              <Btn size="sm" variant="warn" onClick={() => saveProject(true)} className="ml-auto">
                Export now
              </Btn>
            </div>
          )}
          {toast && (
            <div
              role="status"
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[12px] ${
                toast.tone === "err"
                  ? "border-red-300 bg-red-50 text-red-900 dark:border-red-400/30 dark:bg-red-500/12 dark:text-red-100"
                  : toast.tone === "warn"
                    ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-100"
                    : "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/12 dark:text-emerald-100"
              }`}
            >
              {toast.tone === "err" ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-auto rounded p-0.5 text-current/70 hover:text-current"
              >
                <X size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* WORKBENCH WORKSPACE */}
      <main id="app-tab-panel" className="mx-auto flex w-full max-w-[1760px] flex-1 flex-col px-3 py-3 lg:px-5 lg:py-4">
        <div className="flex flex-1 flex-col gap-4 lg:flex-row lg:items-stretch">
          {showExplorer && (
            <ProjectExplorer
              project={project}
              cabinets={cabinets}
              panels={panels}
              settings={settings}
              healthByCab={healthByCab}
              selectedId={selectedId}
              selectedZone={selectedZone}
              collapsed={explorerCollapsed}
              onToggleCollapse={() => setExplorerCollapsed((v) => !v)}
              onSelectCabinet={(id) => {
                setSelectedId(id);
                setSelectedZone(null);
                if (stage === "design" && designView !== "studio") {
                  setDesignView("studio");
                }
              }}
              onSelectZone={(zone) => {
                setSelectedId(zone.cabinetId);
                setSelectedZone(zone);
                setStage("design");
                setDesignView("studio");
              }}
              onDuplicateCabinet={handleDuplicateCabinet}
              onDeleteCabinet={handleDeleteCabinet}
              onOpenProjectManager={() => {
                setStage("design");
                setDesignView("project");
              }}
              onOpenSettings={() => {
                setStage("design");
                setDesignView("settings");
              }}
              onAddFromCatalog={(payload) =>
                addCabinetFromCatalog(payload, {
                  openStudio: stage === "design",
                  placeInLayout: stage === "layout",
                })
              }
              onOpenWizard={() => setWizardOpen(true)}
            />
          )}

          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {/* STAGE SUB-BAR */}
            {stage === "design" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-ink-900/75 px-3 py-1.5">
                <div className="flex items-center gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
                  <button
                    type="button"
                    onClick={() => setDesignView("studio")}
                    className={`subview-btn ${designView === "studio" ? "active" : ""}`}
                  >
                    <PencilRuler size={13} />
                    <span>Cabinet Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesignView("project")}
                    className={`subview-btn ${designView === "project" ? "active" : ""}`}
                  >
                    <FolderKanban size={13} />
                    <span>Project, Library & Panels</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesignView("settings")}
                    className={`subview-btn ${designView === "settings" ? "active" : ""}`}
                  >
                    <Settings2 size={13} />
                    <span>Machine & Shop Settings</span>
                  </button>
                </div>

                <div className="hidden sm:flex items-center gap-2 font-mono text-[11.5px] tabular-nums text-ink-400">
                  <span><b className="text-ink-100">{stats.units}</b> units</span>
                  <span>·</span>
                  <span><b className="text-amber-700 dark:text-amber-300">{stats.parts}</b> parts</span>
                  <span>·</span>
                  <span><b className="text-sky-700 dark:text-cyan-300">{stats.holes}</b> holes</span>
                </div>
              </div>
            )}

            {stage === "layout" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-ink-900/75 px-3 py-1.5">
                <div className="flex items-center gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
                  <button
                    type="button"
                    onClick={() => setLayoutView("view3d")}
                    className={`subview-btn ${layoutView === "view3d" ? "active" : ""}`}
                  >
                    <Move3d size={13} />
                    <span>3D Full Run</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutView("view2d")}
                    className={`subview-btn ${layoutView === "view2d" ? "active" : ""}`}
                  >
                    <Layers2 size={13} />
                    <span>2D Front Elevation</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutView("plan")}
                    className={`subview-btn ${layoutView === "plan" ? "active" : ""}`}
                  >
                    <LayoutList size={13} />
                    <span>2D Floor Plan</span>
                  </button>
                </div>

                <div className="hidden sm:flex items-center gap-2 font-mono text-[11.5px] tabular-nums text-ink-400">
                  <span>{cabinets.length} cabinet{cabinets.length === 1 ? "" : "s"}</span>
                  <span>·</span>
                  <span>{panels.length} raw panel{panels.length === 1 ? "" : "s"}</span>
                </div>
              </div>
            )}

            {stage === "nest" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-ink-900/75 px-3 py-1.5">
                <div className="flex items-center gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
                  <button
                    type="button"
                    onClick={() => setNestView("cut")}
                    className={`subview-btn ${nestView === "cut" ? "active" : ""}`}
                  >
                    <LayoutList size={13} />
                    <span>Cut List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNestView("nest")}
                    className={`subview-btn ${nestView === "nest" ? "active" : ""}`}
                  >
                    <Package size={13} />
                    <span>Sheet Nesting</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNestView("bom")}
                    className={`subview-btn ${nestView === "bom" ? "active" : ""}`}
                  >
                    <FolderKanban size={13} />
                    <span>BOM & Costing</span>
                  </button>
                </div>

                <div className="hidden md:flex items-center gap-2 font-mono text-[11.5px] tabular-nums text-ink-300">
                  <span><b className="text-ink-100">{stats.units}</b> units</span>
                  <span className="text-ink-500">·</span>
                  <span><b className="text-amber-700 dark:text-amber-300">{stats.parts}</b> parts</span>
                  {nestSummary && (
                    <>
                      <span className="text-ink-500">·</span>
                      <span><b className="text-sky-700 dark:text-cyan-300">{nestSummary.sheets}</b> sheets</span>
                      <span className="text-ink-500">·</span>
                      <span><b className="text-emerald-700 dark:text-emerald-300">{nestSummary.avgUtil}%</b> avg util</span>
                    </>
                  )}
                </div>
              </div>
            )}

            {stage === "cam" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-ink-900/75 px-3 py-1.5">
                <div className="flex items-center gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
                  <button
                    type="button"
                    onClick={() => setCamView("drill")}
                    className={`subview-btn ${camView === "drill" ? "active" : ""}`}
                  >
                    <Crosshair size={13} />
                    <span>Drilling Map</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCamView("cnc")}
                    className={`subview-btn ${camView === "cnc" ? "active" : ""}`}
                  >
                    <Cpu size={13} />
                    <span>CNC Toolpath Sim</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCamView("dxf")}
                    className={`subview-btn ${camView === "dxf" ? "active" : ""}`}
                  >
                    <FolderDown size={13} />
                    <span>DXF Export & Preflight</span>
                  </button>
                </div>

                <div className="hidden md:flex items-center gap-2 font-mono text-[11.5px] tabular-nums text-ink-300">
                  <span><b className="text-sky-700 dark:text-cyan-300">{stats.holes}</b> drill ops</span>
                  <span className="text-ink-500">·</span>
                  <span
                    className={
                      checksPending
                        ? "text-ink-400"
                        : projectPreflight.blocking > 0
                          ? "text-red-700 dark:text-red-300 font-semibold"
                          : projectPreflight.warningCount > 0
                            ? "text-amber-700 dark:text-amber-300 font-semibold"
                            : "text-emerald-700 dark:text-emerald-300 font-semibold"
                    }
                  >
                    {checksPending
                      ? "Checking…"
                      : projectPreflight.blocking > 0
                        ? `${projectPreflight.blocking} blocking issue${projectPreflight.blocking === 1 ? "" : "s"}`
                        : projectPreflight.warningCount > 0
                          ? `${projectPreflight.warningCount} warning${projectPreflight.warningCount === 1 ? "" : "s"}`
                          : "Preflight ready"}
                  </span>
                </div>
              </div>
            )}

            {/* ACTIVE WORKSPACE CONTENT */}
            <div className="flex-1 min-w-0">
              {stage === "design" && designView === "studio" && (
                cabinets.length === 0 ? (
                  <div
                    className="workbench-pane flex flex-col items-center p-8"
                    onDragOver={(e) => {
                      if (!e.dataTransfer.types.includes(CATALOG_DRAG_MIME)) return;
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = "copy";
                    }}
                    onDrop={(e) => {
                      const raw = e.dataTransfer.getData(CATALOG_DRAG_MIME);
                      if (!raw) return;
                      e.preventDefault();
                      e.stopPropagation();
                      try {
                        const payload = JSON.parse(raw) as CatalogDragPayload;
                        if (payload?.presetId && findCatalogPreset(payload.presetId)) {
                          addCabinetFromCatalog(payload, { openStudio: true });
                        }
                      } catch {}
                    }}
                  >
                    <Empty
                      title="No cabinets in this project"
                      sub="Drag any preset from the Catalog sidebar here, launch the 3-step Guided Builder, or open Project & Library."
                      icon={<Box size={28} />}
                    />
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <Btn variant="ok" onClick={() => setWizardOpen(true)}>
                        <Sparkles size={14} /> Guided Kitchen Builder
                      </Btn>
                      <Btn onClick={() => setDesignView("project")}>
                        <Plus size={14} /> Open Project & Library
                      </Btn>
                    </div>
                  </div>
                ) : (
                  <EditTab
                    cabinets={cabinets}
                    settings={settings}
                    selectedId={selectedId}
                    setSelectedId={(id) => {
                      setSelectedId(id);
                      setSelectedZone(null);
                    }}
                    updateCabinet={updateCabinet}
                    clipboard={clipboard}
                    setClipboard={setClipboard}
                    onDuplicate={handleDuplicateCabinet}
                    setLibrary={setLibraryState}
                    focusedZone={selectedZone}
                    onSelectZone={setSelectedZone}
                    onDropCatalogPreset={(payload) => addCabinetFromCatalog(payload, { openStudio: true })}
                  />
                )
              )}

              {stage === "design" && designView === "project" && (
                <ProjectTab
                  cabinets={cabinets}
                  settings={settings}
                  setCabinets={setCabinets}
                  project={project}
                  setProject={setProjectState}
                  customers={customers}
                  setCustomers={setCustomers}
                  library={library}
                  setLibrary={setLibraryState}
                  panels={panels}
                  setPanels={setPanels}
                  onOpenWizard={() => setWizardOpen(true)}
                  onEdit={(id) => {
                    setSelectedId(id);
                    setSelectedZone(null);
                    setDesignView("studio");
                  }}
                />
              )}

              {stage === "design" && designView === "settings" && (
                <SettingsTab
                  settings={settings}
                  setSettings={setSettingsState}
                  onSaveSettings={saveActiveUserNow}
                  users={users}
                  activeUserId={activeUserId}
                  onSwitchUser={switchToUser}
                  onCreateUser={handleCreateUser}
                  onRenameUser={handleRenameUser}
                  onDeleteUser={handleDeleteUser}
                />
              )}

              {stage === "layout" && layoutView === "view3d" && (
                <View3DTab
                  cabinets={cabinets}
                  settings={settings}
                  setSettings={setSettingsState}
                  panels={panels}
                  selectedId={selectedId}
                  onSelectCabinet={(id) => {
                    setSelectedId(id);
                    setSelectedZone(null);
                  }}
                  onEditCabinet={(id) => {
                    setSelectedId(id);
                    setSelectedZone(null);
                    setStage("design");
                    setDesignView("studio");
                  }}
                  onDropCatalogPreset={(payload) => addCabinetFromCatalog(payload, { placeInLayout: true })}
                />
              )}

              {stage === "layout" && layoutView === "view2d" && (
                <View2DTab
                  cabinets={cabinets}
                  settings={settings}
                  setCabinets={setCabinets}
                  panels={panels}
                  setPanels={setPanels}
                  onDropCatalogPreset={(payload) => addCabinetFromCatalog(payload, { placeInLayout: true })}
                />
              )}

              {stage === "layout" && layoutView === "plan" && (
                <PlanTab
                  cabinets={cabinets}
                  settings={settings}
                  setCabinets={setCabinets}
                  panels={panels}
                  setPanels={setPanels}
                  onDropCatalogPreset={(payload) => addCabinetFromCatalog(payload, { placeInLayout: true })}
                />
              )}

              {stage === "nest" && nestView === "cut" && (
                <CutListTab
                  cabinets={cabinets}
                  settings={settings}
                  grain={grain}
                  setGrain={setGrainState}
                  panels={panels}
                  rotation={rotation}
                  setRotation={setRotationState}
                  skipNest={skipNest}
                  setSkipNest={setSkipNestState}
                  sizeOverride={sizeOverride}
                  setSizeOverride={setSizeOverrideState}
                  cutListOverrides={cutListOverrides}
                  setCutListOverrides={setCutListOverridesState}
                  onNavigateToIssue={navigateToProductionIssue}
                />
              )}

              {stage === "nest" && nestView === "nest" && (
                <NestingTab
                  cabinets={cabinets}
                  settings={settings}
                  grain={grain}
                  setSettings={setSettingsState}
                  panels={panels}
                  rotation={rotation}
                  skipNest={skipNest}
                  sizeOverride={sizeOverride}
                  cutListOverrides={cutListOverrides}
                  setCutListOverrides={setCutListOverridesState}
                  onSummaryChange={setNestSummary}
                />
              )}

              {stage === "nest" && nestView === "bom" && (
                <BomTab
                  cabinets={cabinets}
                  settings={settings}
                  panels={panels}
                  grain={grain}
                  rotation={rotation}
                  project={project}
                  setProject={setProjectState}
                  customers={customers}
                  skipNest={skipNest}
                  sizeOverride={sizeOverride}
                  cutListOverrides={cutListOverrides}
                />
              )}

              {stage === "cam" && camView === "drill" && (
                <DrillTab
                  cabinets={cabinets}
                  settings={settings}
                  setSettings={setSettingsState}
                  grain={grain}
                  panels={panels}
                  rotation={rotation}
                  updateCabinet={updateCabinet}
                  focusCabinetId={selectedId}
                />
              )}

              {stage === "cam" && camView === "cnc" && (
                <CncTab
                  cabinets={cabinets}
                  settings={settings}
                  grain={grain}
                  setSettings={setSettingsState}
                  panels={panels}
                  rotation={rotation}
                  skipNest={skipNest}
                  sizeOverride={sizeOverride}
                  cutListOverrides={cutListOverrides}
                />
              )}

              {stage === "cam" && camView === "dxf" && (
                <DxfTab
                  cabinets={cabinets}
                  settings={settings}
                  grain={grain}
                  setSettings={setSettingsState}
                  panels={panels}
                  rotation={rotation}
                  skipNest={skipNest}
                  sizeOverride={sizeOverride}
                  cutListOverrides={cutListOverrides}
                  onNavigateToIssue={navigateToProductionIssue}
                />
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
