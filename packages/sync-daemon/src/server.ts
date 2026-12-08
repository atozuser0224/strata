import { existsSync } from "node:fs";
import { resolve } from "node:path";
import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import { ExportGateError, compileWorkspace } from "@strata-ui/dtcg-compiler";
import { StrataEngine, rehearsePersonaJourney, resolveContract } from "@strata-ui/patch-engine";
import Fastify from "fastify";
import { type WebSocket, WebSocketServer } from "ws";
import { type MutateRequest, executeMutation } from "./mutations.js";
import { AsyncMutex } from "./mutex.js";
import {
  getStrataDir,
  loadWorkspace,
  registerActiveDaemon,
  removeDaemonLock,
  saveWorkspace,
  unregisterActiveDaemon,
  writeDaemonLock,
} from "./workspace-io.js";

export interface StudioControlCommand {
  activeTab?: "Brief" | "Flow" | "Structure" | "Variants" | "Motion" | "Export";
  previewState?: "default" | "loading" | "empty" | "error";
  selectedNodeUid?: string | null;
  selectedEdgeId?: string | null;
  rightPanelMode?: "inspector" | "rehearsal";
  interviewStep?: number;
  activeScreenId?: string;
  showGlobalNav?: boolean;
  conflictDrawerOpen?: boolean;
  confirmLayer?: "Brief" | "Flow" | "Structure" | "Variants" | "Motion" | "Export";
}

export interface StartDaemonOptions {
  workspaceDir: string;
  port?: number;
  studioDistDir?: string;
}

export interface SyncDaemonHandle {
  url: string;
  port: number;
  close: () => Promise<void>;
}

export async function startSyncDaemon(options: StartDaemonOptions): Promise<SyncDaemonHandle> {
  const { workspaceDir, studioDistDir } = options;
  const mutex = new AsyncMutex();
  let revision = 1;

  const isLoopbackOrigin = (origin: string | undefined): boolean => {
    if (!origin) return true;
    return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);
  };

  const app = Fastify({ logger: false });
  await app.register(cors, {
    origin: (origin, cb) => {
      if (isLoopbackOrigin(origin)) {
        cb(null, true);
      } else {
        cb(new Error("Origin not allowed by Strata local daemon"), false);
      }
    },
  });

  const wss = new WebSocketServer({ noServer: true });
  const clients = new Set<WebSocket>();

  wss.on("connection", (ws) => {
    clients.add(ws);
    ws.on("close", () => clients.delete(ws));
  });

  app.server.on("upgrade", (req, socket, head) => {
    if (req.url === "/ws" && isLoopbackOrigin(req.headers.origin)) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  function broadcastPayload(data: unknown): void {
    const payload = JSON.stringify(data);
    for (const client of clients) {
      if (client.readyState === 1) {
        client.send(payload);
      }
    }
  }

  function broadcastUpdate(diagnostics: unknown[], pendingSuggestionCount: number): void {
    broadcastPayload({
      type: "WORKSPACE_UPDATED",
      revision,
      diagnostics,
      pendingSuggestionCount,
    });
  }

  app.get("/api/health", async () => {
    return { status: "ok", workspaceDir, revision, pid: process.pid };
  });

  app.get("/api/rehearsal", async () => {
    const ws = loadWorkspace(workspaceDir);
    return rehearsePersonaJourney(ws);
  });

  app.post("/api/studio/control", async (request, reply) => {
    const control = (request.body ?? {}) as StudioControlCommand;
    if (control.activeScreenId) {
      await mutex.runExclusive(async () => {
        const ws = loadWorkspace(workspaceDir);
        if (ws.structure.screens[control.activeScreenId as string]) {
          ws.project.activeScreenId = control.activeScreenId as string;
          ws.project.updatedAt = new Date().toISOString();
          saveWorkspace(workspaceDir, ws);
          revision += 1;
          const resolved = resolveContract(ws);
          const pendingCount = ws.overrides.pendingSuggestions.filter(
            (s) => s.status === "pending",
          ).length;
          broadcastUpdate(resolved.diagnostics, pendingCount);
        }
      });
    }
    broadcastPayload({ type: "STUDIO_CONTROL", control });
    return reply.send({ ok: true, clientsNotified: clients.size, control });
  });

  app.get("/api/workspace", async () => {
    const ws = loadWorkspace(workspaceDir);
    const resolved = resolveContract(ws);
    return {
      workspace: ws,
      resolved,
      diagnostics: resolved.diagnostics,
      revision,
    };
  });

  app.post("/api/mutate", async (request, reply) => {
    const body = request.body as MutateRequest;
    return mutex.runExclusive(async () => {
      const ws = loadWorkspace(workspaceDir);
      const engine = new StrataEngine(ws);
      const result = executeMutation(engine, body);
      const updated = engine.getWorkspace();
      saveWorkspace(workspaceDir, updated);
      revision += 1;

      const resolved = resolveContract(updated);
      const pendingCount = updated.overrides.pendingSuggestions.filter(
        (s) => s.status === "pending",
      ).length;
      broadcastUpdate(resolved.diagnostics, pendingCount);

      return reply.send({
        result,
        revision,
        diagnostics: resolved.diagnostics,
        pendingSuggestionCount: pendingCount,
      });
    });
  });

  app.post("/api/export", async (request, reply) => {
    const body = (request.body as { variantId?: string; allowDraft?: boolean } | undefined) ?? {};
    return mutex.runExclusive(async () => {
      const ws = loadWorkspace(workspaceDir);
      const outDir = resolve(getStrataDir(workspaceDir), "dist");
      try {
        const compiled = await compileWorkspace(ws, {
          variantId: body.variantId,
          allowDraft: body.allowDraft,
          outDir,
        });
        return reply.send({
          status: "exported",
          outDir,
          checksums: compiled.checksums,
          files: compiled.files,
          diagnostics: compiled.diagnostics,
        });
      } catch (err) {
        if (err instanceof ExportGateError) {
          return reply.status(422).send({
            status: "blocked",
            exitCode: err.exitCode,
            message: err.message,
            unboundNodes: err.unboundNodes,
          });
        }
        throw err;
      }
    });
  });

  if (studioDistDir && existsSync(studioDistDir)) {
    await app.register(fastifyStatic, {
      root: studioDistDir,
      prefix: "/",
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/") || req.url === "/ws") {
        return reply.status(404).send({ error: "Not found" });
      }
      return reply.sendFile("index.html");
    });
  }

  // Bind to 127.0.0.1
  let boundPort = options.port ?? 4820;
  if (options.port === 0) {
    await app.listen({ host: "127.0.0.1", port: 0 });
    const addr = app.server.address();
    boundPort = typeof addr === "object" && addr ? addr.port : 4820;
  } else if (options.port !== undefined) {
    await app.listen({ host: "127.0.0.1", port: options.port });
  } else {
    let listening = false;
    for (let p = 4820; p <= 4899; p++) {
      try {
        await app.listen({ host: "127.0.0.1", port: p });
        boundPort = p;
        listening = true;
        break;
      } catch {
        // Try next port
      }
    }
    if (!listening) {
      throw new Error("No available port in range 4820..4899");
    }
  }

  const daemonUrl = `http://127.0.0.1:${boundPort}`;
  const startedAt = new Date().toISOString();

  writeDaemonLock(workspaceDir, {
    pid: process.pid,
    port: boundPort,
    workspaceDir,
    startedAt,
  });

  registerActiveDaemon({
    pid: process.pid,
    port: boundPort,
    url: daemonUrl,
    workspaceDir,
    startedAt,
  });

  const close = async () => {
    removeDaemonLock(workspaceDir);
    unregisterActiveDaemon(workspaceDir, process.pid);
    for (const client of clients) {
      client.terminate();
    }
    wss.close();
    await app.close();
  };

  return {
    url: daemonUrl,
    port: boundPort,
    close,
  };
}
