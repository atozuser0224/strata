import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { mergeMcpConfig, openStudioWithFallback, parseDaemonUrl } from "../src/index.js";

describe("plugin-orca unit tests", () => {
  it("validates orca-plugin.json manifest", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(import.meta.dirname, "../orca-plugin.json"), "utf-8"),
    );
    expect(manifest.id).toBe("dev.strata.orca-bridge");
    expect(manifest.contributes.commands).toHaveLength(2);
  });

  it("parses STRATA_DAEMON_URL from stdout", () => {
    expect(parseDaemonUrl("Starting...\nSTRATA_DAEMON_URL=http://127.0.0.1:4820\n")).toBe(
      "http://127.0.0.1:4820",
    );
    expect(parseDaemonUrl("no url here")).toBeNull();
  });

  it("merges MCP config idempotently", () => {
    const dir = mkdtempSync(resolve(tmpdir(), "strata-orca-"));
    const cfgPath = resolve(dir, "mcp.json");
    try {
      const first = mergeMcpConfig(cfgPath, "/ws");
      const second = mergeMcpConfig(cfgPath, "/ws");
      expect(first).toEqual(second);
      expect(second.mcpServers?.strata?.args).toEqual(["@strata-ui/cli", "mcp", "--cwd", "/ws"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("falls back to external browser when webview embedding fails", async () => {
    const openExternalBrowser = vi.fn(async () => {});
    const mode = await openStudioWithFallback("http://127.0.0.1:4820", {
      embedWebview: async () => false,
      openExternalBrowser,
    });
    expect(mode).toBe("browser");
    expect(openExternalBrowser).toHaveBeenCalledWith("http://127.0.0.1:4820");
  });
});
