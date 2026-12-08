import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { StrataDiagnosticCode, type StrataWorkspace } from "@strata-ui/ir-schema";
import { describe, expect, it } from "vitest";
import {
  StrataEngine,
  checkCapability,
  generateBlueprintFromInterview,
  rehearsePersonaJourney,
  resolveContract,
  runIntegrityCheck,
} from "../src/index.js";

function loadFixture(name: string): StrataWorkspace {
  const dir = resolve(import.meta.dirname, `../../../fixtures/${name}/.strata`);
  const read = (f: string) => JSON.parse(readFileSync(resolve(dir, f), "utf-8"));
  const project = read("project.json");
  const variants: Record<string, ReturnType<typeof read>> = {};
  for (const vId of project.variantIds) {
    variants[vId] = read(`variants/${vId}.tokens.dtcg.json`);
  }
  return {
    project,
    structure: read("structure.json"),
    flow: read("flow.json"),
    motion: read("motion.json"),
    overrides: read("overrides.json"),
    questions: read("questions.json"),
    variants,
  };
}

describe("patch-engine L1 unit tests", () => {
  it("enforces Capability Guard Matrix across all stages", () => {
    expect(checkCapability("user", "stage0_brief", "variant").allowed).toBe(true);
    expect(checkCapability("agent", "stage1_structure", "structure").allowed).toBe(true);
    expect(checkCapability("agent", "stage1_structure", "variant").allowed).toBe(false);
    expect(checkCapability("agent", "stage2_variants", "structure").allowed).toBe(false);
    expect(checkCapability("agent", "stage2_variants", "variant").allowed).toBe(true);
    expect(checkCapability("agent", "stage3_motion", "motion").allowed).toBe(true);
    expect(
      checkCapability(
        "agent",
        "stage3_motion",
        "variant",
        "/$extensions/dev.strata/springPresets/snappy",
      ).allowed,
    ).toBe(true);
    expect(checkCapability("agent", "stage3_motion", "variant", "/color/bg/canvas").allowed).toBe(
      false,
    );
  });

  it("validates minimal-store with zero errors and resolves protectedPatch", () => {
    const ws = loadFixture("minimal-store");
    const resolved = resolveContract(ws);
    expect(resolved.diagnostics).toHaveLength(0);
    expect(resolved.resolvedStructure.nodes.node_order_btn?.props?.label).toBe("바로 주문하기");
  });

  it("detects all 4 deliberate defects in broken-links fixture", () => {
    const ws = loadFixture("broken-links");
    const diags = runIntegrityCheck(ws);
    const codes = diags.map((d) => d.code);
    expect(codes).toContain(StrataDiagnosticCode.DANGLING_MOTION_TARGET);
    expect(codes).toContain(StrataDiagnosticCode.DEAD_INTERACTIVE_CONTROL);
    expect(codes).toContain(StrataDiagnosticCode.UNREACHABLE_SCREEN);
    expect(codes).toContain(StrataDiagnosticCode.DEAD_END_SCREEN);
  });

  it("diverts agent patches on locked/protected nodes into pendingSuggestions", () => {
    const engine = new StrataEngine(loadFixture("minimal-store"));
    const res = engine.applyPatches({
      actor: "agent",
      stage: "stage1_structure",
      layer: "structure",
      patches: [
        { op: "replace", path: "/nodes/node_header/props/title", value: "AI Hacked" },
        { op: "replace", path: "/nodes/node_order_btn/props/label", value: "Buy Now" },
      ],
      rationale: "Improve copy",
    });
    expect(res.status).toBe("committed");
    expect(res.appliedCount).toBe(0);
    expect(res.queuedSuggestionIds).toHaveLength(2);
    expect(engine.getWorkspace().structure.nodes.node_header?.props?.title).toBe("Minimal Store");
  });

  it("supports 20-step Undo/Redo round-trip deep equality", () => {
    const initial = loadFixture("minimal-store");
    const engine = new StrataEngine(initial);
    for (let i = 0; i < 20; i++) {
      engine.applyPatches({
        actor: "user",
        stage: "stage1_structure",
        layer: "structure",
        patches: [
          { op: "replace", path: "/nodes/node_hero/props/headline", value: `Headline ${i}` },
        ],
      });
    }
    expect(engine.getWorkspace().structure.nodes.node_hero?.props?.headline).toBe("Headline 19");
    for (let i = 0; i < 20; i++) {
      expect(engine.undo()).toBe(true);
    }
    expect(engine.getWorkspace().structure.nodes.node_hero?.props?.headline).toBe(
      "Curated Everyday Objects",
    );
    for (let i = 0; i < 20; i++) {
      expect(engine.redo()).toBe(true);
    }
    expect(engine.getWorkspace().structure.nodes.node_hero?.props?.headline).toBe("Headline 19");
  });

  it("splits edge in linear_gate, branch_optional, and overlay_intercept modes", () => {
    const e1 = new StrataEngine(loadFixture("minimal-store"));
    const r1 = e1.splitEdgeAndInsertScreen({
      actor: "user",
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
      addedPayloadFields: ["verifiedAt"],
      rationale: "Add verification",
    });
    expect(r1.status).toBe("committed");
    expect(e1.getWorkspace().flow.edges.edge_cart_to_checkout?.toScreenId).toBe("screen_verify");
    expect(
      e1.getWorkspace().flow.edges.edge_screen_verify_to_screen_checkout?.payloadContract,
    ).toContain("verifiedAt");

    const e2 = new StrataEngine(loadFixture("minimal-store"));
    const r2 = e2.splitEdgeAndInsertScreen({
      actor: "user",
      edgeId: "edge_cart_to_checkout",
      mode: "branch_optional",
      newScreen: {
        screenId: "screen_coupon",
        name: "CouponScreen",
        route: "/coupon",
        rootNodeUid: "node_coupon_page",
        primaryActionUid: "node_coupon_next",
      },
      guardCondition: "user.hasCoupon === true",
      rationale: "Optional coupon",
    });
    expect(r2.status).toBe("committed");
    expect(e2.getWorkspace().flow.edges.edge_cart_to_checkout?.toScreenId).toBe("screen_checkout");

    const e3 = new StrataEngine(loadFixture("minimal-store"));
    const r3 = e3.splitEdgeAndInsertScreen({
      actor: "user",
      edgeId: "edge_cart_to_checkout",
      mode: "overlay_intercept",
      newScreen: {
        screenId: "screen_confirm",
        name: "ConfirmScreen",
        route: "/confirm",
        rootNodeUid: "node_confirm_page",
        primaryActionUid: "node_confirm_next",
      },
      rationale: "Overlay confirm",
    });
    expect(r3.status).toBe("committed");
    expect(e3.getWorkspace().structure.nodes.node_cart_pay_btn?.actionBinding?.type).toBe(
      "ui_state",
    );
  });

  it("queues conflict when agent tries to split a locked edge", () => {
    const engine = new StrataEngine(loadFixture("minimal-store"));
    engine.lockTarget("edge_cart_to_checkout", "edge", "structure");
    const res = engine.splitEdgeAndInsertScreen({
      actor: "agent",
      edgeId: "edge_cart_to_checkout",
      mode: "linear_gate",
      newScreen: {
        screenId: "screen_verify",
        name: "VerifyScreen",
        route: "/verify",
        rootNodeUid: "node_verify_page",
        primaryActionUid: "node_verify_next",
      },
      rationale: "Insert verify",
    });
    expect(res.status).toBe("queued_conflict");
    expect(res.suggestionId).toBeDefined();
  });

  it("rehearses first-time visitor journey and builds tailored interview blueprints", () => {
    const minimalReport = rehearsePersonaJourney(loadFixture("minimal-store"));
    expect(minimalReport.overallStatus).toBe("pass");
    expect(minimalReport.estimatedClicksToGoal).toBe(2);
    expect(minimalReport.steps).toHaveLength(3);

    const brokenReport = rehearsePersonaJourney(loadFixture("broken-links"));
    expect(brokenReport.overallStatus).toBe("blocked");

    const bp4 = generateBlueprintFromInterview({
      appName: "테스트 스토어",
      purpose: "store",
      firstImpression: "hero_focus",
      journeyDepth: "4step",
      frictionDefense: "drawer_and_banner",
      toneStyle: "editorial",
    });
    expect(bp4.structure.screens.screen_verify).toBeDefined();
    expect(bp4.structure.nodes.node_main_grid?.layout.type).toBe("grid");
    if (bp4.structure.nodes.node_main_grid?.layout.type === "grid") {
      expect(bp4.structure.nodes.node_main_grid.layout.columns).toBe(2);
    }
    expect(bp4.recommendedVariantId).toBe("editorial");
  });
});
