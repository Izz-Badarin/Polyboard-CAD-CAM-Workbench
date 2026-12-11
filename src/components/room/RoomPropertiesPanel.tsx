import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Copy,
  DoorOpen,
  LayoutGrid,
  Magnet,
  PencilRuler,
  RotateCw,
  Scissors,
  Sliders,
  SquareSplitHorizontal,
  Trash2,
} from "lucide-react";
import type {
  Cabinet,
  RoomConfig,
  RoomOpeningKind,
  Settings,
} from "../../types";
import { plyMaterialsOf } from "../../lib/defaults";
import {
  clampOpeningToWall,
  createRoomOpening,
  deleteWallSegment,
  detectClosedRoomLoop,
  getRoomDimensions,
  resizeWallSegment,
  snapCabinetInRoom,
  splitWallSegment,
  wallLength,
  type ExtendedRoomIssue,
} from "../../lib/roomPlanner";
import { Btn, Num, PropRow, PropSection } from "../ui";
import { CABINET_FINISH_SWATCHES, type RoomSelection } from "./roomTypes";

export function RoomPropertiesPanel({
  collapsed,
  onToggleCollapse,
  room,
  onChangeRoom,
  cabinets,
  settings,
  selection,
  onSelect,
  issues,
  onUpdateCabinet,
  onDuplicateCabinet,
  onDeleteCabinet,
  onEditCabinet,
  onAutoArrange,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  room: RoomConfig;
  onChangeRoom: (next: RoomConfig, historyLabel?: string) => void;
  cabinets: Cabinet[];
  settings: Settings;
  selection: RoomSelection;
  onSelect: (sel: RoomSelection) => void;
  issues: ExtendedRoomIssue[];
  onUpdateCabinet: (id: string, fn: (c: Cabinet) => Cabinet, historyLabel?: string) => void;
  onDuplicateCabinet: (id: string) => void;
  onDeleteCabinet: (id: string) => void;
  onEditCabinet: (id: string) => void;
  onAutoArrange: () => void;
}) {
  const dims = useMemo(() => getRoomDimensions(room), [room]);
  const isClosed = useMemo(() => detectClosedRoomLoop(room.walls) !== null, [room.walls]);
  const plyMats = useMemo(() => plyMaterialsOf(settings), [settings]);

  const selectedWall =
    selection.kind === "wall" ? room.walls.find((w) => w.id === selection.id) ?? null : null;
  const selectedOpening =
    selection.kind === "opening"
      ? (room.openings ?? []).find((o) => o.id === selection.id) ?? null
      : null;
  const selectedOpeningWall = selectedOpening
    ? room.walls.find((w) => w.id === selectedOpening.wallId) ?? null
    : null;
  const selectedCab =
    selection.kind === "cabinet" ? cabinets.find((c) => c.id === selection.id) ?? null : null;

  const [wallLenDraft, setWallLenDraft] = useState<number>(selectedWall ? Math.round(wallLength(selectedWall)) : 0);
  const [wallAnchor, setWallAnchor] = useState<"start" | "end">("start");

  useEffect(() => {
    if (selectedWall) setWallLenDraft(Math.round(wallLength(selectedWall)));
  }, [selectedWall]);

  if (collapsed) {
    return (
      <aside className="flex w-10 shrink-0 flex-col items-center gap-2 border-l border-slate-200 bg-slate-50 py-2 dark:border-white/[0.08] dark:bg-[#0b121e]">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand inspector panel"
          aria-label="Expand right inspector panel"
          className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-ink-300 hover:text-ink-100 dark:border-white/[0.1] dark:bg-white/[0.04]"
        >
          <ChevronLeft size={14} />
        </button>
        <Sliders size={15} className="mt-1 text-ink-400" />
      </aside>
    );
  }

  const updateWallField = (wallId: string, patch: Partial<RoomConfig["walls"][number]>, label: string) => {
    onChangeRoom(
      {
        ...room,
        walls: room.walls.map((w) => (w.id === wallId ? { ...w, ...patch } : w)),
      },
      label,
    );
  };

  const updateOpeningField = (
    openingId: string,
    fn: (op: NonNullable<RoomConfig["openings"]>[number]) => NonNullable<RoomConfig["openings"]>[number],
    label: string,
  ) => {
    const wallMap = new Map(room.walls.map((w) => [w.id, w]));
    onChangeRoom(
      {
        ...room,
        openings: (room.openings ?? []).map((o) => {
          if (o.id !== openingId) return o;
          const updated = fn(o);
          const wall = wallMap.get(updated.wallId);
          return wall ? clampOpeningToWall(updated, wall) : updated;
        }),
      },
      label,
    );
  };

  const cabIssues = selectedCab ? issues.filter((i) => i.cabinetId === selectedCab.id) : [];

  return (
    <aside className="flex w-[292px] shrink-0 flex-col border-l border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#0b121e]">
      <div className="flex items-center justify-between border-b border-slate-200 px-2.5 py-2 dark:border-white/[0.08]">
        <span className="truncate text-[11px] font-bold uppercase tracking-wider text-ink-300">
          {selectedCab
            ? "Cabinet Properties"
            : selectedWall
            ? "Wall Properties"
            : selectedOpening
            ? "Opening Properties"
            : "Room Inspector"}
        </span>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse inspector panel"
          aria-label="Collapse right inspector panel"
          className="flex h-6 w-6 items-center justify-center rounded text-ink-400 hover:bg-slate-100 hover:text-ink-100 dark:hover:bg-white/[0.06]"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* ================= NO SELECTION: ROOM OVERVIEW ================= */}
        {selection.kind === "none" && (
          <>
            <PropSection title="Room Summary">
              <PropRow label="Envelope">
                <span className="font-mono text-[11.5px] tabular-nums text-ink-100">
                  {dims.width} × {dims.depth} × {dims.height} mm
                </span>
              </PropRow>
              <PropRow label="Perimeter">
                <span className="text-[11.5px] font-medium text-ink-200">
                  {room.walls.length} walls ({isClosed ? "Closed loop" : "Open run"})
                </span>
              </PropRow>
              <PropRow label="Openings">
                <span className="font-mono text-[11.5px] tabular-nums text-ink-200">
                  {(room.openings ?? []).length}
                </span>
              </PropRow>
              <PropRow label="Cabinets">
                <span className="font-mono text-[11.5px] tabular-nums text-ink-200">
                  {cabinets.length}
                </span>
              </PropRow>
              <div className="p-2.5">
                <Btn
                  size="sm"
                  className="w-full"
                  disabled={cabinets.length === 0}
                  onClick={onAutoArrange}
                >
                  <LayoutGrid size={13} /> Auto-Arrange All Cabinets
                </Btn>
              </div>
            </PropSection>

            <PropSection title="Countertop & Plinth">
              <PropRow label="Countertop">
                <label className="flex items-center gap-2 text-[11.5px] text-ink-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={room.countertop.enabled}
                    onChange={(e) =>
                      onChangeRoom(
                        {
                          ...room,
                          countertop: { ...room.countertop, enabled: e.target.checked },
                        },
                        "Toggle countertop",
                      )
                    }
                  />
                  Auto over base runs
                </label>
              </PropRow>
              <PropRow label="Thickness (mm)">
                <Num
                  value={room.countertop.thickness}
                  min={12}
                  max={100}
                  step={2}
                  disabled={!room.countertop.enabled}
                  onChange={(v) =>
                    onChangeRoom(
                      { ...room, countertop: { ...room.countertop, thickness: Math.round(v) } },
                      "Countertop thickness",
                    )
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Front Overhang">
                <Num
                  value={room.countertop.frontOverhang}
                  min={0}
                  max={80}
                  step={5}
                  disabled={!room.countertop.enabled}
                  onChange={(v) =>
                    onChangeRoom(
                      { ...room, countertop: { ...room.countertop, frontOverhang: Math.round(v) } },
                      "Countertop overhang",
                    )
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Backsplash (mm)">
                <Num
                  value={room.countertop.backsplashH}
                  min={0}
                  max={600}
                  step={10}
                  disabled={!room.countertop.enabled}
                  onChange={(v) =>
                    onChangeRoom(
                      { ...room, countertop: { ...room.countertop, backsplashH: Math.round(v) } },
                      "Countertop backsplash",
                    )
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Plinth">
                <label className="flex items-center gap-2 text-[11.5px] text-ink-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={room.continuousPlinth}
                    onChange={(e) =>
                      onChangeRoom(
                        { ...room, continuousPlinth: e.target.checked },
                        "Toggle continuous plinth",
                      )
                    }
                  />
                  Continuous kickboard
                </label>
              </PropRow>
            </PropSection>

            <PropSection title={`Checks & Warnings (${issues.length})`}>
              {issues.length === 0 ? (
                <p className="p-2.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                  All cabinets fit cleanly inside the room without overlaps or opening conflicts.
                </p>
              ) : (
                <div className="space-y-1.5 p-2.5">
                  {issues.map((iss) => (
                    <button
                      key={iss.id}
                      type="button"
                      onClick={() => onSelect({ kind: "cabinet", id: iss.cabinetId })}
                      className="flex w-full items-start gap-1.5 rounded-[4px] border border-amber-300/60 bg-amber-50/70 p-2 text-left text-[11px] text-amber-900 hover:bg-amber-100/70 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200"
                    >
                      <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                      <span>{iss.message}</span>
                    </button>
                  ))}
                </div>
              )}
            </PropSection>
          </>
        )}

        {/* ================= WALL SELECTION ================= */}
        {selectedWall && (
          <>
            <PropSection title="Wall Geometry">
              <PropRow label="Label">
                <input
                  type="text"
                  value={selectedWall.label ?? ""}
                  onChange={(e) => updateWallField(selectedWall.id, { label: e.target.value }, "Rename wall")}
                  className="inp text-[11.5px]"
                />
              </PropRow>
              <PropRow label="Length (mm)">
                <div className="flex items-center gap-1">
                  <Num
                    value={wallLenDraft}
                    min={200}
                    max={50000}
                    step={10}
                    onChange={setWallLenDraft}
                    className="tabular-nums"
                  />
                  <Btn
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      onChangeRoom(
                        resizeWallSegment(room, selectedWall.id, wallLenDraft, wallAnchor, true),
                        "Resize wall",
                      )
                    }
                  >
                    Set
                  </Btn>
                </div>
              </PropRow>
              <PropRow label="Grow From">
                <select
                  value={wallAnchor}
                  onChange={(e) => setWallAnchor(e.target.value as "start" | "end")}
                  className="inp text-[11.5px]"
                >
                  <option value="start">Keep Start Corner Fixed</option>
                  <option value="end">Keep End Corner Fixed</option>
                </select>
              </PropRow>
              <PropRow label="Height (mm)">
                <Num
                  value={selectedWall.height}
                  min={500}
                  max={10000}
                  step={50}
                  onChange={(v) => updateWallField(selectedWall.id, { height: Math.round(v) }, "Wall height")}
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Thickness (mm)">
                <Num
                  value={selectedWall.thickness}
                  min={40}
                  max={600}
                  step={10}
                  onChange={(v) =>
                    updateWallField(selectedWall.id, { thickness: Math.round(v) }, "Wall thickness")
                  }
                  className="tabular-nums"
                />
              </PropRow>
            </PropSection>

            <PropSection title="Wall Actions">
              <div className="space-y-1.5 p-2.5">
                <Btn
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => {
                    const op = createRoomOpening(selectedWall, "door");
                    onChangeRoom(
                      { ...room, openings: [...(room.openings ?? []), op] },
                      "Add door to wall",
                    );
                    onSelect({ kind: "opening", id: op.id, wallId: selectedWall.id });
                  }}
                >
                  <DoorOpen size={13} /> Add Door on This Wall
                </Btn>
                <Btn
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => {
                    const op = createRoomOpening(selectedWall, "window");
                    onChangeRoom(
                      { ...room, openings: [...(room.openings ?? []), op] },
                      "Add window to wall",
                    );
                    onSelect({ kind: "opening", id: op.id, wallId: selectedWall.id });
                  }}
                >
                  <SquareSplitHorizontal size={13} /> Add Window on This Wall
                </Btn>
                <Btn
                  size="sm"
                  className="w-full justify-start"
                  onClick={() =>
                    onChangeRoom(splitWallSegment(room, selectedWall.id), "Split wall")
                  }
                >
                  <Scissors size={13} /> Split Wall at Midpoint
                </Btn>
                <Btn
                  size="sm"
                  variant="danger"
                  className="w-full justify-start"
                  onClick={() => {
                    onChangeRoom(deleteWallSegment(room, selectedWall.id), "Delete wall");
                    onSelect({ kind: "none" });
                  }}
                >
                  <Trash2 size={13} /> Delete Wall
                </Btn>
              </div>
            </PropSection>
          </>
        )}

        {/* ================= OPENING SELECTION ================= */}
        {selectedOpening && selectedOpeningWall && (
          <>
            <PropSection title="Opening Dimensions">
              <PropRow label="Label">
                <input
                  type="text"
                  value={selectedOpening.label ?? ""}
                  onChange={(e) =>
                    updateOpeningField(selectedOpening.id, (o) => ({ ...o, label: e.target.value }), "Rename opening")
                  }
                  className="inp text-[11.5px]"
                />
              </PropRow>
              <PropRow label="Type">
                <select
                  value={selectedOpening.kind}
                  onChange={(e) => {
                    const nextKind = e.target.value as RoomOpeningKind;
                    updateOpeningField(
                      selectedOpening.id,
                      (o) => ({
                        ...o,
                        kind: nextKind,
                        sillMm: nextKind === "window" ? Math.max(400, o.sillMm || 900) : 0,
                        heightMm: nextKind === "window" ? 1100 : 2100,
                      }),
                      "Change opening type",
                    );
                  }}
                  className="inp text-[11.5px]"
                >
                  <option value="door">Door</option>
                  <option value="window">Window</option>
                  <option value="archway">Archway</option>
                </select>
              </PropRow>
              <PropRow label="Width (mm)">
                <Num
                  value={selectedOpening.widthMm}
                  min={300}
                  max={Math.round(wallLength(selectedOpeningWall) - 20)}
                  step={25}
                  onChange={(v) =>
                    updateOpeningField(selectedOpening.id, (o) => ({ ...o, widthMm: v }), "Opening width")
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Height (mm)">
                <Num
                  value={selectedOpening.heightMm}
                  min={300}
                  max={selectedOpeningWall.height}
                  step={25}
                  onChange={(v) =>
                    updateOpeningField(selectedOpening.id, (o) => ({ ...o, heightMm: v }), "Opening height")
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Sill Elev (mm)">
                <Num
                  value={selectedOpening.sillMm}
                  min={0}
                  max={Math.max(0, selectedOpeningWall.height - selectedOpening.heightMm)}
                  step={25}
                  disabled={selectedOpening.kind !== "window"}
                  onChange={(v) =>
                    updateOpeningField(selectedOpening.id, (o) => ({ ...o, sillMm: v }), "Window sill height")
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Offset (mm)">
                <Num
                  value={selectedOpening.offsetMm}
                  min={0}
                  max={Math.max(0, Math.round(wallLength(selectedOpeningWall) - selectedOpening.widthMm))}
                  step={25}
                  onChange={(v) =>
                    updateOpeningField(selectedOpening.id, (o) => ({ ...o, offsetMm: v }), "Opening offset")
                  }
                  className="tabular-nums"
                />
              </PropRow>
            </PropSection>

            {selectedOpening.kind === "door" && (
              <PropSection title="Door Swing">
                <PropRow label="Hinge Side">
                  <select
                    value={selectedOpening.swing ?? "left"}
                    onChange={(e) =>
                      updateOpeningField(
                        selectedOpening.id,
                        (o) => ({ ...o, swing: e.target.value as "left" | "right" }),
                        "Door hinge side",
                      )
                    }
                    className="inp text-[11.5px]"
                  >
                    <option value="left">Left Hinge</option>
                    <option value="right">Right Hinge</option>
                  </select>
                </PropRow>
                <PropRow label="Swing Dir">
                  <select
                    value={selectedOpening.openInward !== false ? "in" : "out"}
                    onChange={(e) =>
                      updateOpeningField(
                        selectedOpening.id,
                        (o) => ({ ...o, openInward: e.target.value === "in" }),
                        "Door swing direction",
                      )
                    }
                    className="inp text-[11.5px]"
                  >
                    <option value="in">Swing Into Room</option>
                    <option value="out">Swing Outward</option>
                  </select>
                </PropRow>
              </PropSection>
            )}

            <div className="p-2.5">
              <Btn
                size="sm"
                variant="danger"
                className="w-full"
                onClick={() => {
                  onChangeRoom(
                    {
                      ...room,
                      openings: (room.openings ?? []).filter((o) => o.id !== selectedOpening.id),
                    },
                    "Delete opening",
                  );
                  onSelect({ kind: "none" });
                }}
              >
                <Trash2 size={13} /> Delete Opening
              </Btn>
            </div>
          </>
        )}

        {/* ================= CABINET SELECTION ================= */}
        {selectedCab && (
          <>
            <PropSection title="Cabinet Parameters">
              <PropRow label="Name">
                <input
                  type="text"
                  value={selectedCab.name}
                  onChange={(e) =>
                    onUpdateCabinet(selectedCab.id, (c) => ({ ...c, name: e.target.value }), "Rename cabinet")
                  }
                  className="inp text-[11.5px]"
                />
              </PropRow>
              <PropRow label="Width (mm)">
                <Num
                  value={selectedCab.width}
                  min={150}
                  max={3600}
                  step={10}
                  onChange={(v) =>
                    onUpdateCabinet(selectedCab.id, (c) => ({ ...c, width: Math.max(150, Math.round(v)) }), "Resize width")
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Height (mm)">
                <Num
                  value={selectedCab.height}
                  min={200}
                  max={3200}
                  step={10}
                  onChange={(v) =>
                    onUpdateCabinet(selectedCab.id, (c) => ({ ...c, height: Math.max(200, Math.round(v)) }), "Resize height")
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Depth (mm)">
                <Num
                  value={selectedCab.depth}
                  min={150}
                  max={1200}
                  step={10}
                  onChange={(v) =>
                    onUpdateCabinet(selectedCab.id, (c) => ({ ...c, depth: Math.max(150, Math.round(v)) }), "Resize depth")
                  }
                  className="tabular-nums"
                />
              </PropRow>
            </PropSection>

            <PropSection title="Room Position & Rotation">
              <PropRow label="X Pos (mm)">
                <Num
                  value={selectedCab.plan?.x ?? selectedCab.layout?.x ?? 0}
                  min={-2000}
                  max={50000}
                  step={10}
                  onChange={(v) =>
                    onUpdateCabinet(
                      selectedCab.id,
                      (c) => ({
                        ...c,
                        plan: { ...c.plan, x: Math.round(v), z: c.plan?.z ?? 0 },
                        layout: { x: Math.round(v), y: c.layout?.y ?? 0 },
                      }),
                      "Move cabinet X",
                    )
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Z Pos (mm)">
                <Num
                  value={selectedCab.plan?.z ?? 0}
                  min={-2000}
                  max={50000}
                  step={10}
                  onChange={(v) =>
                    onUpdateCabinet(
                      selectedCab.id,
                      (c) => ({
                        ...c,
                        plan: { ...c.plan, x: c.plan?.x ?? c.layout?.x ?? 0, z: Math.round(v) },
                      }),
                      "Move cabinet Z",
                    )
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Elev Y (mm)">
                <Num
                  value={selectedCab.layout?.y ?? 0}
                  min={0}
                  max={3000}
                  step={20}
                  onChange={(v) =>
                    onUpdateCabinet(
                      selectedCab.id,
                      (c) => ({
                        ...c,
                        layout: { x: c.layout?.x ?? c.plan?.x ?? 0, y: Math.max(0, Math.round(v)) },
                      }),
                      "Change cabinet elevation",
                    )
                  }
                  className="tabular-nums"
                />
              </PropRow>
              <PropRow label="Facing">
                <div className="flex items-center gap-1">
                  <select
                    value={((selectedCab.plan?.rotDeg ?? 0) % 360 + 360) % 360}
                    onChange={(e) =>
                      onUpdateCabinet(
                        selectedCab.id,
                        (c) => ({
                          ...c,
                          plan: {
                            ...c.plan,
                            x: c.plan?.x ?? c.layout?.x ?? 0,
                            z: c.plan?.z ?? 0,
                            rotDeg: Number(e.target.value),
                          },
                        }),
                        "Rotate cabinet",
                      )
                    }
                    className="inp text-[11px]"
                  >
                    <option value={0}>0° (South)</option>
                    <option value={90}>90° (East)</option>
                    <option value={180}>180° (North)</option>
                    <option value={270}>270° (West)</option>
                  </select>
                  <Btn
                    size="sm"
                    title="Rotate 90°"
                    onClick={() =>
                      onUpdateCabinet(
                        selectedCab.id,
                        (c) => ({
                          ...c,
                          plan: {
                            ...c.plan,
                            x: c.plan?.x ?? c.layout?.x ?? 0,
                            z: c.plan?.z ?? 0,
                            rotDeg: ((c.plan?.rotDeg ?? 0) + 90) % 360,
                          },
                        }),
                        "Rotate cabinet 90°",
                      )
                    }
                  >
                    <RotateCw size={12} />
                  </Btn>
                </div>
              </PropRow>
            </PropSection>

            <PropSection title="Material & Visual Finish">
              <PropRow label="Plywood">
                <select
                  value={selectedCab.matId ?? settings.defaultPlyId}
                  onChange={(e) =>
                    onUpdateCabinet(selectedCab.id, (c) => ({ ...c, matId: e.target.value }), "Change plywood")
                  }
                  className="inp text-[11.5px]"
                >
                  {plyMats.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </PropRow>
              <div className="flex flex-wrap gap-1.5 p-2.5">
                {CABINET_FINISH_SWATCHES.map((sw) => {
                  const active =
                    (selectedCab.roomFinishColor ?? selectedCab.plan?.finishColor ?? null) ===
                    sw.color;
                  return (
                    <button
                      key={sw.name}
                      type="button"
                      title={sw.name}
                      aria-label={`Set ${sw.name} finish`}
                      onClick={() =>
                        onUpdateCabinet(
                          selectedCab.id,
                          (c) => ({
                            ...c,
                            roomFinishColor: sw.color ?? undefined,
                            plan: c.plan ? { ...c.plan, finishColor: undefined } : c.plan,
                          }),
                          `Set finish ${sw.name}`,
                        )
                      }
                      className={`h-6 w-6 rounded-[4px] border-2 ${
                        active
                          ? "border-sky-500 ring-2 ring-sky-400/40"
                          : "border-slate-300 dark:border-white/20"
                      }`}
                      style={{
                        background:
                          sw.color ??
                          "conic-gradient(#cbd5e1 0 25%, #fff 0 50%, #cbd5e1 0 75%, #fff 0)",
                      }}
                    />
                  );
                })}
              </div>
            </PropSection>

            {cabIssues.length > 0 && (
              <div className="mx-2.5 my-2 rounded-[5px] border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
                {cabIssues.map((iss) => (
                  <div key={iss.id} className="flex items-start gap-1.5">
                    <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                    <span>{iss.message}</span>
                  </div>
                ))}
              </div>
            )}

            <PropSection title="Actions">
              <div className="space-y-1.5 p-2.5">
                <Btn
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => {
                    const snapped = snapCabinetInRoom(
                      selectedCab,
                      selectedCab.plan?.x ?? 0,
                      selectedCab.plan?.z ?? 0,
                      cabinets,
                      { ...room, snapToWall: true },
                      { autoRotateToWall: true },
                    );
                    onUpdateCabinet(
                      selectedCab.id,
                      (c) => ({
                        ...c,
                        plan: { ...c.plan, x: snapped.x, z: snapped.z, rotDeg: snapped.rotDeg, wallId: snapped.wallId },
                        layout: { x: snapped.x, y: c.layout?.y ?? 0 },
                      }),
                      "Snap cabinet to wall",
                    );
                  }}
                >
                  <Magnet size={13} /> Snap Flush to Nearest Wall
                </Btn>
                <Btn
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => onDuplicateCabinet(selectedCab.id)}
                >
                  <Copy size={13} /> Duplicate Cabinet
                </Btn>
                <Btn
                  size="sm"
                  variant="primary"
                  className="w-full justify-start"
                  onClick={() => onEditCabinet(selectedCab.id)}
                >
                  <PencilRuler size={13} /> Edit Internals in Studio
                </Btn>
                <Btn
                  size="sm"
                  variant="danger"
                  className="w-full justify-start"
                  onClick={() => onDeleteCabinet(selectedCab.id)}
                >
                  <Trash2 size={13} /> Delete Cabinet
                </Btn>
              </div>
            </PropSection>
          </>
        )}
      </div>
    </aside>
  );
}
