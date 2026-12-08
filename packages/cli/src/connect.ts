import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";

export interface ConnectReport {
  updated: string[];
  skipped: string[];
}

function readJsonObject(filePath: string): Record<string, unknown> {
  if (!existsSync(filePath)) return {};
  try {
    return JSON.parse(readFileSync(filePath, "utf-8")) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function writeJsonObject(filePath: string, data: Record<string, unknown>): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf-8");
}

function upsertMcpServersJson(filePath: string, cliEntryPath: string): void {
  const root = readJsonObject(filePath);
  const existing = (root.mcpServers as Record<string, unknown> | undefined) ?? {};
  root.mcpServers = {
    ...existing,
    strata: {
      command: "node",
      args: [cliEntryPath, "mcp"],
    },
  };
  writeJsonObject(filePath, root);
}

function upsertOpenCodeJson(filePath: string, cliEntryPath: string): void {
  const root = readJsonObject(filePath);
  const existing = (root.mcp as Record<string, unknown> | undefined) ?? {};
  root.mcp = {
    ...existing,
    strata: {
      type: "local",
      command: ["node", cliEntryPath, "mcp"],
      enabled: true,
    },
  };
  writeJsonObject(filePath, root);
}

function upsertCodexToml(filePath: string, cliEntryPath: string): void {
  const escapedCli = cliEntryPath.replace(/\\/g, "/");
  const block = `[mcp_servers.strata]\ncommand = "node"\nargs = ["${escapedCli}", "mcp"]\nstartup_timeout_sec = 30\n`;
  if (!existsSync(filePath)) {
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, block, "utf-8");
    return;
  }
  const current = readFileSync(filePath, "utf-8");
  const stripped = current.replace(/\r?\n?\[mcp_servers\.strata\][\s\S]*?(?=\r?\n\[|\s*$)/g, "");
  const sep = stripped.endsWith("\n") ? "\n" : "\n\n";
  writeFileSync(filePath, `${stripped}${sep}${block}`, "utf-8");
}

export function connectOrcaAgents(cliEntryPath: string, home = homedir()): ConnectReport {
  const normalizedEntry = cliEntryPath.replace(/\\/g, "/");
  const updated: string[] = [];
  const skipped: string[] = [];

  const mcpServersTargets = [
    resolve(home, ".gemini", "config", "mcp_config.json"),
    resolve(home, ".claude.json"),
    resolve(home, ".cursor", "mcp.json"),
    resolve(home, ".codeium", "windsurf", "mcp_config.json"),
    resolve(home, ".pi", "agent", "mcp.json"),
  ];

  // Also wire any Orca managed Claude profile .claude.json files
  const orcaProfilesDir = resolve(
    process.env.APPDATA ?? resolve(home, "AppData", "Roaming"),
    "orca",
    "claude-profiles",
  );
  if (existsSync(orcaProfilesDir)) {
    for (const entry of readdirSync(orcaProfilesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const profileClaudeJson = resolve(orcaProfilesDir, entry.name, "home", ".claude.json");
      if (existsSync(profileClaudeJson)) {
        mcpServersTargets.push(profileClaudeJson);
      }
    }
  }

  for (const target of mcpServersTargets) {
    if (existsSync(target) || existsSync(dirname(target))) {
      upsertMcpServersJson(target, normalizedEntry);
      updated.push(target);
    } else {
      skipped.push(target);
    }
  }

  for (const ocName of ["opencode.json", "opencode.jsonc"]) {
    const target = resolve(home, ".config", "opencode", ocName);
    if (existsSync(target)) {
      upsertOpenCodeJson(target, normalizedEntry);
      updated.push(target);
    }
  }

  const codexToml = resolve(home, ".codex", "config.toml");
  if (existsSync(codexToml) || existsSync(dirname(codexToml))) {
    upsertCodexToml(codexToml, normalizedEntry);
    updated.push(codexToml);
  } else {
    skipped.push(codexToml);
  }

  return { updated, skipped };
}
