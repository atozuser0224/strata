import type {
  DtcgVariantFile,
  FlowFile,
  MotionFile,
  StrataDiagnostic,
  StrataWorkspace,
  StructureFile,
} from "@strata-ui/ir-schema";
import jsonPatch from "fast-json-patch";
import { runIntegrityCheck } from "./integrity.js";
import { deepClone } from "./utils.js";

const { applyOperation } = jsonPatch;

export interface ResolvedContract {
  resolvedStructure: StructureFile;
  resolvedFlow: FlowFile;
  resolvedMotion: MotionFile;
  resolvedVariant: DtcgVariantFile;
  diagnostics: StrataDiagnostic[];
}

export function resolveContract(workspace: StrataWorkspace, variantId?: string): ResolvedContract {
  const activeVariantId = variantId ?? workspace.project.activeVariantId;
  const baseVariant = workspace.variants[activeVariantId];
  if (!baseVariant) {
    throw new Error(`Variant '${activeVariantId}' not found in workspace.`);
  }

  const resolvedStructure = deepClone(workspace.structure);
  const resolvedFlow = deepClone(workspace.flow);
  const resolvedMotion = deepClone(workspace.motion);
  const resolvedVariant = deepClone(baseVariant);

  for (const pp of workspace.overrides.protectedPatches) {
    try {
      if (pp.layer === "structure") {
        applyOperation(resolvedStructure, {
          op: pp.op,
          path: pp.path,
          value: pp.value,
        } as jsonPatch.Operation);
      } else if (pp.layer === "flow") {
        applyOperation(resolvedFlow, {
          op: pp.op,
          path: pp.path,
          value: pp.value,
        } as jsonPatch.Operation);
      } else if (pp.layer === "motion") {
        applyOperation(resolvedMotion, {
          op: pp.op,
          path: pp.path,
          value: pp.value,
        } as jsonPatch.Operation);
      } else if (pp.layer === "variant" && pp.variantId === activeVariantId) {
        applyOperation(resolvedVariant, {
          op: pp.op,
          path: pp.path,
          value: pp.value,
        } as jsonPatch.Operation);
      }
    } catch {
      // Skip safely if target ancestor was deleted by user
    }
  }

  const resolvedWorkspace: StrataWorkspace = {
    ...workspace,
    structure: resolvedStructure,
    flow: resolvedFlow,
    motion: resolvedMotion,
    variants: {
      ...workspace.variants,
      [activeVariantId]: resolvedVariant,
    },
  };

  const diagnostics = runIntegrityCheck(resolvedWorkspace, activeVariantId);

  return {
    resolvedStructure,
    resolvedFlow,
    resolvedMotion,
    resolvedVariant,
    diagnostics,
  };
}
