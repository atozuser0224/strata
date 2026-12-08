import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  type StrataDiagnostic,
  StrataDiagnosticCode,
  type StrataWorkspace,
} from "@strata-ui/ir-schema";
import { resolveContract } from "@strata-ui/patch-engine";
import { canonicalJson, sha256 } from "./canonical.js";
import { generateDesignMd } from "./design-md.js";
import { compileTailwindThemeCss, compileTokensCss, flattenDtcgTokens } from "./tokens.js";

export class ExportGateError extends Error {
  readonly exitCode = 2;
  readonly unboundNodes: Array<{ uid: string; message: string }>;

  constructor(unboundNodes: Array<{ uid: string; message: string }>) {
    const list = unboundNodes.map((n) => `${n.uid}: ${n.message}`).join("\n");
    super(`Export blocked by dead interactive controls:\n${list}`);
    this.name = "ExportGateError";
    this.unboundNodes = unboundNodes;
  }
}

export interface CompileOptions {
  variantId?: string;
  allowDraft?: boolean;
  outDir?: string;
}

export interface CompileResult {
  variantId: string;
  files: {
    "tokens.css": string;
    "tailwind.theme.css": string;
    "DESIGN.md": string;
    "contract.resolved.json": string;
  };
  checksums: {
    "tokens.css": string;
    "tailwind.theme.css": string;
    "DESIGN.md": string;
    "contract.resolved.json": string;
  };
  diagnostics: StrataDiagnostic[];
}

export async function compileWorkspace(
  workspace: StrataWorkspace,
  options: CompileOptions = {},
): Promise<CompileResult> {
  const variantId = options.variantId ?? workspace.project.activeVariantId;
  const resolved = resolveContract(workspace, variantId);

  const deadControls = resolved.diagnostics.filter(
    (d) => d.code === StrataDiagnosticCode.DEAD_INTERACTIVE_CONTROL,
  );
  if (deadControls.length > 0 && !options.allowDraft) {
    throw new ExportGateError(
      deadControls.map((d) => ({ uid: d.targetId ?? "unknown", message: d.message })),
    );
  }

  const tokens = flattenDtcgTokens(resolved.resolvedVariant);
  const tokensCss = await compileTokensCss(resolved.resolvedVariant);
  const tailwindThemeCss = compileTailwindThemeCss(tokens);
  const designMd = generateDesignMd(workspace, resolved, tokens, variantId);
  const contractResolvedJson = canonicalJson({
    variantId,
    resolvedStructure: resolved.resolvedStructure,
    resolvedFlow: resolved.resolvedFlow,
    resolvedMotion: resolved.resolvedMotion,
    resolvedVariant: resolved.resolvedVariant,
    diagnostics: resolved.diagnostics,
  });

  const files = {
    "tokens.css": tokensCss,
    "tailwind.theme.css": tailwindThemeCss,
    "DESIGN.md": designMd,
    "contract.resolved.json": contractResolvedJson,
  };

  const checksums = {
    "tokens.css": sha256(tokensCss),
    "tailwind.theme.css": sha256(tailwindThemeCss),
    "DESIGN.md": sha256(designMd),
    "contract.resolved.json": sha256(contractResolvedJson),
  };

  if (options.outDir) {
    mkdirSync(options.outDir, { recursive: true });
    for (const [filename, content] of Object.entries(files)) {
      writeFileSync(resolve(options.outDir, filename), content, "utf-8");
    }
  }

  return {
    variantId,
    files,
    checksums,
    diagnostics: resolved.diagnostics,
  };
}
