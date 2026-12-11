import type { MachineToolProfile, MachineToolSlot } from "../types";
import {
  ATC_OPERATION_TOOLING_RULES_ID,
  ATC_T4_CUT_TOOL_NUMBER,
  ATC_T5_LINEAR_CLEAR_TOOL_NUMBER,
} from "./atcTools";

export const ARTCAM_TDB_TOOL_LIBRARY_ID = "artcam-2018-tdb-v1";

export interface ArtcamTdbTool {
  recordType: string;
  name: string;
  description: string;
  slotNumber: number | null;
  diameter: number | null;
  kind: MachineToolSlot["kind"];
  toolShape: Exclude<MachineToolSlot["toolShape"], undefined>;
  stepOverMm: number | null;
  spindleSpeedRpm: number | null;
  feedRateMmPerSec: number | null;
  plungeRateMmPerSec: number | null;
  fluteCount: number | null;
}

export interface ArtcamTdbGroup {
  name: string;
  notes: string;
  tools: ArtcamTdbTool[];
  groups: ArtcamTdbGroup[];
}

interface TdbTag {
  name: string;
  start: number;
  end: number;
}

interface TdbString {
  start: number;
  end: number;
  value: string;
}

const TAG_PATTERN = /tpmDB_[A-Za-z]+/g;
const STRING_MARKER = [0xff, 0xfe, 0xff] as const;

function findTags(bytes: Uint8Array): TdbTag[] {
  const ascii = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return [...ascii.matchAll(TAG_PATTERN)].map((match) => ({
    name: match[0],
    start: match.index ?? 0,
    end: (match.index ?? 0) + match[0].length,
  }));
}

function readStringRecords(bytes: Uint8Array, start: number, end: number): TdbString[] {
  const records: TdbString[] = [];
  for (let index = start; index + 4 <= end; index++) {
    if (
      bytes[index] !== STRING_MARKER[0] ||
      bytes[index + 1] !== STRING_MARKER[1] ||
      bytes[index + 2] !== STRING_MARKER[2]
    ) continue;

    const characterCount = bytes[index + 3];
    const valueStart = index + 4;
    const valueEnd = valueStart + characterCount * 2;
    if (valueEnd > end) continue;
    const value = new TextDecoder("utf-16le").decode(bytes.subarray(valueStart, valueEnd)).trim();
    records.push({ start: index, end: valueEnd, value });
    index = valueEnd - 1;
  }
  return records;
}

function readStrings(bytes: Uint8Array, start: number, end: number): string[] {
  return readStringRecords(bytes, start, end).map(({ value }) => value).filter(Boolean);
}

function parseDiameter(name: string): number | null {
  const millimeters = name.match(/(\d+(?:\.\d+)?)\s*mm\b/i);
  const trailingToolSize = name.match(/(?:^T\d+\s+)?(?:.+?\s+)?(\d+(?:\.\d+)?)\s*$/i);
  const value = Number(millimeters?.[1] ?? trailingToolSize?.[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function parseToolShape(name: string, recordType: string): Exclude<MachineToolSlot["toolShape"], undefined> {
  if (/\bend[\s-]*mill\b/i.test(name)) return "end-mill";
  if (/\bslot[\s-]*drill\b/i.test(name)) return "slot-drill";
  if (/\bball(?:[\s-]*nose)?\b/i.test(name)) return "ball-nose";
  if (/round[\s-]*over/i.test(name)) return "roundover";
  if (/\bv[\s-]*bit\b/i.test(name)) return "v-bit";
  if (/\bhand(?:\b|\d)/i.test(name)) return "hand";
  if (/conical/i.test(name)) return "conical";
  if (/ogee|raised[\s-]*panel/i.test(name)) return "moulding";
  if (/BallnoseTool/i.test(recordType)) return "ball-nose";
  if (/RoundoverTool/i.test(recordType)) return "roundover";
  if (/VBitTool/i.test(recordType)) return "v-bit";
  if (/SlotDrillTool/i.test(recordType)) return "slot-drill";
  if (/DrillTool/i.test(recordType)) return "drill";
  return "unknown";
}

function readPositiveDouble(bytes: Uint8Array, offset: number): number | null {
  if (offset + 8 > bytes.length) return null;
  const value = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getFloat64(offset, true);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function readParameters(bytes: Uint8Array, offset: number): Pick<
  ArtcamTdbTool,
  "stepOverMm" | "spindleSpeedRpm" | "feedRateMmPerSec" | "plungeRateMmPerSec" | "fluteCount"
> {
  const block = bytes.subarray(offset);
  const fluteCount = block.length >= 36
    ? new DataView(block.buffer, block.byteOffset, block.byteLength).getUint32(32, true)
    : 0;
  return {
    stepOverMm: readPositiveDouble(block, 0),
    spindleSpeedRpm: readPositiveDouble(block, 8),
    feedRateMmPerSec: readPositiveDouble(block, 16),
    plungeRateMmPerSec: readPositiveDouble(block, 24),
    fluteCount: fluteCount > 0 && fluteCount <= 20 ? fluteCount : null,
  };
}

function parseTool(
  recordType: string,
  nameRecord: TdbString,
  descriptionRecord: TdbString | undefined,
  parameterBytes: Uint8Array,
): ArtcamTdbTool | null {
  const name = nameRecord.value.trim();
  if (!name) return null;
  const slot = name.match(/^T(\d{1,2})\b/i);
  const parameters = readParameters(parameterBytes, 0);
  return {
    recordType,
    name,
    description: descriptionRecord?.value ?? "",
    slotNumber: slot ? Number(slot[1]) : null,
    diameter: parseDiameter(name),
    kind: /DrillTool$/i.test(recordType) && !/SlotDrillTool$/i.test(recordType) ? "drill" : "router",
    toolShape: parseToolShape(name, recordType),
    ...parameters,
  };
}

function parseToolRecords(recordType: string, bytes: Uint8Array, start: number, end: number): ArtcamTdbTool[] {
  const strings = readStringRecords(bytes, start, end);
  const tools: ArtcamTdbTool[] = [];
  for (let index = 0; index < strings.length; index += 2) {
    const name = strings[index];
    if (!name) continue;
    const description = strings[index + 1];
    const parameterStart = description?.end ?? name.end;
    const parameterEnd = strings[index + 2]?.start ?? end;
    const tool = parseTool(
      recordType,
      name,
      description,
      bytes.subarray(parameterStart, parameterEnd),
    );
    if (tool) tools.push(tool);
  }
  return tools;
}

export function parseArtcamTdb(input: ArrayBuffer | Uint8Array): ArtcamTdbGroup[] {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const tags = findTags(bytes);
  if (!tags.some((tag) => tag.name === "tpmDB_GroupStart")) {
    throw new Error("This file is not a supported ArtCAM tool database or its group records are damaged.");
  }

  const roots: ArtcamTdbGroup[] = [];
  const stack: ArtcamTdbGroup[] = [];
  for (let index = 0; index < tags.length; index++) {
    const tag = tags[index];
    const nextTagStart = tags[index + 1]?.start ?? bytes.length;
    if (tag.name === "tpmDB_GroupStart") {
      const strings = readStrings(bytes, tag.end, nextTagStart);
      const group: ArtcamTdbGroup = {
        name: strings[0] ?? `Tool group ${roots.length + 1}`,
        notes: strings[1] ?? "",
        tools: [],
        groups: [],
      };
      if (stack.length) stack[stack.length - 1].groups.push(group);
      else roots.push(group);
      stack.push(group);
      continue;
    }
    if (tag.name === "tpmDB_GroupEnd") {
      stack.pop();
      continue;
    }
    if (!stack.length || !/Tool$/i.test(tag.name)) continue;
    stack[stack.length - 1].tools.push(...parseToolRecords(tag.name, bytes, tag.end, nextTagStart));
  }

  if (!roots.length) throw new Error("The ArtCAM database has no readable tool groups.");
  return roots;
}

export function createArtcamTdbProfile(
  group: ArtcamTdbGroup,
  id: string,
  fileName: string,
): MachineToolProfile {
  const tools: MachineToolSlot[] = Array.from({ length: 12 }, (_, index) => ({
    toolNumber: index + 1,
    name: "",
    kind: "router",
    toolShape: "unknown",
    enabled: false,
    diameter: 0,
    maxStepDown: 0,
    stepOverPercent: 40,
    spindleSpeed: 0,
    feedRate: 0,
    plungeRate: 0,
  }));
  const warnings: string[] = [];
  const assignedSlots = new Set<number>();

  for (const source of group.tools) {
    const slot = source.slotNumber;
    if (slot == null) {
      warnings.push(`${source.name}: no T1–T12 slot number was found; not assigned.`);
      continue;
    }
    if (slot < 1 || slot > tools.length) {
      warnings.push(`${source.name}: T${slot} is outside the supported T1–T12 ATC range; not assigned.`);
      continue;
    }
    if (assignedSlots.has(slot)) {
      warnings.push(`T${slot} appears more than once in ${group.name}; the first record was kept.`);
      continue;
    }
    assignedSlots.add(slot);
    if (!source.diameter) {
      warnings.push(`${source.name}: cutter diameter was not clear in its name; T${slot} is disabled.`);
      tools[slot - 1] = {
        ...tools[slot - 1],
        name: source.name,
        sourceDescription: source.description,
        sourceRecordType: source.recordType,
        toolShape: source.toolShape,
      };
      continue;
    }
    const current = tools[slot - 1];
    tools[slot - 1] = {
      ...current,
      name: source.name,
      kind: source.kind,
      toolShape: source.toolShape,
      sourceRecordType: source.recordType,
      enabled: source.toolShape === "end-mill" || source.toolShape === "slot-drill" || source.toolShape === "drill",
      diameter: source.diameter,
      sourceStepOverMm: source.stepOverMm ?? undefined,
      sourceSpindleSpeedRpm: source.spindleSpeedRpm ?? undefined,
      sourceFeedRateMmPerSec: source.feedRateMmPerSec ?? undefined,
      sourcePlungeRateMmPerSec: source.plungeRateMmPerSec ?? undefined,
      sourceFluteCount: source.fluteCount ?? undefined,
      stepOverPercent: source.stepOverMm != null && source.diameter
        ? source.stepOverMm / source.diameter * 100
        : 0,
      spindleSpeed: source.spindleSpeedRpm ?? 0,
      feedRate: (source.feedRateMmPerSec ?? 0) * 60,
      plungeRate: (source.plungeRateMmPerSec ?? 0) * 60,
      sourceDescription: source.description,
    };
    if (!source.stepOverMm || !source.spindleSpeedRpm || !source.feedRateMmPerSec || !source.plungeRateMmPerSec) {
      warnings.push(`${source.name}: one or more ArtCAM cutting values are missing; review this tool before use.`);
    }
    if (!["end-mill", "slot-drill", "drill"].includes(source.toolShape)) {
      warnings.push(`${source.name}: imported as ${source.toolShape}; the 2D toolpath simulator does not model this cutter shape, so the slot is disabled.`);
    }
  }

  const mappedCutTool = tools.find((tool) =>
    tool.toolNumber === ATC_T4_CUT_TOOL_NUMBER && tool.enabled && tool.toolShape === "end-mill",
  );
  const mappedGrooveTool = tools.find((tool) =>
    tool.toolNumber === ATC_T5_LINEAR_CLEAR_TOOL_NUMBER && tool.enabled && tool.toolShape === "end-mill",
  );
  const activeCutter = mappedCutTool ?? tools.find((tool) => tool.enabled && tool.kind === "router");
  if (!activeCutter) throw new Error(`Group "${group.name}" has no slotted router tool with a readable diameter.`);
  const activeDrill = tools.find((tool) => tool.enabled && tool.kind === "drill");
  const name = `${fileName.replace(/\.tdb$/i, "")} · ${group.name}`;
  return {
    id,
    name,
    controller: "syntec-atc",
    toolLibraryId: ARTCAM_TDB_TOOL_LIBRARY_ID,
    operationToolingId: mappedCutTool && mappedGrooveTool ? ATC_OPERATION_TOOLING_RULES_ID : "",
    spindleSpeed: activeCutter.spindleSpeed,
    spindleSpeedConfigured: activeCutter.spindleSpeed > 0,
    toolDiameter: activeCutter.diameter,
    maxStepDown: activeCutter.maxStepDown,
    feedRate: activeCutter.feedRate,
    plungeRate: activeCutter.plungeRate,
    rapidRate: 0,
    tools,
    activeCutToolNumber: activeCutter.toolNumber,
    activeDrillToolNumber: activeDrill?.toolNumber ?? 0,
    sourceTdbGroup: group.name,
    sourceTdbWarnings: [
      ...warnings,
      "ArtCAM step-over, spindle, feed, and plunge values were imported. Maximum step-down and rapid rate still require machine-specific setup and verification.",
    ],
  };
}
