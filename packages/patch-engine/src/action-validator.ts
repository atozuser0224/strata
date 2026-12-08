import {
  type Actor,
  INTERACTIVE_ROLES,
  type StrataDiagnostic,
  StrataDiagnosticCode,
  type StructureNode,
} from "@strata-ui/ir-schema";

export const PLACEHOLDER_REGEX =
  /\b(todo|tbd|placeholder|dummy|noop|no-op|coming\s*soon|stub|fixme|lorem)\b|준비\s*중|미구현|임시\s*(기능|버튼|동작)/i;

export function validateNodeActionBinding(node: StructureNode, actor: Actor): StrataDiagnostic[] {
  const diagnostics: StrataDiagnostic[] = [];
  if (!INTERACTIVE_ROLES.has(node.role)) {
    return diagnostics;
  }

  const binding = node.actionBinding;
  if (!binding || binding.type === "unbound") {
    diagnostics.push({
      code: StrataDiagnosticCode.DEAD_INTERACTIVE_CONTROL,
      severity: actor === "agent" ? "error" : "warning",
      message: `Interactive node '${node.uid}' (${node.semanticName}) has no bound action.`,
      targetId: node.uid,
      hint: "Bind a navigate, ui_state, domain_command, or system_utility action.",
    });
    return diagnostics;
  }

  if (binding.type === "domain_command") {
    if (PLACEHOLDER_REGEX.test(binding.commandName)) {
      diagnostics.push({
        code: StrataDiagnosticCode.PLACEHOLDER_ACTION_FORBIDDEN,
        severity: "error",
        message: `Node '${node.uid}' uses forbidden placeholder commandName '${binding.commandName}'.`,
        targetId: node.uid,
        hint: "Provide a real domain command name.",
      });
    }
    if (binding.onSuccess.kind === "show_state" && binding.onSuccess.message) {
      if (PLACEHOLDER_REGEX.test(binding.onSuccess.message)) {
        diagnostics.push({
          code: StrataDiagnosticCode.PLACEHOLDER_ACTION_FORBIDDEN,
          severity: "error",
          message: `Node '${node.uid}' uses forbidden placeholder onSuccess.message.`,
          targetId: node.uid,
        });
      }
    }
    if (!binding.onError || !binding.onError.message.trim()) {
      diagnostics.push({
        code: StrataDiagnosticCode.UNHANDLED_COMMAND_FAILURE,
        severity: "error",
        message: `Node '${node.uid}' domain_command '${binding.commandName}' is missing onError handling.`,
        targetId: node.uid,
      });
    } else if (PLACEHOLDER_REGEX.test(binding.onError.message)) {
      diagnostics.push({
        code: StrataDiagnosticCode.PLACEHOLDER_ACTION_FORBIDDEN,
        severity: "error",
        message: `Node '${node.uid}' uses forbidden placeholder onError.message.`,
        targetId: node.uid,
      });
    }
  }

  if (binding.type === "system_utility" && binding.url) {
    if (PLACEHOLDER_REGEX.test(binding.url)) {
      diagnostics.push({
        code: StrataDiagnosticCode.PLACEHOLDER_ACTION_FORBIDDEN,
        severity: "error",
        message: `Node '${node.uid}' uses forbidden placeholder URL '${binding.url}'.`,
        targetId: node.uid,
      });
    }
  }

  return diagnostics;
}
