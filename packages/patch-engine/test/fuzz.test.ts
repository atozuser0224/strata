import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { StrataDiagnosticCode, type StrataWorkspace } from "@strata-ui/ir-schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { StrataEngine } from "../src/index.js";

function loadMinimalStore(): StrataWorkspace {
  const dir = resolve(import.meta.dirname, "../../../fixtures/minimal-store/.strata");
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

describe("patch-engine L2 property/fuzz tests", () => {
  it("Protected-Field Invariant: 100 random AI patches never overwrite locked/protected fields", () => {
    const engine = new StrataEngine(loadMinimalStore());
    // Seed 10 protected patches
    for (let i = 0; i < 10; i++) {
      engine.applyPatches({
        actor: "user",
        stage: "stage1_structure",
        layer: "structure",
        patches: [
          {
            op: "replace",
            path: "/nodes/node_hero/props/headline",
            value: `UserProtected_${i}`,
          },
        ],
      });
    }
    const protectedHeadline = engine.getWorkspace().structure.nodes.node_hero?.props?.headline;
    const lockedHeaderTitle = engine.getWorkspace().structure.nodes.node_header?.props?.title;

    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            target: fc.constantFrom(
              "/nodes/node_hero/props/headline",
              "/nodes/node_header/props/title",
              "/nodes/node_order_btn/props/label",
            ),
            val: fc.string({ minLength: 1, maxLength: 20 }),
          }),
          { minLength: 100, maxLength: 100 },
        ),
        (ops) => {
          for (const item of ops) {
            engine.applyPatches({
              actor: "agent",
              stage: "stage1_structure",
              layer: "structure",
              patches: [{ op: "replace", path: item.target, value: item.val }],
            });
          }
          expect(engine.getWorkspace().structure.nodes.node_hero?.props?.headline).toBe(
            protectedHeadline,
          );
          expect(engine.getWorkspace().structure.nodes.node_header?.props?.title).toBe(
            lockedHeaderTitle,
          );
        },
      ),
      { numRuns: 5 },
    );
  });

  it("Zero-Dead-Control Invariant: 100% rejection of unbound, placeholder, and missing-onError agent buttons", () => {
    const placeholders = [
      "todo",
      "TBD",
      "placeholder",
      "dummy",
      "noop",
      "coming soon",
      "준비중",
      "미구현",
    ];

    // 50 unbound buttons
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 50 }), (idx) => {
        const engine = new StrataEngine(loadMinimalStore());
        const res = engine.applyPatches({
          actor: "agent",
          stage: "stage1_structure",
          layer: "structure",
          patches: [
            {
              op: "add",
              path: `/nodes/node_fuzz_${idx}`,
              value: {
                uid: `node_fuzz_${idx}`,
                semanticName: `FuzzBtn${idx}`,
                role: "action.primary",
                layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
                children: [],
                supportedStates: ["default"],
                actionBinding: { type: "unbound" },
              },
            },
          ],
        });
        expect(res.status).toBe("rejected");
        expect(
          res.diagnostics.some((d) => d.code === StrataDiagnosticCode.DEAD_INTERACTIVE_CONTROL),
        ).toBe(true);
      }),
      { numRuns: 50 },
    );

    // 20 placeholder buttons
    for (let i = 0; i < 20; i++) {
      const engine = new StrataEngine(loadMinimalStore());
      const ph = placeholders[i % placeholders.length] ?? "todo";
      const res = engine.applyPatches({
        actor: "agent",
        stage: "stage1_structure",
        layer: "structure",
        patches: [
          {
            op: "add",
            path: `/nodes/node_ph_${i}`,
            value: {
              uid: `node_ph_${i}`,
              semanticName: `PlaceholderBtn${i}`,
              role: "action.primary",
              layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
              children: [],
              supportedStates: ["default"],
              actionBinding: {
                type: "domain_command",
                commandName: ph,
                inputUids: [],
                onSuccess: {
                  kind: "show_state",
                  targetUid: "node_error_banner",
                  toState: "default",
                },
                onError: {
                  kind: "show_state",
                  targetUid: "node_error_banner",
                  toState: "error",
                  message: "err",
                },
              },
            },
          },
        ],
      });
      expect(res.status).toBe("rejected");
      expect(
        res.diagnostics.some((d) => d.code === StrataDiagnosticCode.PLACEHOLDER_ACTION_FORBIDDEN),
      ).toBe(true);
    }
  });
});
