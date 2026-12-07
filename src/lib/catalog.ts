import type { Cabinet, CabinetType, ColumnSpec, DoorSpec, DrawerSpec, RowSpec, Settings } from "../types";
import {
  DEFAULT_CUTS,
  DEFAULT_SETTINGS,
  TYPE_META,
  mkColumn,
  mkDoor,
  mkDrawer,
  nextCopyName,
  recommendedShelves,
  slideDepthForCabinet,
  uid,
} from "./defaults";

export const CATALOG_DRAG_MIME = "application/x-cnc-catalog-preset";

export type CatalogCategory = "base" | "wall" | "tall" | "wardrobe" | "media";

export type CatalogPreviewKind =
  | "drawers-2"
  | "drawers-3"
  | "drawers-4"
  | "drawer-door"
  | "double-door"
  | "sink"
  | "corner"
  | "wall-single"
  | "wall-double"
  | "wall-glass"
  | "wall-open"
  | "wall-top"
  | "tall-pantry"
  | "tall-oven"
  | "tall-utility"
  | "tall-fridge"
  | "wardrobe-rail"
  | "wardrobe-double-rail"
  | "wardrobe-inner-drawers"
  | "wardrobe-split"
  | "bookcase-tower"
  | "media-console";

export interface CatalogBuildOptions {
  width?: number;
  height?: number;
  depth?: number;
  name?: string;
  qty?: number;
  isKitchen?: boolean;
  hasToeKick?: boolean;
  doorFinish?: "white" | "oak";
}

export interface CatalogPreset {
  id: string;
  category: CatalogCategory;
  name: string;
  subtitle: string;
  type: CabinetType;
  defaultDims: [number, number, number];
  quickWidths: number[];
  defaultKitchen: boolean;
  defaultToeKick: boolean;
  preview: CatalogPreviewKind;
  build: (opts: CatalogBuildOptions, settings: Settings) => Cabinet;
}

export interface CatalogDragPayload {
  presetId: string;
  width?: number;
  height?: number;
  depth?: number;
  isKitchen?: boolean;
  hasToeKick?: boolean;
  snapFlush?: boolean;
}

export const CATALOG_CATEGORIES: { id: CatalogCategory | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "base", label: "Kitchen Base" },
  { id: "wall", label: "Wall & Glass" },
  { id: "tall", label: "Tall & Towers" },
  { id: "wardrobe", label: "Wardrobe & Dressing" },
  { id: "media", label: "TV & Living" },
];

export function evenDrawerHeights(totalH: number, count: number): number[] {
  const n = Math.max(1, Math.round(count));
  const h = Math.max(80, Math.round(totalH));
  const base = Math.floor(h / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? h - base * (n - 1) : base));
}

export function proportionedKitchenDrawerHeights(totalH: number, count: number): number[] {
  const n = Math.max(1, Math.round(count));
  const h = Math.max(120, Math.round(totalH));
  if (n === 1) return [h];
  if (n === 2) {
    const a = Math.floor(h / 2);
    return [h - a, a];
  }
  if (n === 3) {
    // 1 top cutlery (~22%) + 2 deep pot drawers (bottom to top in rows, drawers stack bottom -> top)
    const top = Math.max(110, Math.round(h * 0.22));
    const rem = Math.max(160, h - top);
    const bot = Math.floor(rem / 2);
    const mid = rem - bot;
    return [bot, mid, top];
  }
  if (n === 4) {
    // Bottom pot drawer + mid + 2 shallow cutlery drawers
    const top1 = Math.max(100, Math.round(h * 0.18));
    const top2 = Math.max(100, Math.round(h * 0.18));
    const rem = Math.max(160, h - top1 - top2);
    const bot = Math.round(rem * 0.56);
    const mid = rem - bot;
    return [bot, mid, top2, top1];
  }
  return evenDrawerHeights(h, n);
}

function makePresetCabinet(
  type: CabinetType,
  opts: CatalogBuildOptions,
  defaults: { w: number; h: number; d: number; name: string; isKitchen: boolean; hasToeKick: boolean; hasFronts: boolean },
  settings: Settings,
  buildRows: (boxH: number, width: number, slideCm: number, finish: "white" | "oak") => RowSpec[],
): Cabinet {
  const width = Math.max(120, Math.round(opts.width ?? defaults.w));
  const height = Math.max(120, Math.round(opts.height ?? defaults.h));
  const depth = Math.max(100, Math.round(opts.depth ?? defaults.d));
  const isKitchen = opts.isKitchen ?? defaults.isKitchen;
  const allowKick = TYPE_META[type].kick;
  const hasToeKick = allowKick ? (opts.hasToeKick ?? defaults.hasToeKick) : false;
  const kick = hasToeKick ? settings.kickHeight : 0;
  const boxH = Math.max(100, height - kick);
  const netDepth = Math.max(40, depth - (defaults.hasFronts ? settings.mdfThk : 0) - settings.backThk);
  const slideCm = slideDepthForCabinet(netDepth, isKitchen);
  const finish = opts.doorFinish ?? settings.mdfFinish ?? "white";

  return {
    id: uid(),
    name: (opts.name || defaults.name).trim() || defaults.name,
    type,
    width,
    height,
    depth,
    qty: Math.max(1, Math.round(opts.qty ?? 1)),
    isKitchen,
    hasToeKick,
    hasFronts: defaults.hasFronts,
    hasBack: true,
    rows: buildRows(boxH, width, slideCm, finish),
    ...DEFAULT_CUTS,
  };
}

function drawerList(
  heights: number[],
  slideCm: number,
  extra?: Partial<DrawerSpec>,
): DrawerSpec[] {
  return heights.map((fh) => mkDrawer(fh, { slideDepthCm: slideCm, frontMdf: true, ...extra }));
}

function rowOf(h: number, ...columns: ColumnSpec[]): RowSpec {
  return { id: uid(), h: Math.max(1, Math.round(h)), columns };
}

function doorSpec(
  type: DoorSpec["type"],
  material: DoorSpec["material"],
  finish: "white" | "oak",
  settings: Settings,
  swing: DoorSpec["swing"] = "left",
): DoorSpec {
  return mkDoor(type, {
    material,
    finish,
    mdfThk: settings.mdfThk,
    swing,
  });
}

export const CATALOG_PRESETS: CatalogPreset[] = [
  /* ================= BASE & DRAWERS ================= */
  {
    id: "base-2-drawers",
    category: "base",
    name: "2-Drawer Pot Bank",
    subtitle: "2 deep pot & pan drawers",
    type: "base",
    defaultDims: [800, 720, 560],
    quickWidths: [600, 800, 900, 1000],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "drawers-2",
    build: (opts, settings) =>
      makePresetCabinet(
        "base",
        opts,
        { w: 800, h: 720, d: 560, name: "2-Drawer Base", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, _w, slideCm) => [rowOf(bh, mkColumn({ drawers: drawerList(proportionedKitchenDrawerHeights(bh, 2), slideCm) }))],
      ),
  },
  {
    id: "base-3-drawers",
    category: "base",
    name: "3-Drawer Kitchen Bank",
    subtitle: "Top cutlery + 2 deep drawers",
    type: "base",
    defaultDims: [600, 720, 560],
    quickWidths: [450, 600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "drawers-3",
    build: (opts, settings) =>
      makePresetCabinet(
        "base",
        opts,
        { w: 600, h: 720, d: 560, name: "3-Drawer Base", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, _w, slideCm) => [rowOf(bh, mkColumn({ drawers: drawerList(proportionedKitchenDrawerHeights(bh, 3), slideCm) }))],
      ),
  },
  {
    id: "base-4-drawers",
    category: "base",
    name: "4-Drawer Bank",
    subtitle: "2 cutlery + 2 utility drawers",
    type: "base",
    defaultDims: [600, 720, 560],
    quickWidths: [450, 600, 800],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "drawers-4",
    build: (opts, settings) =>
      makePresetCabinet(
        "base",
        opts,
        { w: 600, h: 720, d: 560, name: "4-Drawer Base", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, _w, slideCm) => [rowOf(bh, mkColumn({ drawers: drawerList(proportionedKitchenDrawerHeights(bh, 4), slideCm) }))],
      ),
  },
  {
    id: "base-drawer-door",
    category: "base",
    name: "1 Drawer + Door Base",
    subtitle: "Top drawer over shelved cupboard",
    type: "doorBase",
    defaultDims: [600, 720, 560],
    quickWidths: [450, 600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "drawer-door",
    build: (opts, settings) =>
      makePresetCabinet(
        "doorBase",
        opts,
        { w: 600, h: 720, d: 560, name: "Drawer + Door Base", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, width, slideCm, finish) => {
          const topH = Math.min(200, Math.max(120, Math.round(bh * 0.25)));
          const botH = Math.max(120, bh - topH);
          const doorType: DoorSpec["type"] = width >= 550 ? "double" : "single";
          return [
            rowOf(botH, mkColumn({ shelves: Math.max(1, recommendedShelves(botH, settings)), door: doorSpec(doorType, "mdf", finish, settings) })),
            rowOf(topH, mkColumn({ drawers: drawerList([topH], slideCm) })),
          ];
        },
      ),
  },
  {
    id: "base-double-door",
    category: "base",
    name: "Kitchen Door Base",
    subtitle: "Doors with adjustable shelf",
    type: "doorBase",
    defaultDims: [800, 720, 560],
    quickWidths: [400, 450, 600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "double-door",
    build: (opts, settings) =>
      makePresetCabinet(
        "doorBase",
        opts,
        { w: 800, h: 720, d: 560, name: "Door Base", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, width, _slideCm, finish) => {
          const doorType: DoorSpec["type"] = width >= 550 ? "double" : "single";
          return [
            rowOf(bh, mkColumn({ shelves: Math.max(1, recommendedShelves(bh, settings)), door: doorSpec(doorType, "mdf", finish, settings) })),
          ];
        },
      ),
  },
  {
    id: "base-sink",
    category: "base",
    name: "Sink Base Unit",
    subtitle: "Clear plumbing space + double doors",
    type: "sinkBase",
    defaultDims: [900, 720, 560],
    quickWidths: [800, 900, 1000],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "sink",
    build: (opts, settings) =>
      makePresetCabinet(
        "sinkBase",
        opts,
        { w: 900, h: 720, d: 560, name: "Sink Base", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, _w, _slideCm, finish) => [rowOf(bh, mkColumn({ shelves: 0, door: doorSpec("double", "mdf", finish, settings) }))],
      ),
  },
  {
    id: "base-cooktop",
    category: "base",
    name: "Cooktop Drawer Base",
    subtitle: "Shallow utensil + 2 deep pan drawers",
    type: "cooktopBase",
    defaultDims: [800, 720, 560],
    quickWidths: [600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "drawers-3",
    build: (opts, settings) =>
      makePresetCabinet(
        "cooktopBase",
        opts,
        { w: 800, h: 720, d: 560, name: "Cooktop Base", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, _w, slideCm) => [rowOf(bh, mkColumn({ drawers: drawerList(proportionedKitchenDrawerHeights(bh, 3), slideCm) }))],
      ),
  },
  {
    id: "base-corner",
    category: "base",
    name: "Corner Base 900",
    subtitle: "5-sided corner unit with shelves",
    type: "cornerBase",
    defaultDims: [900, 720, 900],
    quickWidths: [850, 900, 950],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "corner",
    build: (opts, settings) =>
      makePresetCabinet(
        "cornerBase",
        opts,
        { w: 900, h: 720, d: 900, name: "Corner Base", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, _w, _slideCm, finish) => [
          rowOf(bh, mkColumn({ shelves: Math.max(1, recommendedShelves(bh, settings)), door: doorSpec("single", "mdf", finish, settings) })),
        ],
      ),
  },

  /* ================= WALL & GLASS ================= */
  {
    id: "wall-single",
    category: "wall",
    name: "Wall Single Door",
    subtitle: "Upper cupboard · 2 shelves",
    type: "wall",
    defaultDims: [450, 720, 350],
    quickWidths: [400, 450, 500, 600],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "wall-single",
    build: (opts, settings) =>
      makePresetCabinet(
        "wall",
        opts,
        { w: 450, h: 720, d: 350, name: "Wall Single", isKitchen: true, hasToeKick: false, hasFronts: true },
        settings,
        (bh, _w, _slideCm, finish) => [
          rowOf(bh, mkColumn({ shelves: Math.max(2, recommendedShelves(bh, settings)), door: doorSpec("single", "mdf", finish, settings) })),
        ],
      ),
  },
  {
    id: "wall-double",
    category: "wall",
    name: "Wall Double Door",
    subtitle: "Upper double cupboard · 2 shelves",
    type: "wall",
    defaultDims: [800, 720, 350],
    quickWidths: [600, 800, 900, 1000],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "wall-double",
    build: (opts, settings) =>
      makePresetCabinet(
        "wall",
        opts,
        { w: 800, h: 720, d: 350, name: "Wall Double", isKitchen: true, hasToeKick: false, hasFronts: true },
        settings,
        (bh, _w, _slideCm, finish) => [
          rowOf(bh, mkColumn({ shelves: Math.max(2, recommendedShelves(bh, settings)), door: doorSpec("double", "mdf", finish, settings) })),
        ],
      ),
  },
  {
    id: "wall-glass",
    category: "wall",
    name: "Glass Display Wall",
    subtitle: "Aluminum-framed glass double doors",
    type: "wall",
    defaultDims: [800, 720, 350],
    quickWidths: [600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "wall-glass",
    build: (opts, settings) =>
      makePresetCabinet(
        "wall",
        opts,
        { w: 800, h: 720, d: 350, name: "Glass Wall", isKitchen: true, hasToeKick: false, hasFronts: true },
        settings,
        (bh, width, _slideCm, finish) => {
          const dt: DoorSpec["type"] = width >= 550 ? "double" : "single";
          return [rowOf(bh, mkColumn({ shelves: Math.max(2, recommendedShelves(bh, settings)), door: doorSpec(dt, "glass", finish, settings) }))];
        },
      ),
  },
  {
    id: "wall-open",
    category: "wall",
    name: "Open Wall Shelves",
    subtitle: "Open display shelves · no doors",
    type: "openWall",
    defaultDims: [600, 720, 350],
    quickWidths: [400, 600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "wall-open",
    build: (opts, settings) =>
      makePresetCabinet(
        "openWall",
        opts,
        { w: 600, h: 720, d: 350, name: "Open Wall", isKitchen: true, hasToeKick: false, hasFronts: false },
        settings,
        (bh) => [rowOf(bh, mkColumn({ shelves: Math.max(2, recommendedShelves(bh, settings)) }))],
      ),
  },
  {
    id: "wall-top-lift",
    category: "wall",
    name: "Top / Over-Fridge Box",
    subtitle: "Compact upper bridging unit",
    type: "wall",
    defaultDims: [800, 400, 350],
    quickWidths: [600, 800, 900, 1000],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "wall-top",
    build: (opts, settings) =>
      makePresetCabinet(
        "wall",
        opts,
        { w: 800, h: 400, d: 350, name: "Top Wall Box", isKitchen: true, hasToeKick: false, hasFronts: true },
        settings,
        (bh, width, _slideCm, finish) => [
          rowOf(bh, mkColumn({ shelves: 0, door: doorSpec(width >= 550 ? "double" : "single", "mdf", finish, settings) })),
        ],
      ),
  },
  {
    id: "wall-corner",
    category: "wall",
    name: "Corner Wall 700",
    subtitle: "5-sided upper corner cupboard",
    type: "cornerWall",
    defaultDims: [700, 720, 700],
    quickWidths: [650, 700, 750],
    defaultKitchen: true,
    defaultToeKick: false,
    preview: "corner",
    build: (opts, settings) =>
      makePresetCabinet(
        "cornerWall",
        opts,
        { w: 700, h: 720, d: 700, name: "Corner Wall", isKitchen: true, hasToeKick: false, hasFronts: true },
        settings,
        (bh, _w, _slideCm, finish) => [
          rowOf(bh, mkColumn({ shelves: Math.max(2, recommendedShelves(bh, settings)), door: doorSpec("single", "mdf", finish, settings) })),
        ],
      ),
  },

  /* ================= TALL & APPLIANCES ================= */
  {
    id: "tall-pantry-drawers",
    category: "tall",
    name: "Tall Pantry + Inner Drawers",
    subtitle: "Lower inner drawers + shelved pantry",
    type: "tall",
    defaultDims: [600, 2100, 560],
    quickWidths: [450, 600, 800],
    defaultKitchen: false,
    defaultToeKick: true,
    preview: "tall-pantry",
    build: (opts, settings) =>
      makePresetCabinet(
        "tall",
        opts,
        { w: 600, h: 2100, d: 560, name: "Tall Pantry", isKitchen: false, hasToeKick: true, hasFronts: true },
        settings,
        (bh, width, slideCm, finish) => {
          const lowerH = Math.min(720, Math.round(bh * 0.36));
          const upperH = Math.max(200, bh - lowerH);
          const doorType: DoorSpec["type"] = width >= 550 ? "double" : "single";
          return [
            rowOf(
              lowerH,
              mkColumn({
                door: doorSpec(doorType, "mdf", finish, settings),
                drawers: drawerList(evenDrawerHeights(lowerH - 80, 3), slideCm, { hidden: true, frontMdf: true }),
              }),
            ),
            rowOf(
              upperH,
              mkColumn({
                shelves: Math.max(3, recommendedShelves(upperH, settings)),
                door: doorSpec(doorType, "mdf", finish, settings),
              }),
            ),
          ];
        },
      ),
  },
  {
    id: "tall-oven-microwave",
    category: "tall",
    name: "Oven & Microwave Tower",
    subtitle: "2 drawers + oven + microwave + top",
    type: "tall",
    defaultDims: [600, 2100, 560],
    quickWidths: [600, 650],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "tall-oven",
    build: (opts, settings) =>
      makePresetCabinet(
        "tall",
        opts,
        { w: 600, h: 2100, d: 560, name: "Oven Tower", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, width, slideCm, finish) => {
          const scale = Math.min(1, bh / 2000);
          const drawersH = Math.round(600 * scale);
          const ovenH = Math.round(600 * scale);
          const microH = Math.round(380 * scale);
          const topH = Math.max(180, bh - drawersH - ovenH - microH);
          const doorType: DoorSpec["type"] = width >= 550 ? "double" : "single";
          return [
            rowOf(drawersH, mkColumn({ drawers: drawerList(evenDrawerHeights(drawersH, 2), slideCm) })),
            rowOf(ovenH, mkColumn()),
            rowOf(microH, mkColumn()),
            rowOf(topH, mkColumn({ shelves: Math.max(1, recommendedShelves(topH, settings)), door: doorSpec(doorType, "mdf", finish, settings) })),
          ];
        },
      ),
  },
  {
    id: "tall-utility",
    category: "tall",
    name: "Tall Broom / Utility",
    subtitle: "Double-bay broom & shelf closet",
    type: "tall",
    defaultDims: [800, 2100, 560],
    quickWidths: [600, 800, 900],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "tall-utility",
    build: (opts, settings) =>
      makePresetCabinet(
        "tall",
        opts,
        { w: 800, h: 2100, d: 560, name: "Tall Utility", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, _w, _slideCm, finish) => {
          const topH = Math.round(bh * 0.24);
          const mainH = Math.max(300, bh - topH);
          return [
            rowOf(
              mainH,
              mkColumn({ width: 0, shelves: 0, door: doorSpec("single", "mdf", finish, settings, "left") }),
              mkColumn({ width: 0, shelves: Math.max(3, recommendedShelves(mainH, settings)), door: doorSpec("single", "mdf", finish, settings, "right") }),
            ),
            rowOf(topH, mkColumn({ shelves: 0, door: doorSpec("double", "mdf", finish, settings) })),
          ];
        },
      ),
  },
  {
    id: "tall-fridge",
    category: "tall",
    name: "Fridge Housing + Top",
    subtitle: "Appliance opening + top storage door",
    type: "fridgeHousing",
    defaultDims: [900, 2100, 650],
    quickWidths: [800, 900, 1000],
    defaultKitchen: true,
    defaultToeKick: true,
    preview: "tall-fridge",
    build: (opts, settings) =>
      makePresetCabinet(
        "fridgeHousing",
        opts,
        { w: 900, h: 2100, d: 650, name: "Fridge Housing", isKitchen: true, hasToeKick: true, hasFronts: true },
        settings,
        (bh, _w, _slideCm, finish) => {
          const appH = Math.min(1760, Math.round(bh * 0.82));
          const topH = Math.max(160, bh - appH);
          return [
            rowOf(appH, mkColumn()),
            rowOf(topH, mkColumn({ shelves: 0, door: doorSpec("double", "mdf", finish, settings) })),
          ];
        },
      ),
  },

  /* ================= WARDROBE ================= */
  {
    id: "wardrobe-rail",
    category: "wardrobe",
    name: "Wardrobe Rail + Shelf",
    subtitle: "Suits hanging rail + auto top shelf",
    type: "tall",
    defaultDims: [800, 2100, 600],
    quickWidths: [600, 800, 900, 1000],
    defaultKitchen: false,
    defaultToeKick: true,
    preview: "wardrobe-rail",
    build: (opts, settings) =>
      makePresetCabinet(
        "tall",
        opts,
        { w: 800, h: 2100, d: 600, name: "Wardrobe Rail", isKitchen: false, hasToeKick: true, hasFronts: true },
        settings,
        (bh, width, _slideCm, finish) => [
          rowOf(
            bh,
            mkColumn({
              rail: "suits",
              railShelf: true,
              railShelfMode: "auto",
              door: doorSpec(width >= 550 ? "double" : "single", "mdf", finish, settings),
            }),
          ),
        ],
      ),
  },
  {
    id: "wardrobe-double-rail",
    category: "wardrobe",
    name: "Double-Hang Wardrobe",
    subtitle: "2 stacked short-hang rails",
    type: "tall",
    defaultDims: [900, 2100, 600],
    quickWidths: [800, 900, 1000],
    defaultKitchen: false,
    defaultToeKick: true,
    preview: "wardrobe-double-rail",
    build: (opts, settings) =>
      makePresetCabinet(
        "tall",
        opts,
        { w: 900, h: 2100, d: 600, name: "Double Rail Wardrobe", isKitchen: false, hasToeKick: true, hasFronts: true },
        settings,
        (bh, width, _slideCm, finish) => [
          rowOf(
            bh,
            mkColumn({
              rail: "double",
              railShelf: true,
              railShelfMode: "auto",
              door: doorSpec(width >= 550 ? "double" : "single", "mdf", finish, settings),
            }),
          ),
        ],
      ),
  },
  {
    id: "wardrobe-inner-drawers",
    category: "wardrobe",
    name: "Wardrobe + Inner Drawers",
    subtitle: "3 inner drawers + splitter + shelves",
    type: "tall",
    defaultDims: [800, 2100, 600],
    quickWidths: [600, 800, 900],
    defaultKitchen: false,
    defaultToeKick: true,
    preview: "wardrobe-inner-drawers",
    build: (opts, settings) =>
      makePresetCabinet(
        "tall",
        opts,
        { w: 800, h: 2100, d: 600, name: "Wardrobe + Drawers", isKitchen: false, hasToeKick: true, hasFronts: true },
        settings,
        (bh, width, slideCm, finish) => {
          const bankH = Math.min(540, Math.round(bh * 0.28));
          return [
            rowOf(
              bh,
              mkColumn({
                shelves: 3,
                splitter: true,
                splitterShelves: 3,
                door: doorSpec(width >= 550 ? "double" : "single", "mdf", finish, settings),
                drawers: drawerList(evenDrawerHeights(bankH, 3), slideCm, { hidden: true, frontMdf: true }),
              }),
            ),
          ];
        },
      ),
  },
  {
    id: "wardrobe-split-bay",
    category: "wardrobe",
    name: "2-Bay Wardrobe System",
    subtitle: "Left hanging bay + right shelves & drawers",
    type: "tall",
    defaultDims: [1000, 2100, 600],
    quickWidths: [900, 1000, 1200],
    defaultKitchen: false,
    defaultToeKick: true,
    preview: "wardrobe-split",
    build: (opts, settings) =>
      makePresetCabinet(
        "tall",
        opts,
        { w: 1000, h: 2100, d: 600, name: "2-Bay Wardrobe", isKitchen: false, hasToeKick: true, hasFronts: true },
        settings,
        (bh, _w, slideCm, finish) => {
          const botH = Math.round(bh * 0.34);
          const topH = Math.max(300, bh - botH);
          return [
            rowOf(
              botH,
              mkColumn({ rail: "suits", door: doorSpec("single", "mdf", finish, settings, "left") }),
              mkColumn({
                drawers: drawerList(evenDrawerHeights(botH, 3), slideCm, { hidden: false, frontMdf: true }),
              }),
            ),
            rowOf(
              topH,
              mkColumn({
                rail: "suits",
                railShelf: true,
                railShelfMode: "auto",
                door: doorSpec("single", "mdf", finish, settings, "left"),
              }),
              mkColumn({
                shelves: Math.max(2, recommendedShelves(topH, settings)),
                door: doorSpec("single", "mdf", finish, settings, "right"),
              }),
            ),
          ];
        },
      ),
  },
  {
    id: "wardrobe-split-shelf-alcove",
    category: "wardrobe",
    name: "Split Shelf + 200mm Alcove",
    subtitle: "4-shelf bay + full-height 200mm side compartment",
    type: "custom",
    defaultDims: [750, 1800, 580],
    quickWidths: [750, 800, 900],
    defaultKitchen: false,
    defaultToeKick: false,
    preview: "wardrobe-split",
    build: (opts, settings) =>
      makePresetCabinet(
        "custom",
        opts,
        { w: 750, h: 1800, d: 580, name: "Split Shelf Tower", isKitchen: false, hasToeKick: false, hasFronts: false },
        settings,
        (bh) => [
          rowOf(
            bh,
            mkColumn({ width: 0, shelves: 4 }),
            mkColumn({ width: 200, shelves: 0 }),
          ),
        ],
      ),
  },
  {
    id: "wardrobe-hidden-drawers-tower",
    category: "wardrobe",
    name: "Dressing Inner-Drawer Tower",
    subtitle: "Upper MDF doors + 3 inner drawers + open shoe bay",
    type: "custom",
    defaultDims: [690, 1810, 440],
    quickWidths: [600, 690, 800],
    defaultKitchen: false,
    defaultToeKick: false,
    preview: "wardrobe-inner-drawers",
    build: (opts, settings) =>
      makePresetCabinet(
        "custom",
        opts,
        { w: 690, h: 1810, d: 440, name: "Dressing Tower", isKitchen: false, hasToeKick: false, hasFronts: true },
        settings,
        (bh, width, slideCm, finish) => {
          const botH = Math.round(bh * 0.43);
          const topH = Math.max(300, bh - botH);
          const drawerBankH = Math.min(480, Math.round(topH * 0.48));
          const doorType: DoorSpec["type"] = width >= 550 ? "double" : "single";
          return [
            rowOf(botH, mkColumn({ shelves: 1 })),
            rowOf(
              topH,
              mkColumn({
                shelves: 1,
                splitter: true,
                door: doorSpec(doorType, "mdf", finish, settings),
                drawers: drawerList(evenDrawerHeights(drawerBankH, 3), slideCm, { hidden: true, frontMdf: true }),
              }),
            ),
          ];
        },
      ),
  },
  {
    id: "tall-bookcase-display",
    category: "tall",
    name: "Tall Display Bookcase",
    subtitle: "Full-height 5-shelf open display tower",
    type: "custom",
    defaultDims: [680, 2180, 300],
    quickWidths: [600, 680, 800],
    defaultKitchen: false,
    defaultToeKick: false,
    preview: "bookcase-tower",
    build: (opts, settings) =>
      makePresetCabinet(
        "custom",
        opts,
        { w: 680, h: 2180, d: 300, name: "Bookcase Tower", isKitchen: false, hasToeKick: false, hasFronts: false },
        settings,
        (bh) => [rowOf(bh, mkColumn({ shelves: 5 }))],
      ),
  },

  /* ================= TV & LIVING ================= */
  {
    id: "media-floating-console",
    category: "media",
    name: "Floating TV / Media Console",
    subtitle: "Wall-hung 3-bay drawer media unit",
    type: "custom",
    defaultDims: [1600, 360, 440],
    quickWidths: [1400, 1600, 1800, 2000],
    defaultKitchen: false,
    defaultToeKick: false,
    preview: "media-console",
    build: (opts, settings) =>
      makePresetCabinet(
        "custom",
        opts,
        { w: 1600, h: 360, d: 440, name: "TV Console", isKitchen: false, hasToeKick: false, hasFronts: true },
        settings,
        (bh, _w, slideCm) => [
          rowOf(
            bh,
            mkColumn({ drawers: drawerList([bh], slideCm, { hidden: false, frontMdf: true }) }),
            mkColumn({ drawers: drawerList([bh], slideCm, { hidden: false, frontMdf: true }) }),
            mkColumn({ drawers: drawerList([bh], slideCm, { hidden: false, frontMdf: true }) }),
          ),
        ],
      ),
  },
];

export function findCatalogPreset(id: string): CatalogPreset | undefined {
  return CATALOG_PRESETS.find((p) => p.id === id);
}

/** Snap a newly inserted cabinet flush along the active run (2D wall elevation + 3D floor plan). */
export function snapCabinetNextInRun(
  cab: Cabinet,
  existingCabinets: Cabinet[],
  snapFlush = true,
): { layoutX: number; layoutY: number; planX: number; planZ: number } {
  const isWallType = cab.type === "wall" || cab.type === "openWall" || cab.type === "cornerWall";
  const gap = snapFlush ? 0 : 4;
  let floorRight = 0;
  let wallRight = 0;
  let cursor = 0;
  for (const c of existingCabinets) {
    const cx = c.plan?.x ?? c.layout?.x ?? cursor;
    const isWall = c.type === "wall" || c.type === "openWall" || c.type === "cornerWall";
    const right = cx + c.width;
    if (isWall) wallRight = Math.max(wallRight, right);
    else floorRight = Math.max(floorRight, right);
    cursor = Math.max(cursor + c.width + 4, right + 4);
  }
  const hasAnyWall = existingCabinets.some((c) => c.type === "wall" || c.type === "openWall" || c.type === "cornerWall");
  const hasAnyFloor = existingCabinets.some((c) => !(c.type === "wall" || c.type === "openWall" || c.type === "cornerWall"));
  const layoutX = Math.round(
    isWallType
      ? (hasAnyWall ? wallRight + gap : 0)
      : (hasAnyFloor ? floorRight + gap : 0),
  );
  const layoutY = isWallType ? 1400 : 0;
  const planX = Math.round(
    isWallType
      ? (hasAnyWall ? wallRight + gap : 0)
      : (hasAnyFloor ? floorRight + gap : 0),
  );
  return { layoutX, layoutY, planX, planZ: 0 };
}

export function buildFromCatalogPreset(
  presetId: string,
  opts: CatalogBuildOptions,
  existingCabinets: Cabinet[],
  settings: Settings = DEFAULT_SETTINGS,
): Cabinet | null {
  const preset = findCatalogPreset(presetId);
  if (!preset) return null;
  const cab = preset.build(opts, settings);
  const usedNames = existingCabinets.map((c) => c.name);
  if (usedNames.includes(cab.name)) {
    cab.name = nextCopyName(cab.name, usedNames);
  }
  return cab;
}
