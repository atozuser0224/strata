import type {
  ActionBinding,
  Actor,
  AnnotationCategory,
  DtcgVariantFile,
  FlowEdge,
  FlowFile,
  JsonPatchOp,
  Layer,
  LockScope,
  MotionInteraction,
  QuestionCard,
  Role,
  Stage,
  StructureFile,
} from "@strata-ui/ir-schema";
import {
  type InterviewAnswers,
  type SplitEdgeInput,
  type StrataEngine,
  deepClone,
  generateAppBlueprint,
  generateBlueprintFromInterview,
} from "@strata-ui/patch-engine";

export type MutateRequest =
  | {
      action: "patch";
      actor: Actor;
      stage: Stage;
      layer: Layer;
      variantId?: string;
      patches: JsonPatchOp[];
      rationale?: string;
    }
  | {
      action: "lock";
      targetId: string;
      targetType: "node" | "edge";
      scope: LockScope;
    }
  | {
      action: "unlock";
      targetId: string;
    }
  | {
      action: "reset-to-ai";
      uid: string;
    }
  | {
      action: "resolve-suggestion";
      suggestionId: string;
      decision: "accept" | "reject";
    }
  | ({
      action: "insert-screen-between";
    } & SplitEdgeInput)
  | {
      action: "connect-edge";
      actor: Actor;
      edge: FlowEdge;
      rationale?: string;
    }
  | {
      action: "bind-action";
      actor: Actor;
      uid: string;
      actionBinding: ActionBinding;
      rationale?: string;
    }
  | {
      action: "create-variant";
      actor: Actor;
      variantId: string;
      variantName: string;
      baseVariantId?: string;
    }
  | {
      action: "cherry-pick";
      fromVariantId: string;
      toVariantId: string;
      roles: Role[];
    }
  | {
      action: "bind-motion";
      actor: Actor;
      interaction: MotionInteraction;
    }
  | {
      action: "select-question";
      questionId: string;
      optionId?: string;
      skipped?: boolean;
    }
  | {
      action: "propose-questions";
      actor: Actor;
      questions: QuestionCard[];
    }
  | {
      action: "init-structure";
      actor: Actor;
      structure: StructureFile;
      flow: FlowFile;
    }
  | { action: "generate-blueprint"; prompt: string }
  | { action: "generate-from-interview"; answers: InterviewAnswers }
  | { action: "add-screen"; title: string; route?: string }
  | { action: "remove-screen"; screenId: string }
  | { action: "remove-node"; uid: string }
  | { action: "move-node"; parentUid: string; uid: string; direction: "up" | "down" }
  | { action: "set-active-variant"; variantId: string }
  | { action: "set-active-screen"; screenId: string }
  | {
      action: "add-annotation";
      targetType: "screen" | "node" | "edge";
      targetId: string;
      category: AnnotationCategory;
      body: string;
    }
  | { action: "remove-annotation"; id: string }
  | { action: "undo" }
  | { action: "redo" };

export function executeMutation(engine: StrataEngine, req: MutateRequest): unknown {
  switch (req.action) {
    case "patch":
      return engine.applyPatches({
        actor: req.actor,
        stage: req.stage,
        layer: req.layer,
        variantId: req.variantId,
        patches: req.patches,
        rationale: req.rationale,
      });

    case "lock":
      engine.lockTarget(req.targetId, req.targetType, req.scope);
      return { status: "committed" };

    case "unlock":
      engine.unlockTarget(req.targetId);
      return { status: "committed" };

    case "reset-to-ai":
      engine.resetNodeToAi(req.uid);
      return { status: "committed" };

    case "resolve-suggestion":
      return {
        status: engine.resolveSuggestion(req.suggestionId, req.decision)
          ? "committed"
          : "not_found",
      };

    case "insert-screen-between":
      return engine.splitEdgeAndInsertScreen(req);

    case "connect-edge": {
      const exists = Boolean(engine.getWorkspace().flow.edges[req.edge.edgeId]);
      return engine.applyPatches({
        actor: req.actor,
        stage: "stage1_structure",
        layer: "flow",
        patches: [
          {
            op: exists ? "replace" : "add",
            path: `/edges/${req.edge.edgeId}`,
            value: req.edge,
          },
        ],
        rationale: req.rationale,
      });
    }

    case "bind-action": {
      return engine.applyPatches({
        actor: req.actor,
        stage: "stage1_structure",
        layer: "structure",
        patches: [
          {
            op: "replace",
            path: `/nodes/${req.uid}/actionBinding`,
            value: req.actionBinding,
          },
        ],
        rationale: req.rationale,
      });
    }

    case "create-variant": {
      const ws = engine.getWorkspace();
      const baseId = req.baseVariantId ?? ws.project.activeVariantId;
      const baseVar = ws.variants[baseId];
      if (!baseVar) {
        return { status: "rejected", message: `Base variant '${baseId}' not found.` };
      }
      const newVar: DtcgVariantFile = deepClone(baseVar);
      newVar.$extensions["dev.strata"].variantId = req.variantId;
      newVar.$extensions["dev.strata"].variantName = req.variantName;
      ws.variants[req.variantId] = newVar;
      if (!ws.project.variantIds.includes(req.variantId)) {
        ws.project.variantIds.push(req.variantId);
      }
      ws.project.updatedAt = new Date().toISOString();
      return { status: "committed", variantId: req.variantId };
    }

    case "cherry-pick":
      engine.cherryPickRecipe(req.fromVariantId, req.toVariantId, req.roles);
      return { status: "committed" };

    case "bind-motion": {
      const ws = engine.getWorkspace();
      const idx = ws.motion.interactions.findIndex((i) => i.id === req.interaction.id);
      const op: JsonPatchOp =
        idx >= 0
          ? { op: "replace", path: `/interactions/${idx}`, value: req.interaction }
          : { op: "add", path: "/interactions/-", value: req.interaction };
      return engine.applyPatches({
        actor: req.actor,
        stage: "stage3_motion",
        layer: "motion",
        patches: [op],
      });
    }

    case "select-question": {
      const ws = engine.getWorkspace();
      const qIdx = ws.questions.questions.findIndex((q) => q.id === req.questionId);
      if (qIdx === -1) return { status: "not_found" };
      const q = ws.questions.questions[qIdx];
      if (!q) return { status: "not_found" };
      q.selectedOptionId = req.optionId;
      q.skipped = req.skipped ?? false;
      if (req.optionId && !q.skipped) {
        const opt = q.options.find((o) => o.id === req.optionId);
        if (opt) {
          for (const pp of opt.previewPatches) {
            engine.applyPatches({
              actor: "user",
              stage: "stage0_brief",
              layer: pp.layer,
              patches: [pp.patch],
            });
          }
        }
      }
      return { status: "committed" };
    }

    case "propose-questions":
      return engine.applyPatches({
        actor: req.actor,
        stage: "stage0_brief",
        layer: "questions",
        patches: [{ op: "replace", path: "/questions", value: req.questions }],
      });

    case "init-structure": {
      const ws = engine.getWorkspace();
      if (req.actor === "agent" && Object.keys(ws.overrides.locks).length > 0) {
        return {
          status: "rejected",
          message: "Cannot init-structure when locked nodes exist.",
        };
      }
      ws.structure = req.structure;
      ws.flow = req.flow;
      ws.project.updatedAt = new Date().toISOString();
      return { status: "committed" };
    }

    case "generate-blueprint": {
      const ws = engine.getWorkspace();
      const bp = generateAppBlueprint(req.prompt);
      ws.project.name = bp.projectName;
      ws.project.activeScreenId = bp.flow.entryScreenId;
      ws.structure = bp.structure;
      ws.flow = bp.flow;
      ws.questions.questions = bp.questions;
      ws.motion.interactions = [];
      ws.overrides.locks = {};
      ws.overrides.protectedPatches = [];
      ws.overrides.pendingSuggestions = [];
      ws.project.updatedAt = new Date().toISOString();
      return { status: "committed", summary: bp.summary, projectName: bp.projectName };
    }

    case "generate-from-interview": {
      const ws = engine.getWorkspace();
      const bp = generateBlueprintFromInterview(req.answers);
      ws.project.name = bp.projectName;
      ws.project.activeScreenId = bp.flow.entryScreenId;
      if (ws.variants[bp.recommendedVariantId]) {
        ws.project.activeVariantId = bp.recommendedVariantId;
      }
      ws.structure = bp.structure;
      ws.flow = bp.flow;
      ws.questions.questions = bp.questions;
      ws.motion.interactions = [];
      ws.overrides.locks = {};
      ws.overrides.protectedPatches = [];
      ws.overrides.pendingSuggestions = [];
      ws.project.updatedAt = new Date().toISOString();
      return { status: "committed", summary: bp.summary, projectName: bp.projectName };
    }

    case "add-screen": {
      const ws = engine.getWorkspace();
      const suffix = Date.now().toString().slice(-4);
      const screenId = `screen_page_${suffix}`;
      const rootUid = `node_page_${suffix}`;
      const heroUid = `node_hero_${suffix}`;
      const backUid = `node_back_${suffix}`;
      const cleanRoute = req.route?.startsWith("/") ? req.route : `/page-${suffix}`;

      ws.structure.screens[screenId] = {
        screenId,
        name: `Page${suffix}`,
        route: cleanRoute,
        rootNodeUid: rootUid,
      };
      ws.structure.nodes[rootUid] = {
        uid: rootUid,
        semanticName: `Page${suffix}Root`,
        role: "layout.page",
        layout: { type: "flex", direction: "column", gapToken: "spacing.lg" },
        children: [heroUid, backUid],
        supportedStates: ["default"],
      };
      ws.structure.nodes[heroUid] = {
        uid: heroUid,
        semanticName: `Page${suffix}Header`,
        role: "content.hero",
        layout: { type: "flex", direction: "column", gapToken: "spacing.sm" },
        children: [],
        supportedStates: ["default"],
        props: {
          headline: req.title || `새 화면 ${suffix}`,
          subheadline: "원하는 요소를 자유롭게 추가하세요.",
        },
      };
      ws.structure.nodes[backUid] = {
        uid: backUid,
        semanticName: `Page${suffix}BackButton`,
        role: "action.ghost",
        layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
        children: [],
        supportedStates: ["default"],
        props: { label: "이전 화면으로" },
        actionBinding: { type: "system_utility", utility: "history_back" },
      };
      const existingCount = Object.keys(ws.flow.graphNodes).length;
      ws.flow.graphNodes[screenId] = {
        screenId,
        position: { x: existingCount * 280, y: 160 },
        terminal: true,
      };
      ws.flow.globalNavScreenIds.push(screenId);
      ws.project.activeScreenId = screenId;
      ws.project.updatedAt = new Date().toISOString();
      return { status: "committed", screenId };
    }

    case "remove-screen": {
      const ws = engine.getWorkspace();
      if (ws.flow.entryScreenId === req.screenId || Object.keys(ws.structure.screens).length <= 1) {
        return { status: "rejected", message: "시작 화면은 삭제할 수 없어요." };
      }
      delete ws.structure.screens[req.screenId];
      delete ws.flow.graphNodes[req.screenId];
      ws.flow.globalNavScreenIds = ws.flow.globalNavScreenIds.filter((id) => id !== req.screenId);
      for (const [edgeId, edge] of Object.entries(ws.flow.edges)) {
        if (edge.fromScreenId === req.screenId || edge.toScreenId === req.screenId) {
          delete ws.flow.edges[edgeId];
        }
      }
      if (ws.project.activeScreenId === req.screenId) {
        ws.project.activeScreenId = ws.flow.entryScreenId;
      }
      ws.project.updatedAt = new Date().toISOString();
      return { status: "committed" };
    }

    case "remove-node": {
      const ws = engine.getWorkspace();
      if (ws.overrides.locks[req.uid]) {
        return { status: "rejected", message: "잠긴 요소는 먼저 잠금을 해제해야 지울 수 있어요." };
      }
      for (const node of Object.values(ws.structure.nodes)) {
        node.children = node.children.filter((c) => c !== req.uid);
      }
      delete ws.structure.nodes[req.uid];
      ws.project.updatedAt = new Date().toISOString();
      return { status: "committed" };
    }

    case "move-node": {
      const ws = engine.getWorkspace();
      const parent = ws.structure.nodes[req.parentUid];
      if (!parent) return { status: "not_found" };
      const idx = parent.children.indexOf(req.uid);
      if (idx === -1) return { status: "not_found" };
      const targetIdx = req.direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= parent.children.length) {
        return { status: "committed" };
      }
      const next = [...parent.children];
      const [item] = next.splice(idx, 1);
      if (item) next.splice(targetIdx, 0, item);
      parent.children = next;
      ws.project.updatedAt = new Date().toISOString();
      return { status: "committed" };
    }

    case "set-active-variant": {
      const ws = engine.getWorkspace();
      if (ws.variants[req.variantId]) {
        ws.project.activeVariantId = req.variantId;
        ws.project.updatedAt = new Date().toISOString();
      }
      return { status: "committed" };
    }

    case "set-active-screen": {
      const ws = engine.getWorkspace();
      if (ws.structure.screens[req.screenId]) {
        ws.project.activeScreenId = req.screenId;
        ws.project.updatedAt = new Date().toISOString();
      }
      return { status: "committed" };
    }

    case "add-annotation": {
      const ws = engine.getWorkspace();
      const body = req.body.trim();
      if (!body) return { status: "rejected", message: "설명 내용을 입력해 주세요." };
      const note = {
        id: `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        targetType: req.targetType,
        targetId: req.targetId,
        category: req.category,
        body,
        createdAt: new Date().toISOString(),
      };
      ws.overrides.annotations = [...(ws.overrides.annotations ?? []), note];
      ws.project.updatedAt = new Date().toISOString();
      return { status: "committed", annotation: note };
    }

    case "remove-annotation": {
      const ws = engine.getWorkspace();
      ws.overrides.annotations = (ws.overrides.annotations ?? []).filter((n) => n.id !== req.id);
      ws.project.updatedAt = new Date().toISOString();
      return { status: "committed" };
    }

    case "undo":
      return { status: engine.undo() ? "committed" : "empty" };

    case "redo":
      return { status: engine.redo() ? "committed" : "empty" };
  }
}
