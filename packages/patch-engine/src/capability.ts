import { type Actor, type Layer, type Stage, StrataDiagnosticCode } from "@strata-ui/ir-schema";

export interface CapabilityCheckResult {
  allowed: boolean;
  code?: StrataDiagnosticCode;
  reason?: string;
}

const MOTION_TOKEN_PREFIXES = ["/$extensions/dev.strata/springPresets", "/duration", "/ease"];

export function checkCapability(
  actor: Actor,
  stage: Stage,
  layer: Layer,
  patchPath?: string,
): CapabilityCheckResult {
  if (actor === "user") {
    return { allowed: true };
  }

  switch (stage) {
    case "stage0_brief":
      if (layer === "structure" || layer === "flow" || layer === "questions") {
        return { allowed: true };
      }
      break;
    case "stage1_structure":
      if (layer === "structure" || layer === "flow") {
        return { allowed: true };
      }
      break;
    case "stage2_variants":
      if (layer === "variant") {
        return { allowed: true };
      }
      break;
    case "stage3_motion":
      if (layer === "motion") {
        return { allowed: true };
      }
      if (layer === "variant" && patchPath) {
        const isMotionToken = MOTION_TOKEN_PREFIXES.some((prefix) => patchPath.startsWith(prefix));
        if (isMotionToken) {
          return { allowed: true };
        }
      }
      break;
  }

  return {
    allowed: false,
    code: StrataDiagnosticCode.CAPABILITY_DENIED,
    reason: `Actor '${actor}' at stage '${stage}' is not permitted to mutate layer '${layer}'${patchPath ? ` at '${patchPath}'` : ""}.`,
  };
}
