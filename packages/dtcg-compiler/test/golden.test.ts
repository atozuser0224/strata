import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import type { StrataWorkspace } from "@strata-ui/ir-schema";
import { describe, expect, it } from "vitest";
import { ExportGateError, compileWorkspace } from "../src/index.js";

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

describe("dtcg-compiler L3 golden determinism", () => {
  it("produces byte-identical SHA-256 hashes across consecutive runs and includes all 7 DESIGN.md sections", async () => {
    const ws = loadFixture("minimal-store");
    const dir1 = mkdtempSync(resolve(tmpdir(), "strata-g1-"));
    const dir2 = mkdtempSync(resolve(tmpdir(), "strata-g2-"));

    try {
      const r1 = await compileWorkspace(ws, { outDir: dir1 });
      const r2 = await compileWorkspace(ws, { outDir: dir2 });

      expect(r1.checksums).toEqual(r2.checksums);
      expect(r1.files["tokens.css"]).toContain(":root {");
      expect(r1.files["tailwind.theme.css"]).toContain("@theme {");
      expect(r1.files["DESIGN.md"]).toContain("## 1. Design Tokens");
      expect(r1.files["DESIGN.md"]).toContain("## 2. Screen & Semantic Component Inventory");
      expect(r1.files["DESIGN.md"]).toContain("## 3. Required Edge States Contract");
      expect(r1.files["DESIGN.md"]).toContain("## 4. Interaction & Motion Contracts");
      expect(r1.files["DESIGN.md"]).toContain("## 5. Locked User Constraints (DO NOT OVERRIDE)");
      expect(r1.files["DESIGN.md"]).toContain("## 6. Screen Flow Graph");
      expect(r1.files["DESIGN.md"]).toContain("flowchart LR");
      expect(r1.files["DESIGN.md"]).toContain("## 7. Action & Domain Command Contracts");
    } finally {
      rmSync(dir1, { recursive: true, force: true });
      rmSync(dir2, { recursive: true, force: true });
    }
  });

  it("blocks export on broken-links when allowDraft is false and succeeds when allowDraft is true", async () => {
    const ws = loadFixture("broken-links");
    await expect(compileWorkspace(ws, { allowDraft: false })).rejects.toThrow(ExportGateError);
    const res = await compileWorkspace(ws, { allowDraft: true });
    expect(res.files["DESIGN.md"]).toContain("# Design Contract: Broken Links Fixture");
  });
});
