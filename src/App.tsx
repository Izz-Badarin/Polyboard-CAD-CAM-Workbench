import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudOff,
  Columns2,
  Copy,
  Cpu,
  Crosshair,
  DoorClosed,
  DoorOpen,
  FilePlus2,
  FolderDown,
  FolderKanban,
  FolderOpen,
  HardDrive,
  Layers,
  Layers2,
  LayoutGrid,
  LayoutList,
  Link2,
  LogOut,
  Moon,
  Move3d,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PencilRuler,
  Plus,
  QrCode,
  Ruler,
  Save,
  Settings2,
  Sparkles,
  SquareMousePointer,
  Sun,
  Trash2,
  UnfoldVertical,
  UserRound,
  Wifi,
  X,
} from "lucide-react";
import { onAuthStateChanged, type User as FirebaseUser } from "firebase/auth";
import {
  auth,
  ensureUserProfileDoc,
  listCloudProjects,
  loadProjectFromCloud,
  saveProjectToCloud,
  signInWithGoogle,
  signOutFirebase,
  type CloudProjectSummary,
} from "./lib/firebase";
import { useRealtimeSync } from "./lib/realtimeSync";
import type { Cabinet, ColumnSpec, Customer, PanelItem, ProjectInfo, ProjectStatus, Settings, User } from "./types";
import { normalizeBomCurrency, sanitizeBomUnitCosts } from "./lib/bomCosting";
import {
  DEFAULT_SETTINGS,
  PROJECT_TYPES,
  SETTINGS_VERSION,
  TYPE_META,
  builtinLibrary,
  duplicateCabinet,
  makeCabinet,
  migrateCabinet,
  migratePanel,
  migrateSettings,
  nextCopyName,
  type LibraryItem,
} from "./lib/defaults";
import { applyMethodWorkshopSettings, defaultManufacturingMethods, extractMethodFromCabinet, migrateRoomConfig } from "./lib/polyboard";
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
import { MethodsModal } from "./components/MethodsModal";
import { buildFromCatalogPreset, CATALOG_DRAG_MIME, findCatalogPreset, snapCabinetNextInRun, type CatalogDragPayload } from "./lib/catalog";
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
import { RoomPlannerTab } from "./tabs/RoomPlannerTab";
import { ShopFloorTab } from "./tabs/ShopFloorTab";
import { findRoomPlacement } from "./lib/roomPlanner";

type LegacyTabId = "project" | "edit" | "view3d" | "view2d" | "plan" | "room3d" | "cut" | "nest" | "bom" | "shop" | "drill" | "cnc" | "dxf" | "settings";
type StageId = "design" | "layout" | "nest" | "cam";
type DesignView = "studio" | "project" | "settings";
type LayoutView = "view3d" | "view2d" | "plan" | "room3d";
type NestView = "cut" | "nest" | "bom" | "shop";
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
  { id: "design", label: "Design", icon: <PencilRuler size={13} /> },
  { id: "layout", label: "Layout", icon: <Move3d size={13} /> },
  { id: "nest", label: "Production", icon: <Package size={13} /> },
  { id: "cam", label: "CNC", icon: <Cpu size={13} /> },
];

type DocTabDef = {
  id: LegacyTabId;
  stage: StageId;
  sub: string;
  label: string;
  icon: React.ReactNode;
};

const DOC_TABS: DocTabDef[] = [
  { id: "edit", stage: "design", sub: "studio", label: "Cabinet Studio", icon: <PencilRuler size={12} /> },
  { id: "view3d", stage: "layout", sub: "view3d", label: "3D Run", icon: <Move3d size={12} /> },
  { id: "view2d", stage: "layout", sub: "view2d", label: "2D Elevation", icon: <Layers2 size={12} /> },
  { id: "plan", stage: "layout", sub: "plan", label: "Floor Plan", icon: <LayoutGrid size={12} /> },
  { id: "room3d", stage: "layout", sub: "room3d", label: "Room Planner", icon: <Box size={12} /> },
  { id: "cut", stage: "nest", sub: "cut", label: "Cut List", icon: <LayoutList size={12} /> },
  { id: "nest", stage: "nest", sub: "nest", label: "Sheet Nesting", icon: <Package size={12} /> },
  { id: "bom", stage: "nest", sub: "bom", label: "BOM & Costing", icon: <FolderKanban size={12} /> },
  { id: "shop", stage: "nest", sub: "shop", label: "Shop Floor", icon: <QrCode size={12} /> },
  { id: "drill", stage: "cam", sub: "drill", label: "Drilling Map", icon: <Crosshair size={12} /> },
  { id: "cnc", stage: "cam", sub: "cnc", label: "CNC Sim", icon: <Cpu size={12} /> },
  { id: "dxf", stage: "cam", sub: "dxf", label: "DXF & Preflight", icon: <FolderDown size={12} /> },
  { id: "project", stage: "design", sub: "project", label: "Project & Library", icon: <FolderKanban size={12} /> },
  { id: "settings", stage: "design", sub: "settings", label: "Shop Settings", icon: <Settings2 size={12} /> },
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
  room: migrateRoomConfig(undefined),
});

const sanitizeProject = (p: ProjectInfo): ProjectInfo => ({
  ...p,
  bomCurrency: normalizeBomCurrency(p.bomCurrency),
  bomUnitCosts: sanitizeBomUnitCosts(p.bomUnitCosts),
  panels: (p.panels ?? []).map(migratePanel),
  room: migrateRoomConfig(p.room),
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
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);

  const [doorsOpen, setDoorsOpen] = useState(false);
  const [drawersOpen, setDrawersOpen] = useState(false);
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [showDims, setShowDims] = useState(true);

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
  const [methodsModalOpen, setMethodsModalOpen] = useState(false);
  const [viewportSplit, setViewportSplit] = useState<"split" | "2d" | "3d">("split");
  const [cadMenuOpen, setCadMenuOpen] = useState<"file" | "edit" | "view" | "output" | null>(null);
  const cadMenuRef = useRef<HTMLDivElement>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone?: "danger" | "warn" | "ok";
    onConfirm: () => void;
  } | null>(null);
  const [saveAsDialog, setSaveAsDialog] = useState<{ open: boolean; value: string } | null>(null);
  const [nestSummary, setNestSummary] = useState<{ sheets: number; avgUtil: number } | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [cloudProjectsOpen, setCloudProjectsOpen] = useState(false);
  const [cloudProjects, setCloudProjects] = useState<CloudProjectSummary[]>([]);
  const [cloudBusy, setCloudBusy] = useState(false);
  const uiTheme = useUiTheme();

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user) {
        void ensureUserProfileDoc(user).catch(() => {});
      }
    });
    return () => unsub();
  }, []);

  const showToast = useCallback((text: string, tone: "ok" | "warn" | "err" = "ok") => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!menuOpen && !cadMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuOpen && !menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
      if (cadMenuOpen && !cadMenuRef.current?.contains(e.target as Node)) setCadMenuOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setCadMenuOpen(null);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen, cadMenuOpen]);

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

  const activeUserDisplay = users.find((u) => u.id === activeUserId)?.name ?? "User";
  const {
    connected: wsConnected,
    presence: wsPresence,
    emitCabinetParams,
    emitRoomMove,
  } = useRealtimeSync(
    project.name || "Untitled Project",
    firebaseUser?.displayName || activeUserDisplay,
    useCallback((remoteCab: Cabinet) => {
      setCabinetsState((prev) => prev.map((c) => (c.id === remoteCab.id ? migrateCabinet(remoteCab) : c)));
    }, []),
    useCallback((cabinetId: string, snappedPlan: { x: number; z: number; rotDeg: number }) => {
      setCabinetsState((prev) =>
        prev.map((c) => (c.id === cabinetId ? { ...c, plan: { ...c.plan, ...snappedPlan } } : c)),
      );
    }, []),
  );

  const updateCabinet = useCallback(
    (id: string, fn: (c: Cabinet) => Cabinet) => {
      const existing = stateRef.current.cabinets.find((c) => c.id === id);
      const updated = existing ? fn(existing) : null;
      setCabinetsState((prev) => prev.map((c) => (c.id === id ? (updated ?? fn(c)) : c)));
      if (updated) {
        emitCabinetParams(updated, stateRef.current.settings);
        if (updated.plan !== existing?.plan) {
          emitRoomMove(updated, stateRef.current.project.room);
        }
      }
    },
    [emitCabinetParams, emitRoomMove],
  );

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

  const requestProductionAction = useCallback(
    (label: string, proceed: () => void) => {
      const currentPreflight = checksPending
        ? summarizeProductionIssues(collectProductionIssues(cabinets, settings, panels, sizeOverride, grain, rotation, skipNest, cutListOverrides))
        : projectPreflight;
      if (currentPreflight.blocking === 0) {
        proceed();
        return;
      }
      setConfirmDialog({
        title: `${label} — Preflight Warning`,
        message: `${label} has ${currentPreflight.blocking} blocking preflight error${currentPreflight.blocking === 1 ? "" : "s"}. Continue anyway?`,
        confirmLabel: "Continue Anyway",
        tone: "warn",
        onConfirm: proceed,
      });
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
    } else if (target === "view3d" || target === "view2d" || target === "plan" || target === "room3d") {
      setStage("layout");
      setLayoutView(target);
    } else if (target === "cut" || target === "nest" || target === "bom" || target === "shop") {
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
      setConfirmDialog({
        title: "Delete Cabinet",
        message: `Delete cabinet "${target.name}"? This removes it from the active project.`,
        confirmLabel: "Delete Cabinet",
        tone: "danger",
        onConfirm: () => {
          setCabinetsState((curr) => {
            const next = curr.filter((c) => c.id !== id);
            if (selectedId === id) {
              setSelectedId(next[0]?.id ?? null);
              setSelectedZone(null);
            }
            return next;
          });
        },
      });
    },
    [cabinets, selectedId],
  );

  const addCabinetFromCatalog = useCallback(
    (payload: CatalogDragPayload, opts?: { openStudio?: boolean; placeInLayout?: boolean; placeInRoom?: boolean }) => {
      const cab = buildFromCatalogPreset(payload.presetId, payload, cabinets, settings);
      if (!cab) return;
      if (opts?.placeInRoom) {
        const placement = findRoomPlacement(cab, cabinets, migrateRoomConfig(project.room));
        if (!placement.fits) {
          showToast(`Could not add ${cab.name}: no clear placement fits in the room. Increase the room size or move existing cabinets.`, "warn");
          return;
        }
        const isWallType = cab.type === "wall" || cab.type === "openWall" || cab.type === "cornerWall";
        cab.plan = { x: placement.x, z: placement.z };
        cab.layout = { x: placement.x, y: isWallType ? 1400 : 0 };
        setCabinetsState((current) => [...current, cab]);
        setSelectedId(cab.id);
        setSelectedZone(null);
        showToast(
          `Added ${cab.name} to the room at X ${placement.x}, Z ${placement.z} mm`,
          "ok",
        );
        return;
      }
      const snapFlush = payload.snapFlush !== false;
      const anyLayout = cabinets.some((c) => c.layout);
      const anyPlan = cabinets.some((c) => c.plan);
      const shouldSnap = snapFlush || opts?.placeInLayout || anyLayout || anyPlan;
      if (shouldSnap) {
        const snap = snapCabinetNextInRun(cab, cabinets, snapFlush);
        cab.layout = { x: snap.layoutX, y: snap.layoutY };
        cab.plan = { x: snap.planX, z: snap.planZ };
      }
      setCabinetsState((cs) => {
        if (!shouldSnap || cs.length === 0) return [...cs, cab];
        const autoPos = layoutCabs(cs);
        const posById = new Map(autoPos.map((p) => [p.cab.id, p]));
        const normalized = cs.map((existing) =>
          existing.layout
            ? existing
            : {
                ...existing,
                layout: {
                  x: Math.round(posById.get(existing.id)?.x ?? 0),
                  y: Math.round(posById.get(existing.id)?.y ?? 0),
                },
              },
        );
        return [...normalized, cab];
      });
      setSelectedId(cab.id);
      setSelectedZone(null);
      if (opts?.openStudio) {
        setStage("design");
        setDesignView("studio");
      }
      showToast(`Added ${cab.name} (${cab.width}×${cab.height}×${cab.depth} mm)`, "ok");
    },
    [cabinets, project.room, settings, showToast],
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

  const performNewProject = useCallback(() => {
    const hasWork = cabinets.length > 0 || (project.name && project.name !== "Untitled Project") || panels.length > 0;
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
    setCadMenuOpen(null);
  }, [activeUserId, cabinets, customers, cutListOverrides, grain, library, panels.length, project, rotation, settings, sizeOverride, skipNest]);

  const newProject = () => {
    const hasWork = cabinets.length > 0 || (project.name && project.name !== "Untitled Project") || panels.length > 0;
    if (!hasWork) {
      performNewProject();
      return;
    }
    setConfirmDialog({
      title: "Start New Project",
      message: "Clear the active workspace and start a new project? Your current project is kept in browser backup history.",
      confirmLabel: "New Project",
      tone: "warn",
      onConfirm: performNewProject,
    });
  };

  const performExportProject = (rawName: string) => {
    const clean = rawName.replace(/[^\w\- ]+/g, "").trim() || "cabinet-project";
    const fname = `${clean}.json`;
    download(
      fname,
      JSON.stringify(
        {
          version: SETTINGS_VERSION,
          settings,
          cabinets,
          project: { ...project, name: rawName.trim() || clean },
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
    setCadMenuOpen(null);
    showToast(`Exported ${fname}`, "ok");
  };

  const saveProject = (asNew = false) => {
    requestProductionAction("Saving this project", () => {
      const baseName = ((lastFileRef.current ?? "").replace(/\.json$/i, "") || project.name || "cabinet-project").replace(/[^\w\- ]+/g, "").trim() || "cabinet-project";
      const untitled = !project.name || project.name.trim() === "Untitled Project";
      if (asNew || (untitled && !lastFileRef.current)) {
        setSaveAsDialog({ open: true, value: project.name && !untitled ? project.name : "cabinet-project" });
        return;
      }
      performExportProject(baseName);
    });
  };

  const performShareLink = async () => {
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
    setCadMenuOpen(null);
    showToast("Offline project link copied to clipboard.", "ok");
  };

  const shareLink = () => {
    requestProductionAction("Sharing this project", () => {
      void performShareLink();
    });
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

  const handleCloudSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      showToast("Signed in to Cloud workspace.", "ok");
    } catch {
      showToast("Cloud sign-in was cancelled or blocked by popup settings.", "warn");
    }
  }, [showToast]);

  const handleSaveToCloud = useCallback(async () => {
    if (!firebaseUser) {
      await handleCloudSignIn();
      return;
    }
    setCloudBusy(true);
    try {
      await saveProjectToCloud(firebaseUser, project.name || "Untitled Project", project, cabinets, settings);
      showToast(`Saved "${project.name || "Untitled Project"}" to Cloud.`, "ok");
    } catch (err) {
      showToast("Cloud save failed: " + (err instanceof Error ? err.message : String(err)), "err");
    } finally {
      setCloudBusy(false);
    }
  }, [cabinets, firebaseUser, handleCloudSignIn, project, settings, showToast]);

  const handleOpenCloudProjects = useCallback(async () => {
    if (!firebaseUser) {
      await handleCloudSignIn();
      return;
    }
    setCloudBusy(true);
    setCloudProjectsOpen(true);
    try {
      const list = await listCloudProjects(firebaseUser);
      setCloudProjects(list);
    } catch {
      showToast("Could not load Cloud projects.", "err");
    } finally {
      setCloudBusy(false);
    }
  }, [firebaseUser, handleCloudSignIn, showToast]);

  const handleLoadCloudProject = useCallback(
    async (projectId: string) => {
      if (!firebaseUser) return;
      setCloudBusy(true);
      try {
        const res = await loadProjectFromCloud(firebaseUser, projectId);
        if (res) {
          setCabinetsState((res.cabinets ?? []).map(migrateCabinet));
          setSettingsState(migrateSettings(res.settings));
          setProjectState((prev) => sanitizeProject({ ...prev, ...res.project }));
          setSelectedId(res.cabinets[0]?.id ?? null);
          setSelectedZone(null);
          setCloudProjectsOpen(false);
          showToast(`Loaded "${res.project.name || projectId}" from Cloud.`, "ok");
        }
      } catch {
        showToast("Could not load selected Cloud project.", "err");
      } finally {
        setCloudBusy(false);
      }
    },
    [firebaseUser, showToast],
  );

  const activeUserName = users.find((u) => u.id === activeUserId)?.name ?? "User";
  const lastSavedLabel = lastSavedAt ? lastSavedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";
  const showExplorer = stage === "design" || (stage === "layout" && layoutView !== "room3d");
  const activeCab = cabinets.find((c) => c.id === selectedId) ?? cabinets[0] ?? null;

  const activeDocId: LegacyTabId =
    stage === "design"
      ? designView === "studio"
        ? "edit"
        : designView
      : stage === "layout"
        ? layoutView
        : stage === "nest"
          ? nestView
          : camView;

  const isViewportLockedHeight =
    (stage === "design" && designView === "studio") ||
    stage === "layout" ||
    (stage === "nest" && nestView === "nest") ||
    (stage === "cam" && (camView === "drill" || camView === "cnc"));

  const selectionBreadcrumb = (() => {
    if (!activeCab) return "No cabinet selected";
    if (selectedZone?.cabinetId === activeCab.id) {
      if (selectedZone.panelKey) return `${activeCab.name} > ${selectedZone.panelKey}`;
      if (selectedZone.rowId) {
        const ri = activeCab.rows.findIndex((r) => r.id === selectedZone.rowId);
        const ci =
          ri >= 0 && selectedZone.colId
            ? activeCab.rows[ri].columns.findIndex((c) => c.id === selectedZone.colId)
            : -1;
        if (ri >= 0) return `${activeCab.name} > R${ri + 1}${ci >= 0 ? ` > C${ci + 1}` : ""}`;
      }
    }
    return `${activeCab.name} (${TYPE_META[activeCab.type].label})`;
  })();

  return (
    <div
      className="min-h-full lg:h-screen lg:overflow-hidden flex flex-col bg-ink-950"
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

      <MethodsModal
        open={methodsModalOpen}
        onClose={() => setMethodsModalOpen(false)}
        settings={settings}
        onUpdateSettings={setSettingsState}
        cabinets={cabinets}
        selectedCabinetId={selectedId}
        activeCabinetName={activeCab?.name ?? null}
        onApplyToCabinet={(methodId) => {
          if (!selectedId) return;
          updateCabinet(selectedId, (c) => ({ ...c, methodId }));
          showToast("Applied manufacturing method to selected cabinet.", "ok");
        }}
        onApplyToAllCabinets={(methodId) => {
          setCabinetsState((cs) => cs.map((c) => ({ ...c, methodId })));
          showToast("Applied manufacturing method to all cabinets.", "ok");
        }}
        onSyncWorkshopSettings={(method) => {
          setSettingsState((prev) => applyMethodWorkshopSettings(prev, method));
          showToast(`Synced workshop thicknesses & boring from "${method.name}".`, "ok");
        }}
      />

      {confirmDialog && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-[420px] rounded-md border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0b1322] p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={18} className={confirmDialog.tone === "danger" ? "text-red-500 shrink-0 mt-0.5" : "text-orange-500 shrink-0 mt-0.5"} />
              <div>
                <h3 className="font-display text-[15px] font-bold text-ink-100">{confirmDialog.title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-ink-300">{confirmDialog.message}</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Btn size="sm" variant="ghost" onClick={() => setConfirmDialog(null)}>Cancel</Btn>
              <Btn
                size="sm"
                variant={confirmDialog.tone === "danger" ? "danger" : confirmDialog.tone === "warn" ? "warn" : "ok"}
                onClick={() => {
                  const fn = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  fn();
                }}
              >
                {confirmDialog.confirmLabel}
              </Btn>
            </div>
          </div>
        </div>
      )}

      {saveAsDialog?.open && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4">
          <form
            className="w-full max-w-[420px] rounded-md border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0b1322] p-5 shadow-2xl space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = saveAsDialog.value.trim() || "cabinet-project";
              setProjectState((p) => ({ ...p, name: trimmed }));
              setSaveAsDialog(null);
              performExportProject(trimmed);
            }}
          >
            <div>
              <h3 className="font-display text-[15px] font-bold text-ink-100">Export Project JSON</h3>
              <p className="mt-1 text-[12px] text-ink-400">Name this project file before exporting.</p>
            </div>
            <input
              autoFocus
              className="inp w-full text-[13px]"
              value={saveAsDialog.value}
              onChange={(e) => setSaveAsDialog({ open: true, value: e.target.value })}
            />
            <div className="flex items-center justify-end gap-2">
              <Btn size="sm" variant="ghost" type="button" onClick={() => setSaveAsDialog(null)}>Cancel</Btn>
              <Btn size="sm" variant="ok" type="submit"><Save size={13} /> Export File</Btn>
            </div>
          </form>
        </div>
      )}

      {cloudProjectsOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-[480px] rounded-md border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0b1322] p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[15px] font-bold text-ink-100 flex items-center gap-2">
                <Cloud size={16} className="text-sky-600 dark:text-sky-400" />
                Cloud Projects
              </h3>
              <button type="button" onClick={() => setCloudProjectsOpen(false)} className="text-ink-400 hover:text-ink-100">
                <X size={15} />
              </button>
            </div>
            {cloudBusy && <p className="text-[12px] text-ink-400">Syncing with Cloud…</p>}
            {!cloudBusy && cloudProjects.length === 0 && (
              <p className="text-[12px] text-ink-400">No cloud projects saved yet for this account.</p>
            )}
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-white/[0.08] rounded border border-slate-200 dark:border-white/[0.08]">
              {cloudProjects.map((cp) => (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => void handleLoadCloudProject(cp.id)}
                  className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-sky-50 dark:hover:bg-sky-400/10"
                >
                  <div>
                    <div className="text-[12.5px] font-semibold text-ink-100">{cp.name}</div>
                    <div className="text-[11px] text-ink-400 capitalize">{cp.status} · {cp.cabinetCount} cabinets</div>
                  </div>
                  <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">Open →</span>
                </button>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <Btn size="sm" variant="primary" disabled={cloudBusy} onClick={() => void handleSaveToCloud()}>
                <Cloud size={12} /> Save Current Project
              </Btn>
              <Btn size="sm" variant="ghost" onClick={() => setCloudProjectsOpen(false)}>Close</Btn>
            </div>
          </div>
        </div>
      )}

      {dragOver && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-white/90 dark:bg-ink-950/85 pointer-events-none">
          <div className="rounded-md border-2 border-dashed border-sky-500 bg-sky-500/10 px-10 py-12 text-center">
            <FolderOpen size={32} className="mx-auto text-sky-600 dark:text-sky-400 mb-3" />
            <p className="font-display font-bold text-sky-900 dark:text-sky-100">Drop project .json to load</p>
            <p className="text-[11px] text-ink-400 mt-1">Works offline — plane mode safe</p>
          </div>
        </div>
      )}

      {/* POLYBOARD DESKTOP CAD HEADER: Menu Bar + Icon Command Toolbar + Document Tabs */}
      <header className="sticky top-0 lg:static z-40 shrink-0 bg-ink-900 dark:bg-[#08101c] select-none">
        {/* BAND 1: Classic CAD Desktop Menu Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.08] px-2.5 py-1">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex items-center gap-1.5 pr-1">
              <div className="flex h-6 w-6 flex-none items-center justify-center rounded-[4px] bg-sky-600 dark:bg-sky-400">
                <Box size={13} className="text-white dark:text-slate-950" strokeWidth={2.4} />
              </div>
              <span className="hidden lg:inline font-display text-[12.5px] font-bold tracking-tight text-ink-100 whitespace-nowrap">
                CNC <span className="text-sky-600 dark:text-sky-400">Workbench</span>
              </span>
            </div>

            {/* CAD Dropdown Menu Strip */}
            <div ref={cadMenuRef} className="hidden md:flex items-center gap-0.5 pl-1.5 border-l border-slate-200 dark:border-white/[0.08] text-[11.5px]">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCadMenuOpen((v) => (v === "file" ? null : "file"))}
                  className={`rounded-[3px] px-2 py-0.5 font-medium transition-colors ${cadMenuOpen === "file" ? "bg-sky-500/15 text-sky-700 dark:text-sky-300" : "text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"}`}
                >
                  File
                </button>
                {cadMenuOpen === "file" && (
                  <div className="absolute left-0 mt-1 w-48 rounded-md border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0a111c] p-1 shadow-xl z-50">
                    <button type="button" onClick={() => { setCadMenuOpen(null); newProject(); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><FilePlus2 size={13} /> New Project</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); fileRef.current?.click(); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><FolderOpen size={13} /> Open .json…</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); saveProject(false); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><Save size={13} /> Export .json</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); saveProject(true); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><Save size={13} /> Save As…</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); void handleSaveToCloud(); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><Cloud size={13} /> Save to Cloud</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); void handleOpenCloudProjects(); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><FolderKanban size={13} /> Cloud Projects…</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); shareLink(); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><Link2 size={13} /> Copy Share Link</button>
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCadMenuOpen((v) => (v === "edit" ? null : "edit"))}
                  className={`rounded-[3px] px-2 py-0.5 font-medium transition-colors ${cadMenuOpen === "edit" ? "bg-sky-500/15 text-sky-700 dark:text-sky-300" : "text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"}`}
                >
                  Edit
                </button>
                {cadMenuOpen === "edit" && (
                  <div className="absolute left-0 mt-1 w-52 rounded-md border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0a111c] p-1 shadow-xl z-50">
                    <button type="button" onClick={() => { setCadMenuOpen(null); setWizardOpen(true); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><Sparkles size={13} /> Guided Cabinet Wizard…</button>
                    {activeCab && (
                      <>
                        <button type="button" onClick={() => { setCadMenuOpen(null); handleDuplicateCabinet(activeCab.id); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><Copy size={13} /> Duplicate {activeCab.name}</button>
                        <button type="button" onClick={() => { setCadMenuOpen(null); handleDeleteCabinet(activeCab.id); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-red-700 dark:text-red-300 hover:bg-red-500/10"><Trash2 size={13} /> Delete {activeCab.name}</button>
                      </>
                    )}
                    <div className="my-1 border-t border-slate-200 dark:border-white/[0.06]" />
                    <button type="button" onClick={() => { setCadMenuOpen(null); navigateToLegacyTab("project"); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><FolderKanban size={13} /> Project, Library & Panels</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); navigateToLegacyTab("settings"); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><Settings2 size={13} /> Machine & Shop Settings</button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => { setCadMenuOpen(null); setMethodsModalOpen(true); }}
                className="rounded-[3px] px-2 py-0.5 font-medium text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
              >
                Methods
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCadMenuOpen((v) => (v === "view" ? null : "view"))}
                  className={`rounded-[3px] px-2 py-0.5 font-medium transition-colors ${cadMenuOpen === "view" ? "bg-sky-500/15 text-sky-700 dark:text-sky-300" : "text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"}`}
                >
                  View
                </button>
                {cadMenuOpen === "view" && (
                  <div className="absolute left-0 mt-1 w-52 rounded-md border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0a111c] p-1 shadow-xl z-50">
                    <button type="button" onClick={() => { setCadMenuOpen(null); setStage("design"); setDesignView("studio"); setViewportSplit("split"); }} className="flex w-full items-center justify-between rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><span>Split 2D + 3D</span>{viewportSplit === "split" && <span className="text-sky-600 dark:text-sky-400">✓</span>}</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); setStage("design"); setDesignView("studio"); setViewportSplit("2d"); }} className="flex w-full items-center justify-between rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><span>2D Drafting Only</span>{viewportSplit === "2d" && <span className="text-sky-600 dark:text-sky-400">✓</span>}</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); setStage("design"); setDesignView("studio"); setViewportSplit("3d"); }} className="flex w-full items-center justify-between rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><span>3D Studio Only</span>{viewportSplit === "3d" && <span className="text-sky-600 dark:text-sky-400">✓</span>}</button>
                    <div className="my-1 border-t border-slate-200 dark:border-white/[0.06]" />
                    <button type="button" onClick={() => { setCadMenuOpen(null); setExplorerCollapsed((v) => !v); }} className="flex w-full items-center justify-between rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><span>Left Structure Tree</span><span>{explorerCollapsed ? "Show" : "Hide"}</span></button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); setInspectorCollapsed((v) => !v); }} className="flex w-full items-center justify-between rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><span>Right Properties Dock</span><span>{inspectorCollapsed ? "Show" : "Hide"}</span></button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); toggleUiTheme(); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]">Switch Theme ({uiTheme === "dark" ? "Light" : "Dark"})</button>
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCadMenuOpen((v) => (v === "output" ? null : "output"))}
                  className={`rounded-[3px] px-2 py-0.5 font-medium transition-colors ${cadMenuOpen === "output" ? "bg-sky-500/15 text-sky-700 dark:text-sky-300" : "text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"}`}
                >
                  Output
                </button>
                {cadMenuOpen === "output" && (
                  <div className="absolute left-0 mt-1 w-48 rounded-md border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0a111c] p-1 shadow-xl z-50">
                    <button type="button" onClick={() => { setCadMenuOpen(null); navigateToLegacyTab("cut"); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]">Cut List</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); navigateToLegacyTab("nest"); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]">Sheet Nesting</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); navigateToLegacyTab("bom"); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]">BOM & Costing</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); navigateToLegacyTab("shop"); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]">Shop Floor Labels</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); navigateToLegacyTab("drill"); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]">Drilling Map</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); navigateToLegacyTab("cnc"); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]">CNC Toolpath Sim</button>
                    <button type="button" onClick={() => { setCadMenuOpen(null); navigateToLegacyTab("dxf"); }} className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]">DXF Export & Preflight</button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 pl-1 border-l border-slate-200 dark:border-white/[0.08]">
              <input
                aria-label="Project name"
                className="inp !w-[140px] sm:!w-[185px] !py-0.5 !px-2 !rounded-[4px] text-[12px] font-medium"
                value={project.name}
                onChange={(e) => setProjectState({ ...project, name: e.target.value })}
              />
              <select
                aria-label="Project status"
                className="inp hidden sm:block !w-[98px] !py-0.5 !px-2 !rounded-[4px] text-[11.5px] capitalize text-ink-200"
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
          </div>

          <div className="flex items-center gap-1.5">
            {projectPreflight.state !== "ready" && (
              <button
                type="button"
                onClick={() => navigateToLegacyTab("dxf")}
                title="Review preflight issues before production"
                className={`hidden md:inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-[4px] border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  projectPreflight.blocking > 0
                    ? "border-red-300 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-400/35 dark:bg-red-500/12 dark:text-red-200 dark:hover:bg-red-500/20"
                    : "border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100 dark:border-orange-400/35 dark:bg-orange-500/12 dark:text-orange-200 dark:hover:bg-orange-500/20"
                }`}
              >
                <AlertTriangle size={11} />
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
              className="cad-toolbtn !px-1.5 !py-1 border border-slate-200 dark:border-white/[0.1]"
            >
              {uiTheme === "dark" ? <Sun size={13} className="text-sky-300" /> : <Moon size={13} className="text-slate-700" />}
            </button>

            {wsConnected && (
              <span
                title={`Real-time session synced (${wsPresence.length || 1} active)`}
                className="hidden sm:inline-flex items-center gap-1 rounded-[4px] border border-emerald-400/35 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300"
              >
                <Wifi size={11} />
                <span>{wsPresence.length || 1} live</span>
              </span>
            )}

            <Btn
              size="sm"
              variant="default"
              disabled={cloudBusy}
              onClick={() => void (firebaseUser ? handleOpenCloudProjects() : handleCloudSignIn())}
              title={firebaseUser ? "Manage Cloud Projects" : "Sign in with Google for Cloud Sync"}
            >
              {firebaseUser ? <Cloud size={12} className="text-sky-600 dark:text-sky-400" /> : <CloudOff size={12} className="text-ink-400" />}
              <span className="hidden md:inline">{firebaseUser ? "Cloud" : "Sign in"}</span>
            </Btn>

            <Btn
              size="sm"
              variant="ok"
              onClick={() => saveProject(false)}
              title="Export project JSON file"
            >
              <Save size={12} /> {saveFlash ? "Saved" : "Save"}
            </Btn>

            <div className="relative" ref={menuRef}>
              <Btn
                size="sm"
                onClick={() => setMenuOpen((v) => !v)}
                ariaExpanded={menuOpen}
              >
                <UserRound size={12} className="text-sky-700 dark:text-sky-300" />
                <span className="hidden sm:inline max-w-[90px] truncate">{activeUserName}</span>
                <ChevronDown size={12} />
              </Btn>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1 w-[256px] rounded-md border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0a111c] p-1.5 shadow-xl z-50"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.06] px-2.5 py-2 mb-1">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink-100 truncate">
                        <UserRound size={12} className="text-sky-700 dark:text-sky-300 shrink-0" />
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
                    className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <FilePlus2 size={14} className="text-ink-400" /> New Project
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => saveProject(true)}
                    className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <Save size={14} className="text-ink-400" /> Save As…
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => fileRef.current?.click()}
                    className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <FolderOpen size={14} className="text-ink-400" /> Open .json…
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={shareLink}
                    className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <Link2 size={14} className="text-ink-400" /> {shareFlash ? "Link Copied!" : "Copy Share Link"}
                  </button>

                  <div className="my-1 border-t border-slate-200 dark:border-white/[0.06]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      navigateToLegacyTab("project");
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <FolderKanban size={14} className="text-sky-700 dark:text-sky-300" /> Project, Library & Panels
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      navigateToLegacyTab("settings");
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <Settings2 size={14} className="text-ink-400" /> Machine & Shop Settings
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      void handleSaveToCloud();
                    }}
                    className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                  >
                    <Cloud size={14} className="text-sky-600 dark:text-sky-400" /> {firebaseUser ? "Save Project to Cloud" : "Sign in for Cloud Sync"}
                  </button>
                  {firebaseUser && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          void handleOpenCloudProjects();
                        }}
                        className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-ink-100"
                      >
                        <FolderKanban size={14} className="text-ink-400" /> Cloud Projects…
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          void signOutFirebase();
                        }}
                        className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        <CloudOff size={14} className="text-ink-400" /> Sign out Cloud
                      </button>
                    </>
                  )}

                  <div className="my-1 border-t border-slate-200 dark:border-white/[0.06]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[12px] text-ink-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-red-700 dark:hover:text-red-200"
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
                      className="mt-1 flex w-full items-center gap-2 rounded-[4px] bg-sky-500/12 px-2.5 py-1.5 text-left text-[12px] font-medium text-sky-800 dark:text-sky-200 hover:bg-sky-500/20"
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

        {/* BAND 2: Polyboard Quick-Action Icon Command Toolbar */}
        <div className="cad-toolbar justify-between overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          <div className="flex items-center gap-1">
            {showExplorer && (
              <button
                type="button"
                onClick={() => setExplorerCollapsed((v) => !v)}
                title={explorerCollapsed ? "Show Structure Tree" : "Hide Structure Tree"}
                className={`cad-toolbtn hidden lg:inline-flex ${!explorerCollapsed ? "active" : ""}`}
              >
                {explorerCollapsed ? <PanelLeftOpen size={13} /> : <PanelLeftClose size={13} />}
                <span>Tree</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="cad-toolbtn"
              title="Launch 3-step Guided Kitchen & Wardrobe Wizard"
            >
              <Sparkles size={13} className="text-sky-600 dark:text-sky-400" />
              <span>New Cabinet</span>
            </button>

            <button
              type="button"
              onClick={() => setMethodsModalOpen(true)}
              className="cad-toolbtn"
              title="Configure Manufacturing Methods & Joint Priority"
            >
              <Layers size={13} className="text-sky-600 dark:text-sky-400" />
              <span>Methods</span>
            </button>

            <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/[0.1]" />

            <div className="inline-flex items-center rounded-[4px] border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-ink-900 p-0.5 text-[11px]">
              {([
                { id: "split", label: "2D+3D", icon: <Columns2 size={11} /> },
                { id: "2d", label: "2D", icon: null },
                { id: "3d", label: "3D", icon: null },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setStage("design");
                    setDesignView("studio");
                    setViewportSplit(m.id);
                  }}
                  className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 font-medium transition-colors ${
                    stage === "design" && designView === "studio" && viewportSplit === m.id
                      ? "bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 font-semibold"
                      : "text-ink-300 hover:text-ink-100"
                  }`}
                >
                  {m.icon}
                  {m.label}
                </button>
              ))}
            </div>

            <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/[0.1]" />

            <button
              type="button"
              onClick={() => setDoorsOpen((v) => !v)}
              className={`cad-toolbtn ${doorsOpen ? "active" : ""}`}
              title="Toggle 3D Doors Open/Closed"
            >
              {doorsOpen ? <DoorOpen size={13} /> : <DoorClosed size={13} />}
              <span>Doors</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawersOpen((v) => !v)}
              className={`cad-toolbtn ${drawersOpen ? "active" : ""}`}
              title="Toggle 3D Drawers Open/Closed"
            >
              <SquareMousePointer size={13} />
              <span>Drawers</span>
            </button>
            <button
              type="button"
              onClick={() => setExplodeAmount((v) => (v > 0.05 ? 0 : 0.75))}
              className={`cad-toolbtn ${explodeAmount > 0.05 ? "active" : ""}`}
              title="Toggle 3D Exploded Assembly"
            >
              <UnfoldVertical size={13} />
              <span>Explode</span>
            </button>
            <button
              type="button"
              onClick={() => setShowDims((v) => !v)}
              className={`cad-toolbtn ${showDims ? "active" : ""}`}
              title="Toggle 3D Dimension Lines"
            >
              <Ruler size={13} />
              <span>Dims</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            {activeCab && (
              <button
                type="button"
                onClick={() => handleDuplicateCabinet(activeCab.id)}
                className="cad-toolbtn hidden xl:inline-flex"
                title={`Duplicate ${activeCab.name}`}
              >
                <Copy size={12} />
                <span>Duplicate</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateToLegacyTab("plan")}
              className={`cad-toolbtn ${activeDocId === "plan" ? "active" : ""}`}
            >
              <LayoutGrid size={12} className="text-teal-600 dark:text-teal-300" />
              <span>Room Mode</span>
            </button>
            <button
              type="button"
              onClick={() => navigateToLegacyTab("cut")}
              className={`cad-toolbtn ${activeDocId === "cut" ? "active" : ""}`}
            >
              <LayoutList size={12} className="text-sky-600 dark:text-sky-400" />
              <span>Cut List</span>
            </button>
            <button
              type="button"
              onClick={() => navigateToLegacyTab("nest")}
              className={`cad-toolbtn ${activeDocId === "nest" ? "active" : ""}`}
            >
              <Package size={12} className="text-sky-600 dark:text-sky-400" />
              <span>Nesting</span>
            </button>
            <button
              type="button"
              onClick={() => navigateToLegacyTab("dxf")}
              className={`cad-toolbtn ${activeDocId === "dxf" ? "active" : ""}`}
            >
              <FolderDown size={12} className="text-sky-600 dark:text-sky-400" />
              <span>DXF</span>
            </button>

            {stage === "design" && designView === "studio" && (
              <button
                type="button"
                onClick={() => setInspectorCollapsed((v) => !v)}
                title={inspectorCollapsed ? "Show Properties Inspector" : "Hide Properties Inspector"}
                className={`cad-toolbtn hidden xl:inline-flex ${!inspectorCollapsed ? "active" : ""}`}
              >
                {inspectorCollapsed ? <PanelRightOpen size={13} /> : <PanelRightClose size={13} />}
                <span>Properties</span>
              </button>
            )}
          </div>
        </div>

        {/* BAND 3: Grouped workspaces and contextual views */}
        <nav
          aria-label="Workbench navigation"
          className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-white/[0.08] bg-slate-100/90 px-2 py-1 dark:bg-[#09111e]"
          style={{ scrollbarWidth: "none" }}
        >
          <div role="group" aria-label="Workspaces" className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-slate-200/70 p-0.5 dark:bg-white/[0.05]">
            {STAGES.map((workspace) => {
              const active = stage === workspace.id;
              return (
                <button
                  key={workspace.id}
                  id={`app-stage-${workspace.id}`}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setStage(workspace.id)}
                  className={`cad-workspace-tab ${active ? "active" : ""}`}
                >
                  {workspace.icon}
                  <span>{workspace.label}</span>
                </button>
              );
            })}
          </div>
          <div aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-slate-300 dark:bg-white/[0.12]" />
          <div className="flex min-w-0 items-center">
            {DOC_TABS.filter((tab) => tab.stage === stage).map((tab) => {
              const active = activeDocId === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`app-doc-${tab.id}`}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => navigateToLegacyTab(tab.id)}
                  className={`cad-doctab ${active ? "active" : ""}`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* NON-BLOCKING BANNERS / TOAST */}
      {(quotaWarn || toast) && (
        <div className="shrink-0 border-b border-slate-200 dark:border-white/[0.08] bg-ink-900 dark:bg-[#0b121e] px-3 py-1.5 space-y-1">
          {quotaWarn && (
            <div className="flex items-center gap-2 rounded-[4px] border border-orange-300 bg-orange-50 px-3 py-1.5 text-[11.5px] text-orange-900 dark:border-orange-400/30 dark:bg-orange-400/10 dark:text-orange-200">
              <AlertTriangle size={13} />
              <span>{quotaWarn}</span>
              <Btn size="sm" variant="warn" onClick={() => saveProject(true)} className="ml-auto">
                Export now
              </Btn>
            </div>
          )}
          {toast && (
            <div
              role="status"
              className={`flex items-center gap-2 rounded-[4px] border px-3 py-1.5 text-[11.5px] ${
                toast.tone === "err"
                  ? "border-red-300 bg-red-50 text-red-900 dark:border-red-400/30 dark:bg-red-500/12 dark:text-red-100"
                  : toast.tone === "warn"
                    ? "border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-400/30 dark:bg-orange-500/12 dark:text-orange-100"
                    : "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/12 dark:text-emerald-100"
              }`}
            >
              {toast.tone === "err" ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-auto rounded p-0.5 text-current/70 hover:text-current"
              >
                <X size={12} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* DOCKED POLYBOARD WORKSPACE: Left Tree | Center Viewport (+ Right Properties) */}
      <main id="app-tab-panel" className="flex flex-1 min-h-0 flex-col lg:flex-row overflow-hidden">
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
            onOpenProjectManager={() => navigateToLegacyTab("project")}
            onOpenSettings={() => navigateToLegacyTab("settings")}
            onOpenRoom={() => navigateToLegacyTab("room3d")}
            onAddFromCatalog={(payload) =>
              addCabinetFromCatalog(payload, {
                openStudio: stage === "design",
                placeInRoom: stage === "layout" && layoutView === "room3d",
                placeInLayout: stage === "layout" && layoutView !== "room3d",
              })
            }
            onOpenWizard={() => setWizardOpen(true)}
          />
        )}

        <div className={`flex min-w-0 min-h-0 flex-1 flex-col ${isViewportLockedHeight ? "lg:overflow-hidden" : "overflow-y-auto p-3 lg:p-4"}`}>
          {stage === "design" && designView === "studio" && (
            cabinets.length === 0 ? (
              <div
                className="cad-pane flex flex-1 flex-col items-center justify-center p-8"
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
                onOpenMethods={() => setMethodsModalOpen(true)}
                onSaveCabinetAsMethod={(cab) => {
                  const created = extractMethodFromCabinet(cab, settings);
                  setSettingsState((prev) => ({
                    ...prev,
                    manufacturingMethods: [
                      ...(prev.manufacturingMethods ?? defaultManufacturingMethods()),
                      created,
                    ],
                  }));
                  updateCabinet(cab.id, (c) => ({ ...c, methodId: created.id }));
                  showToast(`Saved "${created.name}" & linked it to ${cab.name}.`, "ok");
                }}
                viewportSplit={viewportSplit}
                onViewportSplitChange={setViewportSplit}
                doorsOpen={doorsOpen}
                onToggleDoors={() => setDoorsOpen((v) => !v)}
                drawersOpen={drawersOpen}
                onToggleDrawers={() => setDrawersOpen((v) => !v)}
                explodeAmount={explodeAmount}
                onExplodeChange={setExplodeAmount}
                showDims={showDims}
                onToggleDims={() => setShowDims((v) => !v)}
                inspectorCollapsed={inspectorCollapsed}
                onToggleInspector={() => setInspectorCollapsed((v) => !v)}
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
              room={project.room ?? null}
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
              doorsOpen={doorsOpen}
              onToggleDoors={() => setDoorsOpen((v) => !v)}
              drawersOpen={drawersOpen}
              onToggleDrawers={() => setDrawersOpen((v) => !v)}
              explodeAmount={explodeAmount}
              onExplodeChange={setExplodeAmount}
              showDims={showDims}
              onToggleDims={() => setShowDims((v) => !v)}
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
              project={project}
              setProject={setProjectState}
              onDropCatalogPreset={(payload) => addCabinetFromCatalog(payload, { placeInLayout: true })}
            />
          )}

          {stage === "layout" && layoutView === "room3d" && (
            <RoomPlannerTab
              cabinets={cabinets}
              settings={settings}
              project={project}
              setProject={setProjectState}
              setCabinets={setCabinets}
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
              onDropCatalogPreset={(payload) => addCabinetFromCatalog(payload, { placeInRoom: true })}
              onNavigateToManufacturing={() => navigateToLegacyTab("cut")}
            />
          )}

          {stage === "nest" && nestView === "cut" && (
            <CutListTab
              cabinets={cabinets}
              settings={settings}
              grain={grain}
              setGrain={setGrainState}
              panels={panels}
              project={project}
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
              project={project}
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

          {stage === "nest" && nestView === "shop" && (
            <ShopFloorTab
              cabinets={cabinets}
              settings={settings}
              project={project}
              panels={panels}
              grain={grain}
              rotation={rotation}
              skipNest={skipNest}
              sizeOverride={sizeOverride}
              cutListOverrides={cutListOverrides}
              firebaseUser={firebaseUser}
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
              project={project}
              setProject={setProjectState}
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
      </main>

      {/* BOTTOM CAD STATUS BAR */}
      <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-white/[0.08] bg-ink-900 dark:bg-[#08101c] px-3 py-1 text-[11px] font-mono tabular-nums text-ink-300">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-sans font-semibold text-ink-100 truncate max-w-[260px]">{selectionBreadcrumb}</span>
          {activeCab && (
            <>
              <span className="text-ink-500">·</span>
              <span>{activeCab.width} × {activeCab.height} × {activeCab.depth} mm</span>
            </>
          )}
          <span className="text-ink-500 hidden sm:inline">·</span>
          <span className="hidden sm:inline">{stats.units} units · {stats.parts} parts · {stats.holes} holes</span>
          {nestSummary && (
            <>
              <span className="text-ink-500 hidden md:inline">·</span>
              <span className="hidden md:inline text-sky-700 dark:text-sky-300">{nestSummary.sheets} sheets · {nestSummary.avgUtil}% util</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigateToLegacyTab("dxf")}
            className={`hover:underline ${
              checksPending
                ? "text-ink-400"
                : projectPreflight.blocking > 0
                  ? "text-red-700 dark:text-red-300 font-semibold"
                  : projectPreflight.warningCount > 0
                    ? "text-orange-700 dark:text-orange-300 font-semibold"
                    : "text-emerald-700 dark:text-emerald-300 font-semibold"
            }`}
          >
            {checksPending
              ? "Checking preflight…"
              : projectPreflight.blocking > 0
                ? `${projectPreflight.blocking} blocking issue${projectPreflight.blocking === 1 ? "" : "s"}`
                : projectPreflight.warningCount > 0
                  ? `${projectPreflight.warningCount} warning${projectPreflight.warningCount === 1 ? "" : "s"}`
                  : "Preflight ready"}
          </button>
          <span className="text-ink-500">·</span>
          <span className="text-ink-400">{isDirty ? "Autosaving…" : `Saved ${lastSavedLabel}`}</span>
        </div>
      </footer>
    </div>
  );
}
