import type { Cabinet, RoomConfig, RoomOpeningKind } from "../../types";

export type RoomTool = "select" | "draw-wall" | "place-door" | "place-window" | "place-archway" | "measure";
export type RoomViewMode = "2d" | "3d" | "split";
export type RoomLeftTab = "room" | "openings" | "cabinets" | "materials";

export type RoomSelection =
  | { kind: "none" }
  | { kind: "cabinet"; id: string }
  | { kind: "wall"; id: string }
  | { kind: "opening"; id: string; wallId: string };

export interface RoomHistorySnapshot {
  room: RoomConfig;
  cabinets: Cabinet[];
  label: string;
}

export interface RoomCursorReadout {
  x: number;
  z: number;
  hint?: string;
}

export interface CountertopFinishPreset {
  name: string;
  color: string;
}

export const COUNTERTOP_FINISH_PRESETS: CountertopFinishPreset[] = [
  { name: "Compact Quartz 38mm", color: "#cbd5e1" },
  { name: "Calacatta White", color: "#f1f5f9" },
  { name: "Natural Concrete", color: "#94a3b8" },
  { name: "Warm Butcher Oak", color: "#b78a58" },
  { name: "Charcoal Basalt", color: "#334155" },
];

export const CABINET_FINISH_SWATCHES: { name: string; color: string | null }[] = [
  { name: "Default", color: null },
  { name: "Alpine White", color: "#f2f1ed" },
  { name: "Warm Birch", color: "#d8c3a5" },
  { name: "Natural Oak", color: "#b78a58" },
  { name: "Sage Mist", color: "#94a89a" },
  { name: "Slate Blue", color: "#475569" },
  { name: "Graphite", color: "#27303f" },
];

export const ROOM_APPLIANCE_PRESET_IDS = new Set([
  "base-sink",
  "base-cooktop",
  "tall-oven-microwave",
  "tall-fridge",
]);

export function openingDefaultLabel(kind: RoomOpeningKind): string {
  return kind === "window" ? "Window" : kind === "archway" ? "Archway" : "Door";
}
