import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { type SyncDaemonHandle, startSyncDaemon } from "@strata-ui/sync-daemon";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const minimalStoreFixture = resolve(import.meta.dirname, "../../../fixtures/minimal-store");
const mcpEntry = resolve(import.meta.dirname, "../dist/index.js");

describe("mcp-server L4 real-client integration", () => {
  let workDir: string;
  let registryPath: string;
  let daemon: SyncDaemonHandle;
  let client: Client;
  let transport: StdioClientTransport;

  beforeAll(async () => {
    workDir = mkdtempSync(resolve(tmpdir(), "strata-mcp-e2e-"));
    registryPath = resolve(tmpdir(), `strata-reg-${Date.now()}.json`);
    process.env.STRATA_REGISTRY_PATH = registryPath;
    cpSync(minimalStoreFixture, workDir, { recursive: true });
    daemon = await startSyncDaemon({ workspaceDir: workDir, port: 0 });

    transport = new StdioClientTransport({
      command: process.execPath,
      args: [mcpEntry, "--cwd", workDir],
      env: { ...process.env, STRATA_REGISTRY_PATH: registryPath },
    });
    client = new Client({ name: "strata-test-client", version: "0.1.0" });
    await client.connect(transport);
  }, 30000);

  afterAll(async () => {
    await client?.close().catch(() => {});
    await transport?.close().catch(() => {});
    await daemon?.close().catch(() => {});
    if (workDir) {
      rmSync(workDir, { recursive: true, force: true });
    }
    if (registryPath) {
      rmSync(registryPath, { force: true });
    }
  });

  function parseToolJson(res: { content: Array<{ type: string; text?: string }> }) {
    const text = res.content[0]?.text ?? "{}";
    return JSON.parse(text);
  }

  it("executes full 13-tool MCP workflow with live daemon", async () => {
    // 1. strata_get_context
    const ctx = parseToolJson(
      (await client.callTool({ name: "strata_get_context", arguments: {} })) as {
        content: Array<{ type: string; text?: string }>;
      },
    );
    expect(ctx.project.projectId).toBe("proj_minimal_store");

    // 2. Attempt forbidden dead button via strata_patch_structure -> Hard Reject
    const deadRes = parseToolJson(
      (await client.callTool({
        name: "strata_patch_structure",
        arguments: {
          patches: [
            {
              op: "add",
              path: "/nodes/node_bad_btn",
              value: {
                uid: "node_bad_btn",
                semanticName: "BadButton",
                role: "action.primary",
                layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
                children: [],
                supportedStates: ["default"],
                actionBinding: { type: "unbound" },
              },
            },
          ],
        },
      })) as { content: Array<{ type: string; text?: string }> },
    );
    expect(deadRes.status).toBe("rejected");

    // 3. Attempt modifying locked node_header -> queuedSuggestionIds.length === 1
    const lockRes = parseToolJson(
      (await client.callTool({
        name: "strata_patch_structure",
        arguments: {
          patches: [{ op: "replace", path: "/nodes/node_header/props/title", value: "AI Title" }],
          rationale: "Update header title",
        },
      })) as { content: Array<{ type: string; text?: string }> },
    );
    expect(lockRes.queuedSuggestionIds).toHaveLength(1);
    const suggestionId = lockRes.queuedSuggestionIds[0] as string;

    // 4. strata_insert_screen_between (linear_gate)
    const splitRes = parseToolJson(
      (await client.callTool({
        name: "strata_insert_screen_between",
        arguments: {
          edgeId: "edge_cart_to_checkout",
          mode: "linear_gate",
          newScreen: {
            screenId: "screen_verify",
            name: "VerifyScreen",
            route: "/verify",
            rootNodeUid: "node_verify_page",
            primaryActionUid: "node_verify_next",
            backActionUid: "node_verify_back",
          },
          addedPayloadFields: ["verifiedToken"],
          rationale: "Add verification step",
        },
      })) as { content: Array<{ type: string; text?: string }> },
    );
    expect(splitRes.status).toBe("committed");
    expect(splitRes.createdEdgeIds).toContain("edge_screen_verify_to_screen_checkout");
    expect(splitRes.createdEdgeIds).toContain("edge_screen_verify_back_screen_cart");

    // 5. strata_create_variant + strata_cherry_pick_recipe
    const varRes = parseToolJson(
      (await client.callTool({
        name: "strata_create_variant",
        arguments: {
          variantId: "high_contrast",
          variantName: "High Contrast",
          baseVariantId: "default",
        },
      })) as { content: Array<{ type: string; text?: string }> },
    );
    expect(varRes.status).toBe("committed");

    const cherryRes = parseToolJson(
      (await client.callTool({
        name: "strata_cherry_pick_recipe",
        arguments: {
          fromVariantId: "editorial",
          toVariantId: "high_contrast",
          roles: ["action.primary"],
        },
      })) as { content: Array<{ type: string; text?: string }> },
    );
    expect(cherryRes.status).toBe("committed");

    // 6. strata_bind_motion
    const motionRes = parseToolJson(
      (await client.callTool({
        name: "strata_bind_motion",
        arguments: {
          interaction: {
            id: "motion_verify_btn",
            name: "Verify Button Press",
            trigger: { sourceUid: "node_verify_next", event: "onClick" },
            effects: [
              {
                targetUid: "node_verify_next",
                type: "microTransform",
                properties: { scale: 0.98 },
                animation: { preset: "press", physics: "spring", springPresetRef: "snappy" },
              },
            ],
          },
        },
      })) as { content: Array<{ type: string; text?: string }> },
    );
    expect(motionRes.status).toBe("committed");

    // 7. strata_resolve_suggestion (reject)
    const resolveRes = parseToolJson(
      (await client.callTool({
        name: "strata_resolve_suggestion",
        arguments: { suggestionId, decision: "reject" },
      })) as { content: Array<{ type: string; text?: string }> },
    );
    expect(resolveRes.status).toBe("committed");

    // 8. strata_export_contract
    const exportRes = parseToolJson(
      (await client.callTool({
        name: "strata_export_contract",
        arguments: {},
      })) as { content: Array<{ type: string; text?: string }> },
    );
    expect(exportRes.status).toBe("exported");
    expect(exportRes.checksums["DESIGN.md"]).toBeDefined();

    // 9. Read strata://project/design-md resource
    const resource = await client.readResource({ uri: "strata://project/design-md" });
    const content = resource.contents[0];
    const md = content && "text" in content ? content.text : "";
    expect(md).toContain("flowchart LR");
    expect(md).toContain("## 5. Locked User Constraints (DO NOT OVERRIDE)");
    expect(md).toContain("## 7. Action & Domain Command Contracts");
  }, 30000);

  it("auto-discovers and controls a running Studio daemon from an unrelated empty cwd", async () => {
    const emptyCwd = mkdtempSync(resolve(tmpdir(), "strata-unrelated-cwd-"));
    const remoteTransport = new StdioClientTransport({
      command: process.execPath,
      args: [mcpEntry, "--cwd", emptyCwd],
      env: { ...process.env, STRATA_REGISTRY_PATH: registryPath },
    });
    const remoteClient = new Client({ name: "orca-remote-client", version: "0.1.0" });
    await remoteClient.connect(remoteTransport);

    try {
      const ctx = parseToolJson(
        (await remoteClient.callTool({ name: "strata_get_context", arguments: {} })) as {
          content: Array<{ type: string; text?: string }>;
        },
      );
      expect(ctx.studioSession.connected).toBe(true);
      expect(ctx.studioSession.url).toBe(daemon.url);

      const ctrl = parseToolJson(
        (await remoteClient.callTool({
          name: "strata_studio_control",
          arguments: { activeTab: "Flow", rightPanelMode: "rehearsal" },
        })) as { content: Array<{ type: string; text?: string }> },
      );
      expect(ctrl.ok).toBe(true);

      const rehearsal = parseToolJson(
        (await remoteClient.callTool({
          name: "strata_rehearse_journey",
          arguments: { openPanelInStudio: true },
        })) as { content: Array<{ type: string; text?: string }> },
      );
      expect(rehearsal.studioUrl).toBe(daemon.url);
      expect(rehearsal.report.steps.length).toBeGreaterThanOrEqual(1);

      const bp = parseToolJson(
        (await remoteClient.callTool({
          name: "strata_generate_blueprint",
          arguments: { prompt: "동네 병원 1분 예약 앱" },
        })) as { content: Array<{ type: string; text?: string }> },
      );
      expect(bp.status).toBe("committed");
      expect(bp.summary).toContain("4단계 예약 흐름");

      const afterCtx = parseToolJson(
        (await remoteClient.callTool({ name: "strata_get_context", arguments: {} })) as {
          content: Array<{ type: string; text?: string }>;
        },
      );
      expect(afterCtx.screens.some((s: { name: string }) => s.name === "ScheduleScreen")).toBe(
        true,
      );
    } finally {
      await remoteClient.close().catch(() => {});
      await remoteTransport.close().catch(() => {});
      rmSync(emptyCwd, { recursive: true, force: true });
    }
  }, 30000);
});
