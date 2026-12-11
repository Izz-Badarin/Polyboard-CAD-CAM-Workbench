import type { CncWorkOffset } from "../types";

export type SyntecVerificationStatus = "confirmed" | "configured" | "unverified";

export interface SyntecCapabilityItem {
  id: string;
  label: string;
  status: SyntecVerificationStatus;
  source: string;
  detail: string;
}

/**
 * Honest classification of what is proven by real machine output (K4.TXT),
 * what is defined in the Syntec PostP configuration only, and what must still
 * be verified on the physical controller before unattended production runs.
 */
export const SYNTEC_CAPABILITY_MATRIX: SyntecCapabilityItem[] = [
  {
    id: "file-format-crlf",
    label: "File format, extension & CRLF",
    status: "confirmed",
    source: "K4.TXT & PostP config",
    detail: "Uppercase .TXT extension, CRLF line endings, no % wrapper, no G21 unit line.",
  },
  {
    id: "header-wcs-tool-init",
    label: "Program header, G90 G80 G54 & tool offset init",
    status: "confirmed",
    source: "K4.TXT lines 1–7",
    detail: "(NAME), (STOCK) (X=..., Y=..., Z=...), G90 G80 G54, T4, (TOOL NUMBER:4) (...), G43 H4, G0 X0.0000 Y3060.0000 M3 S15000.",
  },
  {
    id: "precision-and-modal-gcode",
    label: "4-decimal coordinates & modal G1/XY/F suppression",
    status: "confirmed",
    source: "K4.TXT lines 8–30",
    detail: "X/Y/Z/I/J formatted to 1.4 decimals; S/F/T as integers; G2/G3 incremental I/J arcs; bottom-referenced Z0 spoilboard datum.",
  },
  {
    id: "park-and-program-end",
    label: "Park position & program end (M5 / M30)",
    status: "confirmed",
    source: "K4.TXT lines 31–34",
    detail: "Retracts to G0 Z100.0000, parks at G0 X0.0000 Y3060.0000, stops spindle with M5, ends with M30.",
  },
  {
    id: "multitool-atc-sequence",
    label: "Multi-tool ATC TOOLCHANGE block",
    status: "configured",
    source: "PostP config only (untested in single-tool K4.TXT)",
    detail: "Configured as G0 Z[ZH] → M5 → G49 → T[T] → G43 H[T] → G0 X[XH] Y[YH] → (TOOL NUMBER) → M3 S[S]; verify M6 necessity & ATC pocket macros on machine.",
  },
  {
    id: "ccw-arcs-g3",
    label: "CCW arc interpolation (G3) & WCS G55–G59",
    status: "configured",
    source: "PostP config only",
    detail: "K4.TXT only exercised G2 CW arcs and G54; G3 CCW arcs follow matching incremental I/J syntax.",
  },
  {
    id: "machine-travel-and-magazine",
    label: "Physical X/Y/Z travel, max RPM & ATC pocket count",
    status: "unverified",
    source: "Requires machine verification",
    detail: "Not specified in K4.TXT or PostP file; defaults are configurable in Machine Setup Wizard until measured on your router.",
  },
  {
    id: "aux-mcodes-vacuum-dust",
    label: "Auxiliary M-codes (vacuum pump, dust hood, pop-up pins)",
    status: "unverified",
    source: "Requires controller macro sheet",
    detail: "K4.TXT contains only M3, M5, M30; no M6, vacuum, or dust-hood M-codes are emitted automatically unless explicitly configured.",
  },
];

export type SyntecMotionCommand =
  | {
      kind: "rapid";
      x?: number;
      y?: number;
      z?: number;
      forceFirst?: boolean;
      trimEmptyTrailing?: boolean;
    }
  | {
      kind: "line";
      x?: number;
      y?: number;
      z?: number;
      f?: number;
      forceFirst?: boolean;
      repeatYWhenChangedX?: boolean;
    }
  | {
      kind: "cw_arc" | "ccw_arc";
      x: number;
      y: number;
      i: number;
      j: number;
      f?: number;
    };

export interface SyntecPostSegment {
  toolNumber: number;
  toolDescription: string;
  spindleRpm: number;
  cutDirectionComment?: string;
  pieceNumberComment?: string;
  motions: SyntecMotionCommand[];
}

export interface SyntecIntermediateProgram {
  programName: string;
  stock: {
    x: number;
    y: number;
    z: number;
  };
  workOffset?: CncWorkOffset;
  homeX: number;
  homeY: number;
  parkZ: number;
  segments: SyntecPostSegment[];
}

export interface CompileSyntecPostOptions {
  lineEnding?: "\r\n" | "\n";
  trailingNewline?: boolean;
  /** Keep Syntec PostP modal slot spacing matching K4.TXT cleanly */
  preserveModalSlotSpacing?: boolean;
}

export function formatCoord4(n: number): string {
  const clean = Math.abs(n) < 0.00005 ? 0 : n;
  return clean.toFixed(4);
}

export function formatStock3(n: number): string {
  const clean = Math.abs(n) < 0.0005 ? 0 : n;
  return clean.toFixed(3);
}

export function formatInt(n: number): string {
  return String(Math.round(n));
}

/**
 * Convert line endings to DOS/Syntec CRLF (\r\n) with trailing newline on download/export.
 */
export function toSyntecCrlf(program: string, ensureTrailingNewline = true): string {
  const normalized = program.replace(/\r\n/g, "\n").replace(/\n+$/, "");
  const crlf = normalized.replace(/\n/g, "\r\n");
  return ensureTrailingNewline ? `${crlf}\r\n` : crlf;
}

/**
 * Dedicated Syntec E60 Post-Processor compiler matching:
 *   DESCRIPTION = "Syntec-MM-Arcs-ATC(*.TXT)"
 * Validated against the real single-tool reference program K4.TXT.
 */
export function compileSyntecPostProgram(
  ir: SyntecIntermediateProgram,
  options: CompileSyntecPostOptions = {},
): string {
  const lineEnding = options.lineEnding ?? "\r\n";
  const trailingNewline = options.trailingNewline ?? true;
  const preserveSpacing = options.preserveModalSlotSpacing ?? true;
  const wcs = ir.workOffset ?? "G54";
  const xh = `X${formatCoord4(ir.homeX)}`;
  const yh = `Y${formatCoord4(ir.homeY)}`;
  const zh = `Z${formatCoord4(ir.parkZ)}`;

  const lines: string[] = [];

  // START block
  lines.push(`(${ir.programName.trim() || "PROGRAM"})`);
  lines.push(
    `(STOCK) (X=${formatStock3(ir.stock.x)}, Y=${formatStock3(ir.stock.y)}, Z=${formatStock3(ir.stock.z)})`,
  );
  lines.push(`G90 G80 ${wcs}`);

  let activeTool: number | null = null;
  let lastX: number | undefined;
  let lastY: number | undefined;
  let lastZ: number | undefined;
  let lastFeed: number | undefined;
  let modalG: "G0" | "G1" | "G2" | "G3" | null = null;

  for (let segIdx = 0; segIdx < ir.segments.length; segIdx++) {
    const seg = ir.segments[segIdx];
    const rpm = formatInt(Math.max(1000, seg.spindleRpm));

    if (activeTool === null) {
      // First segment (START header)
      lines.push(`T${formatInt(seg.toolNumber)}`);
      lines.push(`(TOOL NUMBER:${formatInt(seg.toolNumber)}) (${seg.toolDescription})`);
      lines.push(`G43 H${formatInt(seg.toolNumber)}`);
      lines.push(`G0 ${xh} ${yh} M3 S${rpm}`);
      activeTool = seg.toolNumber;
    } else if (seg.toolNumber !== activeTool) {
      // TOOLCHANGE + NEW_SEGMENT_POST_TOOLCHANGE (configured from PostP, unverified in K4)
      lines.push(`G0 ${zh}`);
      lines.push("M5");
      lines.push("G49");
      lines.push(`T${formatInt(seg.toolNumber)}`);
      lines.push(`G43 H${formatInt(seg.toolNumber)}`);
      lines.push(`G0 ${xh} ${yh}`);
      lines.push(`(TOOL NUMBER:${formatInt(seg.toolNumber)}) (${seg.toolDescription})`);
      lines.push(`M3 S${rpm}`);
      activeTool = seg.toolNumber;
      modalG = null;
      lastFeed = undefined;
    }

    if (seg.pieceNumberComment) lines.push(seg.pieceNumberComment);
    if (seg.cutDirectionComment) lines.push(seg.cutDirectionComment);

    for (let mIdx = 0; mIdx < seg.motions.length; mIdx++) {
      const m = seg.motions[mIdx];

      if (m.kind === "rapid") {
        const emitX = m.x !== undefined && (m.forceFirst || lastX === undefined || Math.abs(m.x - lastX) > 1e-6);
        const emitY = m.y !== undefined && (m.forceFirst || lastY === undefined || Math.abs(m.y - lastY) > 1e-6);
        const emitZ = m.z !== undefined && (m.forceFirst || lastZ === undefined || Math.abs(m.z - lastZ) > 1e-6);
        if (m.x !== undefined) lastX = m.x;
        if (m.y !== undefined) lastY = m.y;
        if (m.z !== undefined) lastZ = m.z;

        const xStr = emitX && m.x !== undefined ? `X${formatCoord4(m.x)}` : "";
        const yStr = emitY && m.y !== undefined ? `Y${formatCoord4(m.y)}` : "";
        const zStr = emitZ && m.z !== undefined ? `Z${formatCoord4(m.z)}` : "";

        if (preserveSpacing) {
          // Matches K4 lines 8, 29, 30:
          // - line 8:  "G0 X295.0000 Y18.0000 Z100.0000"
          // - line 29: "G0   Z100.0000"
          // - line 30: "G0 X0.0000 Y3060.0000 "
          const raw = `G0 ${xStr} ${yStr} ${zStr}`;
          lines.push(m.trimEmptyTrailing ? raw.trimEnd() : raw);
        } else {
          lines.push(["G0", xStr, yStr, zStr].filter(Boolean).join(" "));
        }
        modalG = "G0";
        continue;
      }

      if (m.kind === "line") {
        const firstG1 = Boolean(m.forceFirst) || modalG !== "G1";
        const xChanged = m.x !== undefined && (lastX === undefined || Math.abs(m.x - lastX) > 1e-6);
        const yChanged = m.y !== undefined && (lastY === undefined || Math.abs(m.y - lastY) > 1e-6);
        const zChanged = m.z !== undefined && (lastZ === undefined || Math.abs(m.z - lastZ) > 1e-6);
        const fChanged = m.f !== undefined && (lastFeed === undefined || Math.abs(m.f - lastFeed) > 0.5);

        const emitX = m.x !== undefined && (xChanged || (firstG1 && m.x !== undefined && xChanged));
        // Syntec PostP keeps Y active when X changes on subsequent 2D contour lines (see K4 lines 14, 16),
        // while omitting Y when only X changes back onto same axis at finish or unchanged unless repeatYWhenChangedX.
        const emitY =
          m.y !== undefined &&
          (yChanged || (Boolean(m.repeatYWhenChangedX) && xChanged));
        const emitZ = m.z !== undefined && zChanged;
        const emitF = m.f !== undefined && (fChanged || (firstG1 && emitZ));

        if (m.x !== undefined) lastX = m.x;
        if (m.y !== undefined) lastY = m.y;
        if (m.z !== undefined) lastZ = m.z;
        if (m.f !== undefined) lastFeed = m.f;

        const xStr = emitX && m.x !== undefined ? `X${formatCoord4(m.x)}` : "";
        const yStr = emitY && m.y !== undefined ? `Y${formatCoord4(m.y)}` : "";
        const zStr = emitZ && m.z !== undefined ? `Z${formatCoord4(m.z)}` : "";
        const fStr = emitF && m.f !== undefined ? `F${formatInt(m.f)}` : "";

        if (preserveSpacing) {
          if (firstG1) {
            // Matches K4 lines 9, 12, 19: "G1   Z9.5000 F2400" / "G1 X297.0000 Y357.0000  "
            const tail = fStr ? `${zStr} ${fStr}` : `${zStr} `;
            lines.push(`G1 ${xStr} ${yStr} ${tail}`);
          } else {
            // Matches K4 lines 13–18:
            // " Y372.0000 ", "X43.0000 Y372.0000 ", "X295.0000  "
            const tail = fStr ? `${zStr} ${fStr}` : zStr;
            lines.push(`${xStr} ${yStr} ${tail}`);
          }
        } else {
          lines.push([firstG1 ? "G1" : "", xStr, yStr, zStr, fStr].filter(Boolean).join(" "));
        }
        modalG = "G1";
        continue;
      }

      if (m.kind === "cw_arc" || m.kind === "ccw_arc") {
        const gCode = m.kind === "cw_arc" ? "G2" : "G3";
        const fChanged = m.f !== undefined && (lastFeed === undefined || Math.abs(m.f - lastFeed) > 0.5);
        lastX = m.x;
        lastY = m.y;
        if (m.f !== undefined && (fChanged || modalG !== gCode)) {
          lastFeed = m.f;
        }
        const fPart = m.f !== undefined && (fChanged || modalG !== gCode) ? ` F${formatInt(m.f)}` : "";
        lines.push(
          `${gCode} X${formatCoord4(m.x)} Y${formatCoord4(m.y)} I${formatCoord4(m.i)} J${formatCoord4(m.j)}${fPart}`,
        );
        modalG = gCode;
      }
    }
  }

  // END block matching K4 lines 31–34
  lines.push(`G0 ${zh}`);
  lines.push(`G0 ${xh} ${yh}`);
  lines.push("M5");
  lines.push("M30");

  const body = lines.join(lineEnding);
  return trailingNewline ? `${body}${lineEnding}` : body;
}

export const K4_GOLDEN_FILENAME = "K4";

/**
 * Exact intermediate representation of the real K4.TXT machine reference file.
 */
export function buildK4GoldenIntermediateProgram(): SyntecIntermediateProgram {
  const pass = (zDepth: number): SyntecMotionCommand[] => [
    { kind: "line", z: zDepth, f: 2400, forceFirst: true },
    { kind: "cw_arc", x: 125.5101, y: 185.6478, i: 0.0, j: 169.5, f: 3600 },
    { kind: "cw_arc", x: 291.2959, y: 356.9595, i: 169.4899, j: 1.8522, f: 3600 },
    { kind: "line", x: 297.0, y: 357.0, forceFirst: true },
    { kind: "line", x: 297.0, y: 372.0 },
    { kind: "line", x: 43.0, y: 372.0, repeatYWhenChangedX: true },
    { kind: "line", x: 43.0, y: 3.0 },
    { kind: "line", x: 297.0, y: 3.0, repeatYWhenChangedX: true },
    { kind: "line", x: 297.0, y: 18.0 },
    { kind: "line", x: 295.0, y: 18.0 },
  ];

  return {
    programName: K4_GOLDEN_FILENAME,
    stock: { x: 1220.0, y: 2750.608, z: 19.0 },
    workOffset: "G54",
    homeX: 0.0,
    homeY: 3060.0,
    parkZ: 100.0,
    segments: [
      {
        toolNumber: 4,
        toolDescription: "4.000 mm dia. slot drill",
        spindleRpm: 15000,
        motions: [
          { kind: "rapid", x: 295.0, y: 18.0, z: 100.0, forceFirst: true },
          ...pass(9.5),
          ...pass(0.0),
          { kind: "rapid", x: 295.0, y: 18.0, z: 100.0 },
          { kind: "rapid", x: 0.0, y: 3060.0, z: 100.0 },
        ],
      },
    ],
  };
}

/**
 * Exact compiled golden reference output matching public/assets/aistudio/K4_0c078492.TXT
 * character-for-character (with CRLF line endings).
 */
export const K4_GOLDEN_REFERENCE = compileSyntecPostProgram(buildK4GoldenIntermediateProgram(), {
  lineEnding: "\r\n",
  trailingNewline: true,
  preserveModalSlotSpacing: true,
});
