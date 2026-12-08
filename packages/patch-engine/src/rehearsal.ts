import {
  INTERACTIVE_ROLES,
  StrataDiagnosticCode,
  type StrataWorkspace,
} from "@strata-ui/ir-schema";
import { runIntegrityCheck } from "./integrity.js";

export type RehearsalStepStatus = "pass" | "friction" | "blocked";

export interface RehearsalStep {
  stepIndex: number;
  screenId: string;
  screenName: string;
  route: string;
  status: RehearsalStepStatus;
  userThought: string;
  observation: string;
  actionLabel?: string;
  targetUid?: string;
  frictionReason?: string;
  fixHint?: string;
}

export interface PersonaRehearsalReport {
  personaId: "first_time_visitor";
  personaName: string;
  overallStatus: RehearsalStepStatus;
  estimatedClicksToGoal: number | null;
  steps: RehearsalStep[];
  summary: string;
}

function collectScreenNodes(workspace: StrataWorkspace, rootUid: string): string[] {
  const result: string[] = [];
  const visited = new Set<string>();
  const walk = (uid: string) => {
    if (visited.has(uid)) return;
    visited.add(uid);
    result.push(uid);
    const node = workspace.structure.nodes[uid];
    if (node) {
      for (const child of node.children) walk(child);
    }
  };
  walk(rootUid);
  return result;
}

export function rehearsePersonaJourney(workspace: StrataWorkspace): PersonaRehearsalReport {
  const diagnostics = runIntegrityCheck(workspace);
  const entryId = workspace.flow.entryScreenId;
  const entryScreen = workspace.structure.screens[entryId];

  if (!entryScreen) {
    return {
      personaId: "first_time_visitor",
      personaName: "첫 방문자 (낯선 화면 탐색)",
      overallStatus: "blocked",
      estimatedClicksToGoal: null,
      steps: [],
      summary: "시작 화면이 지정되지 않아 사용자가 앱에 들어갈 수 없어요.",
    };
  }

  // BFS from entryScreenId to trace primary visitor path toward terminal screen
  const queue: Array<{ screenId: string; path: string[] }> = [
    { screenId: entryId, path: [entryId] },
  ];
  const visited = new Set<string>([entryId]);
  let goalPath: string[] | null = null;
  let longestPath: string[] = [entryId];

  while (queue.length > 0) {
    const item = queue.shift();
    if (!item) break;
    if (item.path.length > longestPath.length) {
      longestPath = item.path;
    }
    const gNode = workspace.flow.graphNodes[item.screenId];
    if (gNode?.terminal && item.path.length > 1) {
      goalPath = item.path;
      break;
    }
    for (const edge of Object.values(workspace.flow.edges)) {
      if (edge.fromScreenId === item.screenId && !visited.has(edge.toScreenId)) {
        visited.add(edge.toScreenId);
        queue.push({ screenId: edge.toScreenId, path: [...item.path, edge.toScreenId] });
      }
    }
  }

  const tracedPath = goalPath ?? longestPath;
  const steps: RehearsalStep[] = [];

  for (let i = 0; i < tracedPath.length; i++) {
    const scrId = tracedPath[i];
    if (!scrId) continue;
    const scr = workspace.structure.screens[scrId];
    if (!scr) continue;

    const nodeUids = collectScreenNodes(workspace, scr.rootNodeUid);
    const nodes = nodeUids
      .map((u) => workspace.structure.nodes[u])
      .filter((n): n is NonNullable<typeof n> => Boolean(n));

    const unboundNodes = nodes.filter(
      (n) =>
        INTERACTIVE_ROLES.has(n.role) && (!n.actionBinding || n.actionBinding.type === "unbound"),
    );
    const hasHeroOrCard = nodes.some(
      (n) => n.role === "content.hero" || n.role === "content.card" || n.role === "content.list",
    );
    const hasEdgeStates = nodes.some((n) =>
      n.supportedStates.some((s) => s === "loading" || s === "empty" || s === "error"),
    );
    const hasDrawerOrPreview = nodes.some(
      (n) => n.role === "overlay.drawer" || n.role === "overlay.modal",
    );
    const isDeadEnd = diagnostics.some(
      (d) => d.code === StrataDiagnosticCode.DEAD_END_SCREEN && d.targetId === scrId,
    );

    const nextScrId = tracedPath[i + 1];
    const outgoingEdge = nextScrId
      ? Object.values(workspace.flow.edges).find(
          (e) => e.fromScreenId === scrId && e.toScreenId === nextScrId,
        )
      : undefined;
    const triggerNode = outgoingEdge
      ? workspace.structure.nodes[outgoingEdge.triggerUid]
      : nodes.find((n) => INTERACTIVE_ROLES.has(n.role));
    const actionLabel =
      typeof triggerNode?.props?.label === "string"
        ? triggerNode.props.label
        : triggerNode?.semanticName;

    let status: RehearsalStepStatus = "pass";
    let userThought = "";
    let observation = "";
    let frictionReason: string | undefined;
    let fixHint: string | undefined;
    let focusUid = triggerNode?.uid;

    if (unboundNodes.length > 0) {
      status = "blocked";
      focusUid = unboundNodes[0]?.uid;
      userThought = "이 버튼을 눌러봤는데 아무 반응이 없어서 고장 난 줄 알았어요.";
      observation = `${scr.name} 안에 동작이 연결되지 않은 버튼(${unboundNodes.length}개)이 있습니다.`;
      frictionReason = "연결되지 않은 버튼 발견";
      fixHint = "3단계 화면 꾸미기에서 빨간 버튼을 눌러 동작을 연결해 주세요.";
    } else if (isDeadEnd) {
      status = "friction";
      userThought = "여기서 다음으로 넘어가거나 이전으로 돌아가는 길이 안 보여 막막해요.";
      observation = `${scr.name}에서 나가는 이동 경로나 뒤로가기 버튼이 없습니다.`;
      frictionReason = "되돌아가기/다음 경로 없음";
      fixHint = "뒤로 가기 버튼을 넣거나 다음 화면으로 연결해 주세요.";
    } else if (i === 0 && !hasHeroOrCard) {
      status = "friction";
      userThought = "여기가 무엇을 하는 서비스인지 첫눈에 바로 와닿지 않아요.";
      observation = "첫 화면에 소개 배너나 대표 카드가 없어 목적 파악이 어렵습니다.";
      frictionReason = "첫 화면 안내 정보 부족";
      fixHint = "첫 화면에 소개 배너나 대표 상품/서비스 카드를 배치해 보세요.";
    } else if (!hasEdgeStates && i > 0) {
      status = "friction";
      userThought = "값이 비어있거나 오류가 났을 때 무슨 일이 일어나는지 안내가 없네요.";
      observation = `${scr.name}에 로딩/비어있음/오류 상태 안내 문구가 정의되지 않았습니다.`;
      frictionReason = "예외 상황(로딩/오류) 안내 누락";
      fixHint = "목록이나 입력창에 로딩중·오류 시 보여줄 문구를 추가해 주세요.";
    } else if (i === 0) {
      userThought = hasDrawerOrPreview
        ? "첫 화면에서 핵심 가치와 가격을 바로 보고, 미리보기 서랍으로 부담 없이 담아볼 수 있어 안심돼요."
        : "무엇을 하는 곳인지 한눈에 보여서 다음 버튼까지 자연스럽게 시선이 가요.";
      observation = `주요 행동('${actionLabel ?? "다음"}')이 명확하며 첫인상 마찰이 없습니다.`;
    } else if (workspace.flow.graphNodes[scrId]?.terminal) {
      userThought = "내가 원하는 목표까지 헤매지 않고 깔끔하게 도착했어요!";
      observation = "최종 목적지 화면까지 끊김 없이 도달했습니다.";
    } else {
      userThought = outgoingEdge?.guard
        ? "조건을 확인해주고 안내 배너도 있어서 실수할 걱정이 없네요."
        : "다음 단계로 넘어가기 전에 필요한 내용을 잘 확인했어요.";
      observation = `'${actionLabel ?? "다음"}' 버튼을 통해 자연스럽게 다음 단계로 이어집니다.`;
    }

    steps.push({
      stepIndex: i + 1,
      screenId: scrId,
      screenName: scr.name,
      route: scr.route,
      status,
      userThought,
      observation,
      actionLabel,
      targetUid: focusUid,
      frictionReason,
      fixHint,
    });
  }

  const hasBlocked = steps.some((s) => s.status === "blocked");
  const hasFriction = steps.some((s) => s.status === "friction");
  const overallStatus: RehearsalStepStatus = hasBlocked
    ? "blocked"
    : hasFriction
      ? "friction"
      : "pass";
  const clicks = goalPath ? goalPath.length - 1 : null;

  const summary =
    overallStatus === "pass"
      ? `첫 방문자가 첫 화면부터 완료까지 ${clicks ?? tracedPath.length}번의 클릭으로 막힘 없이 도달할 수 있어요.`
      : overallStatus === "blocked"
        ? "첫 방문자가 누를 수 없는(미연결) 버튼 때문에 도중에 멈추게 돼요. 먼저 버튼을 연결해 주세요."
        : "도달은 가능하지만 첫 방문자가 망설이거나 예외 상황에서 당황할 지점이 있어요.";

  return {
    personaId: "first_time_visitor",
    personaName: "첫 방문자 (낯선 화면 탐색)",
    overallStatus,
    estimatedClicksToGoal: clicks,
    steps,
    summary,
  };
}
