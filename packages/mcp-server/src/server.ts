import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { compileWorkspace } from "@strata-ui/dtcg-compiler";
import {
  ActionBindingSchema,
  FlowEdgeSchema,
  FlowSchema,
  JsonPatchOpSchema,
  MotionInteractionSchema,
  QuestionCardSchema,
  RoleEnum,
  StructureSchema,
} from "@strata-ui/ir-schema";
import { StrataEngine, rehearsePersonaJourney, resolveContract } from "@strata-ui/patch-engine";
import {
  type MutateRequest,
  executeMutation,
  getStrataDir,
  loadWorkspace,
  readActiveDaemonRegistry,
  readDaemonLock,
  saveWorkspace,
} from "@strata-ui/sync-daemon";
import { z } from "zod";

interface DiscoveredDaemon {
  url: string;
  workspaceDir: string;
}

async function isDaemonHealthy(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(800) });
    return res.ok;
  } catch {
    return false;
  }
}

async function discoverLiveDaemon(workspaceDir: string): Promise<DiscoveredDaemon | null> {
  const lock = readDaemonLock(workspaceDir);
  if (lock) {
    const url = `http://127.0.0.1:${lock.port}`;
    if (await isDaemonHealthy(url)) {
      return { url, workspaceDir: lock.workspaceDir };
    }
  }

  const registry = readActiveDaemonRegistry();
  const candidates = [
    ...(registry.current ? [registry.current] : []),
    ...Object.values(registry.instances),
  ];
  const seen = new Set<string>();
  for (const entry of candidates) {
    if (seen.has(entry.url)) continue;
    seen.add(entry.url);
    if (await isDaemonHealthy(entry.url)) {
      return { url: entry.url, workspaceDir: entry.workspaceDir };
    }
  }
  return null;
}

async function loadEffectiveWorkspace(workspaceDir: string) {
  const live = await discoverLiveDaemon(workspaceDir);
  if (live) {
    const res = await fetch(`${live.url}/api/workspace`, { signal: AbortSignal.timeout(2000) });
    if (res.ok) {
      const data = (await res.json()) as {
        workspace: ReturnType<typeof loadWorkspace>;
        resolved: ReturnType<typeof resolveContract>;
      };
      return { ...data, live };
    }
  }
  const ws = loadWorkspace(workspaceDir);
  return { workspace: ws, resolved: resolveContract(ws), live: null };
}

async function dispatchMutation(workspaceDir: string, req: MutateRequest): Promise<unknown> {
  const live = await discoverLiveDaemon(workspaceDir);
  if (live) {
    const res = await fetch(`${live.url}/api/mutate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
    });
    const data = (await res.json()) as { result: unknown };
    return data.result;
  }

  // Offline fallback
  const ws = loadWorkspace(workspaceDir);
  const engine = new StrataEngine(ws);
  const result = executeMutation(engine, req);
  saveWorkspace(workspaceDir, engine.getWorkspace());
  return result;
}

function textResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

export function createStrataMcpServer(workspaceDir: string): McpServer {
  const server = new McpServer({
    name: "strata-mcp-server",
    version: "0.1.0",
  });

  // 1. strata_get_context
  server.tool(
    "strata_get_context",
    "Get live Strata Studio connection, project summary, screens, locks, diagnostics, and first-visitor rehearsal",
    {},
    async () => {
      const live = await discoverLiveDaemon(workspaceDir);
      if (!live && !existsSync(resolve(getStrataDir(workspaceDir), "project.json"))) {
        return textResult({
          studioSession: { connected: false, url: null, workspaceDir },
          hint: "No running Strata Studio found. Start it with `strata desktop` (or `npx @strata-ui/cli desktop`) to auto-connect.",
        });
      }
      const { workspace: ws, resolved } = await loadEffectiveWorkspace(workspaceDir);
      return textResult({
        studioSession: live
          ? { connected: true, url: live.url, workspaceDir: live.workspaceDir }
          : { connected: false, url: null, workspaceDir },
        project: ws.project,
        screens: Object.values(ws.structure.screens),
        locks: ws.overrides.locks,
        pendingSuggestions: ws.overrides.pendingSuggestions.filter((s) => s.status === "pending"),
        diagnostics: resolved.diagnostics,
        rehearsal: rehearsePersonaJourney(ws),
      });
    },
  );

  // 2. strata_propose_questions
  server.tool(
    "strata_propose_questions",
    "Update questions.json with clickable branching decision cards (stage0_brief)",
    { questions: z.array(QuestionCardSchema) },
    async ({ questions }) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "propose-questions",
        actor: "agent",
        questions,
      });
      return textResult(result);
    },
  );

  // 3. strata_init_structure
  server.tool(
    "strata_init_structure",
    "Initialize structure.json and flow.json (stage0_brief, rejected if locks exist)",
    { structure: StructureSchema, flow: FlowSchema },
    async ({ structure, flow }) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "init-structure",
        actor: "agent",
        structure,
        flow,
      });
      return textResult(result);
    },
  );

  // 4. strata_patch_structure
  server.tool(
    "strata_patch_structure",
    "Apply RFC 6902 patches to structure.json with lock diversion and Zero-Dead-Control Hard Reject",
    {
      patches: z.array(JsonPatchOpSchema),
      rationale: z.string().optional(),
    },
    async ({ patches, rationale }) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "patch",
        actor: "agent",
        stage: "stage1_structure",
        layer: "structure",
        patches,
        rationale,
      });
      return textResult(result);
    },
  );

  // 5. strata_insert_screen_between
  server.tool(
    "strata_insert_screen_between",
    "Atomically split an existing flow edge and insert a new screen between two screens",
    {
      edgeId: z.string(),
      mode: z.enum(["linear_gate", "branch_optional", "overlay_intercept"]),
      newScreen: z.object({
        screenId: z.string(),
        name: z.string(),
        route: z.string(),
        rootNodeUid: z.string(),
        primaryActionUid: z.string(),
        primaryActionLabel: z.string().optional(),
        backActionUid: z.string().optional(),
      }),
      guardCondition: z.string().optional(),
      addedPayloadFields: z.array(z.string()).optional(),
      rationale: z.string(),
    },
    async (args) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "insert-screen-between",
        actor: "agent",
        stage: "stage1_structure",
        ...args,
      });
      return textResult(result);
    },
  );

  // 6. strata_connect_flow_edge
  server.tool(
    "strata_connect_flow_edge",
    "Create or update a directed flow edge with optional guard and payloadContract",
    { edge: FlowEdgeSchema, rationale: z.string().optional() },
    async ({ edge, rationale }) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "connect-edge",
        actor: "agent",
        edge,
        rationale,
      });
      return textResult(result);
    },
  );

  // 7. strata_bind_node_action
  server.tool(
    "strata_bind_node_action",
    "Bind a valid 4-type ActionBinding to an interactive node",
    {
      uid: z.string(),
      actionBinding: ActionBindingSchema,
      rationale: z.string().optional(),
    },
    async ({ uid, actionBinding, rationale }) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "bind-action",
        actor: "agent",
        uid,
        actionBinding,
        rationale,
      });
      return textResult(result);
    },
  );

  // 8. strata_create_variant
  server.tool(
    "strata_create_variant",
    "Create a new W3C DTCG variant file (stage2_variants)",
    {
      variantId: z.string(),
      variantName: z.string(),
      baseVariantId: z.string().optional(),
    },
    async ({ variantId, variantName, baseVariantId }) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "create-variant",
        actor: "agent",
        variantId,
        variantName,
        baseVariantId,
      });
      return textResult(result);
    },
  );

  // 9. strata_patch_tokens
  server.tool(
    "strata_patch_tokens",
    "Patch DTCG tokens, roleRecipes, or 4-state overrides on a specific variant",
    {
      variantId: z.string(),
      patches: z.array(JsonPatchOpSchema),
      rationale: z.string().optional(),
    },
    async ({ variantId, patches, rationale }) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "patch",
        actor: "agent",
        stage: "stage2_variants",
        layer: "variant",
        variantId,
        patches,
        rationale,
      });
      return textResult(result);
    },
  );

  // 10. strata_cherry_pick_recipe
  server.tool(
    "strata_cherry_pick_recipe",
    "Copy specific roleRecipes from fromVariantId to toVariantId",
    {
      fromVariantId: z.string(),
      toVariantId: z.string(),
      roles: z.array(RoleEnum),
    },
    async ({ fromVariantId, toVariantId, roles }) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "cherry-pick",
        fromVariantId,
        toVariantId,
        roles,
      });
      return textResult(result);
    },
  );

  // 11. strata_bind_motion
  server.tool(
    "strata_bind_motion",
    "Create or update an interaction in motion.json referencing valid sourceUid/targetUid",
    { interaction: MotionInteractionSchema },
    async ({ interaction }) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "bind-motion",
        actor: "agent",
        interaction,
      });
      return textResult(result);
    },
  );

  // 12. strata_resolve_suggestion
  server.tool(
    "strata_resolve_suggestion",
    "Accept or reject a pendingSuggestions entry by suggestionId",
    {
      suggestionId: z.string(),
      decision: z.enum(["accept", "reject"]),
    },
    async ({ suggestionId, decision }) => {
      const result = await dispatchMutation(workspaceDir, {
        action: "resolve-suggestion",
        suggestionId,
        decision,
      });
      return textResult(result);
    },
  );

  // 13. strata_export_contract
  server.tool(
    "strata_export_contract",
    "Compile deterministic tokens.css, tailwind.theme.css, DESIGN.md, and contract.resolved.json",
    {
      variantId: z.string().optional(),
      allowDraft: z.boolean().optional(),
    },
    async ({ variantId, allowDraft }) => {
      const live = await discoverLiveDaemon(workspaceDir);
      if (live) {
        const res = await fetch(`${live.url}/api/export`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ variantId, allowDraft }),
        });
        const data = await res.json();
        return textResult(data);
      }

      const ws = loadWorkspace(workspaceDir);
      const outDir = resolve(getStrataDir(workspaceDir), "dist");
      const compiled = await compileWorkspace(ws, { variantId, allowDraft, outDir });
      return textResult({
        status: "exported",
        outDir,
        checksums: compiled.checksums,
        diagnostics: compiled.diagnostics,
      });
    },
  );

  // 14. strata_studio_control
  server.tool(
    "strata_studio_control",
    "Control the running Strata Studio desktop/browser window live (switch step tab, screen, preview state, node selection, or rehearsal panel)",
    {
      activeTab: z.enum(["Brief", "Flow", "Structure", "Variants", "Motion", "Export"]).optional(),
      previewState: z.enum(["default", "loading", "empty", "error"]).optional(),
      selectedNodeUid: z.string().nullable().optional(),
      selectedEdgeId: z.string().nullable().optional(),
      rightPanelMode: z.enum(["inspector", "rehearsal"]).optional(),
      interviewStep: z.number().int().min(0).max(4).optional(),
      activeScreenId: z.string().optional(),
      showGlobalNav: z.boolean().optional(),
      conflictDrawerOpen: z.boolean().optional(),
      confirmLayer: z
        .enum(["Brief", "Flow", "Structure", "Variants", "Motion", "Export"])
        .optional(),
    },
    async (control) => {
      const live = await discoverLiveDaemon(workspaceDir);
      if (!live) {
        return textResult({
          ok: false,
          reason:
            "No running Strata Studio daemon found. Start it with `strata desktop` or `npx @strata-ui/cli desktop`.",
        });
      }
      const res = await fetch(`${live.url}/api/studio/control`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(control),
      });
      const data = (await res.json()) as Record<string, unknown>;
      return textResult({ studioUrl: live.url, workspaceDir: live.workspaceDir, ...data });
    },
  );

  // 15. strata_generate_blueprint
  server.tool(
    "strata_generate_blueprint",
    "Generate app screens, flow edges, and starter theme in the running Strata Studio from a 1-line prompt or 5-round interview answers",
    {
      prompt: z.string().optional(),
      interviewAnswers: z
        .object({
          appName: z.string().optional(),
          purpose: z.enum(["store", "booking", "dashboard", "community"]).optional(),
          firstImpression: z.enum(["hero_focus", "catalog_scan"]).optional(),
          journeyDepth: z.enum(["2step", "3step", "4step"]).optional(),
          frictionDefense: z.enum(["drawer_and_banner", "banner_only"]).optional(),
          toneStyle: z.enum(["default", "editorial"]).optional(),
        })
        .optional(),
    },
    async ({ prompt, interviewAnswers }) => {
      if (interviewAnswers) {
        const result = await dispatchMutation(workspaceDir, {
          action: "generate-from-interview",
          answers: {
            appName: interviewAnswers.appName,
            purpose: interviewAnswers.purpose ?? "store",
            firstImpression: interviewAnswers.firstImpression ?? "hero_focus",
            journeyDepth: interviewAnswers.journeyDepth ?? "3step",
            frictionDefense: interviewAnswers.frictionDefense ?? "drawer_and_banner",
            toneStyle: interviewAnswers.toneStyle ?? "default",
          },
        });
        return textResult(result);
      }
      if (prompt && prompt.trim().length > 0) {
        const result = await dispatchMutation(workspaceDir, {
          action: "generate-blueprint",
          prompt: prompt.trim(),
        });
        return textResult(result);
      }
      return textResult({ status: "error", message: "Provide prompt or interviewAnswers" });
    },
  );

  // 16. strata_rehearse_journey
  server.tool(
    "strata_rehearse_journey",
    "Run first-time visitor persona rehearsal on the active Strata Studio workspace to check clicks-to-goal and UX blockers",
    { openPanelInStudio: z.boolean().optional() },
    async ({ openPanelInStudio }) => {
      const { workspace: ws, live } = await loadEffectiveWorkspace(workspaceDir);
      const report = rehearsePersonaJourney(ws);
      if (openPanelInStudio && live) {
        await fetch(`${live.url}/api/studio/control`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ activeTab: "Flow", rightPanelMode: "rehearsal" }),
        });
      }
      return textResult({
        studioUrl: live?.url ?? null,
        report,
      });
    },
  );

  // 3 Resources
  server.resource("design-md", "strata://project/design-md", async (uri) => {
    const { workspace: ws } = await loadEffectiveWorkspace(workspaceDir);
    const compiled = await compileWorkspace(ws, { allowDraft: true });
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: compiled.files["DESIGN.md"],
        },
      ],
    };
  });

  server.resource("tokens-css", "strata://project/tokens-css", async (uri) => {
    const { workspace: ws } = await loadEffectiveWorkspace(workspaceDir);
    const compiled = await compileWorkspace(ws, { allowDraft: true });
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "text/css",
          text: compiled.files["tokens.css"],
        },
      ],
    };
  });

  server.resource("warnings", "strata://project/warnings", async (uri) => {
    const { resolved } = await loadEffectiveWorkspace(workspaceDir);
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(resolved.diagnostics, null, 2),
        },
      ],
    };
  });

  return server;
}

export async function runStdioMcpServer(workspaceDir: string): Promise<void> {
  const server = createStrataMcpServer(workspaceDir);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
