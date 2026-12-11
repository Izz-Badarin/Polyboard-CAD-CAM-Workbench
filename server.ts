import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import { createApiV1Router } from "./server/routes/apiV1.ts";
import { attachWebSocketSyncHub } from "./server/ws/syncHub.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "8mb" }));

  // Modular domain API router
  app.use("/api/v1", createApiV1Router());

  const httpServer = http.createServer(app);
  attachWebSocketSyncHub(httpServer);

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`[CNC-PRO] Full-stack CAD/CAM server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
