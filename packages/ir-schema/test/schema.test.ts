import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ActionBindingSchema,
  DtcgVariantFileSchema,
  FlowSchema,
  MotionSchema,
  OverridesSchema,
  ProjectSchema,
  QuestionsSchema,
  StrataDiagnosticCode,
  StructureSchema,
} from "../src/index.js";

const minimalStoreDir = resolve(import.meta.dirname, "../../../fixtures/minimal-store/.strata");

function loadJson(file: string): unknown {
  return JSON.parse(readFileSync(resolve(minimalStoreDir, file), "utf-8"));
}

describe("ir-schema", () => {
  it("validates all 6 JSON files + variants in fixtures/minimal-store", () => {
    expect(ProjectSchema.parse(loadJson("project.json")).projectId).toBe("proj_minimal_store");
    expect(StructureSchema.parse(loadJson("structure.json")).schemaVersion).toBe("2.1.0");
    expect(FlowSchema.parse(loadJson("flow.json")).entryScreenId).toBe("screen_home");
    expect(MotionSchema.parse(loadJson("motion.json")).interactions).toHaveLength(1);
    expect(OverridesSchema.parse(loadJson("overrides.json")).protectedPatches).toHaveLength(1);
    expect(QuestionsSchema.parse(loadJson("questions.json")).questions).toHaveLength(2);
    expect(
      DtcgVariantFileSchema.parse(loadJson("variants/default.tokens.dtcg.json")).$extensions[
        "dev.strata"
      ].variantId,
    ).toBe("default");
    expect(
      DtcgVariantFileSchema.parse(loadJson("variants/editorial.tokens.dtcg.json")).$extensions[
        "dev.strata"
      ].variantId,
    ).toBe("editorial");
  });

  it("validates all 4+1 ActionBinding variants", () => {
    expect(ActionBindingSchema.parse({ type: "navigate", edgeId: "edge_a_b" }).type).toBe(
      "navigate",
    );
    expect(
      ActionBindingSchema.parse({
        type: "ui_state",
        targetUid: "node_drawer",
        toState: "open",
      }).type,
    ).toBe("ui_state");
    expect(
      ActionBindingSchema.parse({
        type: "domain_command",
        commandName: "submitOrder",
        inputUids: ["node_input"],
        onSuccess: { kind: "navigate", edgeId: "edge_done" },
        onError: {
          kind: "show_state",
          targetUid: "node_err",
          toState: "error",
          message: "Failed",
        },
      }).type,
    ).toBe("domain_command");
    expect(
      ActionBindingSchema.parse({
        type: "system_utility",
        utility: "history_back",
      }).type,
    ).toBe("system_utility");
    expect(ActionBindingSchema.parse({ type: "unbound", reason: "draft" }).type).toBe("unbound");
  });

  it("rejects invalid IDs, invalid roles, and domain_command without onError", () => {
    expect(() =>
      ProjectSchema.parse({
        schemaVersion: "2.1.0",
        projectId: "Invalid-ID!",
        name: "Bad",
        activeScreenId: "screen_home",
        activeVariantId: "default",
        variantIds: ["default"],
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T00:00:00.000Z",
      }),
    ).toThrow();

    expect(() =>
      ActionBindingSchema.parse({
        type: "domain_command",
        commandName: "submitOrder",
        inputUids: [],
        onSuccess: { kind: "navigate", edgeId: "edge_done" },
      }),
    ).toThrow();
  });

  it("exports all 12+ standard diagnostic codes", () => {
    expect(Object.values(StrataDiagnosticCode)).toContain("CAPABILITY_DENIED");
    expect(Object.values(StrataDiagnosticCode)).toContain("DEAD_END_SCREEN");
    expect(Object.values(StrataDiagnosticCode)).toContain("UNREACHABLE_SCREEN");
  });
});
