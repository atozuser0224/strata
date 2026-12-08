import {
  type Actor,
  DtcgVariantFileSchema,
  type FlowEdge,
  FlowSchema,
  type JsonPatchOp,
  type Layer,
  type LockScope,
  MotionSchema,
  type PendingSuggestion,
  QuestionsSchema,
  type Role,
  type Stage,
  type StrataDiagnostic,
  StrataDiagnosticCode,
  type StrataWorkspace,
  StructureSchema,
} from "@strata-ui/ir-schema";
import jsonPatch from "fast-json-patch";
import { validateNodeActionBinding } from "./action-validator.js";
import { checkCapability } from "./capability.js";
import { runIntegrityCheck } from "./integrity.js";
import {
  deepClone,
  detectStructureCycle,
  extractTargetFromPath,
  jsonPointersOverlap,
} from "./utils.js";

const { applyOperation, compare } = jsonPatch;

export interface ApplyPatchesInput {
  actor: Actor;
  stage: Stage;
  layer: Layer;
  variantId?: string;
  patches: JsonPatchOp[];
  rationale?: string;
}

export interface ApplyPatchesResult {
  status: "committed" | "rejected";
  appliedCount: number;
  queuedSuggestionIds: string[];
  diagnostics: StrataDiagnostic[];
}

export interface SplitEdgeInput {
  actor: Actor;
  stage?: Stage;
  edgeId: string;
  mode: "linear_gate" | "branch_optional" | "overlay_intercept";
  newScreen: {
    screenId: string;
    name: string;
    route: string;
    rootNodeUid: string;
    primaryActionUid: string;
    primaryActionLabel?: string;
    backActionUid?: string;
  };
  guardCondition?: string;
  addedPayloadFields?: string[];
  rationale: string;
}

export interface SplitEdgeResult {
  status: "committed" | "queued_conflict" | "rejected";
  suggestionId?: string;
  createdEdgeIds: string[];
  diagnostics: StrataDiagnostic[];
}

interface UndoEntry {
  before: StrataWorkspace;
  after: StrataWorkspace;
}

export class StrataEngine {
  private workspace: StrataWorkspace;
  private undoStack: UndoEntry[] = [];
  private redoStack: UndoEntry[] = [];

  constructor(initialWorkspace: StrataWorkspace) {
    this.workspace = deepClone(initialWorkspace);
  }

  getWorkspace(): StrataWorkspace {
    return this.workspace;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(): boolean {
    const entry = this.undoStack.pop();
    if (!entry) return false;
    this.redoStack.push(entry);
    this.workspace = deepClone(entry.before);
    return true;
  }

  redo(): boolean {
    const entry = this.redoStack.pop();
    if (!entry) return false;
    this.undoStack.push(entry);
    this.workspace = deepClone(entry.after);
    return true;
  }

  private commitSnapshot(before: StrataWorkspace): void {
    this.workspace.project.updatedAt = new Date().toISOString();
    this.undoStack.push({
      before: deepClone(before),
      after: deepClone(this.workspace),
    });
    this.redoStack = [];
  }

  private getLayerTarget(ws: StrataWorkspace, layer: Layer, variantId?: string): unknown {
    switch (layer) {
      case "structure":
        return ws.structure;
      case "flow":
        return ws.flow;
      case "motion":
        return ws.motion;
      case "overrides":
        return ws.overrides;
      case "questions":
        return ws.questions;
      case "variant": {
        const id = variantId ?? ws.project.activeVariantId;
        const v = ws.variants[id];
        if (!v) throw new Error(`Variant '${id}' not found.`);
        return v;
      }
    }
  }

  private validateLayerSchema(ws: StrataWorkspace, layer: Layer, variantId?: string): void {
    switch (layer) {
      case "structure":
        StructureSchema.parse(ws.structure);
        break;
      case "flow":
        FlowSchema.parse(ws.flow);
        break;
      case "motion":
        MotionSchema.parse(ws.motion);
        break;
      case "questions":
        QuestionsSchema.parse(ws.questions);
        break;
      case "variant": {
        const id = variantId ?? ws.project.activeVariantId;
        DtcgVariantFileSchema.parse(ws.variants[id]);
        break;
      }
      case "overrides":
        break;
    }
  }

  applyPatches(input: ApplyPatchesInput): ApplyPatchesResult {
    const { actor, stage, layer, variantId, patches, rationale } = input;
    const diagnostics: StrataDiagnostic[] = [];
    const queuedSuggestionIds: string[] = [];

    // 1. Capability check per patch
    for (const op of patches) {
      const cap = checkCapability(actor, stage, layer, op.path);
      if (!cap.allowed) {
        diagnostics.push({
          code: cap.code ?? StrataDiagnosticCode.CAPABILITY_DENIED,
          severity: "error",
          message: cap.reason ?? "Capability denied.",
        });
        return {
          status: "rejected",
          appliedCount: 0,
          queuedSuggestionIds: [],
          diagnostics,
        };
      }
    }

    const before = deepClone(this.workspace);
    const candidate = deepClone(this.workspace);
    const nonConflictingOps: JsonPatchOp[] = [];

    // 2. For agent: check locks & protectedPatches
    for (const op of patches) {
      if (actor === "agent") {
        const conflictReason = this.detectAgentConflict(candidate, layer, variantId, op);
        if (conflictReason) {
          const suggestionId = `sug_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const suggestion: PendingSuggestion = {
            suggestionId,
            createdAt: new Date().toISOString(),
            rationale: rationale ?? "Agent proposed modification on protected target",
            actor: "agent",
            stage,
            layer,
            variantId,
            patch: op,
            conflictReason,
            status: "pending",
          };
          candidate.overrides.pendingSuggestions.push(suggestion);
          queuedSuggestionIds.push(suggestionId);
          continue;
        }
      }
      nonConflictingOps.push(op);
    }

    // 3. Apply non-conflicting ops to candidate
    const targetObj = this.getLayerTarget(candidate, layer, variantId);
    try {
      for (const op of nonConflictingOps) {
        applyOperation(targetObj, op as jsonPatch.Operation, true);
      }
    } catch (err) {
      return {
        status: "rejected",
        appliedCount: 0,
        queuedSuggestionIds: [],
        diagnostics: [
          {
            code: StrataDiagnosticCode.INVALID_SCHEMA,
            severity: "error",
            message: err instanceof Error ? err.message : "Failed to apply JSON patch.",
          },
        ],
      };
    }

    // 4. Schema & Cycle check
    try {
      this.validateLayerSchema(candidate, layer, variantId);
    } catch (err) {
      return {
        status: "rejected",
        appliedCount: 0,
        queuedSuggestionIds: [],
        diagnostics: [
          {
            code: StrataDiagnosticCode.INVALID_SCHEMA,
            severity: "error",
            message: err instanceof Error ? err.message : "Schema validation failed.",
          },
        ],
      };
    }

    if (layer === "structure") {
      const cycleUid = detectStructureCycle(candidate.structure);
      if (cycleUid) {
        return {
          status: "rejected",
          appliedCount: 0,
          queuedSuggestionIds: [],
          diagnostics: [
            {
              code: StrataDiagnosticCode.CYCLE_DETECTED,
              severity: "error",
              message: `Cycle detected in structure.nodes involving '${cycleUid}'.`,
              targetId: cycleUid,
            },
          ],
        };
      }
    }

    // 5. Zero-Dead-Control Hard Reject for agent
    if (actor === "agent" && (layer === "structure" || layer === "flow")) {
      const agentErrors: StrataDiagnostic[] = [];
      for (const node of Object.values(candidate.structure.nodes)) {
        const nodeDiags = validateNodeActionBinding(node, "agent");
        for (const d of nodeDiags) {
          if (d.severity === "error") {
            agentErrors.push(d);
          }
        }
      }
      if (agentErrors.length > 0) {
        return {
          status: "rejected",
          appliedCount: 0,
          queuedSuggestionIds: [],
          diagnostics: agentErrors,
        };
      }
    }

    // 6. If user mutated a non-overrides layer, record protectedPatches
    if (
      actor === "user" &&
      (layer === "structure" || layer === "flow" || layer === "motion" || layer === "variant")
    ) {
      for (const op of nonConflictingOps) {
        if (op.op === "add" || op.op === "replace" || op.op === "remove") {
          candidate.overrides.protectedPatches.push({
            patchId: `pp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            layer,
            variantId:
              layer === "variant" ? (variantId ?? candidate.project.activeVariantId) : undefined,
            op: op.op,
            path: op.path,
            value: op.value,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    this.workspace = candidate;
    this.commitSnapshot(before);
    diagnostics.push(...runIntegrityCheck(this.workspace));

    return {
      status: "committed",
      appliedCount: nonConflictingOps.length,
      queuedSuggestionIds,
      diagnostics,
    };
  }

  private detectAgentConflict(
    ws: StrataWorkspace,
    layer: Layer,
    variantId: string | undefined,
    op: JsonPatchOp,
  ): string | null {
    const extracted = extractTargetFromPath(layer, op.path);
    if (extracted) {
      const lock = ws.overrides.locks[extracted.targetId];
      if (lock) {
        if (lock.scope === "full") return "LOCK_FULL";
        if (lock.scope === "structure" && (layer === "structure" || layer === "flow")) {
          return "LOCK_STRUCTURE";
        }
        if (lock.scope === "style" && layer === "variant") {
          return "LOCK_STYLE";
        }
      }
    }

    const activeVarId = variantId ?? ws.project.activeVariantId;
    for (const pp of ws.overrides.protectedPatches) {
      if (pp.layer !== layer) continue;
      if (layer === "variant" && pp.variantId !== activeVarId) continue;
      if (jsonPointersOverlap(pp.path, op.path)) {
        return "PROTECTED_USER_FIELD";
      }
    }
    return null;
  }

  lockTarget(targetId: string, targetType: "node" | "edge", scope: LockScope): void {
    const before = deepClone(this.workspace);
    this.workspace.overrides.locks[targetId] = {
      targetType,
      scope,
      lockedBy: "user",
      lockedAt: new Date().toISOString(),
    };
    this.commitSnapshot(before);
  }

  unlockTarget(targetId: string): void {
    const before = deepClone(this.workspace);
    delete this.workspace.overrides.locks[targetId];
    this.commitSnapshot(before);
  }

  resetNodeToAi(uid: string): void {
    const before = deepClone(this.workspace);
    const prefix = `/nodes/${uid}`;
    this.workspace.overrides.protectedPatches = this.workspace.overrides.protectedPatches.filter(
      (pp) =>
        !(pp.layer === "structure" && (pp.path === prefix || pp.path.startsWith(`${prefix}/`))),
    );
    delete this.workspace.overrides.locks[uid];
    this.commitSnapshot(before);
  }

  resolveSuggestion(suggestionId: string, decision: "accept" | "reject"): boolean {
    const idx = this.workspace.overrides.pendingSuggestions.findIndex(
      (s) => s.suggestionId === suggestionId && s.status === "pending",
    );
    if (idx === -1) return false;

    const before = deepClone(this.workspace);
    const suggestion = this.workspace.overrides.pendingSuggestions[idx];
    if (!suggestion) return false;

    if (decision === "reject") {
      suggestion.status = "rejected";
      this.commitSnapshot(before);
      return true;
    }

    // Accept: apply patch to target layer
    const targetObj = this.getLayerTarget(this.workspace, suggestion.layer, suggestion.variantId);
    applyOperation(targetObj, suggestion.patch as jsonPatch.Operation, true);
    suggestion.status = "accepted";
    this.commitSnapshot(before);
    return true;
  }

  cherryPickRecipe(fromVariantId: string, toVariantId: string, roles: Role[]): void {
    const fromVar = this.workspace.variants[fromVariantId];
    const toVar = this.workspace.variants[toVariantId];
    if (!fromVar || !toVar) {
      throw new Error(`Variant '${fromVariantId}' or '${toVariantId}' not found.`);
    }
    const before = deepClone(this.workspace);
    const fromRecipes = fromVar.$extensions["dev.strata"].roleRecipes;
    const toRecipes = toVar.$extensions["dev.strata"].roleRecipes;
    for (const role of roles) {
      if (fromRecipes[role]) {
        toRecipes[role] = deepClone(fromRecipes[role]);
      }
    }
    this.commitSnapshot(before);
  }

  splitEdgeAndInsertScreen(input: SplitEdgeInput): SplitEdgeResult {
    const { actor, edgeId, mode, newScreen, guardCondition, addedPayloadFields, rationale } = input;
    const oldEdge = this.workspace.flow.edges[edgeId];
    if (!oldEdge) {
      return {
        status: "rejected",
        createdEdgeIds: [],
        diagnostics: [
          {
            code: StrataDiagnosticCode.DANGLING_NAV_LINK,
            severity: "error",
            message: `Edge '${edgeId}' not found.`,
            targetId: edgeId,
          },
        ],
      };
    }

    // Lock check for agent
    if (actor === "agent") {
      const edgeLock = this.workspace.overrides.locks[edgeId];
      const triggerLock = this.workspace.overrides.locks[oldEdge.triggerUid];
      if (
        (edgeLock && (edgeLock.scope === "full" || edgeLock.scope === "structure")) ||
        (triggerLock && (triggerLock.scope === "full" || triggerLock.scope === "structure"))
      ) {
        const before = deepClone(this.workspace);
        const suggestionId = `sug_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        this.workspace.overrides.pendingSuggestions.push({
          suggestionId,
          createdAt: new Date().toISOString(),
          rationale,
          actor: "agent",
          stage: input.stage ?? "stage1_structure",
          layer: "flow",
          patch: {
            op: "replace",
            path: `/edges/${edgeId}/toScreenId`,
            value: newScreen.screenId,
          },
          conflictReason: edgeLock ? `LOCK_${edgeLock.scope.toUpperCase()}` : "LOCK_STRUCTURE",
          status: "pending",
        });
        this.commitSnapshot(before);
        return {
          status: "queued_conflict",
          suggestionId,
          createdEdgeIds: [],
          diagnostics: [],
        };
      }
    }

    const before = deepClone(this.workspace);
    const candidate = deepClone(this.workspace);
    const createdEdgeIds: string[] = [];

    const fromGraphNode = candidate.flow.graphNodes[oldEdge.fromScreenId];
    const toGraphNode = candidate.flow.graphNodes[oldEdge.toScreenId];
    const midX =
      fromGraphNode && toGraphNode ? (fromGraphNode.position.x + toGraphNode.position.x) / 2 : 320;
    const midY =
      fromGraphNode && toGraphNode ? (fromGraphNode.position.y + toGraphNode.position.y) / 2 : 0;

    // Create new screen + root node + primary action (+ optional back action)
    const children: string[] = [newScreen.primaryActionUid];
    if (newScreen.backActionUid) {
      children.push(newScreen.backActionUid);
    }

    candidate.structure.screens[newScreen.screenId] = {
      screenId: newScreen.screenId,
      name: newScreen.name,
      route: newScreen.route,
      rootNodeUid: newScreen.rootNodeUid,
    };

    candidate.structure.nodes[newScreen.rootNodeUid] = {
      uid: newScreen.rootNodeUid,
      semanticName: `${newScreen.name}Root`,
      role: "layout.page",
      layout: { type: "flex", direction: "column", gapToken: "spacing.md" },
      children,
      supportedStates: ["default"],
    };

    const forwardEdgeId = `edge_${newScreen.screenId}_to_${oldEdge.toScreenId}`;
    const mergedPayload = Array.from(
      new Set([...oldEdge.payloadContract, ...(addedPayloadFields ?? [])]),
    );

    candidate.structure.nodes[newScreen.primaryActionUid] = {
      uid: newScreen.primaryActionUid,
      semanticName: `${newScreen.name}PrimaryAction`,
      role: "action.primary",
      layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
      children: [],
      supportedStates: ["default", "hover", "disabled"],
      props: { label: newScreen.primaryActionLabel ?? "계속하기" },
      actionBinding: {
        type: "navigate",
        edgeId: forwardEdgeId,
      },
    };

    if (newScreen.backActionUid) {
      const backEdgeId = `edge_${newScreen.screenId}_back_${oldEdge.fromScreenId}`;
      candidate.structure.nodes[newScreen.backActionUid] = {
        uid: newScreen.backActionUid,
        semanticName: `${newScreen.name}BackAction`,
        role: "action.ghost",
        layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
        children: [],
        supportedStates: ["default", "hover"],
        props: { label: "이전으로" },
        actionBinding: {
          type: "navigate",
          edgeId: backEdgeId,
        },
      };
      const backEdge: FlowEdge = {
        edgeId: backEdgeId,
        fromScreenId: newScreen.screenId,
        toScreenId: oldEdge.fromScreenId,
        triggerUid: newScreen.backActionUid,
        triggerEvent: "onClick",
        kind: "return_flow",
        payloadContract: [],
      };
      candidate.flow.edges[backEdgeId] = backEdge;
      createdEdgeIds.push(backEdgeId);
    }

    candidate.flow.graphNodes[newScreen.screenId] = {
      screenId: newScreen.screenId,
      position: { x: midX, y: mode === "branch_optional" ? midY + 180 : midY },
      group: fromGraphNode?.group,
      terminal: false,
    };

    if (mode === "linear_gate") {
      // Shift downstream nodes +320px on X
      for (const gn of Object.values(candidate.flow.graphNodes)) {
        if (
          gn.screenId !== newScreen.screenId &&
          gn.position.x >= (toGraphNode?.position.x ?? 640)
        ) {
          gn.position.x += 320;
        }
      }
      const targetEdge = candidate.flow.edges[edgeId];
      if (targetEdge) {
        targetEdge.toScreenId = newScreen.screenId;
      }
      candidate.flow.edges[forwardEdgeId] = {
        edgeId: forwardEdgeId,
        fromScreenId: newScreen.screenId,
        toScreenId: oldEdge.toScreenId,
        triggerUid: newScreen.primaryActionUid,
        triggerEvent: "onClick",
        kind: "primary_flow",
        payloadContract: mergedPayload,
      };
      createdEdgeIds.push(forwardEdgeId);
    } else if (mode === "branch_optional") {
      const branchEdgeId = `edge_${oldEdge.fromScreenId}_branch_${newScreen.screenId}`;
      candidate.flow.edges[branchEdgeId] = {
        edgeId: branchEdgeId,
        fromScreenId: oldEdge.fromScreenId,
        toScreenId: newScreen.screenId,
        triggerUid: oldEdge.triggerUid,
        triggerEvent: "onClick",
        kind: "conditional_branch",
        guard: guardCondition
          ? {
              condition: guardCondition,
              onFail: { type: "redirect", screenId: oldEdge.toScreenId },
            }
          : undefined,
        payloadContract: oldEdge.payloadContract,
      };
      candidate.flow.edges[forwardEdgeId] = {
        edgeId: forwardEdgeId,
        fromScreenId: newScreen.screenId,
        toScreenId: oldEdge.toScreenId,
        triggerUid: newScreen.primaryActionUid,
        triggerEvent: "onClick",
        kind: "primary_flow",
        payloadContract: mergedPayload,
      };
      createdEdgeIds.push(branchEdgeId, forwardEdgeId);
    } else {
      // overlay_intercept
      const modalUid = `node_${newScreen.screenId}_modal`;
      const fromScreen = candidate.structure.screens[oldEdge.fromScreenId];
      if (fromScreen) {
        const fromRoot = candidate.structure.nodes[fromScreen.rootNodeUid];
        if (fromRoot) {
          fromRoot.children.push(modalUid);
        }
      }
      candidate.structure.nodes[modalUid] = {
        uid: modalUid,
        semanticName: `${newScreen.name}InterceptModal`,
        role: "overlay.modal",
        layout: { type: "flex", direction: "column", gapToken: "spacing.md" },
        children: [newScreen.primaryActionUid],
        supportedStates: ["closed", "open"],
      };
      const triggerNode = candidate.structure.nodes[oldEdge.triggerUid];
      if (triggerNode) {
        triggerNode.actionBinding = {
          type: "ui_state",
          targetUid: modalUid,
          toState: "open",
        };
      }
      candidate.flow.edges[forwardEdgeId] = {
        edgeId: forwardEdgeId,
        fromScreenId: oldEdge.fromScreenId,
        toScreenId: oldEdge.toScreenId,
        triggerUid: newScreen.primaryActionUid,
        triggerEvent: "onClick",
        kind: "overlay_intercept",
        payloadContract: mergedPayload,
      };
      createdEdgeIds.push(forwardEdgeId);
    }

    this.workspace = candidate;
    this.commitSnapshot(before);

    return {
      status: "committed",
      createdEdgeIds,
      diagnostics: runIntegrityCheck(this.workspace),
    };
  }

  static diffToPatches(before: unknown, after: unknown): JsonPatchOp[] {
    return compare(before as object, after as object) as JsonPatchOp[];
  }
}
