import { INTERACTIVE_ROLES, type StrataWorkspace } from "@strata-ui/ir-schema";
import type { ResolvedContract } from "@strata-ui/patch-engine";
import type { FlattenedToken } from "./tokens.js";

export function generateDesignMd(
  workspace: StrataWorkspace,
  resolved: ResolvedContract,
  tokens: FlattenedToken[],
  variantId: string,
): string {
  const { resolvedStructure, resolvedFlow, resolvedMotion } = resolved;
  const lines: string[] = [];

  lines.push(`# Design Contract: ${workspace.project.name}`);
  lines.push("");
  lines.push(`- **Active Variant:** \`${variantId}\``);
  lines.push(`- **Schema Version:** \`${workspace.project.schemaVersion}\``);
  lines.push("");

  // Section 1: Design Tokens
  lines.push("## 1. Design Tokens");
  lines.push("");
  lines.push("| Token Path | CSS Variable | Type | Value |");
  lines.push("|---|---|---|---|");
  for (const t of tokens) {
    lines.push(`| \`${t.path}\` | \`${t.cssVar}\` | \`${t.type}\` | \`${t.value}\` |`);
  }
  lines.push("");

  // Section 2: Screen & Semantic Component Inventory
  lines.push("## 2. Screen & Semantic Component Inventory");
  lines.push("");
  const screenIds = Object.keys(resolvedStructure.screens).sort();
  for (const screenId of screenIds) {
    const screen = resolvedStructure.screens[screenId];
    if (!screen) continue;
    lines.push(`### ${screen.name} (\`${screen.screenId}\` — \`${screen.route}\`)`);
    lines.push("");
    lines.push("| uid | semanticName | role | layout | lockScope |");
    lines.push("|---|---|---|---|---|");

    const visited = new Set<string>();
    const walk = (uid: string) => {
      if (visited.has(uid)) return;
      visited.add(uid);
      const node = resolvedStructure.nodes[uid];
      if (!node) return;
      const lock = workspace.overrides.locks[uid]?.scope ?? "unlocked";
      const layoutStr =
        node.layout.type === "flex"
          ? `flex:${node.layout.direction}`
          : `grid:${node.layout.columns}col`;
      lines.push(
        `| \`${node.uid}\` | \`${node.semanticName}\` | \`${node.role}\` | \`${layoutStr}\` | \`${lock}\` |`,
      );
      for (const childUid of node.children) {
        walk(childUid);
      }
    };
    walk(screen.rootNodeUid);
    lines.push("");
  }

  // Section 3: Required Edge States Contract
  lines.push("## 3. Required Edge States Contract");
  lines.push("");
  lines.push("| uid | semanticName | supportedStates | stateCopy |");
  lines.push("|---|---|---|---|");
  for (const uid of Object.keys(resolvedStructure.nodes).sort()) {
    const node = resolvedStructure.nodes[uid];
    if (!node) continue;
    const hasEdgeStates = node.supportedStates.some((s) =>
      ["loading", "empty", "error"].includes(s),
    );
    if (!hasEdgeStates && !node.stateCopy) continue;
    const copyStr = node.stateCopy
      ? Object.entries(node.stateCopy)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => `${k}: "${v}"`)
          .join("; ")
      : "-";
    lines.push(
      `| \`${node.uid}\` | \`${node.semanticName}\` | \`${node.supportedStates.join(", ")}\` | ${copyStr} |`,
    );
  }
  lines.push("");

  // Section 4: Interaction & Motion Contracts
  lines.push("## 4. Interaction & Motion Contracts");
  lines.push("");
  lines.push("| id | sourceUid | event | targetUid | effect | physics/preset |");
  lines.push("|---|---|---|---|---|---|");
  const interactions = [...resolvedMotion.interactions].sort((a, b) => a.id.localeCompare(b.id));
  for (const inter of interactions) {
    for (const eff of inter.effects) {
      const physics = eff.animation.springPresetRef
        ? `${eff.animation.physics}:${eff.animation.springPresetRef}`
        : eff.animation.physics;
      lines.push(
        `| \`${inter.id}\` | \`${inter.trigger.sourceUid}\` | \`${inter.trigger.event}\` | \`${eff.targetUid}\` | \`${eff.type}${eff.toState ? `(${eff.toState})` : ""}\` | \`${physics}/${eff.animation.preset}\` |`,
      );
    }
  }
  lines.push("");

  // Section 5: Locked User Constraints (DO NOT OVERRIDE)
  lines.push("## 5. Locked User Constraints (DO NOT OVERRIDE)");
  lines.push("");
  lines.push("> **AGENT DIRECTIVE:** Never overwrite locked nodes/edges or protected user fields.");
  lines.push("");
  const lockIds = Object.keys(workspace.overrides.locks).sort();
  if (lockIds.length === 0 && workspace.overrides.protectedPatches.length === 0) {
    lines.push("- None");
  } else {
    for (const id of lockIds) {
      const lock = workspace.overrides.locks[id];
      if (!lock) continue;
      lines.push(`- **Lock:** \`${id}\` (${lock.targetType}, scope: \`${lock.scope}\`)`);
    }
    for (const pp of workspace.overrides.protectedPatches) {
      lines.push(
        `- **Protected Field:** \`${pp.layer}:${pp.path}\` = \`${JSON.stringify(pp.value)}\``,
      );
    }
  }
  lines.push("");

  // Section 6: Screen Flow Graph
  lines.push("## 6. Screen Flow Graph");
  lines.push("");
  lines.push("```mermaid");
  lines.push("flowchart LR");
  for (const edgeId of Object.keys(resolvedFlow.edges).sort()) {
    const edge = resolvedFlow.edges[edgeId];
    if (!edge) continue;
    const payloadNote =
      edge.payloadContract.length > 0 ? ` [${edge.payloadContract.join(", ")}]` : "";
    const guardNote = edge.guard ? ` {guard: ${edge.guard.condition}}` : "";
    lines.push(
      `  ${edge.fromScreenId} -->|"${edge.triggerUid}${guardNote}${payloadNote}"| ${edge.toScreenId}`,
    );
  }
  lines.push("```");
  lines.push("");
  lines.push(
    `**Global Nav Screens:** ${
      resolvedFlow.globalNavScreenIds.length > 0
        ? resolvedFlow.globalNavScreenIds.map((id) => `\`${id}\``).join(", ")
        : "None"
    }`,
  );
  lines.push("");

  // Section 7: Action & Domain Command Contracts
  lines.push("## 7. Action & Domain Command Contracts");
  lines.push("");
  lines.push(
    '> **AGENT DIRECTIVE (AI UNSLOP):** Never emit empty `onClick={() => {}}` handlers, generic AI slop copy (e.g. "Elevate", "Supercharge", "Seamless"), or unrequested gradients/glows. Use ONLY the exact tokens from Section 1, states from Section 3, and action bindings below.',
  );
  lines.push("");
  lines.push(
    "| uid | semanticName | actionType | target/command | inputs | loadingTarget | onSuccess | onError |",
  );
  lines.push("|---|---|---|---|---|---|---|---|");
  for (const uid of Object.keys(resolvedStructure.nodes).sort()) {
    const node = resolvedStructure.nodes[uid];
    if (!node || !INTERACTIVE_ROLES.has(node.role)) continue;
    const b = node.actionBinding;
    if (!b || b.type === "unbound") {
      lines.push(
        `| \`${node.uid}\` | \`${node.semanticName}\` | \`unbound\` | - | - | - | - | - |`,
      );
    } else if (b.type === "navigate") {
      lines.push(
        `| \`${node.uid}\` | \`${node.semanticName}\` | \`navigate\` | \`${b.edgeId}\` | - | - | - | - |`,
      );
    } else if (b.type === "ui_state") {
      lines.push(
        `| \`${node.uid}\` | \`${node.semanticName}\` | \`ui_state\` | \`${b.targetUid} -> ${b.toState}\` | - | - | - | - |`,
      );
    } else if (b.type === "domain_command") {
      const successStr =
        b.onSuccess.kind === "navigate"
          ? `navigate:${b.onSuccess.edgeId}`
          : `show_state:${b.onSuccess.targetUid}=${b.onSuccess.toState}`;
      const errorStr = `show_state:${b.onError.targetUid}=${b.onError.toState} ("${b.onError.message}")`;
      lines.push(
        `| \`${node.uid}\` | \`${node.semanticName}\` | \`domain_command\` | \`${b.commandName}\` | \`${b.inputUids.join(", ") || "-"}\` | \`${b.loadingTargetUid ?? "-"}\` | \`${successStr}\` | \`${errorStr}\` |`,
      );
    } else {
      lines.push(
        `| \`${node.uid}\` | \`${node.semanticName}\` | \`system_utility\` | \`${b.utility}\` | - | - | - | - |`,
      );
    }
  }
  lines.push("");

  const annotations = workspace.overrides.annotations ?? [];
  if (annotations.length > 0) {
    lines.push("## 8. User Annotations & Design Notes");
    lines.push("");
    lines.push("| targetType | targetId | category | note |");
    lines.push("|---|---|---|---|");
    for (const note of annotations) {
      lines.push(
        `| \`${note.targetType}\` | \`${note.targetId}\` | \`${note.category}\` | ${note.body.replace(/\|/g, "\\|").replace(/\r?\n/g, " ")} |`,
      );
    }
    lines.push("");
  }

  return lines.join("\n");
}
