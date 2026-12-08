import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export function parseDaemonUrl(stdoutChunk: string): string | null {
  const match = /STRATA_DAEMON_URL=(http:\/\/127\.0\.0\.1:\d+)/.exec(stdoutChunk);
  return match?.[1] ?? null;
}

export interface McpServerConfig {
  command: string;
  args: string[];
}

export interface HostMcpConfig {
  mcpServers?: Record<string, McpServerConfig>;
  [key: string]: unknown;
}

export function mergeMcpConfig(configPath: string, workspaceDir: string): HostMcpConfig {
  let existing: HostMcpConfig = {};
  if (existsSync(configPath)) {
    existing = JSON.parse(readFileSync(configPath, "utf-8")) as HostMcpConfig;
  }
  const next: HostMcpConfig = {
    ...existing,
    mcpServers: {
      ...(existing.mcpServers ?? {}),
      strata: {
        command: "npx",
        args: ["@strata-ui/cli", "mcp", "--cwd", workspaceDir],
      },
    },
  };
  mkdirSync(dirname(configPath), { recursive: true });
  writeFileSync(configPath, `${JSON.stringify(next, null, 2)}\n`, "utf-8");
  return next;
}

export interface OrcaHostBridge {
  embedWebview: (url: string) => Promise<boolean>;
  openExternalBrowser: (url: string) => Promise<void>;
}

export async function openStudioWithFallback(
  url: string,
  bridge: OrcaHostBridge,
): Promise<"webview" | "browser"> {
  try {
    const ok = await bridge.embedWebview(url);
    if (ok) return "webview";
  } catch {
    // Fallback to external browser
  }
  await bridge.openExternalBrowser(url);
  return "browser";
}

export function spawnStrataDaemon(
  workspaceDir: string,
  cliBin = "strata",
): Promise<{ url: string; child: ChildProcess }> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(cliBin, ["dev", "--no-open", "--port", "0", "--cwd", workspaceDir], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let buffer = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("Timed out waiting for STRATA_DAEMON_URL"));
    }, 10000);

    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf-8");
      const url = parseDaemonUrl(buffer);
      if (url) {
        clearTimeout(timer);
        resolvePromise({ url, child });
      }
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}
