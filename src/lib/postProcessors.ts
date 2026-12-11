import type { Settings } from "../types";
import type { Sheet } from "./nesting";
import { generateToolpaths } from "./toolpath";

export type PostFamily = "iso_gcode" | "biesse_cix" | "scm_xxl" | "homag_mpr" | "parametric_dxf";

export type SpindleKind = "main_router" | "vertical_drill_bank" | "aggregate_saw";

export type IRInstruction =
  | {
      op: "header";
      programName: string;
      stockW: number;
      stockH: number;
      stockThk: number;
      side: "front" | "back";
    }
  | {
      op: "tool_change";
      slot: number;
      diameterMm: number;
      rpm: number;
      spindle: SpindleKind;
      toolName: string;
    }
  | { op: "rapid"; x: number; y: number; z: number }
  | { op: "plunge"; z: number; feedMmMin: number }
  | { op: "cut_line"; x: number; y: number; z: number; feedMmMin: number }
  | { op: "drill_bore"; x: number; y: number; depthMm: number; diameterMm: number; feedMmMin: number }
  | { op: "footer" };

export interface MachiningIR {
  sheetIndex: number;
  side: "front" | "back";
  instructions: IRInstruction[];
  estimatedCycleSec: number;
}

export interface MachineDialectProfile {
  id: string;
  vendor: string;
  model: string;
  family: PostFamily;
  fileExtension: string;
  parentProfileId?: string;
  axisMap: {
    origin: "bottom_left" | "top_left" | "bottom_right";
    invertY: boolean;
    zUpPositive: boolean;
    zDatum: "spoilerboard" | "top_of_sheet";
  };
  gcodeOpts?: {
    unitCode: "G21" | "G20";
    useLineNumbers: boolean;
    lineStep: number;
    toolChangeTemplate: string;
    supportsCannedDrill: boolean;
    headerLines: string[];
    footerLines: string[];
    precisionDigits: number;
  };
  macroOpts?: {
    drillMacroName: string;
    routeMacroName: string;
    programHeaderComment?: string;
  };
}

export interface PostEmitter {
  compile(ir: MachiningIR, profile: MachineDialectProfile): string;
}

function mapCoord(
  x: number,
  y: number,
  z: number,
  stockW: number,
  stockH: number,
  stockThk: number,
  axis: MachineDialectProfile["axisMap"],
): { x: number; y: number; z: number } {
  const mx = axis.origin === "bottom_right" ? stockW - x : x;
  const my = axis.invertY || axis.origin === "top_left" ? stockH - y : y;
  let mz = axis.zDatum === "top_of_sheet" ? z - stockThk : z;
  if (!axis.zUpPositive) mz = -mz;
  return { x: mx, y: my, z: mz };
}

const IsoGcodeEmitter: PostEmitter = {
  compile(ir, profile) {
    const opts = profile.gcodeOpts ?? {
      unitCode: "G21",
      useLineNumbers: false,
      lineStep: 10,
      toolChangeTemplate: "T{slot} M6",
      supportsCannedDrill: true,
      headerLines: ["%", "(CNC CABINET PRO)"],
      footerLines: ["M5", "G0 Z50.000", "M30", "%"],
      precisionDigits: 3,
    };
    const isSyntecDialect =
      profile.vendor.toLowerCase().includes("syntec") || profile.axisMap.zDatum === "spoilerboard";
    const fmt = (n: number) => n.toFixed(opts.precisionDigits);
    const header = ir.instructions.find((i): i is Extract<IRInstruction, { op: "header" }> => i.op === "header") ?? {
      op: "header",
      programName: "SHEET_01",
      stockW: 2440,
      stockH: 1220,
      stockThk: 18,
      side: "front",
    };

    const lines: string[] = isSyntecDialect
      ? [
          `(${header.programName})`,
          `(STOCK) (X=${header.stockW.toFixed(3)}, Y=${header.stockH.toFixed(3)}, Z=${header.stockThk.toFixed(3)})`,
          "G90 G80 G54",
        ]
      : [
          ...opts.headerLines,
          `(${profile.vendor} ${profile.model} - ${header.programName} - SIDE:${header.side.toUpperCase()})`,
          opts.unitCode,
          "G90 G17",
        ];
    let lineNo = opts.lineStep;
    const push = (cmd: string) => {
      lines.push(opts.useLineNumbers && !isSyntecDialect ? `N${lineNo} ${cmd}` : cmd);
      lineNo += opts.lineStep;
    };

    let curX = 0;
    let curY = 0;
    let isFirstTool = true;

    for (const inst of ir.instructions) {
      switch (inst.op) {
        case "tool_change":
          if (isSyntecDialect) {
            if (!isFirstTool) {
              push("G0 Z100.0000");
              push("M5");
              push("G49");
              push(`T${inst.slot}`);
              push(`G43 H${inst.slot}`);
              push("G0 X0.0000 Y3060.0000");
              push(`(TOOL NUMBER:${inst.slot}) (${inst.toolName})`);
              push(`M3 S${Math.round(inst.rpm)}`);
            } else {
              push(`T${inst.slot}`);
              push(`(TOOL NUMBER:${inst.slot}) (${inst.toolName})`);
              push(`G43 H${inst.slot}`);
              push(`G0 X0.0000 Y3060.0000 M3 S${Math.round(inst.rpm)}`);
              isFirstTool = false;
            }
          } else {
            opts.toolChangeTemplate
              .replace(/\{slot\}/g, String(inst.slot))
              .replace(/\{rpm\}/g, String(inst.rpm))
              .split("\n")
              .forEach(push);
            push(`S${inst.rpm} M3`);
          }
          break;
        case "rapid": {
          const p = mapCoord(inst.x, inst.y, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
          curX = inst.x;
          curY = inst.y;
          push(`G0 X${fmt(p.x)} Y${fmt(p.y)} Z${fmt(p.z)}`);
          break;
        }
        case "plunge": {
          const p = mapCoord(curX, curY, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
          push(`G1 Z${fmt(p.z)} F${Math.round(inst.feedMmMin)}`);
          break;
        }
        case "cut_line": {
          const p = mapCoord(inst.x, inst.y, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
          curX = inst.x;
          curY = inst.y;
          push(`G1 X${fmt(p.x)} Y${fmt(p.y)} Z${fmt(p.z)} F${Math.round(inst.feedMmMin)}`);
          break;
        }
        case "drill_bore": {
          const zStart = mapCoord(inst.x, inst.y, header.stockThk + 5, header.stockW, header.stockH, header.stockThk, profile.axisMap);
          const zBottom = mapCoord(inst.x, inst.y, header.stockThk - inst.depthMm, header.stockW, header.stockH, header.stockThk, profile.axisMap);
          if (opts.supportsCannedDrill && !isSyntecDialect) {
            push(`G81 X${fmt(zBottom.x)} Y${fmt(zBottom.y)} Z${fmt(zBottom.z)} R${fmt(zStart.z)} F${Math.round(inst.feedMmMin)}`);
            push("G80");
          } else {
            push(`G0 X${fmt(zStart.x)} Y${fmt(zStart.y)}`);
            push(`G1 Z${fmt(zBottom.z)} F${Math.round(inst.feedMmMin)}`);
            push(`G0 Z${fmt(zStart.z)}`);
          }
          break;
        }
        case "footer":
          opts.footerLines.forEach(push);
          break;
      }
    }
    return lines.join("\n");
  },
};

const BiesseCixEmitter: PostEmitter = {
  compile(ir, profile) {
    const header = ir.instructions.find((i): i is Extract<IRInstruction, { op: "header" }> => i.op === "header")!;
    const out: string[] = [
      "BEGIN ID CID3",
      "  REL= 5.0",
      "END ID",
      "BEGIN MAINDATA",
      `  LPX=${header.stockW.toFixed(2)}`,
      `  LPY=${header.stockH.toFixed(2)}`,
      `  LPZ=${header.stockThk.toFixed(2)}`,
      `  SIDE_NOTE="${header.side.toUpperCase()}"`,
      '  ORLST="1"',
      "END MAINDATA",
    ];
    let macroId = 1001;
    let activeTool = "T1";
    let inContour = false;
    let contourDepth = 18;

    const closeContour = () => {
      if (inContour) {
        out.push("BEGIN MACRO", "  NAME=ENDPATH", "END MACRO");
        inContour = false;
      }
    };

    for (const inst of ir.instructions) {
      if (inst.op === "tool_change") {
        closeContour();
        activeTool = inst.toolName.replace(/[^A-Za-z0-9_]/g, "_").slice(0, 24) || `T${inst.slot}`;
      } else if (inst.op === "drill_bore") {
        closeContour();
        const p = mapCoord(inst.x, inst.y, header.stockThk - inst.depthMm, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        out.push(
          "BEGIN MACRO",
          `  NAME=${profile.macroOpts?.drillMacroName ?? "BG"}`,
          `  PARAM,NAME=ID,VALUE="P${macroId++}"`,
          "  PARAM,NAME=SIDE,VALUE=0",
          `  PARAM,NAME=X,VALUE=${p.x.toFixed(2)}`,
          `  PARAM,NAME=Y,VALUE=${p.y.toFixed(2)}`,
          `  PARAM,NAME=DP,VALUE=${inst.depthMm.toFixed(2)}`,
          `  PARAM,NAME=DIA,VALUE=${inst.diameterMm.toFixed(2)}`,
          `  PARAM,NAME=TNM,VALUE="${activeTool}"`,
          "END MACRO",
        );
      } else if (inst.op === "plunge") {
        contourDepth = Math.max(0.5, header.stockThk - inst.z);
      } else if (inst.op === "cut_line") {
        const p = mapCoord(inst.x, inst.y, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        if (!inContour) {
          out.push(
            "BEGIN MACRO",
            `  NAME=${profile.macroOpts?.routeMacroName ?? "ROUT"}`,
            `  PARAM,NAME=ID,VALUE="G${macroId++}"`,
            `  PARAM,NAME=TNM,VALUE="${activeTool}"`,
            `  PARAM,NAME=DP,VALUE=${contourDepth.toFixed(2)}`,
            "END MACRO",
            "BEGIN MACRO",
            "  NAME=START_POINT",
            `  PARAM,NAME=X,VALUE=${p.x.toFixed(2)}`,
            `  PARAM,NAME=Y,VALUE=${p.y.toFixed(2)}`,
            "END MACRO",
          );
          inContour = true;
        } else {
          out.push(
            "BEGIN MACRO",
            "  NAME=LINE_EP",
            `  PARAM,NAME=XE,VALUE=${p.x.toFixed(2)}`,
            `  PARAM,NAME=YE,VALUE=${p.y.toFixed(2)}`,
            "END MACRO",
          );
        }
      } else if (inst.op === "rapid" || inst.op === "footer") {
        closeContour();
      }
    }
    return out.join("\n");
  },
};

const ScmXxlEmitter: PostEmitter = {
  compile(ir, profile) {
    const header = ir.instructions.find((i): i is Extract<IRInstruction, { op: "header" }> => i.op === "header")!;
    const lines: string[] = [
      `; ${profile.vendor} ${profile.model} Xilog / XXL`,
      `H DX=${header.stockW.toFixed(2)} DY=${header.stockH.toFixed(2)} DZ=${header.stockThk.toFixed(2)} -A C=0 T=0 R=1`,
      `C ${header.programName}_${header.side.toUpperCase()}`,
    ];
    let toolSlot = 1;
    let startedRoute = false;

    for (const inst of ir.instructions) {
      if (inst.op === "tool_change") {
        toolSlot = inst.slot;
        startedRoute = false;
      } else if (inst.op === "drill_bore") {
        startedRoute = false;
        const p = mapCoord(inst.x, inst.y, inst.depthMm, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        lines.push(
          `${profile.macroOpts?.drillMacroName ?? "XB"} X=${p.x.toFixed(2)} Y=${p.y.toFixed(2)} Z=${inst.depthMm.toFixed(2)} D=${inst.diameterMm.toFixed(2)} T=${toolSlot}`,
        );
      } else if (inst.op === "cut_line") {
        const p = mapCoord(inst.x, inst.y, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        const depth = Math.max(0.5, header.stockThk - inst.z);
        if (!startedRoute) {
          lines.push(`XG0 X=${p.x.toFixed(2)} Y=${p.y.toFixed(2)} Z=${depth.toFixed(2)} T=${toolSlot} C=0`);
          startedRoute = true;
        } else {
          lines.push(`XL2P X=${p.x.toFixed(2)} Y=${p.y.toFixed(2)} Z=${depth.toFixed(2)}`);
        }
      } else if (inst.op === "rapid") {
        startedRoute = false;
      }
    }
    lines.push("N X=0 Y=0");
    return lines.join("\n");
  },
};

const HomagMprEmitter: PostEmitter = {
  compile(ir, profile) {
    const header = ir.instructions.find((i): i is Extract<IRInstruction, { op: "header" }> => i.op === "header")!;
    const out: string[] = [
      "[H",
      'VERSION="4.0 Alpha"',
      `KM="${profile.vendor} ${profile.model} - ${header.programName} (${header.side})"`,
      "[001",
      `l="${header.stockW.toFixed(2)}"`,
      `b="${header.stockH.toFixed(2)}"`,
      `d="${header.stockThk.toFixed(2)}"`,
      "",
      "<100 \\WerkStck\\",
      `LA="${header.stockW.toFixed(2)}"`,
      `BR="${header.stockH.toFixed(2)}"`,
      `DI="${header.stockThk.toFixed(2)}"`,
      "",
    ];

    let toolNo = "101";
    for (const inst of ir.instructions) {
      if (inst.op === "tool_change") {
        toolNo = String(100 + inst.slot);
      } else if (inst.op === "drill_bore") {
        const p = mapCoord(inst.x, inst.y, inst.depthMm, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        out.push(
          `<102 \\${profile.macroOpts?.drillMacroName ?? "BohrVert"}\\`,
          `XA="${p.x.toFixed(2)}"`,
          `YA="${p.y.toFixed(2)}"`,
          `TI="${inst.depthMm.toFixed(2)}"`,
          `DU="${inst.diameterMm.toFixed(2)}"`,
          `TNO="${toolNo}"`,
          "",
        );
      }
    }

    let kpIdx = 1;
    let hasOpenContour = false;
    for (const inst of ir.instructions) {
      if (inst.op === "rapid") {
        hasOpenContour = false;
      } else if (inst.op === "cut_line") {
        const p = mapCoord(inst.x, inst.y, inst.z, header.stockW, header.stockH, header.stockThk, profile.axisMap);
        if (!hasOpenContour) {
          out.push(`]${kpIdx}`, `$E0`, `KP`, `X=${p.x.toFixed(2)}`, `Y=${p.y.toFixed(2)}`, `Z=${(header.stockThk - inst.z).toFixed(2)}`, "");
          kpIdx++;
          hasOpenContour = true;
        } else {
          out.push(`$E1`, `KL`, `X=${p.x.toFixed(2)}`, `Y=${p.y.toFixed(2)}`, `Z=${(header.stockThk - inst.z).toFixed(2)}`, "");
        }
      }
    }
    out.push("!");
    return out.join("\n");
  },
};

const ParametricDxfEmitter: PostEmitter = {
  compile(ir) {
    const header = ir.instructions.find((i): i is Extract<IRInstruction, { op: "header" }> => i.op === "header")!;
    const out: string[] = [
      "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC",
      "0\nSECTION\n2\nENTITIES",
      `0\nLWPOLYLINE\n8\nSHEET_BOUNDARY\n90\n4\n70\n1\n10\n0\n20\n0\n10\n${header.stockW}\n20\n0\n10\n${header.stockW}\n20\n${header.stockH}\n10\n0\n20\n${header.stockH}`,
    ];
    let prevX = 0;
    let prevY = 0;
    let layer = "CUT_T1";
    for (const inst of ir.instructions) {
      if (inst.op === "tool_change") {
        layer = `T${inst.slot}_D${inst.diameterMm}`;
      } else if (inst.op === "rapid") {
        prevX = inst.x;
        prevY = inst.y;
      } else if (inst.op === "cut_line") {
        const depth = Math.max(0.5, header.stockThk - inst.z);
        out.push(
          `0\nLINE\n8\n${layer}_Z${depth.toFixed(1)}\n10\n${prevX.toFixed(3)}\n20\n${prevY.toFixed(3)}\n11\n${inst.x.toFixed(3)}\n21\n${inst.y.toFixed(3)}`,
        );
        prevX = inst.x;
        prevY = inst.y;
      } else if (inst.op === "drill_bore") {
        out.push(
          `0\nCIRCLE\n8\nDRILL_D${inst.diameterMm}_Z${inst.depthMm.toFixed(1)}\n10\n${inst.x.toFixed(3)}\n20\n${inst.y.toFixed(3)}\n40\n${(inst.diameterMm / 2).toFixed(3)}`,
        );
      }
    }
    out.push("0\nENDSEC\n0\nEOF");
    return out.join("\n");
  },
};

export class PostProcessorRegistry {
  private profiles = new Map<string, MachineDialectProfile>();
  private emitters = new Map<PostFamily, PostEmitter>();

  constructor() {
    this.emitters.set("iso_gcode", IsoGcodeEmitter);
    this.emitters.set("biesse_cix", BiesseCixEmitter);
    this.emitters.set("scm_xxl", ScmXxlEmitter);
    this.emitters.set("homag_mpr", HomagMprEmitter);
    this.emitters.set("parametric_dxf", ParametricDxfEmitter);
    this.seedCatalog();
  }

  private seedCatalog() {
    const baseIso: MachineDialectProfile = {
      id: "base-iso-mm",
      vendor: "ISO Generic",
      model: "Metric G-Code (mm)",
      family: "iso_gcode",
      fileExtension: ".nc",
      axisMap: { origin: "bottom_left", invertY: false, zUpPositive: true, zDatum: "top_of_sheet" },
      gcodeOpts: {
        unitCode: "G21",
        useLineNumbers: false,
        lineStep: 10,
        toolChangeTemplate: "T{slot} M6\nG43 H{slot}",
        supportsCannedDrill: true,
        headerLines: ["%", "G90 G17 G40 G49 G80"],
        footerLines: ["M5", "G0 Z60.000", "G0 X0.000 Y0.000", "M30", "%"],
        precisionDigits: 3,
      },
    };
    const baseBiesse: MachineDialectProfile = {
      id: "base-biesse-cix",
      vendor: "Biesse",
      model: "BiesseWorks CIX",
      family: "biesse_cix",
      fileExtension: ".cix",
      axisMap: { origin: "top_left", invertY: true, zUpPositive: false, zDatum: "top_of_sheet" },
      macroOpts: { drillMacroName: "BG", routeMacroName: "ROUT" },
    };
    const baseScm: MachineDialectProfile = {
      id: "base-scm-xxl",
      vendor: "SCM",
      model: "Xilog Plus XXL",
      family: "scm_xxl",
      fileExtension: ".xxl",
      axisMap: { origin: "bottom_left", invertY: false, zUpPositive: false, zDatum: "top_of_sheet" },
      macroOpts: { drillMacroName: "XB", routeMacroName: "XG0" },
    };
    const baseHomag: MachineDialectProfile = {
      id: "base-homag-mpr",
      vendor: "Homag / Weeke",
      model: "WoodWOP MPR",
      family: "homag_mpr",
      fileExtension: ".mpr",
      axisMap: { origin: "bottom_left", invertY: false, zUpPositive: false, zDatum: "top_of_sheet" },
      macroOpts: { drillMacroName: "BohrVert", routeMacroName: "Kontur" },
    };
    const baseDxf: MachineDialectProfile = {
      id: "base-parametric-dxf",
      vendor: "Parametric DXF",
      model: "Layered CAM DXF",
      family: "parametric_dxf",
      fileExtension: ".dxf",
      axisMap: { origin: "bottom_left", invertY: false, zUpPositive: true, zDatum: "top_of_sheet" },
    };

    [baseIso, baseBiesse, baseScm, baseHomag, baseDxf].forEach((p) => this.profiles.set(p.id, p));

    // Generate 180+ real-world vendor/model post-processor profiles via declarative matrix
    const vendorSpecs: Array<{
      vendor: string;
      family: PostFamily;
      parentId: string;
      ext: string;
      models: string[];
      origin?: "bottom_left" | "top_left" | "bottom_right";
      canned?: boolean;
      lineNums?: boolean;
    }> = [
      {
        vendor: "Biesse",
        family: "biesse_cix",
        parentId: "base-biesse-cix",
        ext: ".cix",
        models: [
          "Rover A 1224", "Rover A 1536", "Rover A 1632", "Rover A 5-Axis", "Rover B 4.40", "Rover B 7.40",
          "Rover B FT 1536", "Rover B FT 2243", "Rover C 6.40", "Rover C 9.65", "Rover S FT 1224",
          "Rover S FT 1536", "Rover K FT 1536", "Rover J 1224", "Rover Gold 1224", "Skill 1224 G FT",
          "Skill 1536 G FT", "Skill 1836 G FT", "Kleever 1530", "Excel 1836", "Skipper 100", "Skipper 130",
          "Brema Eko 2.1", "Brema Eko 2.2", "BiesseWorks BPP Legacy (.bpp)",
        ],
      },
      {
        vendor: "SCM / Morbidelli",
        family: "scm_xxl",
        parentId: "base-scm-xxl",
        ext: ".xxl",
        models: [
          "Pratix S 12", "Pratix S 15", "Pratix Z1", "Pratix Z2", "Accord 25 FX", "Accord 30 FX",
          "Accord 40 FX", "Accord 50 FX", "Morbidelli M100", "Morbidelli M200", "Morbidelli M400",
          "Morbidelli N100", "Morbidelli N200", "Morbidelli P200", "Morbidelli Author M100",
          "Morbidelli Author X5", "Morbidelli Cyflex F900", "Morbidelli Cyflex HP", "Morbidelli Cx100",
          "Morbidelli Cx200", "SCM Tech Z1", "SCM Tech Z2", "SCM Tech Z5", "SCM Record 132", "SCM Xilog PGM",
        ],
      },
      {
        vendor: "Homag / Weeke",
        family: "homag_mpr",
        parentId: "base-homag-mpr",
        ext: ".mpr",
        models: [
          "Weeke BHP 200", "Weeke BHP 210", "Weeke BHP 220", "Weeke BHX 050", "Weeke BHX 055",
          "Weeke BHX 200", "Weeke Venture 106", "Weeke Venture 114", "Weeke Venture 230",
          "Weeke Venture 316", "Homag Centateq P-110", "Homag Centateq P-210", "Homag Centateq P-310",
          "Homag Centateq N-210", "Homag Centateq N-510", "Homag Vantage 100", "Homag Vantage 200",
          "Homag BMG 110", "Homag BMG 311", "Homag BMG 511", "Homag BOF 211", "Homag BAZ 222",
          "Homag Drillteq V-200", "Homag Drillteq V-500", "Homag WoodWOP 7.2 MPR",
        ],
      },
      {
        vendor: "Syntec / Industrial ATC",
        family: "iso_gcode",
        parentId: "base-iso-mm",
        ext: ".TXT",
        canned: true,
        lineNums: true,
        models: [
          "Syntec 6MA ATC", "Syntec 6MB ATC", "Syntec 6MD ATC", "Syntec 11MA", "Syntec 21MA",
          "Syntec 22MA", "Syntec 60WE", "Syntec EZ4", "Blue Elephant 1325 ATC", "Blue Elephant 1530 ATC",
          "QuickCNC K60MT", "QuickCNC K1325", "EXCITECH E2 Nesting", "EXCITECH E4", "KDT KN-2310DE",
          "KDT KN-3710D", "Nanxing NCB2412", "Nanxing NCE2812", "Homag China E30", "LNC MW2200",
          "LNC M520", "Weihong NK260", "Weihong NK300", "RichAuto A18", "RichAuto B58",
        ],
      },
      {
        vendor: "Fanuc / Haas / Siemens",
        family: "iso_gcode",
        parentId: "base-iso-mm",
        ext: ".nc",
        canned: true,
        lineNums: true,
        models: [
          "Fanuc 0i-MF", "Fanuc 0i-MD", "Fanuc 31i-B5", "Fanuc 18i-MB", "Fanuc Robodrill",
          "Haas GR-510", "Haas GR-712", "Haas VF-2TR", "Siemens Sinumerik 828D", "Siemens Sinumerik 840D",
          "Mitsubishi M70", "Mitsubishi M80", "Fagor 8055", "Fagor 8065", "Heidenhain TNC 640",
          "Osai Open 20", "Osai Series 10", "Num Flexium+", "B&R Automation CNC", "Beckhoff TwinCAT CNC",
        ],
      },
      {
        vendor: "North American Routers",
        family: "iso_gcode",
        parentId: "base-iso-mm",
        ext: ".tap",
        canned: false,
        lineNums: false,
        models: [
          "Thermwood QCore 45", "Thermwood Cut Ready 43", "Thermwood C40", "Thermwood C67",
          "Anderson Stratos Pro", "Anderson Selexx Mate", "Anderson Exxact", "ShopSabre Pro 408",
          "ShopSabre IS510", "ShopSabre RC8", "Multicam 3000 Series", "Multicam 5000 Series",
          "AXYZ Infinite 4008", "AXYZ WoodWorker", "CR Onsrud M-Series", "CR Onsrud Q-Series",
          "Komodo ATC 4896", "Laguna SmartShop II", "Laguna SmartShop SUV", "Camaster Cobra ATC",
          "Camaster Panther", "Avid CNC Pro 4896", "ShopBot PRSalpha", "Onefinity Elite Masso", "Centroid Acorn",
        ],
      },
      {
        vendor: "European & Hobby Controllers",
        family: "iso_gcode",
        parentId: "base-iso-mm",
        ext: ".nc",
        canned: false,
        lineNums: false,
        models: [
          "Felder Format4 Profit H08", "Felder Format4 Profit H10", "Felder Format4 Profit H200",
          "Felder Format4 Creator 950", "Holz-Her Dynestic 7505", "Holz-Her Dynestic 7535",
          "Holz-Her Epicon 7235", "Busellato Jet Optima", "Busellato Easy Jet", "Masterwood Project 265",
          "Masterwood Winner 485", "Vitap Point K2", "Vitap Point Grooving", "GRBL 1.1f Metric",
          "grblHAL 32-bit", "FluidNC", "Mach3 Mill/Router", "Mach4 Industrial", "LinuxCNC 2.9",
          "UCCNC Stepcraft", "EdingCNC", "PlanetCNC TNG", "Estlcam", "OpenBuilds BlackBox", "Masso G3 Touch",
        ],
      },
      {
        vendor: "Parametric DXF CAD/CAM",
        family: "parametric_dxf",
        parentId: "base-parametric-dxf",
        ext: ".dxf",
        models: [
          "ArtCAM Layered DXF", "VCarve Pro / Aspire DXF", "AlphaCAM Parametric DXF",
          "EnRoute Multi-Layer DXF", "AutoCAD R12 Polyline DXF", "Maestro CNC DXF",
          "WoodWOP DXF-Import Layering", "BiesseWorks DXF-Import", "TpaCAD DXF", "Genio DXF",
        ],
      },
    ];

    for (const group of vendorSpecs) {
      for (const model of group.models) {
        const slug = `${group.vendor}-${model}`
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        const ext = model.includes("(.bpp)") ? ".bpp" : group.ext;
        const isSyntecGroup = group.vendor.includes("Syntec");
        this.profiles.set(slug, {
          id: slug,
          vendor: group.vendor,
          model,
          family: group.family,
          parentProfileId: group.parentId,
          fileExtension: ext,
          axisMap: {
            origin: group.origin ?? (group.family === "biesse_cix" ? "top_left" : "bottom_left"),
            invertY: group.family === "biesse_cix",
            zUpPositive: group.family === "iso_gcode" || group.family === "parametric_dxf",
            zDatum: isSyntecGroup ? "spoilerboard" : "top_of_sheet",
          },
          ...(group.family === "iso_gcode"
            ? {
                gcodeOpts: isSyntecGroup
                  ? {
                      unitCode: "G21",
                      useLineNumbers: false,
                      lineStep: 10,
                      toolChangeTemplate: "T{slot}\nG43 H{slot}",
                      supportsCannedDrill: false,
                      headerLines: ["G90 G80 G54"],
                      footerLines: ["G0 Z100.0000", "G0 X0.0000 Y3060.0000", "M5", "M30"],
                      precisionDigits: 4,
                    }
                  : {
                      unitCode: "G21",
                      useLineNumbers: !!group.lineNums,
                      lineStep: 10,
                      toolChangeTemplate: "T{slot} M6\nG43 H{slot}",
                      supportsCannedDrill: !!group.canned,
                      headerLines: ["%", "G90 G17 G40 G49 G80"],
                      footerLines: ["M5", "G0 Z60.000", "M30", "%"],
                      precisionDigits: 3,
                    },
              }
            : {}),
        });
      }
    }
  }

  listProfiles(): MachineDialectProfile[] {
    return Array.from(this.profiles.values()).filter((p) => !p.id.startsWith("base-"));
  }

  resolveProfile(id: string): MachineDialectProfile {
    const profile = this.profiles.get(id);
    if (!profile) throw new Error(`Unknown post-processor dialect: ${id}`);
    if (!profile.parentProfileId) return profile;
    const parent = this.resolveProfile(profile.parentProfileId);
    return {
      ...parent,
      ...profile,
      axisMap: { ...parent.axisMap, ...profile.axisMap },
      gcodeOpts: profile.gcodeOpts ? { ...parent.gcodeOpts, ...profile.gcodeOpts } : parent.gcodeOpts,
      macroOpts: profile.macroOpts ? { ...parent.macroOpts, ...profile.macroOpts } : parent.macroOpts,
    };
  }

  emit(ir: MachiningIR, profileId: string): { profile: MachineDialectProfile; content: string; lineCount: number } {
    const profile = this.resolveProfile(profileId);
    const emitter = this.emitters.get(profile.family);
    if (!emitter) throw new Error(`No emitter for post family: ${profile.family}`);
    const content = emitter.compile(ir, profile);
    return {
      profile,
      content,
      lineCount: content.split("\n").length,
    };
  }
}

export const postProcessorRegistry = new PostProcessorRegistry();

/**
 * Converts a nested Sheet into canonical MachiningIR for either "front" or "back" (flipside) passes.
 * Flipside pass mirrors X across the sheet width so dowel/hinge datum edges stay aligned on flip.
 */
export function buildSheetMachiningIR(
  sheet: Sheet,
  settings: Settings,
  side: "front" | "back" = "front",
  flipAxis: "X" | "Y" = "X",
): MachiningIR {
  const activeProfile =
    settings.machineProfiles.find((m) => m.id === settings.activeMachineProfileId) ?? settings.machineProfiles[0];
  const instructions: IRInstruction[] = [
    {
      op: "header",
      programName: `SHEET_${sheet.index + 1}`,
      stockW: sheet.sheetW,
      stockH: sheet.sheetH,
      stockThk: sheet.thickness,
      side,
    },
  ];

  const mirrorPoint = (x: number, y: number): [number, number] => {
    if (side === "front") return [x, y];
    return flipAxis === "X" ? [sheet.sheetW - x, y] : [x, sheet.sheetH - y];
  };

  let totalDistance = 0;

  // Group drill bores first
  const bores: Array<{ x: number; y: number; depth: number; dia: number }> = [];
  const cuts: Array<{ pts: [number, number][]; depth: number }> = [];

  for (const pp of sheet.placed) {
    const tps = generateToolpaths(pp.part, activeProfile);
    for (const tp of tps) {
      if (tp.kind === "hole" && tp.center && tp.radius != null) {
        const boreDia = tp.toolDiameter || tp.radius * 2;
        const isFlipHole = pp.part.name.toLowerCase().includes("door") && boreDia >= 30;
        const belongsToSide = side === "back" ? isFlipHole : !isFlipHole;
        if (!belongsToSide) continue;
        const [lx, ly] = pp.rotated ? [tp.center[1], pp.part.w - tp.center[0]] : tp.center;
        const [sx, sy] = mirrorPoint(pp.x + lx, pp.y + ly);
        bores.push({ x: sx, y: sy, depth: tp.depth ?? 12.5, dia: boreDia });
      } else if (side === "front" && (tp.kind === "profile" || tp.kind === "groove" || tp.kind === "cutout") && tp.points && tp.points.length >= 2) {
        const mapped = tp.points.map(([px, py]) => {
          const [lx, ly] = pp.rotated ? [py, pp.part.w - px] : [px, py];
          return mirrorPoint(pp.x + lx, pp.y + ly);
        });
        cuts.push({ pts: mapped, depth: tp.depth ?? sheet.thickness });
      }
    }
  }

  if (bores.length > 0) {
    instructions.push({
      op: "tool_change",
      slot: 2,
      diameterMm: bores[0].dia,
      rpm: 6000,
      spindle: "vertical_drill_bank",
      toolName: `DRILL_${bores[0].dia}MM`,
    });
    for (const b of bores) {
      instructions.push({
        op: "drill_bore",
        x: b.x,
        y: b.y,
        depthMm: b.depth,
        diameterMm: b.dia,
        feedMmMin: 1200,
      });
      totalDistance += 80;
    }
  }

  if (cuts.length > 0) {
    const routerDia = settings.bitDiameter || 8;
    instructions.push({
      op: "tool_change",
      slot: 1,
      diameterMm: routerDia,
      rpm: 18000,
      spindle: "main_router",
      toolName: `COMP_${routerDia}MM`,
    });
    for (const cut of cuts) {
      const [sx, sy] = cut.pts[0];
      instructions.push({ op: "rapid", x: sx, y: sy, z: sheet.thickness + 12 });
      instructions.push({ op: "plunge", z: sheet.thickness - cut.depth, feedMmMin: 900 });
      for (let i = 1; i < cut.pts.length; i++) {
        const [nx, ny] = cut.pts[i];
        const [px, py] = cut.pts[i - 1];
        totalDistance += Math.hypot(nx - px, ny - py);
        instructions.push({ op: "cut_line", x: nx, y: ny, z: sheet.thickness - cut.depth, feedMmMin: 4200 });
      }
      instructions.push({ op: "rapid", x: cut.pts[cut.pts.length - 1][0], y: cut.pts[cut.pts.length - 1][1], z: sheet.thickness + 12 });
    }
  }

  instructions.push({ op: "footer" });
  return {
    sheetIndex: sheet.index,
    side,
    instructions,
    estimatedCycleSec: Math.max(8, Math.round(totalDistance / 65 + bores.length * 1.4)),
  };
}
