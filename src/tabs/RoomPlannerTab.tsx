import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Box, Eye, EyeOff, LayoutGrid, PencilRuler, RotateCw, View } from "lucide-react";
import type { Dispatch, DragEvent, SetStateAction } from "react";
import type { Cabinet, ProjectInfo, RoomConfig, Settings } from "../types";
import { Btn, Field, Num } from "../components/ui";
import { ThreeCanvas } from "../components/ThreeCanvas";
import { CATALOG_DRAG_MIME, findCatalogPreset, type CatalogDragPayload } from "../lib/catalog";
import { autoArrangeRoomCabinets, canPlaceRoomCabinet, getRoomDimensions, getRoomPlacementIssues, createRectangularRoom } from "../lib/roomPlanner";
import { migrateRoomConfig } from "../lib/polyboard";
import type { CabinetViewer } from "../three/scene";

export function RoomPlannerTab({
  cabinets,
  settings,
  project,
  setProject,
  setCabinets,
  selectedId,
  onSelectCabinet,
  onEditCabinet,
  onDropCatalogPreset,
}: {
  cabinets: Cabinet[];
  settings: Settings;
  project: ProjectInfo;
  setProject: Dispatch<SetStateAction<ProjectInfo>>;
  setCabinets: (fn: (cabinets: Cabinet[]) => Cabinet[]) => void;
  selectedId: string | null;
  onSelectCabinet: (id: string | null) => void;
  onEditCabinet: (id: string) => void;
  onDropCatalogPreset: (payload: CatalogDragPayload) => void;
}) {
  const viewer = useRef<CabinetViewer | null>(null);
  const room = useMemo(() => migrateRoomConfig(project.room), [project.room]);
  const dimensions = useMemo(() => getRoomDimensions(room), [room]);
  const [width, setWidth] = useState(dimensions.width);
  const [depth, setDepth] = useState(dimensions.depth);
  const [height, setHeight] = useState(dimensions.height);
  const [showDimensions, setShowDimensions] = useState(false);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [drawersOpen, setDrawersOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dropMessage, setDropMessage] = useState<string | null>(null);
  const [confirmAutoArrange, setConfirmAutoArrange] = useState(false);

  useEffect(() => {
    setWidth(dimensions.width);
    setDepth(dimensions.depth);
    setHeight(dimensions.height);
  }, [dimensions]);

  const selectedCabinet = cabinets.find((cabinet) => cabinet.id === selectedId) ?? null;
  const validDimensions = [width, depth, height].every(
    (value) => Number.isFinite(value) && value >= 500 && value <= 50000,
  );
  const previewRoom = useMemo(
    () => (room.walls.length >= 3 || !validDimensions ? room : createRectangularRoom(room, { width, depth, height })),
    [depth, height, room, validDimensions, width],
  );
  const roomCabinets = useMemo(
    () =>
      cabinets.map((cabinet) => ({
        ...cabinet,
        layout: {
          x: cabinet.plan?.x ?? cabinet.layout?.x ?? 0,
          y: 0,
        },
      })),
    [cabinets],
  );
  const placementIssues = useMemo(() => getRoomPlacementIssues(cabinets, room), [cabinets, room]);
  const selectedIssues = selectedCabinet
    ? placementIssues.filter((issue) => issue.cabinetId === selectedCabinet.id)
    : [];
  const updateRoom = (mutator: (previous: RoomConfig) => RoomConfig) => {
    setProject((previous) => ({
      ...previous,
      room: mutator(migrateRoomConfig(previous.room)),
    }));
  };

  const applyDimensions = () => {
    if (!validDimensions) return;
    updateRoom((previous) => createRectangularRoom(previous, { width, depth, height }));
    setDropMessage("Room dimensions applied.");
  };

  const applyAutoArrange = () => {
    const result = autoArrangeRoomCabinets(cabinets, room);
    if (result.unplacedIds.length) {
      const names = cabinets
        .filter((cabinet) => result.unplacedIds.includes(cabinet.id))
        .map((cabinet) => cabinet.name);
      setDropMessage(`No cabinets were moved: ${names.join(", ")} could not fit. Increase the room size or remove cabinets, then try again.`);
    } else {
      setCabinets(() => result.cabinets);
      setDropMessage(`Arranged ${cabinets.length} cabinets without overlaps.`);
    }
    setConfirmAutoArrange(false);
  };

  const updateSelectedPosition = (key: "x" | "z", value: number) => {
    if (!selectedCabinet || !Number.isFinite(value)) return;
    const x = key === "x" ? Math.round(value) : selectedCabinet.plan?.x ?? selectedCabinet.layout?.x ?? 0;
    const z = key === "z" ? Math.round(value) : selectedCabinet.plan?.z ?? 0;
    const candidate = {
      ...selectedCabinet,
      plan: { ...selectedCabinet.plan, x, z },
      layout: { x, y: 0 },
    };
    if (!canPlaceRoomCabinet(candidate, cabinets, room)) {
      setDropMessage("Move rejected: that position would overlap another cabinet or extend outside the room.");
      return;
    }
    setCabinets((current) =>
      current.map((cabinet) => {
        if (cabinet.id !== selectedCabinet.id) return cabinet;
        return {
          ...cabinet,
          plan: { ...cabinet.plan, x, z },
          layout: { x, y: 0 },
        };
      }),
    );
    setDropMessage(null);
  };

  const rotateSelected = () => {
    if (!selectedCabinet) return;
    const candidate = {
      ...selectedCabinet,
      plan: {
        ...selectedCabinet.plan,
        x: selectedCabinet.plan?.x ?? selectedCabinet.layout?.x ?? 0,
        z: selectedCabinet.plan?.z ?? 0,
        rotDeg: ((selectedCabinet.plan?.rotDeg ?? 0) + 90) % 360,
      },
    };
    if (!canPlaceRoomCabinet(candidate, cabinets, room)) {
      setDropMessage("Rotation rejected: the rotated cabinet would overlap another cabinet or extend outside the room.");
      return;
    }
    setCabinets((current) =>
      current.map((cabinet) =>
        cabinet.id === selectedCabinet.id ? candidate : cabinet,
      ),
    );
    setDropMessage(null);
  };

  const setSelectedFinish = (color?: string) => {
    if (!selectedCabinet) return;
    setCabinets((current) => current.map((cabinet) =>
      cabinet.id === selectedCabinet.id
        ? {
          ...cabinet,
          roomFinishColor: color,
          ...(cabinet.plan ? { plan: { ...cabinet.plan, finishColor: undefined } } : {}),
        }
        : cabinet,
    ));
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    const raw = event.dataTransfer.getData(CATALOG_DRAG_MIME);
    if (!raw) return;
    event.preventDefault();
    event.stopPropagation();
    setDragOver(false);
    let payload: CatalogDragPayload;
    try {
      payload = JSON.parse(raw) as CatalogDragPayload;
    } catch {
      setDropMessage("Could not read the dragged cabinet preset.");
      return;
    }
    if (!payload?.presetId || !findCatalogPreset(payload.presetId)) {
      setDropMessage("That cabinet preset is no longer available.");
      return;
    }
    setDropMessage(null);
    onDropCatalogPreset(payload);
  };

  const onView = (preset: "iso" | "top" | "front" | "reset") => viewer.current?.setView(preset);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-sky-200 bg-white shadow-sm dark:border-sky-900/60 dark:bg-[#0b121e]">
      <div className="flex shrink-0 flex-wrap items-end gap-3 border-b border-sky-200 bg-gradient-to-r from-sky-50 via-indigo-50 to-amber-50 px-3 py-2.5 dark:border-sky-900/60 dark:from-[#10243a] dark:via-[#181d38] dark:to-[#302116]">
        <div className="mr-auto min-w-[180px]">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-ink-100">
            <Box size={15} className="text-indigo-600 dark:text-cyan-300" />
            3D Room Planner
          </div>
          <p className="mt-0.5 text-[10.5px] text-ink-400">Color finishes, arrange safely, then select a cabinet to edit it.</p>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[9px] font-semibold">
            <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-cyan-800 dark:bg-cyan-400/15 dark:text-cyan-200">{cabinets.length} cabinets</span>
            <span className={`rounded-full px-2 py-0.5 ${placementIssues.length ? "bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200"}`}>
              {placementIssues.length ? `${placementIssues.length} placement issues` : "No overlaps"}
            </span>
          </div>
        </div>
        <Field label="Room width">
          <Num value={width} min={500} max={50000} step={10} onChange={setWidth} className="!w-24" aria-label="Room width in millimeters" />
        </Field>
        <Field label="Room depth">
          <Num value={depth} min={500} max={50000} step={10} onChange={setDepth} className="!w-24" aria-label="Room depth in millimeters" />
        </Field>
        <Field label="Ceiling height">
          <Num value={height} min={500} max={50000} step={10} onChange={setHeight} className="!w-24" aria-label="Ceiling height in millimeters" />
        </Field>
        <Btn size="sm" variant="primary" onClick={applyDimensions} disabled={!validDimensions}>Apply room</Btn>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-indigo-100 bg-gradient-to-r from-white via-sky-50/70 to-fuchsia-50/60 px-3 py-1.5 dark:border-white/[0.08] dark:from-[#0b121e] dark:via-[#102033] dark:to-[#20172b]">
        <button type="button" className="cad-toolbtn" onClick={() => onView("iso")}><View size={12} /> Iso</button>
        <button type="button" className="cad-toolbtn" onClick={() => onView("top")}>Top</button>
        <button type="button" className="cad-toolbtn" onClick={() => onView("front")}>Front</button>
        <button type="button" className="cad-toolbtn" onClick={() => onView("reset")}>Fit room</button>
        <button type="button" className="cad-toolbtn" onClick={() => setConfirmAutoArrange(true)} disabled={!cabinets.length}>
          <LayoutGrid size={12} /> Auto arrange
        </button>
        <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/[0.1]" />
        <button
          type="button"
          className={`cad-toolbtn ${room.showWallsIn3D ? "active" : ""}`}
          onClick={() => updateRoom((previous) => ({ ...previous, showWallsIn3D: !previous.showWallsIn3D }))}
        >
          {room.showWallsIn3D ? <Eye size={12} /> : <EyeOff size={12} />} Walls
        </button>
        <button type="button" className={`cad-toolbtn ${showDimensions ? "active" : ""}`} onClick={() => setShowDimensions((value) => !value)}>
          Dimensions
        </button>
        <button type="button" className={`cad-toolbtn ${doorsOpen ? "active" : ""}`} onClick={() => setDoorsOpen((value) => !value)}>
          Doors
        </button>
        <button type="button" className={`cad-toolbtn ${drawersOpen ? "active" : ""}`} onClick={() => setDrawersOpen((value) => !value)}>
          Drawers
        </button>
        <span className="ml-auto text-[10.5px] text-indigo-700 dark:text-indigo-200">
          Drag a cabinet from the Catalog onto the room
        </span>
      </div>

      {confirmAutoArrange && (
        <div role="group" aria-label="Confirm automatic cabinet arrangement" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100">
          <span className="mr-auto">This repositions all room cabinets only if every cabinet fits without overlaps.</span>
          <Btn size="sm" onClick={() => setConfirmAutoArrange(false)}>Cancel</Btn>
          <Btn size="sm" variant="primary" onClick={applyAutoArrange}>Arrange cabinets</Btn>
        </div>
      )}

      <div
        className={`relative flex min-h-[280px] flex-1 overflow-hidden bg-gradient-to-br from-sky-100 via-indigo-50 to-orange-50 dark:from-[#0d1a2c] dark:via-[#152136] dark:to-[#251a2b] ${dragOver ? "ring-2 ring-inset ring-fuchsia-500" : ""}`}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes(CATALOG_DRAG_MIME)) return;
          event.preventDefault();
          event.stopPropagation();
          event.dataTransfer.dropEffect = "copy";
          setDragOver(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragOver(false);
        }}
        onDrop={handleDrop}
      >
        <ThreeCanvas
          className="absolute inset-0"
          cabinets={roomCabinets}
          settings={settings}
          room={previewRoom}
          followLayout
          showDims={showDimensions}
          doorsOpen={doorsOpen}
          drawersOpen={drawersOpen}
          selectedCabinetId={selectedId}
          onReady={(instance) => { viewer.current = instance; }}
          onCabinetClick={(cabinet) => onSelectCabinet(cabinet?.id ?? null)}
        />
        {dragOver && (
          <div className="pointer-events-none absolute inset-3 z-10 flex items-center justify-center rounded-md border-2 border-dashed border-fuchsia-500 bg-fuchsia-400/15">
            <div className="rounded-md border border-fuchsia-500/40 bg-white/95 px-4 py-3 text-center text-sm font-semibold text-fuchsia-800 shadow-lg dark:bg-[#0c1523]/95 dark:text-fuchsia-200">
              Drop cabinet to add it to this room
            </div>
          </div>
        )}
        {dropMessage && (
          <div role="status" className="absolute bottom-3 left-3 rounded border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] text-ink-300 shadow dark:border-white/[0.12] dark:bg-[#0c1523]/95">
            {dropMessage}
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-indigo-100 bg-gradient-to-r from-amber-50/80 via-white to-cyan-50/80 px-3 py-2 dark:border-white/[0.08] dark:from-[#241d14] dark:via-[#0b121e] dark:to-[#10242a]">
        {selectedCabinet ? (
          <>
            <div className="mr-auto min-w-[150px]">
              <div className="text-[11.5px] font-semibold text-ink-100">{selectedCabinet.name}</div>
              <div className="font-mono text-[10px] text-ink-400">
                {selectedCabinet.width} × {selectedCabinet.height} × {selectedCabinet.depth} mm
                {selectedCabinet.plan?.rotDeg ? ` · ${selectedCabinet.plan.rotDeg}°` : ""}
              </div>
            </div>
            <Field label="X position">
              <Num value={selectedCabinet.plan?.x ?? selectedCabinet.layout?.x ?? 0} min={0} max={width} step={10} onChange={(value) => updateSelectedPosition("x", value)} className="!w-24" aria-label="Cabinet X position in millimeters" />
            </Field>
            <Field label="Z position">
              <Num value={selectedCabinet.plan?.z ?? 0} min={0} max={depth} step={10} onChange={(value) => updateSelectedPosition("z", value)} className="!w-24" aria-label="Cabinet Z position in millimeters" />
            </Field>
            <Btn size="sm" onClick={rotateSelected}><RotateCw size={12} /> Rotate 90°</Btn>
            <Btn size="sm" variant="primary" onClick={() => onEditCabinet(selectedCabinet.id)}><PencilRuler size={12} /> Edit cabinet</Btn>
            <div className="flex basis-full flex-wrap items-center gap-2 border-t border-indigo-100 pt-2 dark:border-white/[0.08]">
              <span className="text-[10px] font-semibold text-ink-300">Visual finish</span>
              <span className="text-[9px] text-ink-500">display only · does not change cut material</span>
              <button type="button" aria-label="Use original cabinet material color" title="Original material color"
                onClick={() => setSelectedFinish(undefined)}
                className={`h-5 w-5 rounded-full border-2 bg-[conic-gradient(#cbd5e1_0_25%,#fff_0_50%,#cbd5e1_0_75%,#fff_0)] ${selectedCabinet.roomFinishColor || selectedCabinet.plan?.finishColor ? "border-slate-400" : "border-sky-600 ring-2 ring-sky-300 dark:ring-sky-400/40"}`} />
              {[
                { label: "Ocean", color: "#0ea5e9" },
                { label: "Teal", color: "#14b8a6" },
                { label: "Sage", color: "#84a98c" },
                { label: "Amber", color: "#f59e0b" },
                { label: "Coral", color: "#f97360" },
                { label: "Violet", color: "#8b5cf6" },
                { label: "Rose", color: "#ec4899" },
              ].map((finish) => (
                <button key={finish.color} type="button" aria-label={`Set ${finish.label} visual finish`} title={finish.label}
                  onClick={() => setSelectedFinish(finish.color)}
                  className={`h-5 w-5 rounded-full border-2 transition-transform hover:scale-110 ${(selectedCabinet.roomFinishColor ?? selectedCabinet.plan?.finishColor) === finish.color ? "border-white ring-2 ring-slate-500 dark:ring-white" : "border-white/80 shadow-sm"}`}
                  style={{ backgroundColor: finish.color }} />
              ))}
            </div>
            {selectedIssues.length > 0 && (
              <div role="status" className="flex basis-full items-start gap-1.5 text-[10.5px] text-amber-800 dark:text-amber-200">
                <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                <span>
                  {selectedIssues.length} placement warning{selectedIssues.length === 1 ? "" : "s"}.
                  {" "}{selectedIssues.slice(0, 2).map((issue) => issue.message).join(" ")}
                  {selectedIssues.length > 2 ? ` And ${selectedIssues.length - 2} more.` : ""}
                </span>
              </div>
            )}
          </>
        ) : (
          <p className="text-[11px] text-ink-400">Select a cabinet in the room to position, rotate, or edit it.</p>
        )}
        {placementIssues.length > 0 && !selectedIssues.length && (
          <span className="ml-auto text-[10.5px] text-amber-700 dark:text-amber-300">
            {placementIssues.length} room placement warning{placementIssues.length === 1 ? "" : "s"}
          </span>
        )}
      </div>
    </div>
  );
}
