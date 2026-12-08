import { exec, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { ExportGateError, compileWorkspace } from "@strata-ui/dtcg-compiler";
import { runStdioMcpServer } from "@strata-ui/mcp-server";
import { resolveContract } from "@strata-ui/patch-engine";
import {
  getStrataDir,
  loadWorkspace,
  readDaemonLock,
  startSyncDaemon,
} from "@strata-ui/sync-daemon";
import { connectOrcaAgents } from "./connect.js";

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : undefined;
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function findDesktopShellBinary(): string | null {
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
          ]
        : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];

  for (const bin of candidates) {
    if (existsSync(bin)) return bin;
  }
  return null;
}

function openBrowser(url: string): void {
  const cmd =
    process.platform === "win32"
      ? `start "" "${url}"`
      : process.platform === "darwin"
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd);
}

function scaffoldStarter(targetDir: string, projectName: string): void {
  const strataDir = getStrataDir(targetDir);
  const variantsDir = resolve(strataDir, "variants");
  mkdirSync(variantsDir, { recursive: true });

  const now = new Date().toISOString();
  const writeJson = (rel: string, data: unknown) => {
    writeFileSync(resolve(strataDir, rel), `${JSON.stringify(data, null, 2)}\n`, "utf-8");
  };

  writeJson("project.json", {
    schemaVersion: "2.1.0",
    projectId: "proj_strata_starter",
    name: projectName,
    activeScreenId: "screen_home",
    activeVariantId: "default",
    variantIds: ["default"],
    createdAt: now,
    updatedAt: now,
  });

  writeJson("structure.json", {
    schemaVersion: "2.1.0",
    screens: {
      screen_home: {
        screenId: "screen_home",
        name: "HomeScreen",
        route: "/",
        rootNodeUid: "node_home_page",
      },
    },
    nodes: {
      node_home_page: {
        uid: "node_home_page",
        semanticName: "HomePageRoot",
        role: "layout.page",
        layout: { type: "flex", direction: "column", gapToken: "spacing.md" },
        children: ["node_primary_btn"],
        supportedStates: ["default"],
      },
      node_primary_btn: {
        uid: "node_primary_btn",
        semanticName: "PrimaryActionButton",
        role: "action.primary",
        layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
        children: [],
        supportedStates: ["default", "hover"],
        props: { label: "Get Started" },
        actionBinding: { type: "system_utility", utility: "history_back" },
      },
    },
  });

  writeJson("flow.json", {
    schemaVersion: "2.1.0",
    entryScreenId: "screen_home",
    graphNodes: {
      screen_home: { screenId: "screen_home", position: { x: 0, y: 0 }, terminal: true },
    },
    edges: {},
    globalNavScreenIds: ["screen_home"],
  });

  writeJson("motion.json", { schemaVersion: "2.1.0", interactions: [] });
  writeJson("overrides.json", {
    schemaVersion: "2.1.0",
    locks: {},
    protectedPatches: [],
    pendingSuggestions: [],
  });
  writeJson("questions.json", { schemaVersion: "2.1.0", questions: [] });

  writeJson("variants/default.tokens.dtcg.json", {
    color: {
      bg: { canvas: { $type: "color", $value: "#ffffff" } },
      brand: { primary: { $type: "color", $value: "#2563eb" } },
    },
    spacing: {
      xs: { $type: "dimension", $value: "4px" },
      md: { $type: "dimension", $value: "16px" },
    },
    $extensions: {
      "dev.strata": {
        variantId: "default",
        variantName: "Default",
        springPresets: { snappy: { stiffness: 400, damping: 30, mass: 1 } },
        roleRecipes: {
          "layout.page": { backgroundColor: "{color.bg.canvas}", padding: "{spacing.md}" },
          "action.primary": { backgroundColor: "{color.brand.primary}", padding: "{spacing.xs}" },
        },
      },
    },
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const cmd = args[0] ?? "help";
  const cwd = resolve(getFlag(args, "--cwd") ?? getFlag(args, "--dir") ?? process.cwd());

  if (cmd === "init") {
    const name = getFlag(args, "--name") ?? "Strata App";
    scaffoldStarter(cwd, name);
    console.log(`Initialized .strata/ workspace in ${cwd}`);
    return;
  }

  if (cmd === "desktop") {
    if (!existsSync(resolve(getStrataDir(cwd), "project.json"))) {
      scaffoldStarter(cwd, "내 앱 프로젝트");
    }
    const publicDir = resolve(import.meta.dirname, "../public");
    const studioDistDir = existsSync(publicDir) ? publicDir : undefined;
    const handle = await startSyncDaemon({ workspaceDir: cwd, port: 0, studioDistDir });
    console.log(`STRATA_DAEMON_URL=${handle.url}`);

    const shellBin = findDesktopShellBinary();
    const profileDir = mkdtempSync(resolve(tmpdir(), "strata-app-"));

    if (shellBin) {
      const appProc = spawn(
        shellBin,
        [
          `--app=${handle.url}`,
          `--user-data-dir=${profileDir}`,
          "--window-size=1440,900",
          "--no-first-run",
          "--no-default-browser-check",
        ],
        { stdio: "ignore" },
      );

      const cleanup = async () => {
        await handle.close();
        rmSync(profileDir, { recursive: true, force: true });
        process.exit(0);
      };
      appProc.on("exit", () => void cleanup());
      process.on("SIGINT", () => {
        appProc.kill();
        void cleanup();
      });
      process.on("SIGTERM", () => {
        appProc.kill();
        void cleanup();
      });
      return;
    }

    openBrowser(handle.url);
    return;
  }

  if (cmd === "dev") {
    if (!existsSync(resolve(getStrataDir(cwd), "project.json"))) {
      scaffoldStarter(cwd, "My Strata App");
      console.log(`Auto-initialized .strata/ workspace in ${cwd}`);
    }
    const portArg = getFlag(args, "--port");
    const port = portArg !== undefined ? Number(portArg) : undefined;
    const noOpen = hasFlag(args, "--no-open");
    const publicDir = resolve(import.meta.dirname, "../public");
    const studioDistDir = existsSync(publicDir) ? publicDir : undefined;

    const handle = await startSyncDaemon({ workspaceDir: cwd, port, studioDistDir });
    console.log(`STRATA_DAEMON_URL=${handle.url}`);
    if (!noOpen) {
      openBrowser(handle.url);
    }

    const shutdown = async () => {
      await handle.close();
      process.exit(0);
    };
    process.on("SIGINT", () => void shutdown());
    process.on("SIGTERM", () => void shutdown());
    return;
  }

  if (cmd === "mcp") {
    await runStdioMcpServer(cwd);
    return;
  }

  if (cmd === "export") {
    const variantId = getFlag(args, "--variant");
    const allowDraft = hasFlag(args, "--allow-draft");
    const ws = loadWorkspace(cwd);
    const outDir = resolve(getStrataDir(cwd), "dist");
    try {
      const res = await compileWorkspace(ws, { variantId, allowDraft, outDir });
      console.log(`Exported .strata/dist/ (variant: ${res.variantId})`);
      console.log(JSON.stringify(res.checksums, null, 2));
    } catch (err) {
      if (err instanceof ExportGateError) {
        console.error(err.message);
        process.exit(2);
      }
      throw err;
    }
    return;
  }

  if (cmd === "doctor") {
    const ws = loadWorkspace(cwd);
    const resolved = resolveContract(ws);
    const lock = readDaemonLock(cwd);
    console.log(`Project: ${ws.project.name} (${ws.project.projectId})`);
    console.log(`Daemon lock: ${lock ? `pid=${lock.pid} port=${lock.port}` : "none"}`);
    console.log(`Diagnostics: ${resolved.diagnostics.length}`);
    for (const d of resolved.diagnostics) {
      console.log(`  [${d.severity.toUpperCase()}] ${d.code}: ${d.message}`);
    }
    const hasErrors = resolved.diagnostics.some((d) => d.severity === "error");
    process.exit(hasErrors ? 1 : 0);
  }

  if (cmd === "connect") {
    const cliEntry = resolve(import.meta.dirname, "index.js");
    const report = connectOrcaAgents(cliEntry);
    console.log("Connected Strata MCP to Orca/agent configs:");
    for (const file of report.updated) {
      console.log(`  [connected] ${file}`);
    }
    process.exit(0);
  }

  console.log("Usage: strata <init|dev|desktop|mcp|connect|export|doctor> [options]");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
