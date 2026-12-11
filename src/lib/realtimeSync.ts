import { useCallback, useEffect, useRef, useState } from "react";
import type { Cabinet, RoomConfig, Settings } from "../types";

export interface PresenceUser {
  clientId: string;
  displayName: string;
}

export function useRealtimeSync(
  projectId: string,
  displayName: string,
  onRemoteCabinetUpdate?: (cabinet: Cabinet) => void,
  onRemoteRoomSnap?: (cabinetId: string, plan: { x: number; z: number; rotDeg: number }) => void,
) {
  const wsRef = useRef<WebSocket | null>(null);
  const isRemoteUpdateRef = useRef(false);
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState<PresenceUser[]>([]);
  const [lastSyncMs, setLastSyncMs] = useState<number | null>(null);
  const lastSendTimeRef = useRef<number>(0);
  const onCabRef = useRef(onRemoteCabinetUpdate);
  const onSnapRef = useRef(onRemoteRoomSnap);
  onCabRef.current = onRemoteCabinetUpdate;
  onSnapRef.current = onRemoteRoomSnap;

  useEffect(() => {
    if (typeof window === "undefined" || window.location.protocol === "file:") return;
    let closedByEffect = false;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (closedByEffect) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
        ws.send(JSON.stringify({ type: "project:join", projectId, displayName }));
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string);
          if (msg.type === "presence:update" && Array.isArray(msg.users)) {
            setPresence(msg.users);
          } else if (msg.type === "cabinet:recalculated") {
            if (lastSendTimeRef.current > 0) {
              setLastSyncMs(Math.max(1, Math.round(performance.now() - lastSendTimeRef.current)));
            }
          } else if (msg.type === "cabinet:remote_updated" && msg.cabinet && onCabRef.current) {
            isRemoteUpdateRef.current = true;
            try {
              onCabRef.current(msg.cabinet as Cabinet);
            } finally {
              isRemoteUpdateRef.current = false;
            }
          } else if (msg.type === "room:snapped" && msg.cabinetId && msg.plan && onSnapRef.current) {
            isRemoteUpdateRef.current = true;
            try {
              onSnapRef.current(msg.cabinetId as string, msg.plan as { x: number; z: number; rotDeg: number });
            } finally {
              isRemoteUpdateRef.current = false;
            }
          }
        } catch {}
      };

      ws.onclose = () => {
        setConnected(false);
        wsRef.current = null;
        if (!closedByEffect) {
          const delay = Math.min(8000, 600 * Math.pow(1.6, attempt++));
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        // Handled by onclose reconnect backoff
      };
    };

    connect();
    return () => {
      closedByEffect = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [projectId, displayName]);

  const emitCabinetParams = useCallback((cabinet: Cabinet, settings?: Partial<Settings>) => {
    if (isRemoteUpdateRef.current) return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    lastSendTimeRef.current = performance.now();
    ws.send(
      JSON.stringify({
        type: "cabinet:update_params",
        requestId: `${cabinet.id}-${Date.now()}`,
        projectId,
        cabinet,
        settings,
      }),
    );
  }, [projectId]);

  const emitRoomMove = useCallback((cabinet: Cabinet, room?: RoomConfig) => {
    if (isRemoteUpdateRef.current) return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: "room:move_cabinet",
        requestId: `${cabinet.id}-${Date.now()}`,
        projectId,
        cabinet,
        room,
      }),
    );
  }, [projectId]);

  return { connected, presence, lastSyncMs, emitCabinetParams, emitRoomMove };
}
