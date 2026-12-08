import type {
  DtcgVariantFile,
  FlowEdge,
  Role,
  Screen,
  StrataDiagnostic,
  StructureNode,
} from "@strata-ui/ir-schema";
import { getTokenRaw } from "./token-utils";

export type QuickSketchKind = "button" | "card" | "input" | "banner" | "drawer";

export interface ThemeTokensView {
  canvasBg: string;
  surfaceBg: string;
  subtleBg: string;
  textPrimary: string;
  textMuted: string;
  brandPrimary: string;
  danger: string;
  radiusMd: string;
  radiusLg: string;
  fontFamily: string;
}

export function extractThemeTokens(variant?: DtcgVariantFile): ThemeTokensView {
  return {
    canvasBg: getTokenRaw(variant, "color.bg.canvas", "#f8fafc"),
    surfaceBg: getTokenRaw(variant, "color.bg.surface", "#ffffff"),
    subtleBg: getTokenRaw(variant, "color.bg.subtle", "#f1f5f9"),
    textPrimary: getTokenRaw(variant, "color.text.primary", "#0f172a"),
    textMuted: getTokenRaw(variant, "color.text.muted", "#64748b"),
    brandPrimary: getTokenRaw(variant, "color.brand.primary", "#2563eb"),
    danger: getTokenRaw(variant, "color.feedback.danger", "#dc2626"),
    radiusMd: getTokenRaw(variant, "radius.md", "8px"),
    radiusLg: getTokenRaw(variant, "radius.lg", "12px"),
    fontFamily: getTokenRaw(variant, "typography.body", "Inter, system-ui, sans-serif"),
  };
}

export function getInlineEditableProp(node: StructureNode): {
  propKey: "label" | "headline" | "title";
  current: string;
} {
  const props = node.props ?? {};
  if (node.role === "content.hero") {
    return {
      propKey: "headline",
      current: typeof props.headline === "string" ? props.headline : node.semanticName,
    };
  }
  if (
    node.role === "navigation.top" ||
    node.role === "content.list" ||
    node.role === "layout.grid"
  ) {
    return {
      propKey: "title",
      current: typeof props.title === "string" ? props.title : node.semanticName,
    };
  }
  if (typeof props.label === "string") {
    return { propKey: "label", current: props.label };
  }
  if (typeof props.title === "string") {
    return { propKey: "title", current: props.title };
  }
  if (typeof props.headline === "string") {
    return { propKey: "headline", current: props.headline };
  }
  return { propKey: "label", current: node.semanticName };
}

export function buildQuickNode(kind: QuickSketchKind): StructureNode {
  const suffix = `${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 4)}`;
  const uid = `node_${kind}_${suffix}`;

  if (kind === "button") {
    return {
      uid,
      semanticName: `ActionButton_${suffix}`,
      role: "action.primary" satisfies Role,
      layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
      children: [],
      supportedStates: ["default"],
      props: { label: "새 액션 버튼" },
      actionBinding: { type: "unbound" },
    };
  }
  if (kind === "card") {
    return {
      uid,
      semanticName: `InfoCard_${suffix}`,
      role: "content.card" satisfies Role,
      layout: { type: "flex", direction: "column", gapToken: "spacing.sm" },
      children: [],
      supportedStates: ["default", "loading"],
      props: { title: "새 정보 카드", price: "핵심 정보" },
    };
  }
  if (kind === "input") {
    return {
      uid,
      semanticName: `InputField_${suffix}`,
      role: "input.text" satisfies Role,
      layout: { type: "flex", direction: "column", gapToken: "spacing.xs" },
      children: [],
      supportedStates: ["default", "error"],
      props: { label: "입력 항목", placeholder: "여기에 내용을 입력하세요..." },
    };
  }
  if (kind === "banner") {
    return {
      uid,
      semanticName: `StatusBanner_${suffix}`,
      role: "feedback.banner" satisfies Role,
      layout: { type: "flex", direction: "row", gapToken: "spacing.sm" },
      children: [],
      supportedStates: ["default", "empty", "error"],
      props: { title: "상태 안내" },
      stateCopy: {
        empty: "아직 등록된 항목이 없습니다.",
        error: "처리 중 문제가 발생했습니다. 다시 시도해 주세요.",
      },
    };
  }
  return {
    uid,
    semanticName: `SlideDrawer_${suffix}`,
    role: "overlay.drawer" satisfies Role,
    layout: { type: "flex", direction: "column", gapToken: "spacing.md" },
    children: [],
    supportedStates: ["default"],
    props: { title: "추가 서랍 패널" },
  };
}

export function collectScreenNodeSet(
  rootUid: string,
  nodes: Record<string, StructureNode>,
): Set<string> {
  const uids = new Set<string>();
  const walk = (uid: string) => {
    if (uids.has(uid)) return;
    uids.add(uid);
    const n = nodes[uid];
    if (n) {
      for (const c of n.children) walk(c);
    }
  };
  walk(rootUid);
  return uids;
}

export interface ScreenGuardReport {
  diagnostics: StrataDiagnostic[];
  missingFallbackStates: Array<"loading" | "empty" | "error">;
  unboundButtonUids: string[];
  isDeadEnd: boolean;
  isUnreachable: boolean;
}

export function analyzeScreenGuard(
  screen: Screen,
  nodes: Record<string, StructureNode>,
  diagnostics: StrataDiagnostic[],
): ScreenGuardReport {
  const uids = collectScreenNodeSet(screen.rootNodeUid, nodes);
  const screenDiags = diagnostics.filter(
    (d) => d.targetId === screen.screenId || (d.targetId ? uids.has(d.targetId) : false),
  );

  const unboundButtonUids = screenDiags
    .filter((d) => d.code === "DEAD_INTERACTIVE_CONTROL" && d.targetId)
    .map((d) => String(d.targetId));
  const isDeadEnd = screenDiags.some((d) => d.code === "DEAD_END_SCREEN");
  const isUnreachable = screenDiags.some((d) => d.code === "UNREACHABLE_SCREEN");

  const rootNode = nodes[screen.rootNodeUid];
  const supported = new Set(rootNode?.supportedStates ?? ["default"]);
  for (const uid of uids) {
    const n = nodes[uid];
    if (n) {
      for (const s of n.supportedStates) supported.add(s);
    }
  }

  const missingFallbackStates: Array<"loading" | "empty" | "error"> = [];
  if (!supported.has("loading")) missingFallbackStates.push("loading");
  if (!supported.has("empty")) missingFallbackStates.push("empty");
  if (!supported.has("error")) missingFallbackStates.push("error");

  return {
    diagnostics: screenDiags,
    missingFallbackStates,
    unboundButtonUids,
    isDeadEnd,
    isUnreachable,
  };
}

export function orderScreensByFlow(
  screens: Screen[],
  edges: FlowEdge[],
  entryScreenId: string,
): Screen[] {
  const map = new Map(screens.map((s) => [s.screenId, s]));
  const ordered: Screen[] = [];
  const visited = new Set<string>();
  const queue: string[] = [];

  if (map.has(entryScreenId)) {
    queue.push(entryScreenId);
    visited.add(entryScreenId);
  }
  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur) continue;
    const scr = map.get(cur);
    if (scr) ordered.push(scr);
    const out = edges
      .filter((e) => e.fromScreenId === cur && e.kind !== "return_flow")
      .sort((a, b) => (a.kind === "primary_flow" ? -1 : b.kind === "primary_flow" ? 1 : 0));
    for (const e of out) {
      if (!visited.has(e.toScreenId) && map.has(e.toScreenId)) {
        visited.add(e.toScreenId);
        queue.push(e.toScreenId);
      }
    }
  }
  for (const s of screens) {
    if (!visited.has(s.screenId)) ordered.push(s);
  }
  return ordered;
}
