import {
  type DtcgVariantFile,
  type StrataDiagnostic,
  StrataDiagnosticCode,
  type StrataWorkspace,
} from "@strata-ui/ir-schema";
import { validateNodeActionBinding } from "./action-validator.js";

function lookupTokenPath(variant: DtcgVariantFile, tokenPath: string): unknown {
  const parts = tokenPath.split(".");
  let current: unknown = variant;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  if (current && typeof current === "object" && "$value" in current) {
    return (current as { $value: unknown }).$value;
  }
  return undefined;
}

function collectScreenNodeUids(
  workspace: StrataWorkspace,
  rootUid: string,
  visited = new Set<string>(),
): Set<string> {
  if (visited.has(rootUid)) return visited;
  visited.add(rootUid);
  const node = workspace.structure.nodes[rootUid];
  if (node) {
    for (const childUid of node.children) {
      collectScreenNodeUids(workspace, childUid, visited);
    }
  }
  return visited;
}

export function runIntegrityCheck(
  workspace: StrataWorkspace,
  variantId?: string,
): StrataDiagnostic[] {
  const diagnostics: StrataDiagnostic[] = [];
  const activeVariantId = variantId ?? workspace.project.activeVariantId;
  const variant = workspace.variants[activeVariantId];

  // 1. Validate interactive nodes & action bindings
  for (const node of Object.values(workspace.structure.nodes)) {
    diagnostics.push(...validateNodeActionBinding(node, "user"));

    const binding = node.actionBinding;
    if (binding?.type === "navigate" && !workspace.flow.edges[binding.edgeId]) {
      diagnostics.push({
        code: StrataDiagnosticCode.DANGLING_NAV_LINK,
        severity: "warning",
        message: `Node '${node.uid}' navigates to missing edge '${binding.edgeId}'.`,
        targetId: node.uid,
      });
    }
    if (binding?.type === "ui_state" && !workspace.structure.nodes[binding.targetUid]) {
      diagnostics.push({
        code: StrataDiagnosticCode.DANGLING_NAV_LINK,
        severity: "warning",
        message: `Node '${node.uid}' targets missing node '${binding.targetUid}'.`,
        targetId: node.uid,
      });
    }

    // Check roleRecipe
    if (variant) {
      const recipes = variant.$extensions["dev.strata"].roleRecipes;
      if (!recipes[node.role]) {
        diagnostics.push({
          code: StrataDiagnosticCode.MISSING_ROLE_RECIPE,
          severity: "warning",
          message: `Role '${node.role}' used by '${node.uid}' has no recipe in variant '${activeVariantId}'.`,
          targetId: node.uid,
        });
      }
    }
  }

  // 2. Validate token refs in roleRecipes
  if (variant) {
    const recipes = variant.$extensions["dev.strata"].roleRecipes;
    const tokenRefRegex = /^\{([a-zA-Z0-9_.]+)\}$/;
    for (const [role, recipe] of Object.entries(recipes)) {
      for (const [prop, val] of Object.entries(recipe)) {
        if (typeof val === "string") {
          const match = tokenRefRegex.exec(val);
          if (match?.[1] && lookupTokenPath(variant, match[1]) === undefined) {
            diagnostics.push({
              code: StrataDiagnosticCode.INVALID_TOKEN_REF,
              severity: "warning",
              message: `Role '${role}' prop '${prop}' references missing token '${val}'.`,
              targetId: role,
            });
          }
        }
      }
    }
  }

  // 3. Validate motion interactions
  for (const interaction of workspace.motion.interactions) {
    if (!workspace.structure.nodes[interaction.trigger.sourceUid]) {
      diagnostics.push({
        code: StrataDiagnosticCode.DANGLING_MOTION_SOURCE,
        severity: "warning",
        message: `Motion '${interaction.id}' trigger sourceUid '${interaction.trigger.sourceUid}' does not exist.`,
        targetId: interaction.id,
      });
    }
    for (const effect of interaction.effects) {
      if (!workspace.structure.nodes[effect.targetUid]) {
        diagnostics.push({
          code: StrataDiagnosticCode.DANGLING_MOTION_TARGET,
          severity: "warning",
          message: `Motion '${interaction.id}' targetUid '${effect.targetUid}' does not exist.`,
          targetId: interaction.id,
        });
      }
    }
  }

  // 4. Validate flow edges & BFS reachability
  const outgoingByScreen = new Map<string, number>();
  for (const edge of Object.values(workspace.flow.edges)) {
    if (!workspace.structure.screens[edge.fromScreenId]) {
      diagnostics.push({
        code: StrataDiagnosticCode.DANGLING_NAV_LINK,
        severity: "warning",
        message: `Edge '${edge.edgeId}' fromScreenId '${edge.fromScreenId}' does not exist.`,
        targetId: edge.edgeId,
      });
    }
    if (!workspace.structure.screens[edge.toScreenId]) {
      diagnostics.push({
        code: StrataDiagnosticCode.DANGLING_NAV_LINK,
        severity: "warning",
        message: `Edge '${edge.edgeId}' toScreenId '${edge.toScreenId}' does not exist.`,
        targetId: edge.edgeId,
      });
    }
    outgoingByScreen.set(edge.fromScreenId, (outgoingByScreen.get(edge.fromScreenId) ?? 0) + 1);
  }

  // BFS from entryScreenId + globalNavScreenIds
  const reachable = new Set<string>();
  const queue: string[] = [workspace.flow.entryScreenId, ...workspace.flow.globalNavScreenIds];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || reachable.has(current)) continue;
    if (!workspace.structure.screens[current]) continue;
    reachable.add(current);
    for (const edge of Object.values(workspace.flow.edges)) {
      if (edge.fromScreenId === current && !reachable.has(edge.toScreenId)) {
        queue.push(edge.toScreenId);
      }
    }
  }

  for (const screenId of Object.keys(workspace.structure.screens)) {
    if (!reachable.has(screenId)) {
      diagnostics.push({
        code: StrataDiagnosticCode.UNREACHABLE_SCREEN,
        severity: "warning",
        message: `Screen '${screenId}' is unreachable from entryScreenId or globalNavScreenIds.`,
        targetId: screenId,
      });
    }

    const graphNode = workspace.flow.graphNodes[screenId];
    const isTerminal = graphNode?.terminal ?? false;
    const outCount = outgoingByScreen.get(screenId) ?? 0;
    if (!isTerminal && outCount === 0) {
      // Check if screen has a history_back button
      const screen = workspace.structure.screens[screenId];
      const screenUids = screen
        ? collectScreenNodeUids(workspace, screen.rootNodeUid)
        : new Set<string>();
      let hasHistoryBack = false;
      for (const uid of screenUids) {
        const b = workspace.structure.nodes[uid]?.actionBinding;
        if (b?.type === "system_utility" && b.utility === "history_back") {
          hasHistoryBack = true;
          break;
        }
      }
      if (!hasHistoryBack) {
        diagnostics.push({
          code: StrataDiagnosticCode.DEAD_END_SCREEN,
          severity: "warning",
          message: `Non-terminal screen '${screenId}' has no outgoing edge or history_back action.`,
          targetId: screenId,
        });
      }
    }
  }

  return diagnostics;
}
