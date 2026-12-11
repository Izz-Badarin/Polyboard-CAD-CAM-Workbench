import type { Server as HttpServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import type { Cabinet, Settings } from "../../src/types.ts";
import { DEFAULT_SETTINGS, migrateCabinet, migrateSettings } from "../../src/lib/defaults.ts";
import { allParts, validateCabinet } from "../../src/lib/model.ts";
import { getRoomDimensions } from "../../src/lib/roomPlanner.ts";
import type { RoomConfig } from "../../src/types.ts";

interface ClientSession {
  ws: WebSocket;
  clientId: string;
  projectId: string;
  displayName: string;
}

export type WsIncoming =
  | { type: "project:join"; projectId: string; displayName?: string }
  | {
      type: "cabinet:update_params";
      requestId: string;
      projectId: string;
      cabinet: Cabinet;
      settings?: Partial<Settings>;
    }
  | {
      type: "room:move_cabinet";
      requestId: string;
      projectId: string;
      cabinet: Cabinet;
      room?: RoomConfig;
      snapThresholdMm?: number;
    };

export function attachWebSocketSyncHub(httpServer: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map<string, Set<ClientSession>>();

  const broadcastRoom = (projectId: string, payload: unknown, exclude?: WebSocket) => {
    const members = rooms.get(projectId);
    if (!members) return;
    const raw = JSON.stringify(payload);
    for (const m of members) {
      if (m.ws !== exclude && m.ws.readyState === WebSocket.OPEN) {
        m.ws.send(raw);
      }
    }
  };

  const broadcastPresence = (projectId: string) => {
    const members = rooms.get(projectId);
    const list = members
      ? Array.from(members).map((m) => ({ clientId: m.clientId, displayName: m.displayName }))
      : [];
    broadcastRoom(projectId, { type: "presence:update", projectId, users: list });
  };

  httpServer.on("upgrade", (req, socket, head) => {
    const urlPath = req.url?.split("?")[0] ?? "";
    if (urlPath !== "/ws") {
      // Do not hijack other upgrade paths (such as Vite dev channels)
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  });

  wss.on("connection", (ws) => {
    const session: ClientSession = {
      ws,
      clientId: Math.random().toString(36).slice(2, 10),
      projectId: "default",
      displayName: "Designer",
    };

    const joinRoom = (projectId: string, displayName?: string) => {
      const prevSet = rooms.get(session.projectId);
      if (prevSet) {
        prevSet.delete(session);
        if (prevSet.size === 0) rooms.delete(session.projectId);
        else broadcastPresence(session.projectId);
      }
      session.projectId = projectId.slice(0, 120) || "default";
      if (displayName) session.displayName = displayName.slice(0, 60);
      let nextSet = rooms.get(session.projectId);
      if (!nextSet) {
        nextSet = new Set();
        rooms.set(session.projectId, nextSet);
      }
      nextSet.add(session);
      ws.send(JSON.stringify({ type: "session:ack", clientId: session.clientId, projectId: session.projectId }));
      broadcastPresence(session.projectId);
    };

    joinRoom("default");

    ws.on("message", (buf) => {
      try {
        const msg = JSON.parse(buf.toString()) as WsIncoming;
        if (!msg || typeof msg !== "object" || typeof msg.type !== "string") return;

        if (msg.type === "project:join" && typeof msg.projectId === "string") {
          joinRoom(msg.projectId, msg.displayName);
          return;
        }

        if (msg.type === "cabinet:update_params" && msg.cabinet) {
          const cab = migrateCabinet(msg.cabinet);
          const settings = msg.settings ? migrateSettings(msg.settings) : DEFAULT_SETTINGS;
          const parts = allParts([cab], settings);
          const issues = validateCabinet(cab, settings);
          const response = {
            type: "cabinet:recalculated",
            requestId: msg.requestId ?? "",
            projectId: session.projectId,
            senderId: session.clientId,
            cabinet: cab,
            partCount: parts.reduce((acc, p) => acc + p.qty, 0),
            holeCount: parts.reduce((acc, p) => acc + p.qty * p.holes.length, 0),
            issues,
          };
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(response));
          broadcastRoom(session.projectId, { ...response, type: "cabinet:remote_updated" }, ws);
          return;
        }

        if (msg.type === "room:move_cabinet" && msg.cabinet) {
          const cab = migrateCabinet(msg.cabinet);
          const snap = Math.max(5, Math.min(200, Number(msg.snapThresholdMm ?? 35)));
          const dims = msg.room ? getRoomDimensions(msg.room) : { width: 3600, depth: 3000, height: 2400 };
          let x = cab.plan?.x ?? cab.layout?.x ?? 0;
          let z = cab.plan?.z ?? 0;
          const rotDeg = cab.plan?.rotDeg ?? 0;
          const swapped = Math.round(((rotDeg % 360 + 360) % 360) / 90) % 2 !== 0;
          const fw = swapped ? cab.depth : cab.width;
          const fd = swapped ? cab.width : cab.depth;

          if (Math.abs(x) <= snap) x = 0;
          if (Math.abs(z) <= snap) z = 0;
          if (Math.abs(dims.width - (x + fw)) <= snap) x = Math.max(0, dims.width - fw);
          if (Math.abs(dims.depth - (z + fd)) <= snap) z = Math.max(0, dims.depth - fd);

          const snapped = {
            type: "room:snapped",
            requestId: msg.requestId ?? "",
            projectId: session.projectId,
            senderId: session.clientId,
            cabinetId: cab.id,
            plan: { x: Math.round(x), z: Math.round(z), rotDeg },
          };
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(snapped));
          broadcastRoom(session.projectId, snapped, ws);
        }
      } catch {
        // Ignore malformed socket frames cleanly
      }
    });

    ws.on("close", () => {
      const set = rooms.get(session.projectId);
      if (set) {
        set.delete(session);
        if (set.size === 0) rooms.delete(session.projectId);
        else broadcastPresence(session.projectId);
      }
    });
  });

  return wss;
}
