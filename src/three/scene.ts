import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Cabinet, ColumnSpec, CoverPanel, DoorSpec, PanelItem, PlywoodMaterial, RoomConfig, Settings } from "../types";
import {
  backThkOf,
  boxHeight,
  columnFaceWidth,
  columnLayout,
  columnLayoutIn,
  coverCenterX,
  coverPanelDims,
  doorDims,
  drawerBank,
  drawerBoxDims,
  drawerSettingsFor,
  effectiveCarcassDepth,
  frontThk,
  hasKick,
  isCorner,
  isNotched,
  kickH,
  railShelfYs,
  sidePanelOutline,
  stackOn,
  stackedHeights,
} from "../lib/model";
import { computeAutoCountertopRuns, resolveCabinetMethod, solveCarcassJoints } from "../lib/polyboard";
import { DEFAULT_DRAWER_PROFILE_ID, DEFAULT_MACHINE_PROFILE_ID, DEFAULT_SLIDE_HOLE_PATTERNS, defaultDrawerProfiles, defaultMachineProfiles, plyMaterialById, plyMaterialOf } from "../lib/defaults";
import { detectClosedRoomLoop, wallUnitAndNormal } from "../lib/roomPlanner";
import { modelBounds } from "./bounds";

/* ================= materials ================= */

let woodTex: THREE.CanvasTexture | null = null;
/**
 * The wood grain is baked in NEUTRAL GRAY — the per-cabinet plywood color is
 * applied via the material's diffuse `color` (map × color), so every plywood
 * material gets its own tinted grain.
 */
function getWoodTexture(): THREE.CanvasTexture {
  if (woodTex) return woodTex;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, "#b9b9b9");
  grad.addColorStop(0.5, "#cfcfcf");
  grad.addColorStop(1, "#b1b1b1");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 130; i++) {
    const y = Math.random() * 512;
    const wob = 2 + Math.random() * 6;
    ctx.strokeStyle = `rgba(${92 + Math.random() * 40},${92 + Math.random() * 40},${92 + Math.random() * 40},${0.12 + Math.random() * 0.16})`;
    ctx.lineWidth = 0.6 + Math.random() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, y + Math.sin(x / 60 + i) * wob);
    ctx.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.strokeStyle = "rgba(90,90,90,0.16)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, y, 16 * Math.random(), 5 + 4 * Math.random(), 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  woodTex = new THREE.CanvasTexture(c);
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.anisotropy = 8;
  return woodTex;
}

const DEFAULT_SETTINGS_FALLBACK: Settings = {
  bodyThk: 16.5, mdfThk: 19, backThk: 5, glassThk: 19, drawerThk: 16.5,
  bitDiameter: 4, holeDiameter: 4.9, slideHoleDiameter: 4.9, shelfGapMin: 300, shelfGapMax: 350, shelfGapTarget: 325,
  shelfIncrease: 0.5, shelfFrontSetback: 5, shelfHoleCenter: 39, shelfHoleSpacing: 32, shelfHolesPerSide: 3,
  kickHeight: 100, kickDepth: 50, doorGap: 3, dividerDeduct: 33, grooveWidth: 5.7, grooveFromBottom: 12, grooveShorter: 20,
  slotWidth: 18, slotFromFront: 80,
  sheetW: 2440, sheetH: 1220, mdfSheet: "auto", bandMarkers: true,
  railSuitsH: 1100, railDressesH: 1750, railDouble1: 1000, railDouble2: 2000, railShelfGap: 60,
  hingeCupDiameter: 35, hingeCupDepth: 12.5, hingeCupEdge: 21.5, mdfFinish: "white",
  glassColor: "#bcd8e8", glassOpacity: 0.32, frameColor: "#c9ccd4",
  sheetMargin: 10, partClearance: 4.1, maxSheets: 50, timeBudget: 5, sheetFullThreshold: 0.9,
  grainLock: false, nestFrom: "bottom left", nestDirection: "Y", minOffcut: 300, railShelfMinGap: 250,
  colorPlywood: "#b78a58", colorMdf: "#d8d4ca", colorBack: "#a08a6a", colorKick: "#b78a58", colorEdge: "#0284c7",
  opacityPlywood: 1, opacityMdf: 1, opacityBack: 1, opacityKick: 1,
  hiddenFrontDeduct: 57, hiddenFrontInset: 50, kickInNesting: true, clampHoles: true,
  plyMaterials: [
    { id: "ply-default", name: "Plywood White", color: "#f2f1ed", opacity: 1, solid: true },
    { id: "ply-grain", name: "Plywood (grain)", color: "#b78a58", opacity: 1 },
  ],
  defaultPlyId: "ply-default",
  slideHolePatterns: DEFAULT_SLIDE_HOLE_PATTERNS,
  drawerHoleYStart: 60, drawerHoleYStep: 55,
  kitchenHoleYStart: 75, kitchenHoleLastOffset: 55,
  drawerBoxFrontDeduct: 33, drawerBoxBackDeduct: 49, drawerBoxHiddenExtra: 50, drawerBoxDepthFix: 7,
  drawerBottomThk: 5,
  drawerSideHeightDeduct: 50, drawerFrontBackHeightDeduct: 25, drawerSideMinHeight: 60, drawerFrontBackMinHeight: 40,
  drawerBoxMinWidth: 100, drawerBoxMinDepth: 50, drawerGrooveMinLength: 20, drawerBottomWidthExtra: 18,
  drawerCornerHoleOffset: 7, drawerCornerHoleDiameter: 6,
  kitchenDrawerBottomWidthDeduct: 108, kitchenDrawerBackWidthDeduct: 120, kitchenDrawerHiddenExtra: 50,
  kitchenDrawerBottomDepthDeduct: 5, kitchenDrawerMinWidth: 120, kitchenDrawerMinDepth: 60,
  kitchenDrawerBottomThicknessRatio: 0.8, kitchenDrawerBottomYOffset: 34, kitchenDrawerBackMaxHeight: 120,
  kitchenDrawerBoxThk: 16.5,
  kitchenDrawerBackYOffset: 80, kitchenDrawerBackInset: 10, kitchenDrawerBackHeightThreshold: 200,
  kitchenDrawerBackHeightShort: 68, kitchenDrawerBackHeightTall: 183,
  drawerProfiles: defaultDrawerProfiles(), defaultDrawerProfileId: DEFAULT_DRAWER_PROFILE_ID,
  machineProfiles: defaultMachineProfiles(), activeMachineProfileId: DEFAULT_MACHINE_PROFILE_ID,
  cncSimulation: { safeZ: 10, origin: "bottom-left", grooveDepth: 6, tabCount: 4, tabWidth: 12, tabThickness: 2, playbackSpeed: 1, showToolEnvelope: true, showTabMarkers: true },
  toolpathValidationRecords: [],
  bomWastePct: 10,
};

function cabinetDisplaySettings(cabinet: Cabinet, settings: Settings): Settings {
  const color = cabinet.roomFinishColor ?? cabinet.plan?.finishColor;
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return settings;
  return {
    ...settings,
    colorPlywood: color,
    colorMdf: color,
    colorBack: color,
    colorKick: color,
    plyMaterials: settings.plyMaterials.map((material) => ({ ...material, color, solid: true })),
  };
}

/** per-material opacity 0..1 — below 1 the panels become see-through */
const clampOp = (v: number | undefined) => Math.min(1, Math.max(0.05, v ?? 1));
const trans = (v: number | undefined) => {
  const o = clampOp(v);
  return { transparent: o < 1, opacity: o, depthWrite: o >= 1 };
};

const woodTexCache = new Map<string, THREE.CanvasTexture>();
const woodMatCache = new Map<string, THREE.MeshStandardMaterial>();
let activeViewerTheme: "light" | "dark" =
  typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light";

function getWoodTextureVariant(rx: number, ry: number, rotated: boolean): THREE.CanvasTexture {
  const key = `${rx.toFixed(2)}|${ry.toFixed(2)}|${rotated ? 1 : 0}`;
  const hit = woodTexCache.get(key);
  if (hit) return hit;
  if (woodTexCache.size > 160) {
    const first = woodTexCache.keys().next().value;
    if (first) woodTexCache.delete(first);
  }
  const t = getWoodTexture().clone();
  t.needsUpdate = true;
  t.repeat.set(rx, ry);
  if (rotated) {
    t.center.set(0.5, 0.5);
    t.rotation = Math.PI / 2;
  }
  t.userData.__shared = true;
  woodTexCache.set(key, t);
  return t;
}

const m = (S: Settings) => {
  const res = {
    mdf: new THREE.MeshStandardMaterial({ color: S.colorMdf, roughness: 0.55, metalness: 0.02, ...trans(S.opacityMdf) }),
    back: new THREE.MeshStandardMaterial({ color: S.colorBack, roughness: 0.9, ...trans(S.opacityBack) }),
    metal: new THREE.MeshStandardMaterial({ color: "#c9ccd4", roughness: 0.3, metalness: 0.85 }),
    // the toe kick always follows the project DEFAULT plywood (e.g. the white board)
    kick: (() => {
      const dp = plyMaterialById(S, S.defaultPlyId);
      return new THREE.MeshStandardMaterial({ color: dp.color, roughness: 0.9, ...trans(S.opacityKick) });
    })(),
    drawerBox: new THREE.MeshStandardMaterial({ color: S.colorPlywood, roughness: 0.78, metalness: 0.03, ...trans(S.opacityPlywood) }),
    glass: new THREE.MeshStandardMaterial({ color: "#bcd8e8", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false }),
    slot: new THREE.MeshStandardMaterial({ color: "#4a4038", roughness: 1 }),
  };
  Object.values(res).forEach((mat) => {
    mat.userData.__shared = true;
  });
  return res;
};
let mats = m(DEFAULT_SETTINGS_FALLBACK);

let woodOpacity = 1;
/** oak-finish MDF — rendered with the wood texture tinted oak (doors / covers) */
const OAK_MDF_PLY: PlywoodMaterial = { id: "mdf-oak", name: "MDF oak", color: "#a9805a", opacity: 1, grainRot: 0, solid: false };
/** wood-textured plywood material, optionally tinted with a plywood material's color/opacity.
 *  A `solid` material skips the grain texture entirely — flat laminated-board look.
 *  `vert` = grain runs VERTICALLY (along the panel height) — used for every H×D
 *  panel (sides, dividers, doors, L/R covers) so the grain follows H, never D.
 *  `span` = horizontal span panel (top / bottom / shelf / section / splitter,
 *  T-B covers) — the grain MUST follow the panel's length (W), ignoring the
 *  material's 90° grainRot (which is meant for upright doors/sides). Without
 *  this, a 90° grain plywood (e.g. oak) rendered its tops/bottoms/shelves with
 *  the grain running along the DEPTH — reversed. */
function woodMat(w: number, h: number, ply?: PlywoodMaterial, vert = false, span = false): THREE.MeshStandardMaterial {
  const op = ply ? Math.min(1, Math.max(0.05, ply.opacity)) : woodOpacity;
  const rx = Math.round(Math.max(0.5, w / 900) * 4) / 4;
  const ry = Math.round(Math.max(0.5, h / 900) * 4) / 4;
  const rotated = vert || (!span && ply?.grainRot === 90);
  const colorHex = ply?.color ?? "";
  const isSolid = !!ply?.solid;
  const cacheKey = `${isSolid ? "S" : "G"}|${colorHex}|${op.toFixed(2)}|${isSolid ? "0|0|0" : `${rx.toFixed(2)}|${ry.toFixed(2)}|${rotated ? 1 : 0}`}`;
  const cached = woodMatCache.get(cacheKey);
  if (cached) return cached;

  if (woodMatCache.size > 240) {
    const first = woodMatCache.keys().next().value;
    if (first) woodMatCache.delete(first);
  }

  if (isSolid) {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex || "#f2f1ed",
      roughness: 0.62,
      metalness: 0.02,
      transparent: op < 1,
      opacity: op,
      depthWrite: op >= 1,
    });
    mat.userData.__shared = true;
    woodMatCache.set(cacheKey, mat);
    return mat;
  }

  const t = getWoodTextureVariant(rx, ry, rotated);
  const mat = new THREE.MeshStandardMaterial({
    map: t,
    roughness: 0.78,
    metalness: 0.03,
    transparent: op < 1,
    opacity: op,
    depthWrite: op >= 1,
  });
  if (ply) mat.color = new THREE.Color(ply.color);
  mat.userData.__shared = true;
  woodMatCache.set(cacheKey, mat);
  return mat;
}

/** plain-colored plywood boxes (drawer boxes) — matches woodMat's tint & opacity */
function plyBoxMat(ply: PlywoodMaterial): THREE.MeshStandardMaterial {
  const op = Math.min(1, Math.max(0.05, ply.opacity));
  return new THREE.MeshStandardMaterial({
    color: ply.color,
    roughness: 0.78,
    metalness: 0.03,
    transparent: op < 1,
    opacity: op,
    depthWrite: op >= 1,
  });
}

type Tag = "carcass" | "door" | "drawer" | "shelf" | "back" | "handle" | "kick" | "panel";

function box(w: number, h: number, d: number, mat: THREE.Material, tag: Tag, cast = true, panelKey?: string): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  m.userData.tag = tag;
  if (panelKey) m.userData.panelKey = panelKey;
  return m;
}

/* ================= labels & dimensions ================= */

function textSprite(text: string, color?: string): THREE.Sprite {
  const isLight = activeViewerTheme === "light";
  const resolvedColor = color ?? (isLight ? "#0369a1" : "#38bdf8");
  const pad = 26;
  const font = "600 58px 'JetBrains Mono', monospace";
  const cv = document.createElement("canvas");
  const ctx0 = cv.getContext("2d")!;
  ctx0.font = font;
  const w = Math.ceil(ctx0.measureText(text).width) + pad * 2;
  cv.width = w;
  cv.height = 104;
  const ctx = cv.getContext("2d")!;
  ctx.font = font;
  ctx.fillStyle = isLight ? "rgba(255,255,255,0.95)" : "rgba(8,13,22,0.88)";
  ctx.strokeStyle = isLight ? "rgba(2,132,199,0.45)" : "rgba(56,189,248,0.48)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(2, 2, cv.width - 4, cv.height - 4, 18);
  else ctx.rect(2, 2, cv.width - 4, cv.height - 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = resolvedColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cv.width / 2, cv.height / 2 + 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  const h = 120;
  sp.scale.set((h * cv.width) / cv.height, h, 1);
  sp.renderOrder = 5;
  return sp;
}

function dimLine(p1: THREE.Vector3, p2: THREE.Vector3, label: string, color?: string): THREE.Group {
  const isLight = activeViewerTheme === "light";
  const resolvedColor = color ?? (isLight ? "#0369a1" : "#38bdf8");
  const g = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: resolvedColor, transparent: true, opacity: 0.95, depthTest: false });
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), mat);
  l.renderOrder = 4;
  g.add(l);
  const dir = p2.clone().sub(p1).normalize();
  const perp = new THREE.Vector3(-dir.y, dir.x, 0);
  if (perp.lengthSq() < 0.01) perp.set(0, 1, 0);
  [p1, p2].forEach((p) => {
    const a = p.clone().addScaledVector(perp, 22);
    const b = p.clone().addScaledVector(perp, -22);
    const t = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), mat);
    t.renderOrder = 4;
    g.add(t);
  });
  const sp = textSprite(label, resolvedColor);
  sp.position.copy(p1.clone().add(p2).multiplyScalar(0.5).addScaledVector(perp, 115));
  g.add(sp);
  return g;
}

/* ================= animation records ================= */

interface DoorAnim {
  node: THREE.Object3D;
  base: number; // base rotation.y (swing) or base position.x (slide)
  sign: number;
  cur: number;
  mode: "swing" | "slide";
  dist: number; // slide distance for sliding doors
}
interface DrawerAnim {
  node: THREE.Object3D;
  baseZ: number;
  dist: number;
  cur: number;
}

export interface BuiltCabinet {
  group: THREE.Group;
  doors: DoorAnim[];
  drawers: DrawerAnim[];
  dims: THREE.Group;
  width: number;
  height: number;
  depth: number;
}

const OPEN_ANGLE = (108 * Math.PI) / 180;

/* ================= cabinet builder (mm space) ================= */

export function buildCabinetGroup(cab: Cabinet, S: Settings): BuiltCabinet {
  const T = S.bodyThk;
  const kick = kickH(cab, S);
  const BH = boxHeight(cab, S);
  const grp = new THREE.Group();
  const doors: DoorAnim[] = [];
  const drawers: DrawerAnim[] = [];
  const dims = new THREE.Group();

  if (isCorner(cab.type)) buildCorner3D(cab, S, grp, doors, plyMaterialOf(S, cab));
  else if (stackOn(cab)) {
    // stacked boxes — each box is its own mini-carcass (own sides/top/bottom/back)
    const D = effectiveCarcassDepth(cab, S);
    const heights = stackedHeights(cab);
    const fullH = heights.reduce((a, h) => a + h, 0) - kick;
    const z0 = -cab.depth + (cab.hasFronts !== false ? frontThk(cab, S) : 0);
    let yBase = kick;
    heights.forEach((bh, bi) => {
      const bKick = bi === 0 ? kick : 0;
      const bH = Math.max(40, bh - bKick);
      const wg = new THREE.Group();
      wg.position.set(0, yBase, z0);
      grp.add(wg);
      buildWing3D(cab, S, cab.width, D, bH, wg, doors, drawers, T, plyMaterialOf(S, cab), {
        boxIndex: bi,
        skipKick: true,
        skipFullDoors: true,
        fullH,
      });
      yBase += bH;
    });
    // full-height doors span the entire stack — drawn once at cabinet level
    const wgF = new THREE.Group();
    wgF.position.set(0, kick, z0);
    grp.add(wgF);
    buildFullDoors3D(cab, S, cab.width, D, fullH, wgF, doors, T);
  } else {
    const D = effectiveCarcassDepth(cab, S);
    const wg = new THREE.Group();
    // overall depth = back panel + carcass + front, so the carcass starts after the back (or flush rear when grooved)
    wg.position.set(0, kick, -cab.depth + (cab.hasFronts !== false ? frontThk(cab, S) : 0));
    grp.add(wg);
    buildWing3D(cab, S, cab.width, D, BH, wg, doors, drawers, T, plyMaterialOf(S, cab), { fullH: BH });
  }

  buildDims(cab, S, dims);
  grp.add(dims);

  // cover panels (L / R / T / B): real MDF / plywood panels attached to the cabinet
  (cab.covers ?? []).forEach((cv) => buildCover3D(cab, S, cv, grp, kick));

  // tag the group so raycasting can identify which cabinet was clicked
  grp.userData = { cabId: cab.id, cab };

  return { group: grp, doors, drawers, dims, width: cab.width, height: cab.height, depth: cab.depth };
}

/**
 * Render one cover panel in 3D. L/R panels stand vertically on the side face
 * (full height × full depth); T/B panels lie horizontally on the top/bottom face.
 * Dimensions come from coverPanelDims (single source of truth with the cut list
 * and 2D): T/B covers ALWAYS span the cabinet + any L/R cover thicknesses and
 * are centered on the assembly (coverCenterX), so raising the width grows them
 * evenly on BOTH sides and a top/bottom added after left/right covers still
 * covers everything. L/R panels keep their typed size.
 */
function buildCover3D(cab: Cabinet, S: Settings, cv: CoverPanel, grp: THREE.Group, kick: number) {
  // material: plywood covers can pick ANY library material (matId); MDF covers
  // pick a finish — white = flat laminated · oak = oak-tinted grain texture.
  const mat = cv.mat ?? "mdf";
  // thk 0 = auto (plywood → bodyThk, MDF → mdfThk) — the SAME rule as the cut
  // list, nesting and the 2D front view. Without this a 0 became a zero-thick
  // mesh and the panel vanished in 3D / 360°.
  const dims = coverPanelDims(cab, S, cv);
  const finish = cv.finish ?? "white";
  const ply = mat === "plywood" ? plyMaterialById(S, cv.matId ?? cab.matId) : OAK_MDF_PLY;
  // grain always follows the cabinet W or H — never D:
  //   L/R covers are H×D panels → grain VERTICAL along the height
  //   T/B covers are W×D panels → grain HORIZONTAL along the width
  const vert = cv.side === "L" || cv.side === "R";
  const mat3 =
    mat === "plywood"
      ? woodMat(vert ? dims.h : dims.w, vert ? dims.w : dims.h, ply, vert, !vert)
      : finish === "oak"
        ? woodMat(vert ? dims.h : dims.w, vert ? dims.w : dims.h, ply, vert, !vert)
        : new THREE.MeshStandardMaterial({ color: S.colorMdf, roughness: 0.55, metalness: 0.02 });
  let mesh: THREE.Mesh;
  if (cv.side === "L") {
    // vertical panel on the left face: thk(x) × h(y) × w(z, =depth)
    mesh = box(dims.thk, dims.h, dims.w, mat3, "carcass");
    mesh.position.set(-dims.thk / 2, dims.h / 2, -dims.w / 2);
  } else if (cv.side === "R") {
    mesh = box(dims.thk, dims.h, dims.w, mat3, "carcass");
    mesh.position.set(cab.width + dims.thk / 2, dims.h / 2, -dims.w / 2);
  } else if (cv.side === "T") {
    // horizontal panel on top: w(x) × thk(y) × depth(z), centered on the
    // assembly (cabinet + L/R covers) so it grows evenly on both sides
    mesh = box(dims.w, dims.thk, dims.h, mat3, "carcass");
    mesh.position.set(coverCenterX(cab, S), cab.height + dims.thk / 2, -dims.h / 2);
  } else {
    // bottom panel: w(x) × thk(y) × depth(z), below the kick
    mesh = box(dims.w, dims.thk, dims.h, mat3, "carcass");
    mesh.position.set(coverCenterX(cab, S), -kick - dims.thk / 2, -dims.h / 2);
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  grp.add(mesh);
}

interface WingOpts {
  /** stacked boxes: only render the rows belonging to this box (0-based) */
  boxIndex?: number;
  /** stacked boxes: the toe kick is drawn by the cabinet-level builder, not the wing */
  skipKick?: boolean;
  /** stacked boxes: full-height doors are drawn at cabinet level, skip them here */
  skipFullDoors?: boolean;
  /** total carcass height a `full` door spans (whole cabinet, all rows/boxes) */
  fullH?: number;
}

function buildWing3D(
  cab: Cabinet,
  S: Settings,
  w: number,
  d: number,
  BH: number,
  wg: THREE.Group,
  doors: DoorAnim[],
  drawersAcc: DrawerAnim[],
  T: number,
  ply: PlywoodMaterial,
  o?: WingOpts,
) {
  const gap = S.doorGap;

  // column indices that carry a full-height door — non-full doors in those columns
  // must be suppressed (the full door spans the whole carcass, drawn once at the
  // cabinet level) so we don't get one door per box.
  const fullDoorCols = new Set<number>();
  cab.rows.forEach((r) => r.columns.forEach((c, ci) => {
    if (c.door && c.door.full) fullDoorCols.add(ci);
  }));

  const method = resolveCabinetMethod(cab, S);
  const joint = solveCarcassJoints(cab, S, method, BH, frontThk(cab, S), backThkOf(cab, S));
  const panelPly = (key: string) => {
    const ovMat = cab.panelOverrides?.[key]?.matId;
    return ovMat ? plyMaterialById(S, ovMat) : ply;
  };
  const sideYMid = joint.sideYOffset + joint.sideH / 2;

  // carcass — side panels (notched polygon for L / C)
  const mkSide = (xPos: number, key: "side-L" | "side-R") => {
    const pMat = panelPly(key);
    if (isNotched(cab.type)) {
      const pts = sidePanelOutline(cab, joint.sideH, d);
      const shape = new THREE.Shape(pts.map(([px, py]) => new THREE.Vector2(px, py)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
      const m = new THREE.Mesh(geo, woodMat(d, joint.sideH, pMat));
      m.rotation.y = -Math.PI / 2; // shape-x → +z (depth), extrusion → −x
      m.position.set(xPos + T, joint.sideYOffset, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.tag = "carcass";
      m.userData.panelKey = key;
      wg.add(m);
      return m;
    }
    const s = box(T, joint.sideH, d, woodMat(joint.sideH, d, pMat, true), "carcass", true, key);
    s.position.set(xPos + T / 2, sideYMid, d / 2);
    wg.add(s);
    return s;
  };
  mkSide(0, "side-L");
  mkSide(w - T, "side-R");

  // linear slot — dark groove strip on the inner face of the chosen side panel(s)
  const slotV = cab.slot ?? "none";
  if (slotV !== "none" && !isNotched(cab.type)) {
    const sw = Math.max(6, S.slotWidth);
    const slotFromFront = cab.slotFromFront != null && cab.slotFromFront > 0 ? cab.slotFromFront : S.slotFromFront;
    const zc = d - Math.max(sw, slotFromFront);
    if (slotV === "left" || slotV === "both") {
      const st = box(3, joint.sideH, sw, mats.slot, "carcass");
      st.position.set(T + 1.5, sideYMid, zc);
      wg.add(st);
    }
    if (slotV === "right" || slotV === "both") {
      const st = box(3, joint.sideH, sw, mats.slot, "carcass");
      st.position.set(w - T - 1.5, sideYMid, zc);
      wg.add(st);
    }
  }

  // bottom & top panels honoring Overpass / Underpass joint priority
  const bottom = box(joint.bottomW, T, d, woodMat(joint.bottomW, d, panelPly("bottom"), false, true), "carcass", true, "bottom");
  bottom.position.set(w / 2, T / 2, d / 2);
  wg.add(bottom);
  const top = box(joint.topW, T, d, woodMat(joint.topW, d, panelPly("top"), false, true), "carcass", true, "top");
  top.position.set(w / 2, BH - T / 2, d / 2);
  wg.add(top);

  if (cab.hasBack !== false) {
    const backT = backThkOf(cab, S);
    const bMat = panelPly("back");
    if (joint.backMode === "applied") {
      const back = box(w - 2, BH - 2, backT, woodMat(w, BH, bMat, BH > w, BH <= w), "back", false, "back");
      back.position.set(w / 2, BH / 2, -backT / 2);
      wg.add(back);
    } else {
      const backSpanW = Math.max(20, joint.insideW + (joint.backMode === "inset" ? -1 : joint.grooveDepthMm * 2 - 1));
      const backSpanH = Math.max(20, BH - 2 * T + (joint.backMode === "inset" ? -1 : joint.grooveDepthMm * 2 - 1));
      const back = box(backSpanW, backSpanH, backT, woodMat(backSpanW, backSpanH, bMat, backSpanH > backSpanW, backSpanH <= backSpanW), "back", false, "back");
      back.position.set(w / 2, BH / 2, joint.backInsetFromRear + backT / 2);
      wg.add(back);
    }
  }

  // toe kick box or adjustable levelling legs
  const kick = kickH(cab, S);
  if (kick > 0 && !o?.skipKick) {
    if (joint.plinthMode === "legs") {
      const legMat = new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.5, metalness: 0.4 });
      const legPositions = w >= 850 ? [45, w / 2, w - 45] : [45, w - 45];
      const legZs = [45, Math.max(60, d - S.kickDepth - 25)];
      for (const lx of legPositions) {
        for (const lz of legZs) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(16, 18, kick, 12), legMat);
          leg.position.set(lx, -kick / 2, lz);
          leg.castShadow = true;
          leg.userData.tag = "kick";
          wg.add(leg);
        }
      }
    } else {
      const front = box(w - 2 * T, kick - 4, T, mats.kick, "kick", false, "kick-front");
      front.position.set(w / 2, -kick / 2 - 1, d - S.kickDepth - T / 2);
      wg.add(front);
      const sideDepth = Math.max(20, d - S.kickDepth);
      [-1, 1].forEach((s) => {
        const side = box(T, kick - 4, sideDepth, mats.kick, "kick", false, "kick-side");
        side.position.set(w / 2 + s * (w / 2 - T * 1.5), -kick / 2 - 1, sideDepth / 2);
        wg.add(side);
      });
    }
  }

  // rows & columns
  let y0 = 0;
  let rowIdx = 0;
  cab.rows.forEach((r) => {
    if (o?.boxIndex !== undefined && (r.box ?? 0) !== o.boxIndex) return;
    const rowTop = y0 + r.h;
    const lays = columnLayout(cab, r, S);
    if (rowIdx++ > 0) {
      const sec = box(w - 2 * T, T, d, woodMat(w, d, panelPly(`row:${r.id}`), false, true), "carcass", true, `row:${r.id}`);
      sec.position.set(w / 2, y0 - T / 2, d / 2);
      wg.add(sec);
    }
    lays.forEach((lay, ci) => {
      const colX = T + lay.x;
      const cw = lay.w;
      const faceW = lays.length === 1 ? w : columnFaceWidth(cab, lay, S);
      const faceCx = lays.length === 1 ? w / 2 : colX + cw / 2;
      const col = lay.col;
      const colGroup = new THREE.Group();
      colGroup.userData.zone = {
        cabId: cab.id,
        boxIdx: o?.boxIndex ?? 0,
        rowId: r.id,
        rowIdx: rowIdx - 1,
        colId: col.id,
        colIdx: ci,
      };
      wg.add(colGroup);

      if (!lay.last) {
        const dh = Math.max(20, r.h - S.dividerDeduct);
        const upKey = `upright:${r.id}:${col.id}`;
        const dv = box(T, dh, d, woodMat(T, dh, panelPly(upKey)), "carcass", true, upKey);
        dv.position.set(colX + cw + T / 2, y0 + dh / 2, d / 2);
        wg.add(dv);
      }

      buildColumn3D(cab, S, col, faceW, faceCx, cw, d, y0, r.h, colGroup, doors, drawersAcc, T, gap, ply, o?.fullH, o?.skipFullDoors, fullDoorCols.has(ci));
    });
    y0 = rowTop;
  });
}

function buildColumn3D(
  cab: Cabinet,
  S: Settings,
  col: ColumnSpec,
  faceW: number,
  faceCx: number,
  clearW: number,
  d: number,
  y0: number,
  rowH: number,
  wg: THREE.Group,
  doors: DoorAnim[],
  drawersAcc: DrawerAnim[],
  T: number,
  gap: number,
  ply: PlywoodMaterial,
  fullH?: number,
  skipFullDoors?: boolean,
  suppressDoor?: boolean,
) {
  const drawerBoxMat = plyBoxMat(ply);
  // column → row split: render each stacked sub-row (which may split into columns again)
  const nested = col.rows ?? [];
  if (nested.length > 0) {
    const total = nested.reduce((a, r) => a + r.h, 0) || 1;
    const leftX = faceCx - clearW / 2;
    let sy = y0;
    nested.forEach((sub, si) => {
      const subH = (sub.h / total) * rowH;
      if (si > 0) {
        const hd = box(clearW, T, d, woodMat(clearW, d, ply, false, true), "carcass");
        hd.position.set(faceCx, sy, d / 2);
        wg.add(hd);
      }
      const subLays = columnLayoutIn(clearW, sub.columns ?? [], S);
      subLays.forEach((sl) => {
        const cx = leftX + sl.x + sl.w / 2;
        if (!sl.last) {
          const dh2 = Math.max(20, subH - S.dividerDeduct);
          const dv = box(T, dh2, d, woodMat(T, dh2, ply), "carcass");
          dv.position.set(leftX + sl.x + sl.w + T / 2, sy + dh2 / 2, d / 2);
          wg.add(dv);
        }
        buildColumn3D(cab, S, sl.col, subLays.length === 1 ? faceW : sl.w + T, cx, sl.w, d, sy, subH, wg, doors, drawersAcc, T, gap, ply);
      });
      sy += subH;
    });
    return;
  }

  // shelves for this column (drawers sit per their bank placement; shelves go in the
  // zone left over — above the bank for bottom/custom, below it for top-aligned)
  {
    const dz = col.drawers.reduce((a, dd) => a + dd.frontHeight, 0);
    const bank = drawerBank(col, rowH, S);
    const aboveBank = col.drawerAlign !== "top";
    const shY = y0 + (aboveBank ? bank.y + bank.h : 0);
    const shH = Math.max(0, aboveBank ? rowH - bank.y - bank.h : bank.y);
    const shelvesAbove = col.shelves > 0 ? col.shelves : col.splitter ? col.splitterShelves ?? 0 : 0;

    if (shelvesAbove > 0 && shH > 20) {
      const manual = col.shelfMode === "manual" && (col.shelfPositions?.length ?? 0) > 0;
      const positions: number[] = manual
        ? (col.shelfPositions ?? []).slice(0, shelvesAbove).map((y) => Math.min(Math.max(y, 4), shH - 4))
        : Array.from({ length: shelvesAbove }, (_, k) => shH * (k + 1) / (shelvesAbove + 1));
      const shKey = `shelf:${col.id}`;
      const shOvMat = cab.panelOverrides?.[shKey]?.matId;
      const shPly = shOvMat ? plyMaterialById(S, shOvMat) : ply;
      for (let k = 0; k < shelvesAbove; k++) {
        const sy2 = shY + positions[k];
        const sd = d - S.shelfFrontSetback - 6;
        const sh = box(clearW - 6, T, sd, woodMat(clearW, d, shPly, false, true), "shelf", true, shKey);
        sh.position.set(faceCx, sy2, sd / 2 + 2);
        wg.add(sh);
      }
    }
    // splitter panel at the bank edge — always drawn when requested
    if (dz > 0 && shH > 20 && (col.shelves > 0 || col.splitter)) {
      const splitY = aboveBank ? y0 + bank.y + bank.h : y0 + bank.y;
      const sp = box(clearW, T, d, woodMat(clearW, d, ply, false, true), "carcass");
      sp.position.set(faceCx, splitY, d / 2);
      wg.add(sp);
    }

    // decorative MDF back panel (niche back) — real panel just in front of the
    // veneer back, inside the carcass (z: 0 → thk)
    if (col.mdfBack) {
      const thk = Math.max(6, col.mdfBackThk || S.mdfThk);
      const mb = box(clearW - 2, rowH - 2, thk, mats.mdf, "carcass");
      mb.position.set(faceCx, y0 + rowH / 2, thk / 2);
      wg.add(mb);
    }

    // hanging rail (suits / dresses) — drawn as a chrome cylinder
    const rail = col.rail ?? "off";
    if (rail !== "off") {
      const railMat = new THREE.MeshStandardMaterial({ color: "#d4af37", roughness: 0.3, metalness: 0.9 });
      const drawRail = (h: number) => {
        const ry = y0 + h;
        const railGeo = new THREE.CylinderGeometry(4, 4, clearW - 10, 12);
        railGeo.rotateZ(Math.PI / 2);
        const railMesh = new THREE.Mesh(railGeo, railMat);
        railMesh.position.set(faceCx, ry, d / 2);
        railMesh.castShadow = true;
        wg.add(railMesh);
        // end supports
        [-1, 1].forEach((s) => {
          const supGeo = new THREE.CylinderGeometry(2, 2, 10, 8);
          const sup = new THREE.Mesh(supGeo, railMat);
          sup.position.set(faceCx + s * (clearW - 10) / 2, ry, d / 2 - 5);
          wg.add(sup);
        });
      };
      const rh = col.railHeight ?? (rail === "suits" ? S.railSuitsH : rail === "dresses" ? S.railDressesH : S.railDouble1);
      if (rail === "suits") drawRail(rh);
      else if (rail === "dresses") drawRail(rh);
      else if (rail === "double") { drawRail(rh); drawRail(S.railDouble2); }

      // shelf(es) above the rail — the SAME railShelfYs() the part generator
      // uses (60mm-first rule: #1 sits railShelfGap above the rail, extras
      // fill the rest only when the space is big enough), so 3D always shows
      // exactly what the cut list cuts
      if (col.railShelf) {
        for (const shelfY of railShelfYs(col, S, rowH)) {
          if (shelfY >= rowH - 10) continue;
          const sd = d - S.shelfFrontSetback - 6;
          const sh = box(clearW - 6, T, sd, woodMat(clearW, d, ply, false, true), "shelf");
          sh.position.set(faceCx, y0 + shelfY, sd / 2 + 2);
          wg.add(sh);
        }
      }
    }
  }

  // sub-sections — stacked drawers / shelves / fixed panels with dividers between
  {
    const subs = col.sub ?? [];
    if (subs.length > 0) {
      const subH = rowH / subs.length;
      subs.forEach((sub, si) => {
        const baseY = y0 + si * subH;
        if (si > 0) {
          const sd2 = box(clearW, T, d, woodMat(clearW, d, ply, false, true), "carcass");
          sd2.position.set(faceCx, baseY, d / 2);
          wg.add(sd2);
        }
        if (sub.shelves > 0) {
          for (let k = 0; k < sub.shelves; k++) {
            const sy2 = baseY + (subH * (k + 1)) / (sub.shelves + 1);
            const sd3 = d - S.shelfFrontSetback - 6;
            const sh = box(clearW - 6, T, sd3, woodMat(clearW, d, ply, false, true), "shelf");
            sh.position.set(faceCx, sy2, sd3 / 2 + 2);
            wg.add(sh);
          }
        } else if (sub.fixed) {
          const fp = box(clearW - 2 * gap, subH - gap, S.mdfThk, mats.mdf, "door");
          fp.position.set(faceCx, baseY + subH / 2, d + S.mdfThk / 2 + gap);
          wg.add(fp);
        } else if (sub.drawers.length > 0) {
          let sdy = baseY;
          sub.drawers.forEach((sdr) => {
            const fh2 = sdr.frontHeight - gap;
            const bd = Math.min(d - 60, sdr.slideDepthCm * 10 - 7);
            const bx = box(Math.max(80, clearW - 90), Math.max(60, fh2 - 20), bd, drawerBoxMat, "drawer", false);
            bx.position.set(faceCx, sdy + fh2 / 2, d - bd / 2 - 10);
            wg.add(bx);
            sdy += sdr.frontHeight;
          });
        }
      });
    }
  }

  {
    const bank = drawerBank(col, rowH, S);
    let dy = y0 + bank.y;
    col.drawers.forEach((dr) => {
      const fh = dr.frontHeight - gap;
      const fcy = dy + fh / 2 + gap / 2;
      const frontZ = d + S.mdfThk / 2 + gap;
      const dg = new THREE.Group();
      dg.position.set(faceCx, fcy, frontZ);
      const w = faceW;
      const fw = faceW - 2 * gap;
      const drawerSettings = drawerSettingsFor(dr, S, cab.isKitchen);
      // MDF fronts are opt-in for every drawer. A VISIBLE front sits ON the
      // overlay front plane (like a door, flush with the cabinet face); a
      // HIDDEN front is inlaid inside the carcass so a door can close over it.
      if (dr.frontMdf && cab.hasFronts !== false) {
        const inset = drawerSettings.hiddenFrontInset || 30;
        const fwMdf = dr.hidden ? Math.max(60, w - drawerSettings.hiddenFrontDeduct) : fw;
        const mf = box(fwMdf, fh, S.mdfThk, mats.mdf, "drawer");
        mf.position.z = dr.hidden ? -inset : 0;
        dg.add(mf);
      }
      if (cab.isKitchen) {
        const slideCm = Math.round(dr.slideDepthCm ?? 50);
        const bd = Math.min(Math.max(drawerSettings.kitchenDrawerMinDepth, slideCm * 10 - drawerSettings.kitchenDrawerBottomDepthDeduct), d - drawerSettings.kitchenDrawerMinDepth);
        const bot = box(w - drawerSettings.kitchenDrawerBottomWidthDeduct, drawerSettings.kitchenDrawerBoxThk * drawerSettings.kitchenDrawerBottomThicknessRatio, bd, drawerBoxMat, "drawer", false);
        bot.position.set(0, -fh / 2 + drawerSettings.kitchenDrawerBottomYOffset, -S.mdfThk / 2 - gap - bd / 2);
        dg.add(bot);
        const bk = box(w - drawerSettings.kitchenDrawerBackWidthDeduct, Math.min(drawerSettings.kitchenDrawerBackMaxHeight, fh * 0.5), drawerSettings.kitchenDrawerBoxThk * drawerSettings.kitchenDrawerBottomThicknessRatio, drawerBoxMat, "drawer", false);
        bk.position.set(0, -fh / 2 + drawerSettings.kitchenDrawerBackYOffset, -S.mdfThk / 2 - gap - bd + drawerSettings.kitchenDrawerBackInset);
        dg.add(bk);
        drawersAcc.push({ node: dg, baseZ: frontZ, dist: bd * 0.6, cur: 0 });
      } else {
        const dims = drawerBoxDims(faceW, dr, S);
        const sd = Math.min(d - 60, dims.boxD);
        const boxH = dims.sideH;
        const boxW = dims.boxW;
        const bL = box(drawerSettings.drawerThk, boxH, sd, drawerBoxMat, "drawer", false);
        bL.position.set(-boxW / 2 + drawerSettings.drawerThk / 2, -fh / 2 + 30 + boxH / 2, -S.mdfThk / 2 - gap - sd / 2);
        dg.add(bL);
        const bR = bL.clone();
        bR.position.x = boxW / 2 - drawerSettings.drawerThk / 2;
        dg.add(bR);
        const fbH = dims.fbH;
        const bF = box(boxW - 2 * drawerSettings.drawerThk, fbH, drawerSettings.drawerThk * 0.8, drawerBoxMat, "drawer", false);
        bF.position.set(0, -fh / 2 + 30 + boxH / 2, -S.mdfThk / 2 - gap - 8);
        dg.add(bF);
        const bB = bF.clone();
        bB.position.z = -S.mdfThk / 2 - gap - sd + 8;
        dg.add(bB);
        const bBot = box(boxW - drawerSettings.drawerThk, drawerSettings.drawerBottomThk, sd - 10, mats.back, "drawer", false);
        bBot.position.set(0, -fh / 2 + 30 + 4, -S.mdfThk / 2 - gap - sd / 2);
        dg.add(bBot);
        drawersAcc.push({ node: dg, baseZ: frontZ, dist: sd * 0.62, cur: 0 });
      }
      // handles only exist on a visible MDF front; hidden drawers never get one
      if (!dr.hidden && dr.frontMdf) {
        const hb = handle(fw * 0.5, "h");
        hb.position.set(0, fh / 2 - 42, S.mdfThk / 2 + 10);
        dg.add(hb);
      }
      wg.add(dg);
      dy += dr.frontHeight;
    });

    // door — also drawn over hidden drawers (their fronts are inlaid inside).
    // A full-height door spans the whole carcass (drawn from y=0 with fullH).
    const allHidden3D = col.drawers.length > 0 && col.drawers.every((dd) => dd.hidden);
    // Suppress a non-full door if another row/box has a full door in the same
    // column index — the full door spans the whole carcass (drawn once at the
    // cabinet level), so per-row doors in that column would duplicate it.
    const suppressed3D = !!suppressDoor && col.door && !col.door.full;
    const drawDoor = cab.hasFronts !== false && col.door && !col.fixed && (col.drawers.length === 0 || allHidden3D) && !(skipFullDoors && col.door?.full) && !suppressed3D;
    if (drawDoor && col.door) {
      if (col.door.full && fullH) buildDoor3D(S, faceW, faceCx, d, 0, fullH, col.door, wg, doors, T, gap, ply, col.id);
      else buildDoor3D(S, faceW, faceCx, d, y0, rowH, col.door, wg, doors, T, gap, ply, col.id);
    }

    // fixed panel
    if (cab.hasFronts !== false && col.fixed) {
      const fh = rowH - gap;
      const fp = box(faceW - 2 * gap, fh, S.mdfThk, mats.mdf, "door");
      fp.position.set(faceCx, y0 + fh / 2 + gap / 2, d + S.mdfThk / 2 + gap);
      wg.add(fp);
    }
    void clearW;
  }
}

function buildDoor3D(
  S: Settings,
  w: number,
  faceCx: number,
  d: number,
  y0: number,
  rowH: number,
  door: DoorSpec,
  wg: THREE.Group,
  doors: DoorAnim[],
  T: number,
  gap: number,
  ply: PlywoodMaterial,
  colId = "cab",
) {
  const baseX = faceCx - w / 2;
  const { w: dw, h: dh, count } = doorDims(w, rowH, door, S);
  const thk = door.material === "glass" ? S.glassThk : door.material === "mdf" ? door.mdfThk || S.mdfThk : S.bodyThk;
  // MDF oak doors get the oak grain texture (vertical — along the door height);
  // white MDF stays flat; plywood doors get the plywood grain along H, never D.
  const finish = door.material === "mdf" ? door.finish ?? S.mdfFinish : "white";
  const doorMat =
    door.material === "glass"
      ? mats.glass
      : door.material === "mdf"
        ? finish === "oak"
          ? woodMat(dw, dh, OAK_MDF_PLY, true)
          : mats.mdf
        : woodMat(dw, dh, ply, true);
  void T;

  /** aluminum frame bars around a glass pane (pane-local coordinates) */
  const addGlassFrame = (pane: THREE.Mesh) => {
    const fw = 24; // frame bar width
    const bars: [number, number, number, number][] = [
      [dw, fw, 0, dh / 2 - fw / 2], // top
      [dw, fw, 0, -dh / 2 + fw / 2], // bottom
      [fw, dh - 2 * fw, -dw / 2 + fw / 2, 0], // left
      [fw, dh - 2 * fw, dw / 2 - fw / 2, 0], // right
    ];
    bars.forEach(([bw, bhh, bx, by]) => {
      const bar = box(bw, bhh, 4, mats.metal, "door");
      bar.position.set(bx, by, 0);
      pane.add(bar);
    });
  };

  if (door.type === "sliding") {
    // two overlapping panels; open = slide apart horizontally
    for (let j = 0; j < 2; j++) {
      const cx = baseX + (j === 0 ? gap + dw / 2 : w - gap - dw / 2);
      const panel = new THREE.Group();
      panel.position.set(cx, y0 + gap, d + thk / 2 + gap + (j === 1 ? thk + 5 : 0));
      const p = box(dw, dh, thk, doorMat, "door");
      p.position.set(0, dh / 2, 0);
      p.userData.panelKey = `door:${colId}:${j}`;
      if (door.material === "glass") addGlassFrame(p);
      panel.add(p);
      const hb = handle(26, "v");
      hb.position.set(j === 0 ? dw / 2 - 20 : -(dw / 2 - 20), dh / 2, thk / 2 + 8);
      panel.add(hb);
      wg.add(panel);
      doors.push({ node: panel, base: cx, sign: j === 0 ? -1 : 1, cur: 0, mode: "slide", dist: dw * 0.72 });
    }
    return;
  }

  for (let j = 0; j < count; j++) {
    const hingeLeft = count === 1 ? door.swing === "left" : j === 0;
    let x1: number;
    if (count === 2) x1 = j === 0 ? gap : w / 2 + gap / 2;
    else x1 = door.style === "inset" ? S.bodyThk + gap : gap;
    const zFront = door.style === "inset" ? d - thk / 2 - 2 : d + thk / 2 + gap;
    const pivot = new THREE.Group();
    pivot.position.set(baseX + (hingeLeft ? x1 : x1 + dw), y0 + (door.style === "inset" ? S.bodyThk + gap : gap), zFront);
    const dp = box(dw, dh, thk, doorMat, "door");
    dp.position.set(hingeLeft ? dw / 2 : -dw / 2, dh / 2, 0);
    dp.userData.panelKey = `door:${colId}:${j}`;
    if (door.material === "glass") addGlassFrame(dp);
    pivot.add(dp);
    if (door.hasHandle) {
      const hb = handle(Math.min(220, dh * 0.4), "v");
      const hy = door.handlePos === "top" ? dh - 130 : door.handlePos === "bottom" ? 130 : dh / 2;
      hb.position.set(hingeLeft ? dw - 34 : -(dw - 34), hy, thk / 2 + 10);
      pivot.add(hb);
    }
    wg.add(pivot);
    doors.push({ node: pivot, base: 0, sign: hingeLeft ? -1 : 1, cur: 0, mode: "swing", dist: 0 });
  }
}

/**
 * Full-height doors on a STACKED cabinet — drawn once at cabinet level so one
 * door spans all boxes (y=0 → fullH in carcass space).
 */
function buildFullDoors3D(
  cab: Cabinet,
  S: Settings,
  w: number,
  d: number,
  fullH: number,
  wg: THREE.Group,
  doors: DoorAnim[],
  T: number,
) {
  const gap = S.doorGap;
  const ply = plyMaterialOf(S, cab);
  // cabinet-level full door (Boxes control) — one door/pair covering whole width,
  // with left/right/double support
  if (cab.fullDoor && cab.fullDoor !== "off") {
    const fd = cab.fullDoor as string;
    const isGlass = fd.startsWith("glass");
    const suffix = fd.includes("-") ? fd.split("-")[1] : "";
    const type: DoorSpec["type"] = suffix === "double" ? "double" : suffix === "left" || suffix === "right" ? "single" : (cab.width > 620 ? "double" : "single");
    const swing: DoorSpec["swing"] = suffix === "right" ? "right" : "left";
    const door: DoorSpec = {
      type,
      style: "overlay",
      swing,
      material: isGlass ? "glass" : "mdf",
      finish: S.mdfFinish,
      mdfThk: S.mdfThk,
      hingeBrand: "Universal 35mm",
      hasHandle: true,
      handlePos: "center",
      full: true,
      hingeCount: cab.fullDoorHinges,
      hOverride: cab.fullDoorHOverride != null && cab.fullDoorHOverride > 0 ? cab.fullDoorHOverride : undefined,
      wOverride: cab.fullDoorWOverride != null && cab.fullDoorWOverride > 0 ? cab.fullDoorWOverride : undefined,
    };
    buildDoor3D(S, w, w / 2, d, 0, fullH, door, wg, doors, T, gap, ply);
    return;
  }
  cab.rows.forEach((r) => {
    const lays = columnLayout(cab, r, S);
    lays.forEach((lay) => {
      const col = lay.col;
      if (!col.door?.full || col.fixed) return;
      const allHidden3D = col.drawers.length > 0 && col.drawers.every((dd) => dd.hidden);
      if (!(col.drawers.length === 0 || allHidden3D)) return;
      const faceW = lays.length === 1 ? w : columnFaceWidth(cab, lay, S);
      const faceCx = lays.length === 1 ? w / 2 : T + lay.x + lay.w / 2;
      buildDoor3D(S, faceW, faceCx, d, 0, fullH, col.door, wg, doors, T, gap, ply, col.id);
    });
  });
}




function handle(len: number, orient: "h" | "v"): THREE.Group {
  const g = new THREE.Group();
  const r = 6;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.max(30, len), 14), mats.metal);
  grip.castShadow = true;
  grip.userData.tag = "handle";
  if (orient === "h") grip.rotation.z = Math.PI / 2;
  const p1 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 18, 10), mats.metal);
  p1.rotation.x = Math.PI / 2;
  p1.userData.tag = "handle";
  const p2 = p1.clone();
  const off = Math.max(30, len) / 2 - 12;
  if (orient === "h") {
    p1.position.set(-off, 0, -8);
    p2.position.set(off, 0, -8);
  } else {
    p1.position.set(0, -off, -8);
    p2.position.set(0, off, -8);
  }
  g.add(p1, p2, grip);
  return g;
}

/* ---- corner ---- */
function buildCorner3D(cab: Cabinet, S: Settings, grp: THREE.Group, doors: DoorAnim[], ply: PlywoodMaterial) {
  const T = S.bodyThk;
  const kick = kickH(cab, S);
  const BH = cab.height - kick;
  const W = cab.width;
  const D = cab.depth;
  const K = Math.min(220, Math.round(Math.min(W, D) * 0.32));
  const gap = S.doorGap;
  const Ld = Math.hypot(W - K, D - K);
  const pts: [number, number][] = [
    [0, 0],
    [W, 0],
    [W, -K],
    [K, -D],
    [0, -D],
  ];
  const insetPoly = (inset: number): [number, number][] => {
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
    const cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    return pts.map(([x, z]) => {
      const dx = cx - x;
      const dz = cz - z;
      const l = Math.hypot(dx, dz);
      return [x + (dx / l) * inset, z + (dz / l) * inset] as [number, number];
    });
  };
  const plate = (y: number, th: number, tag: Tag, inset = 0) => {
    const sh = inset ? insetPoly(inset) : pts;
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(sh.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: th, bevelEnabled: false });
    const m = new THREE.Mesh(geo, woodMat(W, D, ply, false, true));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y + th;
    m.userData.tag = tag;
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
  };
  plate(kick, T, "carcass");
  if (cab.type === "cornerWall") plate(kick + BH - T, T, "carcass");

  const bR = box(W, BH, T, woodMat(W, BH, ply), "carcass");
  bR.position.set(W / 2, kick + BH / 2, T / 2);
  grp.add(bR);
  const bL = box(T, BH, D, woodMat(D, BH, ply), "carcass");
  bL.position.set(T / 2, kick + BH / 2, -D / 2);
  grp.add(bL);
  const wingA = box(T, BH, K, woodMat(K, BH, ply), "carcass");
  wingA.position.set(W - T / 2, kick + BH / 2, -K / 2);
  grp.add(wingA);
  const wingB = box(K, BH, T, woodMat(K, BH, ply), "carcass");
  wingB.position.set(K / 2, kick + BH / 2, -D + T / 2);
  grp.add(wingB);

  cab.rows.forEach((r) => {
    const col = r.columns[0];
    if (!col) return;
    for (let k = 0; k < col.shelves; k++) {
      const sy = kick + (r.h * (k + 1)) / (col.shelves + 1);
      const sh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(new THREE.Shape(insetPoly(T + 4).map(([x, z]) => new THREE.Vector2(x, -z))), { depth: T, bevelEnabled: false }),
        woodMat(W - 2 * T, D - 2 * T, ply, false, true),
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = sy + T;
      sh.castShadow = true;
      sh.receiveShadow = true;
      sh.userData.tag = "shelf";
      grp.add(sh);
    }
    if (!col.door) return;
    const dh = r.h - 2 * gap;
    const dw = Ld - 2 * gap;
    const thk = col.door.material === "mdf" ? col.door.mdfThk || S.mdfThk : S.bodyThk;
    const a = new THREE.Vector3(W, 0, -K);
    const b = new THREE.Vector3(K, 0, -D);
    const v = b.clone().sub(a);
    const ang = Math.atan2(-v.z, v.x);
    const n = new THREE.Vector3(-v.z, 0, v.x).normalize();
    const off = thk / 2 + gap;
    const pivot = new THREE.Group();
    pivot.position.set(a.x + n.x * off, kick + gap, a.z + n.z * off);
    pivot.rotation.y = ang;
    const door = box(dw, dh, thk, col.door.material === "glass" ? mats.glass : col.door.material === "mdf" ? mats.mdf : woodMat(dw, dh, ply), "door");
    door.position.set(dw / 2, dh / 2, 0);
    pivot.add(door);
    const hb = handle(Math.min(220, dh * 0.4), "v");
    hb.position.set(dw - 34, dh - 130, thk / 2 + 10);
    pivot.add(hb);
    grp.add(pivot);
    doors.push({ node: pivot, base: ang, sign: -1, cur: 0, mode: "swing", dist: 0 });
  });
}

/* ---- dims ---- */
function buildDims(cab: Cabinet, S: Settings, dims: THREE.Group) {
  const H = cab.height;
  const W = cab.width;
  const D = cab.depth;
  dims.add(dimLine(new THREE.Vector3(0, H + 130, 60), new THREE.Vector3(W, H + 130, 60), `${W}`));
  dims.add(dimLine(new THREE.Vector3(W + 150, 0, 60), new THREE.Vector3(W + 150, H, 60), `${H}`));
  dims.add(dimLine(new THREE.Vector3(-150, 40, 0), new THREE.Vector3(-150, 40, -D), `${D}`));
  const kick = hasKick(cab, S) ? S.kickHeight : 0;
  if (kick > 0) {
    const kickColor = activeViewerTheme === "light" ? "#0369a1" : "#7dd3fc";
    const sp = textSprite(`kick ${S.kickHeight}`, kickColor);
    sp.position.set(-280, kick / 2, 120);
    dims.add(sp);
  }
}

/** raw project panel — a standing W×H×thk box (grain vertical on the face) */
function buildPanel3D(pn: PanelItem, S: Settings): THREE.Group {
  const g = new THREE.Group();
  // clamp non-finite values (NaN geometry would poison the scene bounding box)
  const w = Number.isFinite(pn.w) ? pn.w : 5;
  const h = Number.isFinite(pn.h) ? pn.h : 5;
  const t = Number.isFinite(pn.thk) ? pn.thk : 0;
  // same rules as generatePanelParts: 0 = auto · unknown material = plywood
  const mat = pn.material ?? "plywood";
  const thk = t > 0 ? t : mat === "mdf" ? S.mdfThk : mat === "back" ? S.backThk : S.bodyThk;
  const W = Math.max(5, w);
  const H = Math.max(5, h);
  let mat3: THREE.Material;
  if (mat === "plywood") {
    const ply = plyMaterialById(S, pn.matId ?? null);
    mat3 = ply && ply.solid ? plyBoxMat(ply) : woodMat(W, H, ply, true);
  } else if (mat === "back") {
    mat3 = new THREE.MeshStandardMaterial({ color: "#5d6b52", roughness: 0.9, metalness: 0.02 });
  } else {
    const finish = pn.finish ?? S.mdfFinish ?? "white";
    mat3 =
      finish === "oak"
        ? woodMat(W, H, OAK_MDF_PLY, true)
        : new THREE.MeshStandardMaterial({ color: S.colorMdf, roughness: 0.55, metalness: 0.02 });
  }
  const m = box(W, H, thk, mat3, "panel");
  // stands on the floor, floating 60mm in front of the cabinet wall plane so
  // it reads as a separate object
  m.position.set(W / 2, H / 2, thk / 2 + 60);
  g.add(m);
  // geometry is in mm — scale to metres like every cabinet group, so the panel
  // is the same size as the cut part instead of 1000× too big (which inflated
  // the scene bounding box and broke the camera framing)
  g.scale.setScalar(0.001);
  return g;
}

/* ================= viewer ================= */

const _tmpVec = new THREE.Vector3();
const _tmpWorld = new THREE.Vector3();
const _tmpOff = new THREE.Vector3();
const _tmpBox = new THREE.Box3();

let cachedIsSoftwareGl: boolean | null = null;
function detectSoftwareGl(): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  if (typeof document === "undefined") {
    cachedIsSoftwareGl = false;
    return false;
  }
  try {
    const cv = document.createElement("canvas");
    const gl = cv.getContext("webgl2") || cv.getContext("webgl");
    if (!gl) {
      cachedIsSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    cachedIsSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    cachedIsSoftwareGl = false;
  }
  return cachedIsSoftwareGl;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  g.addColorStop(0, "rgba(0,0,0,0.52)");
  g.addColorStop(0.55, "rgba(0,0,0,0.22)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type CameraPreset = "iso" | "top" | "front" | "back" | "side" | "left" | "reset";

export interface ViewerOptions {
  spacing: number;
  showDims: boolean;
  followLayout?: boolean;
  /** raw project panels — standing boxes on the floor (auto-flow after the row) */
  panels?: PanelItem[];
  /** Multi-wall Room Mode architectural walls, countertops & fillers */
  room?: RoomConfig | null;
  onContextLost?: (lost: boolean) => void;
}

export class CabinetViewer {
  private renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private ro: ResizeObserver;
  private raf = 0;
  private resizeTimer = 0;
  private afterDrawTimer = 0;
  private renderBusy = false;
  private renderDirty = false;
  private isSoftwareGl: boolean;
  private quality: "default" | "light";
  private pixelRatio = 1;
  private lastTickTs = 0;
  private container: HTMLElement;
  private built: BuiltCabinet[] = [];
  private builtWrap = new THREE.Group();
  private roomGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();
  private selectedCabId: string | null = null;
  private selectedPanelKey: string | null = null;
  private selectedWallId: string | null = null;
  private selectedOpeningId: string | null = null;
  private contactShadow: THREE.Mesh;
  private envTex: THREE.Texture | null = null;
  private camTransition: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  /** raw project panels — standing boxes on the floor (auto-flow after the row) */
  private panelGroups: THREE.Group[] = [];
  private center = new THREE.Vector3(1.5, 0.45, 0);
  private radius = 2.2;
  private hemiLight: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private groundMesh: THREE.Mesh;
  private gridLight: THREE.GridHelper;
  private gridDark: THREE.GridHelper;
  private theme: "light" | "dark" =
    typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light";
  private lastW = 0;
  private lastH = 0;
  private lastDimsData: { cab: Cabinet; S: Settings }[] = [];
  doorsOpen = false;
  drawersOpen = false;
  /** target explode scale (0 assembled … 1 exploded) */
  private explodedTarget = 0;
  /** current damped explode scale (0..1) */
  private explodedK = 0;
  /** dimension-overlay on/off, restored when leaving the exploded state */
  private dimsFlag = true;
  layerVis: Record<Tag, boolean> = { carcass: true, door: true, drawer: true, shelf: true, back: true, handle: true, kick: true, panel: true };
  private disposed = false;
  private visible = true;
  private contextLost = false;
  private io: IntersectionObserver | null = null;
  private onContextLostCb?: (lost: boolean) => void;
  private handleVisibilityChange = () => {
    if (!document.hidden) this.requestRender();
  };
  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.onContextLostCb?.(true);
  };
  private handleContextRestored = () => {
    this.contextLost = false;
    this.onContextLostCb?.(false);
    this.requestRender();
  };

  private requestRender = () => {
    if (this.disposed || this.contextLost || !this.visible || document.hidden) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    if (this.raf) return;
    this.raf = requestAnimationFrame(this.tick);
  };

  constructor(container: HTMLElement, quality: "default" | "light" = "default", onContextLost?: (lost: boolean) => void) {
    this.container = container;
    this.onContextLostCb = onContextLost;
    this.quality = quality;
    this.isSoftwareGl = detectSoftwareGl();
    this.pixelRatio = this.getRenderPixelRatio();
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 500;
    this.lastW = w;
    this.lastH = h;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.display = "block";
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.domElement.addEventListener("webglcontextlost", this.handleContextLost);
    this.renderer.domElement.addEventListener("webglcontextrestored", this.handleContextRestored);
    container.appendChild(this.renderer.domElement);

    activeViewerTheme = this.theme;
    const isDark = this.theme === "dark";

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(isDark ? "#080d16" : "#c0ccda");
    this.scene.fog = new THREE.Fog(isDark ? "#080d16" : "#c0ccda", 26, 70);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envTex = pmrem.fromScene(roomEnv, 0.04).texture;
      this.scene.environment = this.envTex;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      // ignore if headless GL lacks PMREM support
    }

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.02, 200);
    this.camera.position.set(2.6, 1.6, 3.4);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.rotateSpeed = 0.9;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.9;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.015;
    this.controls.minDistance = 0.25;
    this.controls.maxDistance = 55;
    this.controls.target.set(0.8, 0.45, 0);
    this.controls.addEventListener("start", () => {
      this.camTransition = null;
    });
    this.controls.addEventListener("change", this.requestRender);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);

    this.hemiLight = new THREE.HemisphereLight(
      isDark ? "#dbe7ff" : "#ffffff",
      isDark ? "#1a130b" : "#d6cbbd",
      isDark ? 0.95 : 1.08,
    );
    this.scene.add(this.hemiLight);
    this.dirLight = new THREE.DirectionalLight(isDark ? "#fff1dc" : "#fffaf0", isDark ? 2.0 : 1.75);
    this.dirLight.castShadow = !this.isSoftwareGl;
    const shadowResolution = quality === "light" ? 1024 : 2048;
    this.dirLight.shadow.mapSize.set(shadowResolution, shadowResolution);
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.02;
    this.scene.add(this.dirLight, this.dirLight.target);
    this.fillLight = new THREE.DirectionalLight(isDark ? "#95b4ff" : "#dbeafe", isDark ? 0.55 : 0.48);
    this.fillLight.position.set(-4, 3, -5);
    this.scene.add(this.fillLight);

    this.groundMesh = new THREE.Mesh(
      new THREE.CircleGeometry(45, 64),
      new THREE.MeshStandardMaterial({ color: isDark ? "#0b121e" : "#d0d9e4", roughness: 0.96, metalness: 0.02 }),
    );
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    const shadowTex = createContactShadowTexture();
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: isDark ? 0.48 : 0.24, depthWrite: false }),
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.001;
    this.scene.add(this.contactShadow);

    this.gridLight = new THREE.GridHelper(45, 90, "#c5d1e0", "#dde5ef");
    (this.gridLight.material as THREE.Material).transparent = true;
    (this.gridLight.material as THREE.Material).opacity = 0.72;
    this.gridLight.position.y = 0.002;
    this.gridLight.visible = !isDark;
    this.scene.add(this.gridLight);

    this.gridDark = new THREE.GridHelper(45, 90, "#1c2b44", "#111c2e");
    (this.gridDark.material as THREE.Material).transparent = true;
    (this.gridDark.material as THREE.Material).opacity = 0.5;
    this.gridDark.position.y = 0.002;
    this.gridDark.visible = isDark;
    this.scene.add(this.gridDark);

    this.scene.add(this.builtWrap);
    this.scene.add(this.roomGroup);
    this.scene.add(this.selectionGroup);

    this.ro = new ResizeObserver(() => {
      if (this.resizeTimer || this.disposed) return;
      this.resizeTimer = window.setTimeout(() => {
        this.resizeTimer = 0;
        if (!this.disposed) this.resize();
      }, 0);
    });
    this.ro.observe(container);

    // only render while the canvas is actually on screen
    this.io = new IntersectionObserver((es) => {
      this.visible = es.some((e) => e.isIntersecting);
      if (this.visible) this.requestRender();
    }, { threshold: 0.01 });
    this.io.observe(container);
    this.requestRender();
  }

  setTheme(theme: "light" | "dark") {
    if (this.disposed || this.theme === theme) return;
    this.theme = theme;
    activeViewerTheme = theme;
    const isDark = theme === "dark";

    this.scene.background = new THREE.Color(isDark ? "#080d16" : "#c0ccda");
    this.scene.fog = new THREE.Fog(isDark ? "#080d16" : "#c0ccda", 26, 70);
    this.hemiLight.color.set(isDark ? "#dbe7ff" : "#ffffff");
    this.hemiLight.groundColor.set(isDark ? "#1a130b" : "#d6cbbd");
    this.hemiLight.intensity = isDark ? 0.95 : 1.08;
    this.dirLight.color.set(isDark ? "#fff1dc" : "#fffaf0");
    this.dirLight.intensity = isDark ? 2.0 : 1.75;
    this.fillLight.color.set(isDark ? "#95b4ff" : "#dbeafe");
    this.fillLight.intensity = isDark ? 0.55 : 0.48;
    (this.groundMesh.material as THREE.MeshStandardMaterial).color.set(isDark ? "#0b121e" : "#d0d9e4");
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = isDark ? 0.48 : 0.24;
    this.gridLight.visible = !isDark;
    this.gridDark.visible = isDark;

    // Refresh dimension sprites cleanly for the active theme
    this.built.forEach((b, idx) => {
      const payload = this.lastDimsData[idx];
      if (!payload) return;
      b.dims.children.forEach((c) => disposeObject(c));
      b.dims.clear();
      buildDims(payload.cab, payload.S, b.dims);
      b.dims.visible = this.explodedK > 0.01 ? false : this.dimsFlag;
    });
    this.refreshSelectionHighlight();
    this.requestRender();
  }

  private afterDraw(cb: () => void) {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === "function") {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.afterDrawTimer = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.afterDrawTimer = window.setTimeout(cb, 80);
          }
        };
        this.afterDrawTimer = window.setTimeout(poll, 5);
        return;
      }
    } catch {}
    this.afterDrawTimer = window.setTimeout(cb, 80);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.disposed || this.contextLost || !this.visible || document.hidden) return;
    this.renderBusy = true;
    this.renderDirty = false;
    const dt = this.lastTickTs > 0 ? Math.min(0.1, Math.max(0.001, (now - this.lastTickTs) / 1000)) : 1 / 60;
    this.lastTickTs = now;

    let animating = false;

    if (this.camTransition) {
      const lambda = 10;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camTransition.pos.x, lambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camTransition.pos.y, lambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camTransition.pos.z, lambda, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camTransition.target.x, lambda, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camTransition.target.y, lambda, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camTransition.target.z, lambda, dt);
      if (
        this.camera.position.distanceTo(this.camTransition.pos) < 0.004 &&
        this.controls.target.distanceTo(this.camTransition.target) < 0.004
      ) {
        this.camera.position.copy(this.camTransition.pos);
        this.controls.target.copy(this.camTransition.target);
        this.camTransition = null;
      } else {
        animating = true;
      }
    }

    if (Math.abs(this.explodedTarget - this.explodedK) > 0.002) {
      const nextK = THREE.MathUtils.damp(this.explodedK, this.explodedTarget, 10, dt);
      this.applyExplodedPositions(nextK);
      animating = true;
    } else if (this.explodedK !== this.explodedTarget) {
      this.applyExplodedPositions(this.explodedTarget);
    }

    this.controls.update();

    this.built.forEach((b) => {
      b.doors.forEach((d) => {
        const target = this.doorsOpen ? 1 : 0;
        if (Math.abs(target - d.cur) > 0.001) {
          d.cur = THREE.MathUtils.damp(d.cur, target, 9, dt);
          animating = true;
        } else {
          d.cur = target;
        }
        if (d.mode === "swing") d.node.rotation.y = d.base + d.sign * d.cur * OPEN_ANGLE;
        else d.node.position.x = d.base + d.sign * d.cur * d.dist;
      });
      b.drawers.forEach((dr) => {
        const target = this.drawersOpen ? 1 : 0;
        if (Math.abs(target - dr.cur) > 0.001) {
          dr.cur = THREE.MathUtils.damp(dr.cur, target, 9, dt);
          animating = true;
        } else {
          dr.cur = target;
        }
        dr.node.position.z = dr.baseZ + dr.cur * dr.dist;
      });
    });

    this.renderer.render(this.scene, this.camera);

    const finish = () => {
      this.renderBusy = false;
      if (animating || this.renderDirty) this.requestRender();
    };
    if (this.isSoftwareGl) this.afterDraw(finish);
    else finish();
  };

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w < 1 || h < 1) return;
    const pixelRatio = this.getRenderPixelRatio();
    if (w === this.lastW && h === this.lastH && pixelRatio === this.pixelRatio) return;
    this.lastW = w;
    this.lastH = h;
    if (pixelRatio !== this.pixelRatio) {
      this.pixelRatio = pixelRatio;
      this.renderer.setPixelRatio(pixelRatio);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.requestRender();
  }

  private getRenderPixelRatio() {
    const minPixelRatio = 2;
    const maxPixelRatio = this.isSoftwareGl ? 2 : this.quality === "light" ? 2.5 : 3;
    return Math.min(Math.max(window.devicePixelRatio || 1, minPixelRatio), maxPixelRatio);
  }

  setData(cabs: Cabinet[], S: Settings, opts: ViewerOptions) {
    activeViewerTheme = this.theme;
    woodOpacity = clampOp(S.opacityPlywood); // carcass panels use the plywood texture
    mats = m(S);
    this.dimsFlag = opts.showDims;
    if (opts.onContextLost) this.onContextLostCb = opts.onContextLost;
    // fresh meshes → the explode base positions are re-captured on the next
    // setExploded call (callers re-apply their state right after setData)
    this.explodedK = 0;
    this.built.forEach((b) => disposeObject(b.group));
    this.built = [];
    this.lastDimsData = [];
    this.panelGroups.forEach((g) => disposeObject(g));
    this.panelGroups = [];
    this.builtWrap.clear();

    const spacing = isFinite(opts.spacing) ? opts.spacing : 0;
    const laid = (cab: Cabinet) =>
      opts.followLayout && !!cab.layout && Number.isFinite(cab.layout.x) && Number.isFinite(cab.layout.y);
    let x = 0;
    cabs.forEach((cab) => {
      if (laid(cab)) {
        const q = Number.isFinite(cab.qty) ? Math.max(1, Math.ceil(cab.qty || 1)) : 1;
        x = Math.max(x, cab.layout!.x + q * (cab.width + spacing));
      }
    });
    cabs.forEach((cab) => {
      const q = Math.max(1, cab.qty || 1);
      for (let i = 0; i < q; i++) {
        const bc = buildCabinetGroup(cab, cabinetDisplaySettings(cab, S));
        bc.group.scale.setScalar(0.001);
        const rotDeg = cab.plan?.rotDeg && Number.isFinite(cab.plan.rotDeg) ? cab.plan.rotDeg : 0;
        if (opts.room) {
          const theta = THREE.MathUtils.degToRad(rotDeg);
          const cos = Math.cos(theta);
          const sin = Math.sin(theta);
          const corners: [number, number][] = [
            [0, 0],
            [cab.width, 0],
            [0, -cab.depth],
            [cab.width, -cab.depth],
          ];
          let minLx = Infinity;
          let minLz = Infinity;
          for (const [lx, lz] of corners) {
            const rx = lx * cos + lz * sin;
            const rz = -lx * sin + lz * cos;
            if (rx < minLx) minLx = rx;
            if (rz < minLz) minLz = rz;
          }
          const baseX = Number.isFinite(cab.plan?.x) ? cab.plan!.x : laid(cab) ? cab.layout!.x : x;
          const baseZ = Number.isFinite(cab.plan?.z) ? cab.plan!.z : 0;
          const baseY = laid(cab) ? cab.layout!.y : 0;
          bc.group.rotation.y = theta;
          bc.group.position.x = (baseX + i * (cab.width + spacing) - minLx) / 1000;
          bc.group.position.y = baseY / 1000;
          bc.group.position.z = (baseZ - minLz) / 1000;
          if (!Number.isFinite(cab.plan?.x) && !laid(cab)) x += cab.width + spacing;
        } else {
          if (laid(cab)) {
            bc.group.position.x = (cab.layout!.x + i * (cab.width + spacing)) / 1000;
            bc.group.position.y = cab.layout!.y / 1000;
          } else {
            bc.group.position.x = x / 1000;
            bc.group.position.y = 0;
            x += cab.width + spacing;
          }
          bc.group.position.z = (Number.isFinite(cab.plan?.z) ? cab.plan!.z : 0) / 1000;
          if (rotDeg) {
            bc.group.rotation.y = -THREE.MathUtils.degToRad(rotDeg);
          }
        }
        bc.dims.visible = opts.showDims;
        this.builtWrap.add(bc.group);
        this.built.push(bc);
        this.lastDimsData.push({ cab, S });
        this.applyLayers(bc);
      }
    });

    if (opts.panels && opts.panels.length) {
      let px = x + 80;
      opts.panels.forEach((pn) => {
        if (!pn || !(pn.w > 0) || !(pn.h > 0)) return;
        const grp = buildPanel3D(pn, S);
        const laidP = opts.followLayout && !!pn.layout && Number.isFinite(pn.layout.x) && Number.isFinite(pn.layout.y ?? 0);
        if (laidP) {
          grp.position.x = pn.layout!.x / 1000;
          grp.position.y = (pn.layout!.y ?? 0) / 1000;
        } else {
          grp.position.x = px / 1000;
          px += Math.max(50, pn.w) + 60;
        }
        const pz = pn.plan && Number.isFinite(pn.plan.z) ? pn.plan.z : 0;
        grp.position.z = pz / 1000;
        this.builtWrap.add(grp);
        this.panelGroups.push(grp);
        this.applyVis(grp);
      });
    }

    // Room Mode architectural walls, continuous countertops, cutouts & fillers (non-modelBounds helper group)
    this.roomGroup.children.forEach((c) => disposeObject(c));
    this.roomGroup.clear();
    if (opts.room) {
      buildRoom3D(opts.room, cabs, S, this.roomGroup, this.theme);
    }

    const bbox = _tmpBox.setFromObject(this.builtWrap);
    if (opts.room) {
      const roomBounds = new THREE.Box3().setFromObject(this.roomGroup);
      if (!roomBounds.isEmpty()) bbox.union(roomBounds);
    }
    if (!bbox.isEmpty()) {
      bbox.getCenter(this.center);
      const size = bbox.getSize(_tmpVec);
      this.radius = Math.max(size.x, size.y, size.z, 0.6) / 2;
      const dir = this.camera.position.clone().sub(this.controls.target).normalize();
      this.controls.target.copy(this.center);
      this.camera.position.copy(this.center.clone().addScaledVector(dir, this.radius * 2.6));
      this.dirLight.position.set(this.center.x + this.radius * 1.4, this.radius * 2.6 + 1.2, this.center.z + this.radius * 1.8);
      this.dirLight.target.position.copy(this.center);
      const sc = this.dirLight.shadow.camera;
      sc.left = -this.radius * 1.7;
      sc.right = this.radius * 1.7;
      sc.top = this.radius * 1.7;
      sc.bottom = -this.radius * 1.7;
      sc.far = 60;
      sc.updateProjectionMatrix();

      this.contactShadow.visible = true;
      this.contactShadow.position.set(this.center.x, 0.001, this.center.z);
      this.contactShadow.scale.set(Math.max(1.2, size.x * 1.55), Math.max(1.2, size.z * 1.9), 1);
    } else {
      this.contactShadow.visible = false;
    }
    this.refreshSelectionHighlight();
    this.requestRender();
  }

  setSelectedCabinet(cabId: string | null) {
    if (this.selectedCabId === cabId) return;
    this.selectedCabId = cabId;
    this.refreshSelectionHighlight();
    this.requestRender();
  }

  setSelectedPanel(cabId: string | null, panelKey: string | null) {
    if (this.selectedCabId === cabId && this.selectedPanelKey === panelKey) return;
    this.selectedCabId = cabId;
    this.selectedPanelKey = panelKey;
    this.refreshSelectionHighlight();
    this.requestRender();
  }

  setSelectedRoomItem(wallId: string | null, openingId: string | null) {
    if (this.selectedWallId === wallId && this.selectedOpeningId === openingId) return;
    this.selectedWallId = wallId;
    this.selectedOpeningId = openingId;
    this.refreshSelectionHighlight();
    this.requestRender();
  }

  private refreshSelectionHighlight() {
    this.selectionGroup.children.forEach((child) => disposeObject(child));
    this.selectionGroup.clear();
    const isLight = this.theme === "light";
    const selColor = isLight ? "#0284c7" : "#38bdf8";
    const panelColor = isLight ? "#c2590b" : "#fb923c";

    if (this.selectedCabId) {
      this.built.forEach((b) => {
        if (b.group.userData?.cabId !== this.selectedCabId) return;
        const box3 = new THREE.Box3().setFromObject(b.group);
        if (!box3.isEmpty()) {
          const helper = new THREE.Box3Helper(box3, new THREE.Color(selColor));
          (helper.material as THREE.LineBasicMaterial).transparent = true;
          (helper.material as THREE.LineBasicMaterial).opacity = 0.88;
          this.selectionGroup.add(helper);
        }
        if (this.selectedPanelKey) {
          b.group.updateWorldMatrix(true, true);
          b.group.traverse((obj) => {
            if (obj.userData?.panelKey !== this.selectedPanelKey) return;
            const pBox = new THREE.Box3().setFromObject(obj);
            if (pBox.isEmpty()) return;
            pBox.expandByScalar(0.004);
            const pHelp = new THREE.Box3Helper(pBox, new THREE.Color(panelColor));
            (pHelp.material as THREE.LineBasicMaterial).transparent = true;
            (pHelp.material as THREE.LineBasicMaterial).opacity = 0.98;
            this.selectionGroup.add(pHelp);
          });
        }
      });
    }

    if (this.selectedWallId || this.selectedOpeningId) {
      this.roomGroup.updateWorldMatrix(true, true);
      this.roomGroup.traverse((obj) => {
        const matchOpening = this.selectedOpeningId && obj.userData?.openingId === this.selectedOpeningId;
        const matchWall = !this.selectedOpeningId && this.selectedWallId && obj.userData?.wallId === this.selectedWallId && !obj.userData?.openingId;
        if (!matchOpening && !matchWall) return;
        const box3 = new THREE.Box3().setFromObject(obj);
        if (box3.isEmpty()) return;
        box3.expandByScalar(0.005);
        const helper = new THREE.Box3Helper(box3, new THREE.Color(matchOpening ? panelColor : selColor));
        (helper.material as THREE.LineBasicMaterial).transparent = true;
        (helper.material as THREE.LineBasicMaterial).opacity = 0.9;
        this.selectionGroup.add(helper);
      });
    }
  }

  setShowDims(v: boolean) {
    this.dimsFlag = v;
    this.built.forEach((b) => (b.dims.visible = this.explodedK > 0.01 ? false : v));
    this.requestRender();
  }

  private applyLayers(bc: BuiltCabinet) {
    bc.group.traverse((o) => {
      const tag = (o as THREE.Mesh).userData?.tag as Tag | undefined;
      if (tag && tag in this.layerVis) o.visible = this.layerVis[tag];
    });
  }

  private applyVis(root: THREE.Object3D) {
    root.traverse((o) => {
      const tag = (o as THREE.Mesh).userData?.tag as Tag | undefined;
      if (tag && tag in this.layerVis) o.visible = this.layerVis[tag];
    });
  }

  setLayer(tag: string, vis: boolean) {
    this.layerVis[tag as Tag] = vis;
    this.built.forEach((b) => this.applyLayers(b));
    this.panelGroups.forEach((g) => this.applyVis(g));
    this.requestRender();
  }

  setDoorsOpen(open: boolean) {
    this.doorsOpen = open;
    this.requestRender();
  }

  setDrawersOpen(open: boolean) {
    this.drawersOpen = open;
    this.requestRender();
  }

  setView(preset: CameraPreset) {
    const dirs: Record<CameraPreset, THREE.Vector3> = {
      iso: new THREE.Vector3(1.15, 0.8, 1.45),
      top: new THREE.Vector3(0.02, 1, 0.02),
      front: new THREE.Vector3(0, 0.16, 1.6),
      back: new THREE.Vector3(0, 0.2, -1.6),
      side: new THREE.Vector3(1.6, 0.24, 0.02),
      left: new THREE.Vector3(-1.6, 0.24, 0.02),
      reset: new THREE.Vector3(1.15, 0.8, 1.45),
    };
    const d = dirs[preset].clone().normalize();
    const dist = preset === "top" ? this.radius * 2.9 : this.radius * 2.6;
    const goalPos = this.center.clone().addScaledVector(d, dist);
    if (this.isSoftwareGl) {
      this.controls.target.copy(this.center);
      this.camera.position.copy(goalPos);
      this.controls.update();
      this.camTransition = null;
    } else {
      this.camTransition = { pos: goalPos, target: this.center.clone() };
    }
    this.requestRender();
  }

  /**
   * Explode / re-assemble every built cabinet (scale 0 = assembled, 1 = fully
   * exploded). Smoothly damped in tick() when animated, or snapped when already equal.
   */
  setExploded(scale: number) {
    const k = Math.max(0, Math.min(1, scale));
    this.explodedTarget = k;
    if (this.isSoftwareGl || Math.abs(k - this.explodedK) < 0.002) {
      this.applyExplodedPositions(k);
    }
    this.requestRender();
  }

  private applyExplodedPositions(scale: number) {
    const k = Math.max(0, Math.min(1, scale));
    const entering = k > 0.01 && this.explodedK <= 0.01;
    const leaving = k <= 0.01 && this.explodedK > 0.01;
    this.built.forEach((b) => {
      const W = Math.max(1, b.width);
      const H = Math.max(1, b.height);
      const D = Math.max(1, b.depth);
      b.group.updateWorldMatrix(true, true);
      b.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const tag = mesh.userData?.tag as Tag | undefined;
        if (!tag || tag === "panel") return;
        if (mesh.userData.basePos === undefined) mesh.userData.basePos = mesh.position.clone();
        const base = mesh.userData.basePos as THREE.Vector3;
        let gw = 0;
        if (mesh.geometry) {
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          const bb = mesh.geometry.boundingBox;
          if (bb) gw = bb.max.x - bb.min.x;
        }
        const worldY = o.getWorldPosition(_tmpWorld).y;
        const relY = THREE.MathUtils.clamp((worldY - b.group.position.y) / (H * 0.001), 0, 1);
        _tmpOff.set(0, 0, 0);
        if (tag === "back") _tmpOff.z = -0.45 * D;
        else if (tag === "door") _tmpOff.z = 0.8 * D;
        else if (tag === "handle") _tmpOff.z = 0.85 * D;
        else if (tag === "drawer") _tmpOff.z = 1.0 * D;
        else if (tag === "kick") _tmpOff.z = 0.55 * D;
        else if (tag === "shelf") {
          _tmpOff.y = 0.1 * H;
          _tmpOff.z = 0.3 * D;
        } else if (tag === "carcass") {
          if (gw <= 26 && (base.x < W * 0.1 || base.x > W * 0.9)) {
            _tmpOff.x = base.x < W / 2 ? -0.3 * W : 0.3 * W;
          } else if (gw <= 26) {
            _tmpOff.y = 0.25 * H;
            _tmpOff.z = 0.3 * D;
          } else if (base.y < 40) {
            _tmpOff.y = -0.16 * H;
          } else {
            _tmpOff.y = 0.3 * H * (0.35 + 0.65 * relY);
          }
        }
        mesh.position.copy(base).addScaledVector(_tmpOff, k);
      });
      if (b.dims) b.dims.visible = k <= 0.01 ? this.dimsFlag : false;
    });
    this.explodedK = k;
    if (entering || leaving) this.reframe();
    this.refreshSelectionHighlight();
  }

  /** re-fit camera target + framing to the current physical bounds */
  reframe() {
    const bbox = modelBounds(this.builtWrap);
    if (!bbox.isEmpty()) {
      bbox.getCenter(this.center);
      const size = bbox.getSize(_tmpVec);
      this.radius = Math.max(size.x, size.y, size.z, 0.6) / 2;
      this.dirLight.position.set(this.center.x + this.radius * 1.4, this.radius * 2.6 + 1.2, this.center.z + this.radius * 1.8);
      this.dirLight.target.position.copy(this.center);
    }
    this.controls.target.copy(this.center);
    this.requestRender();
  }

  /**
   * Headless screenshot: re-renders the scene synchronously and captures the
   * canvas in the SAME task (works without preserveDrawingBuffer).
   */
  snapshot(mime = "image/jpeg", quality = 0.85): string {
    try {
      this.renderer.render(this.scene, this.camera);
      return this.renderer.domElement.toDataURL(mime, quality);
    } catch {
      return "";
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.resizeTimer);
    clearTimeout(this.afterDrawTimer);
    this.io?.disconnect();
    this.ro.disconnect();
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLost);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.handleContextRestored);
    this.built.forEach((b) => disposeObject(b.group));
    this.panelGroups.forEach((g) => disposeObject(g));
    this.panelGroups = [];
    this.roomGroup.children.forEach((c) => disposeObject(c));
    this.roomGroup.clear();
    this.selectionGroup.children.forEach((c) => disposeObject(c));
    this.selectionGroup.clear();
    disposeObject(this.contactShadow);
    this.envTex?.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function buildRoom3D(room: RoomConfig, cabs: Cabinet[], S: Settings, root: THREE.Group, theme: "light" | "dark") {
  const grp = new THREE.Group();
  grp.scale.setScalar(0.001);
  const walls = room.walls ?? [];
  const wallXs = walls.flatMap((wall) => [wall.x1, wall.x2]);
  const wallZs = walls.flatMap((wall) => [wall.y1, wall.y2]);
  const minX = wallXs.length ? Math.min(0, ...wallXs) : 0;
  const minZ = wallZs.length ? Math.min(0, ...wallZs) : 0;
  const wallWidth = wallXs.length ? Math.max(...wallXs) - minX : 0;
  const wallDepth = wallZs.length ? Math.max(...wallZs) - minZ : 0;
  const floorWidth = wallWidth >= 500 ? wallWidth : 3600;
  const floorDepth = wallDepth >= 500 ? wallDepth : 3000;
  const floorMaxX = wallWidth >= 500 ? Math.max(...wallXs) : minX + floorWidth;
  const floorMaxZ = wallDepth >= 500 ? Math.max(...wallZs) : minZ + floorDepth;
  const floorMat = new THREE.MeshStandardMaterial({
    color: theme === "light" ? "#d5dde8" : "#152033",
    roughness: 0.92,
    metalness: 0.02,
  });

  const closedPoly = detectClosedRoomLoop(walls);
  if (closedPoly && closedPoly.length >= 3) {
    const shape = new THREE.Shape(closedPoly.map((p) => new THREE.Vector2(p.x, -p.y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 8, bevelEnabled: false });
    const floorPoly = new THREE.Mesh(geo, floorMat);
    floorPoly.rotation.x = -Math.PI / 2;
    floorPoly.position.y = -8;
    floorPoly.receiveShadow = true;
    grp.add(floorPoly);
  } else {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(floorWidth, 8, floorDepth), floorMat);
    floor.position.set((minX + floorMaxX) / 2, -4, (minZ + floorMaxZ) / 2);
    floor.receiveShadow = true;
    grp.add(floor);
  }

  if (room.showWallsIn3D) {
    const wallMat = new THREE.MeshStandardMaterial({
      color: theme === "light" ? "#e2e8f0" : "#223047",
      roughness: 0.88,
      metalness: 0.02,
      transparent: true,
      opacity: 0.56,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: theme === "light" ? "#475569" : "#94a3b8",
      roughness: 0.55,
      metalness: 0.08,
    });
    const doorLeafMat = new THREE.MeshStandardMaterial({
      color: theme === "light" ? "#c8a982" : "#9c7b56",
      roughness: 0.65,
      metalness: 0.04,
    });
    const winGlassMat = new THREE.MeshStandardMaterial({
      color: "#7dd3fc",
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });

    const openings = room.openings ?? [];
    for (const w of walls) {
      const { nx, ny, len } = wallUnitAndNormal(w, walls);
      if (len < 20) continue;

      const wallGrp = new THREE.Group();
      const outward = w.thickness / 2 + 2;
      wallGrp.position.set(w.x1 - nx * outward, 0, w.y1 - ny * outward);
      wallGrp.rotation.y = -Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
      wallGrp.userData = { wallId: w.id };

      const wallOpenings = openings
        .filter((op) => op.wallId === w.id)
        .map((op) => ({
          ...op,
          start: Math.max(0, Math.min(len - 40, op.offsetMm)),
          end: Math.max(40, Math.min(len, op.offsetMm + op.widthMm)),
        }))
        .sort((a, b) => a.start - b.start);

      const addWallSeg = (xStart: number, xEnd: number, yBot: number, yTop: number) => {
        const segW = xEnd - xStart;
        const segH = yTop - yBot;
        if (segW < 5 || segH < 5) return;
        const m = new THREE.Mesh(new THREE.BoxGeometry(segW, segH, w.thickness), wallMat);
        m.position.set(xStart + segW / 2, yBot + segH / 2, 0);
        m.receiveShadow = true;
        m.userData = { wallId: w.id };
        wallGrp.add(m);
      };

      let cursor = 0;
      for (const op of wallOpenings) {
        if (op.start > cursor) addWallSeg(cursor, op.start, 0, w.height);
        const opW = Math.max(40, op.end - op.start);
        const opTop = Math.min(w.height, op.sillMm + op.heightMm);
        if (op.sillMm > 5) addWallSeg(op.start, op.end, 0, op.sillMm);
        if (opTop < w.height - 5) addWallSeg(op.start, op.end, opTop, w.height);

        const opGrp = new THREE.Group();
        opGrp.position.set(op.start + opW / 2, op.sillMm, 0);
        opGrp.userData = { wallId: w.id, openingId: op.id };

        // Architectural jambs + header frame
        const jambT = 36;
        const jDepth = w.thickness + 16;
        const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(jambT, op.heightMm, jDepth), frameMat);
        leftJamb.position.set(-opW / 2 + jambT / 2, op.heightMm / 2, 0);
        leftJamb.userData = { wallId: w.id, openingId: op.id };
        const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(jambT, op.heightMm, jDepth), frameMat);
        rightJamb.position.set(opW / 2 - jambT / 2, op.heightMm / 2, 0);
        rightJamb.userData = { wallId: w.id, openingId: op.id };
        const topHead = new THREE.Mesh(new THREE.BoxGeometry(opW, jambT, jDepth), frameMat);
        topHead.position.set(0, op.heightMm - jambT / 2, 0);
        topHead.userData = { wallId: w.id, openingId: op.id };
        opGrp.add(leftJamb, rightJamb, topHead);

        if (op.kind === "window") {
          const sill = new THREE.Mesh(new THREE.BoxGeometry(opW + 40, 32, w.thickness + 36), frameMat);
          sill.position.set(0, 16, 0);
          sill.userData = { wallId: w.id, openingId: op.id };
          const pane = new THREE.Mesh(new THREE.BoxGeometry(Math.max(40, opW - jambT * 2), Math.max(40, op.heightMm - jambT * 2), 18), winGlassMat);
          pane.position.set(0, op.heightMm / 2, 0);
          pane.userData = { wallId: w.id, openingId: op.id };
          const mullion = new THREE.Mesh(new THREE.BoxGeometry(24, Math.max(40, op.heightMm - jambT * 2), 28), frameMat);
          mullion.position.set(0, op.heightMm / 2, 0);
          mullion.userData = { wallId: w.id, openingId: op.id };
          opGrp.add(sill, pane, mullion);
        } else if (op.kind === "door") {
          const leafW = Math.max(60, opW - jambT * 2);
          const leafH = Math.max(120, op.heightMm - jambT);
          const swingLeft = op.swing !== "right";
          const inwardSign = op.openInward !== false ? 1 : -1;
          const hingePivot = new THREE.Group();
          hingePivot.position.set(swingLeft ? -leafW / 2 : leafW / 2, 0, outward * inwardSign);
          hingePivot.rotation.y = (swingLeft ? 1 : -1) * inwardSign * 0.42;
          const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 42), doorLeafMat);
          leaf.position.set(swingLeft ? leafW / 2 : -leafW / 2, leafH / 2, 0);
          leaf.castShadow = true;
          leaf.userData = { wallId: w.id, openingId: op.id };
          hingePivot.add(leaf);
          opGrp.add(hingePivot);
        }

        wallGrp.add(opGrp);
        cursor = op.end;
      }
      if (cursor < len) addWallSeg(cursor, len, 0, w.height);

      grp.add(wallGrp);
    }
  }

  for (const f of room.fillers ?? []) {
    const mat = f.mat === "mdf"
      ? new THREE.MeshStandardMaterial({ color: S.colorMdf, roughness: 0.6 })
      : new THREE.MeshStandardMaterial({ color: plyMaterialById(S, f.matId ?? null).color, roughness: 0.72 });
    const fm = new THREE.Mesh(new THREE.BoxGeometry(f.width, f.height, f.depth), mat);
    fm.position.set(f.x + f.width / 2, f.y + f.height / 2, f.z + f.depth / 2);
    fm.castShadow = true;
    fm.receiveShadow = true;
    grp.add(fm);
  }

  if (room.showCountertopIn3D && room.countertop.enabled) {
    const slabs = computeAutoCountertopRuns(cabs, room);
    const ctMat = new THREE.MeshStandardMaterial({
      color: room.countertop.color || "#cbd5e1",
      roughness: 0.38,
      metalness: 0.08,
    });
    const cutMat = new THREE.MeshBasicMaterial({ color: "#0284c7", transparent: true, opacity: 0.55 });
    for (const slab of slabs) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(slab.width, slab.thickness, slab.depth), ctMat);
      top.position.set(slab.x + slab.width / 2, slab.y + slab.thickness / 2, slab.z + slab.depth / 2);
      top.castShadow = true;
      top.receiveShadow = true;
      grp.add(top);

      if (slab.backsplashH > 0) {
        const bs = new THREE.Mesh(new THREE.BoxGeometry(slab.width, slab.backsplashH, 18), ctMat);
        bs.position.set(slab.x + slab.width / 2, slab.y + slab.thickness + slab.backsplashH / 2, slab.z + 9);
        grp.add(bs);
      }

      for (const co of slab.cutouts) {
        const cm = new THREE.Mesh(new THREE.BoxGeometry(co.width, 4, co.depth), cutMat);
        cm.position.set(slab.x + co.x + co.width / 2, slab.y + slab.thickness + 2, slab.z + co.z + co.depth / 2);
        grp.add(cm);
      }
    }
  }

  root.add(grp);
}

function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) {
      mat.forEach((item) => {
        if (!item.userData?.__shared) item.dispose();
      });
    } else if (mat && !mat.userData?.__shared) {
      const spriteMap = (mat as THREE.SpriteMaterial).map;
      if (spriteMap && !spriteMap.userData?.__shared) spriteMap.dispose();
      mat.dispose();
    }
  });
}
