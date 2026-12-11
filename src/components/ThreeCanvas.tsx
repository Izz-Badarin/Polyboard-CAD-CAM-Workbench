import { useEffect, useRef, useState } from "react";
import type { Cabinet, PanelItem, RoomConfig, Settings } from "../types";
import { CabinetViewer } from "../three/scene";
import { useDebounced } from "../lib/useDebounced";
import { useUiTheme } from "../lib/theme";
import * as THREE from "three";

export interface ThreeZoneSelection {
  cab: Cabinet | null;
  boxIdx?: number;
  rowId?: string;
  rowIdx?: number;
  colId?: string;
  colIdx?: number;
  partTag?: string;
  panelKey?: string;
}

export function ThreeCanvas({
  cabinets,
  settings,
  spacing = 0,
  showDims = true,
  doorsOpen = false,
  drawersOpen = false,
  exploded = false,
  explodeAmount,
  followLayout = false,
  panels = [],
  room = null,
  quality = "default",
  selectedCabinetId = null,
  selectedPanelKey = null,
  selectedWallId = null,
  selectedOpeningId = null,
  selectionLocked = false,
  onReady,
  onCabinetClick,
  onWallClick,
  onOpeningClick,
  onEmptyClick,
  onSelectZone,
  className,
}: {
  cabinets: Cabinet[];
  settings: Settings;
  spacing?: number;
  showDims?: boolean;
  doorsOpen?: boolean;
  drawersOpen?: boolean;
  /** slide every part out of its seat (true) / back in (false) */
  explodeAmount?: number;
  /** boolean convenience wrapper */
  exploded?: boolean;
  followLayout?: boolean;
  panels?: PanelItem[];
  room?: RoomConfig | null;
  quality?: "default" | "light";
  selectedCabinetId?: string | null;
  selectedPanelKey?: string | null;
  selectedWallId?: string | null;
  selectedOpeningId?: string | null;
  selectionLocked?: boolean;
  onReady?: (v: CabinetViewer) => void;
  onCabinetClick?: (cab: Cabinet | null) => void;
  onWallClick?: (wallId: string) => void;
  onOpeningClick?: (openingId: string, wallId: string) => void;
  onEmptyClick?: () => void;
  onSelectZone?: (zone: ThreeZoneSelection | null) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<CabinetViewer | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  const clickRef = useRef(onCabinetClick);
  clickRef.current = onCabinetClick;
  const wallClickRef = useRef(onWallClick);
  wallClickRef.current = onWallClick;
  const openClickRef = useRef(onOpeningClick);
  openClickRef.current = onOpeningClick;
  const emptyClickRef = useRef(onEmptyClick);
  emptyClickRef.current = onEmptyClick;
  const zoneRef = useRef(onSelectZone);
  zoneRef.current = onSelectZone;
  const lockedRef = useRef(selectionLocked);
  lockedRef.current = selectionLocked;

  const resolvedExplode = explodeAmount !== undefined ? explodeAmount : exploded ? 1 : 0;
  const explodedRef = useRef(resolvedExplode);
  explodedRef.current = resolvedExplode;

  const theme = useUiTheme();

  useEffect(() => {
    if (!ref.current) return;
    const v = new CabinetViewer(ref.current, quality, setContextLost);
    v.setTheme(theme);
    viewerRef.current = v;
    readyRef.current?.(v);
    return () => {
      v.dispose();
      viewerRef.current = null;
    };
  }, [quality]);

  useEffect(() => {
    viewerRef.current?.setTheme(theme);
  }, [theme]);

  // raycasting: detect which cabinet / zone / wall / opening was clicked (ignoring orbit drags)
  const raycaster = useRef(new THREE.Raycaster());
  const mouse = useRef(new THREE.Vector2());
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
  };

  const onClick = (e: React.MouseEvent) => {
    if (lockedRef.current) return;
    if (pointerDownPos.current) {
      const dist = Math.hypot(e.clientX - pointerDownPos.current.x, e.clientY - pointerDownPos.current.y);
      if (dist > 6) return;
    }
    const viewer = viewerRef.current;
    if (!viewer || (!clickRef.current && !zoneRef.current && !wallClickRef.current && !openClickRef.current) || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    mouse.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.current.setFromCamera(mouse.current, viewer.camera as THREE.Camera);
    const hits = raycaster.current.intersectObjects(viewer.scene.children, true);
    let foundCab: Cabinet | null = null;
    let foundZone: Omit<ThreeZoneSelection, "cab"> = {};
    let foundOpening: { openingId: string; wallId: string } | null = null;
    let foundWallId: string | null = null;

    for (const h of hits) {
      let obj: THREE.Object3D | null = h.object;
      const partTag = (h.object.userData?.tag as string | undefined) ?? undefined;
      let panelKey = (h.object.userData?.panelKey as string | undefined) ?? undefined;
      let zoneMeta: any = null;
      while (obj) {
        if (!panelKey && obj.userData?.panelKey) panelKey = obj.userData.panelKey as string;
        if (!zoneMeta && obj.userData?.zone) zoneMeta = obj.userData.zone;
        if (obj.userData?.cabId && obj.userData?.cab) {
          foundCab = obj.userData.cab as Cabinet;
          foundZone = {
            boxIdx: zoneMeta?.boxIdx,
            rowId: zoneMeta?.rowId,
            rowIdx: zoneMeta?.rowIdx,
            colId: zoneMeta?.colId,
            colIdx: zoneMeta?.colIdx,
            partTag,
            panelKey,
          };
          break;
        }
        if (!foundOpening && obj.userData?.openingId && obj.userData?.wallId) {
          foundOpening = { openingId: obj.userData.openingId as string, wallId: obj.userData.wallId as string };
        }
        if (!foundWallId && obj.userData?.wallId) {
          foundWallId = obj.userData.wallId as string;
        }
        obj = obj.parent;
      }
      if (foundCab || foundOpening || foundWallId) break;
    }

    if (foundCab) {
      clickRef.current?.(foundCab);
      zoneRef.current?.({ cab: foundCab, ...foundZone });
      return;
    }
    if (foundOpening && openClickRef.current) {
      openClickRef.current(foundOpening.openingId, foundOpening.wallId);
      return;
    }
    if (foundWallId && wallClickRef.current) {
      wallClickRef.current(foundWallId);
      return;
    }
    clickRef.current?.(null);
    zoneRef.current?.(null);
    emptyClickRef.current?.();
  };

  // rebuilding the scene is expensive — wait briefly for typing/dragging to settle
  const dCabinets = useDebounced(cabinets, 60);
  const dSettings = useDebounced(settings, 60);
  const dSpacing = useDebounced(spacing, 60);
  const dFollow = useDebounced(followLayout, 60);
  const dPanels = useDebounced(panels, 60);
  const dRoom = useDebounced(room ?? null, 60);

  useEffect(() => {
    const v = viewerRef.current;
    if (!v) return;
    v.setData(dCabinets, dSettings, {
      spacing: dSpacing,
      showDims,
      followLayout: dFollow,
      panels: dPanels,
      room: dRoom,
      onContextLost: setContextLost,
    });
    v.setSelectedPanel(selectedCabinetId, selectedPanelKey ?? null);
    v.setSelectedRoomItem(selectedWallId ?? null, selectedOpeningId ?? null);
    v.setExploded(explodedRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dCabinets, dSettings, dSpacing, dFollow, dPanels, dRoom]);

  useEffect(() => {
    viewerRef.current?.setSelectedPanel(selectedCabinetId, selectedPanelKey ?? null);
  }, [selectedCabinetId, selectedPanelKey]);

  useEffect(() => {
    viewerRef.current?.setSelectedRoomItem(selectedWallId ?? null, selectedOpeningId ?? null);
  }, [selectedWallId, selectedOpeningId]);

  useEffect(() => {
    viewerRef.current?.setShowDims(showDims);
  }, [showDims]);

  useEffect(() => {
    viewerRef.current?.setDoorsOpen(doorsOpen);
  }, [doorsOpen]);

  useEffect(() => {
    viewerRef.current?.setDrawersOpen(drawersOpen);
  }, [drawersOpen]);

  useEffect(() => {
    viewerRef.current?.setExploded(resolvedExplode);
  }, [resolvedExplode]);

  const sceneLabel = cabinets.length
    ? `3D preview showing ${cabinets.length} cabinet${cabinets.length === 1 ? "" : "s"}${panels.length ? ` and ${panels.length} raw panel${panels.length === 1 ? "" : "s"}` : ""}. Use the camera controls to change the view.${onCabinetClick || onSelectZone ? " Click a cabinet to select it." : ""}`
    : panels.length
      ? `3D preview showing ${panels.length} raw panel${panels.length === 1 ? "" : "s"}.`
      : "Empty 3D cabinet preview.";

  const interactive = !!(onCabinetClick || onSelectZone || onWallClick || onOpeningClick) && !selectionLocked;

  return (
    <div className={`relative overflow-hidden ${className ?? ""}`}>
      <div
        ref={ref}
        role="img"
        aria-label={sceneLabel}
        className="h-full w-full overflow-hidden"
        style={{ cursor: interactive ? "pointer" : "grab" }}
        onPointerDown={interactive ? onPointerDown : undefined}
        onClick={interactive ? onClick : undefined}
      />
      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/95 dark:bg-[#080d16]/95 p-6 text-center">
          <p className="font-display text-sm font-semibold text-ink-100">3D Viewport Suspended</p>
          <p className="mt-1 max-w-xs text-xs text-ink-400">WebGL context was interrupted by the browser. Reload or switch stages to restore rendering.</p>
        </div>
      )}
    </div>
  );
}

export function getViewer(ref: React.RefObject<CabinetViewer | null>) {
  return ref.current;
}
