export type RoutedDoorProfileKind =
  | "flat"
  | "shaker"
  | "shaker_bevel"
  | "j_pull"
  | "v_groove_vertical"
  | "cathedral_arch"
  | "raised_panel"
  | "custom";

export interface RoutedDoorConfig {
  kind: RoutedDoorProfileKind;
  stileWidthMm: number;
  railWidthMm: number;
  pocketDepthMm: number;
  vGroovePitchMm: number;
  jPullSide: "top" | "bottom" | "left" | "right";
  customContourNote?: string;
}

export interface RoutedToolpath {
  id: string;
  label: string;
  toolHint: string;
  depthMm: number;
  closed: boolean;
  points: Array<[number, number]>;
}

export interface RoutedDoorPreset {
  kind: RoutedDoorProfileKind;
  name: string;
  description: string;
  defaults: RoutedDoorConfig;
}

export const ROUTED_DOOR_PRESETS: RoutedDoorPreset[] = [
  {
    kind: "flat",
    name: "Slab / Flat Face",
    description: "Clean modern slab door with no face routing.",
    defaults: { kind: "flat", stileWidthMm: 0, railWidthMm: 0, pocketDepthMm: 0, vGroovePitchMm: 0, jPullSide: "top" },
  },
  {
    kind: "shaker",
    name: "Classic Shaker",
    description: "Recessed center pocket bounded by parametric stiles and rails.",
    defaults: { kind: "shaker", stileWidthMm: 65, railWidthMm: 65, pocketDepthMm: 5.5, vGroovePitchMm: 0, jPullSide: "top" },
  },
  {
    kind: "shaker_bevel",
    name: "Beveled Shaker (45°)",
    description: "Shaker pocket with secondary V-bit inner chamfer pass.",
    defaults: { kind: "shaker_bevel", stileWidthMm: 60, railWidthMm: 60, pocketDepthMm: 6, vGroovePitchMm: 0, jPullSide: "top" },
  },
  {
    kind: "j_pull",
    name: "Handleless J-Pull",
    description: "Integrated CNC finger-pull channel milled along door edge.",
    defaults: { kind: "j_pull", stileWidthMm: 35, railWidthMm: 32, pocketDepthMm: 12, vGroovePitchMm: 0, jPullSide: "top" },
  },
  {
    kind: "v_groove_vertical",
    name: "V-Groove Tongue & Groove",
    description: "Evenly spaced vertical V-grooves across the face.",
    defaults: { kind: "v_groove_vertical", stileWidthMm: 50, railWidthMm: 50, pocketDepthMm: 3.2, vGroovePitchMm: 100, jPullSide: "top" },
  },
  {
    kind: "cathedral_arch",
    name: "Cathedral Arch",
    description: "Traditional arched top rail profile inside recessed frame.",
    defaults: { kind: "cathedral_arch", stileWidthMm: 62, railWidthMm: 62, pocketDepthMm: 6, vGroovePitchMm: 0, jPullSide: "top" },
  },
  {
    kind: "raised_panel",
    name: "Raised Center Panel",
    description: "Milled perimeter cove leaving proud central field panel.",
    defaults: { kind: "raised_panel", stileWidthMm: 58, railWidthMm: 58, pocketDepthMm: 7.5, vGroovePitchMm: 0, jPullSide: "top" },
  },
];

export function generateRoutedDoorToolpaths(
  widthMm: number,
  heightMm: number,
  thicknessMm: number,
  cfg: RoutedDoorConfig,
): RoutedToolpath[] {
  if (cfg.kind === "flat" || widthMm < 80 || heightMm < 80) return [];
  const maxDepth = Math.max(1, Math.min(thicknessMm - 3, cfg.pocketDepthMm || 5));
  const paths: RoutedToolpath[] = [];

  if (cfg.kind === "shaker" || cfg.kind === "shaker_bevel" || cfg.kind === "raised_panel") {
    const sw = Math.max(25, Math.min(widthMm / 3, cfg.stileWidthMm || 65));
    const rw = Math.max(25, Math.min(heightMm / 3, cfg.railWidthMm || 65));
    const x0 = sw;
    const x1 = widthMm - sw;
    const y0 = rw;
    const y1 = heightMm - rw;
    if (x1 > x0 + 20 && y1 > y0 + 20) {
      paths.push({
        id: "shaker-pocket",
        label: cfg.kind === "raised_panel" ? "Perimeter Cove Pocket" : "Recessed Field Pocket",
        toolHint: "flat_endmill_12mm",
        depthMm: maxDepth,
        closed: true,
        points: [
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
        ],
      });
      if (cfg.kind === "shaker_bevel") {
        paths.push({
          id: "shaker-chamfer",
          label: "Inner 45° Bevel Pass",
          toolHint: "vbit_90deg",
          depthMm: Math.min(maxDepth + 1.5, thicknessMm - 2.5),
          closed: true,
          points: [
            [x0 + 3, y0 + 3],
            [x1 - 3, y0 + 3],
            [x1 - 3, y1 - 3],
            [x0 + 3, y1 - 3],
          ],
        });
      }
      if (cfg.kind === "raised_panel") {
        const inset = Math.min(24, (x1 - x0) * 0.2);
        paths.push({
          id: "raised-island",
          label: "Raised Center Plateau",
          toolHint: "ogee_profile_bit",
          depthMm: Math.max(1.5, maxDepth * 0.4),
          closed: true,
          points: [
            [x0 + inset, y0 + inset],
            [x1 - inset, y0 + inset],
            [x1 - inset, y1 - inset],
            [x0 + inset, y1 - inset],
          ],
        });
      }
    }
  } else if (cfg.kind === "j_pull") {
    const channelW = Math.max(20, Math.min(45, cfg.railWidthMm || 32));
    const depth = Math.max(6, Math.min(thicknessMm - 4, cfg.pocketDepthMm || 12));
    if (cfg.jPullSide === "top" || cfg.jPullSide === "bottom") {
      const y0 = cfg.jPullSide === "top" ? heightMm - channelW : 0;
      const y1 = cfg.jPullSide === "top" ? heightMm : channelW;
      paths.push({
        id: "jpull-channel",
        label: `J-Pull Channel (${cfg.jPullSide})`,
        toolHint: "jpull_profile_cutter",
        depthMm: depth,
        closed: true,
        points: [
          [0, y0],
          [widthMm, y0],
          [widthMm, y1],
          [0, y1],
        ],
      });
    } else {
      const x0 = cfg.jPullSide === "left" ? 0 : widthMm - channelW;
      const x1 = cfg.jPullSide === "left" ? channelW : widthMm;
      paths.push({
        id: "jpull-channel",
        label: `J-Pull Channel (${cfg.jPullSide})`,
        toolHint: "jpull_profile_cutter",
        depthMm: depth,
        closed: true,
        points: [
          [x0, 0],
          [x1, 0],
          [x1, heightMm],
          [x0, heightMm],
        ],
      });
    }
  } else if (cfg.kind === "v_groove_vertical") {
    const pitch = Math.max(35, Math.min(widthMm / 2, cfg.vGroovePitchMm || 100));
    const count = Math.max(1, Math.floor((widthMm - 40) / pitch));
    const startX = (widthMm - (count - 1) * pitch) / 2;
    const marginY = Math.max(0, Math.min(80, cfg.railWidthMm || 0));
    for (let i = 0; i < count; i++) {
      const gx = startX + i * pitch;
      paths.push({
        id: `vgroove-${i + 1}`,
        label: `V-Groove #${i + 1}`,
        toolHint: "vbit_90deg",
        depthMm: Math.min(6, maxDepth),
        closed: false,
        points: [
          [gx, marginY],
          [gx, heightMm - marginY],
        ],
      });
    }
  } else if (cfg.kind === "cathedral_arch") {
    const sw = Math.max(30, Math.min(widthMm / 3, cfg.stileWidthMm || 62));
    const rw = Math.max(30, Math.min(heightMm / 3, cfg.railWidthMm || 62));
    const x0 = sw;
    const x1 = widthMm - sw;
    const y0 = rw;
    const yShoulder = heightMm - rw - 42;
    const archPeak = heightMm - rw * 0.65;
    const pts: Array<[number, number]> = [
      [x0, y0],
      [x1, y0],
      [x1, yShoulder],
    ];
    const segs = 14;
    for (let s = 1; s < segs; s++) {
      const t = s / segs;
      const ax = x1 - (x1 - x0) * t;
      const ay = yShoulder + Math.sin(t * Math.PI) * (archPeak - yShoulder);
      pts.push([ax, ay]);
    }
    pts.push([x0, yShoulder]);
    paths.push({
      id: "cathedral-pocket",
      label: "Cathedral Arch Pocket",
      toolHint: "flat_endmill_12mm",
      depthMm: maxDepth,
      closed: true,
      points: pts,
    });
  } else if (cfg.kind === "custom") {
    const m = Math.max(35, Math.min(widthMm / 4, cfg.stileWidthMm || 55));
    paths.push({
      id: "custom-contour",
      label: "Custom Parametric Contour",
      toolHint: "vbit_60deg",
      depthMm: maxDepth,
      closed: true,
      points: [
        [m, m],
        [widthMm - m, m],
        [widthMm - m, heightMm - m],
        [m, heightMm - m],
      ],
    });
  }

  return paths;
}
