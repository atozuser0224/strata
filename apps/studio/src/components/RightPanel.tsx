import type {
  ActionBinding,
  AnnotationCategory,
  FlowEdge,
  Role,
  StructureNode,
} from "@strata-ui/ir-schema";
import { INTERACTIVE_ROLES } from "@strata-ui/ir-schema";
import {
  AlertCircle,
  CheckCircle2,
  Hash,
  Link2,
  Lock,
  Palette,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  UserCheck,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  ANNOTATION_META,
  ROLE_KO_LABELS,
  getActionFriendlySummary,
  getNodeFriendlyLabel,
} from "../ko-labels";
import { analyzeScreenGuard, extractThemeTokens } from "../sketch-helpers";
import { type RightPanelMode, useStudioStore } from "../store";

const CHERRY_PICK_ROLES: Array<{ role: Role; label: string }> = [
  { role: "action.primary", label: "핵심 버튼 스타일" },
  { role: "content.card", label: "정보 카드 스타일" },
  { role: "content.hero", label: "메인 배너 스타일" },
  { role: "action.secondary", label: "보조 버튼 스타일" },
];

function AnnotationComposer({
  activeScreenId,
  activeScreenName,
  selectedNodeUid,
  selectedNodeLabel,
}: {
  activeScreenId: string;
  activeScreenName: string;
  selectedNodeUid: string | null;
  selectedNodeLabel: string | null;
}) {
  const { workspace, mutate } = useStudioStore();
  const [targetMode, setTargetMode] = useState<"node" | "screen">(
    selectedNodeUid ? "node" : "screen",
  );
  const [category, setCategory] = useState<AnnotationCategory>("purpose");
  const [noteBody, setNoteBody] = useState("");

  useEffect(() => {
    setTargetMode(selectedNodeUid ? "node" : "screen");
  }, [selectedNodeUid]);

  if (!workspace) return null;

  const effectiveType = targetMode === "node" && selectedNodeUid ? "node" : "screen";
  const effectiveId =
    effectiveType === "node" && selectedNodeUid ? selectedNodeUid : activeScreenId;
  const targetLabel =
    effectiveType === "node" && selectedNodeLabel ? selectedNodeLabel : activeScreenName;

  const allNotes = workspace.overrides.annotations ?? [];
  const matchingNotes = allNotes.filter(
    (n) => n.targetType === effectiveType && n.targetId === effectiveId,
  );
  const meta = ANNOTATION_META[category];

  const handleSubmit = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    await mutate({
      action: "add-annotation",
      targetType: effectiveType,
      targetId: effectiveId,
      category,
      body: clean,
    });
    setNoteBody("");
  };

  return (
    <div className="p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-200">
          <StickyNote className="h-3.5 w-3.5 text-[#ffa629]" />
          <span>설명 · 메모 덧붙이기</span>
        </span>
        {selectedNodeUid && (
          <div className="flex items-center rounded-[4px] border border-[#383838] bg-[#1e1e1e] p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => setTargetMode("node")}
              className={`rounded-[3px] px-1.5 py-0.5 ${
                effectiveType === "node"
                  ? "bg-[#0d99ff] text-white font-semibold"
                  : "text-neutral-400"
              }`}
            >
              선택 요소
            </button>
            <button
              type="button"
              onClick={() => setTargetMode("screen")}
              className={`rounded-[3px] px-1.5 py-0.5 ${
                effectiveType === "screen"
                  ? "bg-[#383838] text-white font-semibold"
                  : "text-neutral-400"
              }`}
            >
              화면 전체
            </button>
          </div>
        )}
      </div>

      <div className="text-[10px] text-neutral-400 truncate">
        대상: <span className="text-neutral-200 font-medium">{targetLabel}</span>
      </div>

      <div className="grid grid-cols-2 gap-1">
        {(Object.keys(ANNOTATION_META) as AnnotationCategory[]).map((cat) => {
          const item = ANNOTATION_META[cat];
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              data-testid={`note-cat-${cat}`}
              onClick={() => setCategory(cat)}
              className={`flex items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[10px] transition ${
                active
                  ? "border-[#0d99ff] bg-[#0d99ff]/15 text-white font-semibold"
                  : "border-[#383838] bg-[#1e1e1e] text-neutral-400 hover:text-neutral-200"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-[2px] ${item.dot}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-1">
        <div className="text-[10px] text-neutral-500">빠르게 넣을 수 있는 예시</div>
        <div className="flex flex-wrap gap-1">
          {meta.presets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => void handleSubmit(preset)}
              className="rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-left text-[10px] text-neutral-300 hover:border-[#0d99ff] hover:text-white transition"
            >
              + {preset}
            </button>
          ))}
        </div>
      </div>

      <form
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit(noteBody);
        }}
      >
        <textarea
          data-testid="annotation-input"
          rows={2}
          value={noteBody}
          onChange={(e) => setNoteBody(e.target.value)}
          placeholder={`${meta.label} 메모를 자유롭게 적어 주세요...`}
          className="w-full resize-none rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2.5 py-1.5 text-[11px] text-white placeholder-neutral-500 outline-none focus:border-[#0d99ff]"
        />
        <button
          type="submit"
          data-testid="add-annotation-btn"
          className="inline-flex w-full items-center justify-center gap-1 rounded-[4px] bg-[#0d99ff] py-1.5 text-[11px] font-semibold text-white hover:bg-[#0c8ce9] transition"
        >
          <Plus className="h-3 w-3" />
          <span>설명 덧붙이기</span>
        </button>
      </form>

      {matchingNotes.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {matchingNotes.map((note) => {
            const noteMeta = ANNOTATION_META[note.category];
            return (
              <div
                key={note.id}
                className={`rounded-[4px] border p-2 text-[11px] space-y-1 ${noteMeta.border}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`rounded-[3px] px-1.5 py-0.2 text-[9px] font-semibold ${noteMeta.badge}`}
                  >
                    {noteMeta.label}
                  </span>
                  <button
                    type="button"
                    title="설명 삭제"
                    onClick={() => void mutate({ action: "remove-annotation", id: note.id })}
                    className="rounded-[3px] p-0.5 text-neutral-400 hover:text-[#f24822]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="text-neutral-100 leading-relaxed">{note.body}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function RightPanel() {
  const {
    workspace,
    resolved,
    diagnostics,
    selectedNodeUid,
    setSelectedNodeUid,
    setWiringFromUid,
    setActiveTab,
    conflictDrawerOpen,
    setConflictDrawerOpen,
    rightPanelMode,
    setRightPanelMode,
    rehearsalReport,
    runRehearsal,
    bindNodeAction,
    toggleNodeLock,
    cherryPickRole,
    mutate,
  } = useStudioStore();

  const selectedNode =
    workspace && resolved && selectedNodeUid
      ? resolved.resolvedStructure.nodes[selectedNodeUid]
      : undefined;

  const activeScreen = workspace
    ? resolved?.resolvedStructure.screens[workspace.project.activeScreenId]
    : undefined;

  const editableTextKey =
    selectedNode?.props?.label !== undefined
      ? "label"
      : selectedNode?.props?.headline !== undefined
        ? "headline"
        : selectedNode?.props?.title !== undefined
          ? "title"
          : null;
  const currentTextVal =
    editableTextKey && selectedNode?.props ? String(selectedNode.props[editableTextKey] ?? "") : "";

  const [draftText, setDraftText] = useState(currentTextVal);
  const [draftRoute, setDraftRoute] = useState(activeScreen?.route ?? "/");
  const [draftScreenName, setDraftScreenName] = useState(activeScreen?.name ?? "");
  const [navTargetScreenId, setNavTargetScreenId] = useState("");
  const [newVariantName, setNewVariantName] = useState("");

  useEffect(() => {
    setDraftText(currentTextVal);
  }, [currentTextVal]);

  useEffect(() => {
    setDraftRoute(activeScreen?.route ?? "/");
    setDraftScreenName(activeScreen?.name ?? "");
  }, [activeScreen?.route, activeScreen?.name]);

  if (!workspace || !resolved) return null;

  const activeVariantId = workspace.project.activeVariantId;
  const activeVariant = resolved.resolvedVariant;
  const themeTokens = extractThemeTokens(activeVariant);
  const pendingSuggestions = workspace.overrides.pendingSuggestions.filter(
    (s) => s.status === "pending",
  );
  const allScreens = Object.values(resolved.resolvedStructure.screens);
  const rootNode = activeScreen
    ? resolved.resolvedStructure.nodes[activeScreen.rootNodeUid]
    : undefined;

  const tabs: Array<{ id: RightPanelMode; label: string; icon: React.ReactNode }> = [
    {
      id: "inspector",
      label: "속성·메모",
      icon: <SlidersHorizontal className="h-3 w-3" />,
    },
    {
      id: "guard",
      label: `누락 (${diagnostics.length})`,
      icon: <ShieldAlert className="h-3 w-3" />,
    },
    {
      id: "theme",
      label: "테마",
      icon: <Palette className="h-3 w-3" />,
    },
  ];

  const renderModeSwitcher = () => (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b border-[#383838] px-2">
      {tabs.map((tab) => {
        const active = rightPanelMode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            data-testid={`right-tab-${tab.id}`}
            onClick={() => setRightPanelMode(tab.id)}
            className={`flex-1 inline-flex items-center justify-center gap-1 rounded-[4px] py-1 text-[10px] font-medium transition ${
              active
                ? "bg-[#383838] text-white font-semibold"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );

  // AI 충돌 제안 드로어
  if (conflictDrawerOpen) {
    return (
      <aside className="flex w-[280px] shrink-0 flex-col border-l border-[#343438] bg-[#242427] select-none">
        <div className="flex h-9 items-center justify-between border-b border-[#383838] px-3">
          <span className="text-[11px] font-semibold text-[#ffa629]">
            AI 수정 제안 ({pendingSuggestions.length})
          </span>
          <button
            type="button"
            onClick={() => setConflictDrawerOpen(false)}
            className="rounded-[4px] px-1.5 py-0.5 text-[11px] text-neutral-400 hover:bg-[#383838] hover:text-white"
          >
            닫기
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {pendingSuggestions.length === 0 ? (
            <div className="rounded-[6px] border border-[#383838] bg-[#1e1e1e] p-4 text-center text-xs text-neutral-500">
              확인할 AI 제안이 없어요.
            </div>
          ) : (
            pendingSuggestions.map((sug) => (
              <div
                key={sug.suggestionId}
                className="rounded-[6px] border border-[#ffa629]/40 bg-[#1e1e1e] p-3 text-xs space-y-2.5"
              >
                <div className="text-[11px] font-semibold text-[#ffa629]">
                  잠긴 요소를 AI가 수정하려 했어요
                </div>
                <div className="text-[11px] text-neutral-300">사유: {sug.rationale}</div>
                <pre className="overflow-x-auto rounded-[4px] border border-[#383838] bg-[#161616] p-2 font-mono text-[10px] text-neutral-300">
                  {JSON.stringify(sug.patch, null, 2)}
                </pre>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    data-testid="reject-suggestion"
                    onClick={() =>
                      void mutate({
                        action: "resolve-suggestion",
                        suggestionId: sug.suggestionId,
                        decision: "reject",
                      })
                    }
                    className="flex-1 rounded-[4px] border border-[#383838] bg-[#2c2c2c] py-1.5 text-[11px] font-medium text-neutral-200 hover:bg-[#383838]"
                  >
                    내 것 유지
                  </button>
                  <button
                    type="button"
                    data-testid="accept-suggestion"
                    onClick={() =>
                      void mutate({
                        action: "resolve-suggestion",
                        suggestionId: sug.suggestionId,
                        decision: "accept",
                      })
                    }
                    className="flex-1 rounded-[4px] bg-[#0d99ff] py-1.5 text-[11px] font-semibold text-white hover:bg-[#0c8ce9]"
                  >
                    AI 제안 수락
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    );
  }

  // 탭 2: AI 기능 누락 감시판 + 첫 방문자 리허설
  if (rightPanelMode === "guard") {
    const fixAddBackButton = async (screenId: string) => {
      const scr = resolved.resolvedStructure.screens[screenId];
      const scrRoot = scr ? resolved.resolvedStructure.nodes[scr.rootNodeUid] : undefined;
      if (!scr || !scrRoot) return;
      const uid = `node_back_${Date.now().toString(36).slice(-4)}`;
      const backNode: StructureNode = {
        uid,
        semanticName: `BackBtn_${uid.slice(-4)}`,
        role: "action.ghost",
        layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
        children: [],
        supportedStates: ["default"],
        props: { label: "이전 화면으로" },
        actionBinding: { type: "system_utility", utility: "history_back" },
      };
      await mutate({
        action: "patch",
        actor: "user",
        stage: "stage1_structure",
        layer: "structure",
        patches: [
          { op: "add", path: `/nodes/${uid}`, value: backNode },
          {
            op: "replace",
            path: `/nodes/${scrRoot.uid}/children`,
            value: [...scrRoot.children, uid],
          },
        ],
      });
    };

    const fixConnectFromEntry = async (targetScreenId: string) => {
      const entryId = resolved.resolvedFlow.entryScreenId;
      const entryScreen = resolved.resolvedStructure.screens[entryId];
      const targetScreen = resolved.resolvedStructure.screens[targetScreenId];
      const entryRoot = entryScreen
        ? resolved.resolvedStructure.nodes[entryScreen.rootNodeUid]
        : undefined;
      if (!entryScreen || !targetScreen || !entryRoot) return;

      const uid = `node_nav_${Date.now().toString(36).slice(-4)}`;
      const edgeId = `edge_${entryId}_${targetScreenId}_${uid.slice(-3)}`.replace(
        /[^a-zA-Z0-9_]/g,
        "_",
      );
      const navNode: StructureNode = {
        uid,
        semanticName: `GoTo_${targetScreen.name}`,
        role: "action.secondary",
        layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
        children: [],
        supportedStates: ["default"],
        props: { label: `${targetScreen.name.replace(/Screen$/, "")} 보기` },
        actionBinding: { type: "navigate", edgeId },
      };
      const edge: FlowEdge = {
        edgeId,
        fromScreenId: entryId,
        toScreenId: targetScreenId,
        triggerUid: uid,
        triggerEvent: "onClick",
        kind: "conditional_branch",
        payloadContract: [],
      };
      await mutate({
        action: "patch",
        actor: "user",
        stage: "stage1_structure",
        layer: "structure",
        patches: [
          { op: "add", path: `/nodes/${uid}`, value: navNode },
          {
            op: "replace",
            path: `/nodes/${entryRoot.uid}/children`,
            value: [...entryRoot.children, uid],
          },
        ],
      });
      await mutate({
        action: "connect-edge",
        actor: "user",
        edge,
        rationale: "Connect unreachable page from entry screen",
      });
    };

    const screensMissingStates = allScreens
      .map((scr) => ({
        screen: scr,
        guard: analyzeScreenGuard(scr, resolved.resolvedStructure.nodes, diagnostics),
      }))
      .filter((item) => item.guard.missingFallbackStates.length > 0);

    return (
      <aside className="flex w-[280px] shrink-0 flex-col border-l border-[#343438] bg-[#242427] select-none">
        {renderModeSwitcher()}

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* AI 기능 빼먹음 감시 배너 */}
          <div
            className={`rounded-[6px] border p-3 space-y-2 ${
              diagnostics.length > 0
                ? "border-[#f24822]/50 bg-[#f24822]/10"
                : "border-[#14ae5c]/45 bg-[#14ae5c]/10"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-white">AI 기능 누락 감시판</span>
              <span
                className={`rounded-[3px] px-1.5 py-0.5 text-[10px] font-semibold ${
                  diagnostics.length > 0
                    ? "bg-[#f24822] text-white"
                    : "bg-[#14ae5c] text-neutral-950"
                }`}
              >
                {diagnostics.length > 0 ? `누락 ${diagnostics.length}건` : "누락 없음"}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-neutral-300">
              {diagnostics.length > 0
                ? "버튼 미연결·막다른 페이지·고립 화면을 실시간 감시해 AI가 기능을 빼먹지 못하게 막아요."
                : "모든 버튼·페이지 이동·복귀 동선이 유기적으로 연결되어 있어요."}
            </p>
          </div>

          {/* 발견된 누락 항목 원클릭 자동 수정 */}
          {diagnostics.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                즉시 보완 필요한 항목
              </div>
              {diagnostics.map((d, idx) => (
                <div
                  key={`${d.code}-${d.targetId ?? idx}`}
                  className="rounded-[5px] border border-[#f24822]/35 bg-[#1e1e1e] p-2.5 space-y-2 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[9px] text-[#fca5a5]">{d.code}</span>
                    {d.targetId && (
                      <span className="truncate max-w-[120px] font-mono text-[9px] text-neutral-400">
                        {d.targetId}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-neutral-200 leading-snug">{d.message}</div>
                  {d.code === "DEAD_INTERACTIVE_CONTROL" && d.targetId && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab("Canvas");
                          setSelectedNodeUid(d.targetId ?? null);
                          setWiringFromUid(d.targetId ?? null);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-[4px] bg-[#0d99ff] py-1 text-[10px] font-semibold text-white hover:bg-[#0c8ce9]"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>캔버스에서 연결</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          d.targetId &&
                          void bindNodeAction(d.targetId, {
                            type: "system_utility",
                            utility: "history_back",
                          })
                        }
                        className="rounded-[4px] border border-[#383838] bg-[#2c2c2c] px-2 py-1 text-[10px] text-neutral-200 hover:bg-[#383838]"
                      >
                        뒤로 연결
                      </button>
                    </div>
                  )}
                  {d.code === "DEAD_END_SCREEN" && d.targetId && (
                    <button
                      type="button"
                      onClick={() => d.targetId && void fixAddBackButton(d.targetId)}
                      className="w-full rounded-[4px] bg-[#0d99ff] py-1 text-[10px] font-semibold text-white hover:bg-[#0c8ce9]"
                    >
                      + 이전 화면 버튼 자동 추가
                    </button>
                  )}
                  {d.code === "UNREACHABLE_SCREEN" && d.targetId && (
                    <button
                      type="button"
                      onClick={() => d.targetId && void fixConnectFromEntry(d.targetId)}
                      className="w-full rounded-[4px] bg-[#0d99ff] py-1 text-[10px] font-semibold text-white hover:bg-[#0c8ce9]"
                    >
                      + 시작 화면에서 이동 링크 추가
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 예외 상태(loading / empty / error) 누락 체크 */}
          {screensMissingStates.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-[#383838]">
              <div className="text-[10px] font-semibold text-neutral-400">
                개발 예외 상태(로딩·빈 화면·오류) 커버 확인
              </div>
              {screensMissingStates.map(({ screen, guard }) => (
                <div
                  key={screen.screenId}
                  className="flex items-center justify-between gap-2 rounded-[5px] border border-[#383838] bg-[#1e1e1e] px-2.5 py-1.5 text-[10px]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-neutral-200">{screen.name}</div>
                    <div className="text-[9px] text-neutral-500">
                      미설정: {guard.missingFallbackStates.join(", ")}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void mutate({
                        action: "patch",
                        actor: "user",
                        stage: "stage1_structure",
                        layer: "structure",
                        patches: [
                          {
                            op: "replace",
                            path: `/nodes/${screen.rootNodeUid}/supportedStates`,
                            value: ["default", "loading", "empty", "error"],
                          },
                        ],
                      })
                    }
                    className="shrink-0 rounded-[4px] border border-[#0d99ff]/50 bg-[#0d99ff]/15 px-2 py-0.5 text-[10px] font-medium text-[#7cc4ff] hover:bg-[#0d99ff] hover:text-white"
                  >
                    전체 지원
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* 첫 방문자 리허설 */}
          <div className="pt-2 border-t border-[#383838] space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-200">
                <UserCheck className="h-3.5 w-3.5 text-[#14ae5c]" />
                <span>첫 방문자 동선 리허설</span>
              </span>
              <button
                type="button"
                onClick={runRehearsal}
                className="inline-flex items-center gap-1 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-0.5 text-[10px] text-neutral-300 hover:border-[#0d99ff] hover:text-white"
              >
                <Play className="h-2.5 w-2.5 text-[#14ae5c]" />
                <span>다시 점검</span>
              </button>
            </div>

            {rehearsalReport && (
              <>
                <div
                  data-testid="rehearsal-summary-card"
                  className={`rounded-[5px] border p-2.5 space-y-1 ${
                    rehearsalReport.overallStatus === "pass"
                      ? "border-[#14ae5c]/45 bg-[#14ae5c]/10"
                      : "border-[#f24822]/50 bg-[#f24822]/10"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-white">
                    <span>
                      {rehearsalReport.overallStatus === "pass"
                        ? "여정 통과 (막힘 없음)"
                        : "중간에 막히는 화면 있음"}
                    </span>
                    <span className="font-mono text-[10px] text-neutral-300">
                      {rehearsalReport.estimatedClicksToGoal ?? "-"}클릭
                    </span>
                  </div>
                  <p className="text-[10px] text-neutral-300">{rehearsalReport.summary}</p>
                </div>

                <div className="space-y-1.5">
                  {rehearsalReport.steps.map((step, i) => (
                    <div
                      key={step.screenId}
                      className="rounded-[5px] border border-[#383838] bg-[#1e1e1e] p-2 space-y-1 text-[11px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-neutral-100">
                          {i + 1}. {step.screenName}
                        </span>
                        {step.status === "blocked" ? (
                          <AlertCircle className="h-3 w-3 text-[#f24822]" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3 text-[#14ae5c]" />
                        )}
                      </div>
                      <p className="text-[10px] text-neutral-300 italic">{step.userThought}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </aside>
    );
  }

  // 탭 3: 빠른 테마 & 라이브 토큰 커스터마이저
  if (rightPanelMode === "theme") {
    const patchToken = (path: string, value: string) =>
      void mutate({
        action: "patch",
        actor: "user",
        stage: "stage2_tokens",
        layer: "tokens",
        variantId: activeVariantId,
        patches: [{ op: "replace", path, value }],
      });

    const otherVariants = workspace.project.variantIds.filter((vid) => vid !== activeVariantId);

    return (
      <aside className="flex w-[280px] shrink-0 flex-col border-l border-[#343438] bg-[#242427] select-none">
        {renderModeSwitcher()}

        <div className="flex-1 overflow-y-auto divide-y divide-[#383838] text-xs">
          <div className="p-3 space-y-2">
            <div className="text-[11px] font-semibold text-neutral-200">
              테마 프리셋 (선택 화면 즉시 적용)
            </div>
            <div className="space-y-1">
              {workspace.project.variantIds.map((vid) => {
                const v = workspace.variants[vid];
                const vTokens = extractThemeTokens(v);
                const active = vid === activeVariantId;
                return (
                  <button
                    key={vid}
                    type="button"
                    onClick={() => void mutate({ action: "set-active-variant", variantId: vid })}
                    className={`flex w-full items-center justify-between rounded-[5px] border px-2.5 py-2 text-left transition ${
                      active
                        ? "border-[#0d99ff] bg-[#0d99ff]/15 text-white"
                        : "border-[#383838] bg-[#1e1e1e] text-neutral-300 hover:border-neutral-500"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={{ backgroundColor: vTokens.brandPrimary }}
                        className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-white/20"
                      />
                      <span className="truncate font-medium">
                        {v?.$extensions["dev.strata"].variantName ?? vid}
                      </span>
                    </div>
                    {active && (
                      <span className="rounded-[3px] bg-[#0d99ff] px-1.5 py-0.2 text-[9px] font-semibold text-white">
                        적용중
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <form
              className="flex gap-1 pt-1"
              onSubmit={(e) => {
                e.preventDefault();
                const name = newVariantName.trim();
                if (!name) return;
                const variantId = `theme_${Date.now().toString(36).slice(-4)}`;
                void mutate({
                  action: "create-variant",
                  actor: "user",
                  variantId,
                  variantName: name,
                  baseVariantId: activeVariantId,
                }).then(() => mutate({ action: "set-active-variant", variantId }));
                setNewVariantName("");
              }}
            >
              <input
                value={newVariantName}
                onChange={(e) => setNewVariantName(e.target.value)}
                placeholder="새 테마 복제 (예: 다크 민트)"
                className="flex-1 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-[11px] text-white outline-none focus:border-[#0d99ff]"
              />
              <button
                type="submit"
                className="rounded-[4px] border border-[#383838] bg-[#2c2c2c] px-2 py-1 text-[10px] font-medium text-neutral-200 hover:border-[#0d99ff]"
              >
                + 복제
              </button>
            </form>
          </div>

          {/* 실시간 색상 · 모서리 · 서체 조절 */}
          <div className="p-3 space-y-2.5">
            <div className="text-[11px] font-semibold text-neutral-200">색상 · 둥글기 · 서체</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-neutral-400">포인트 컬러</span>
                <div className="flex items-center gap-1.5 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-1">
                  <input
                    type="color"
                    value={
                      themeTokens.brandPrimary.startsWith("#")
                        ? themeTokens.brandPrimary
                        : "#2563eb"
                    }
                    onChange={(e) => patchToken("/color/brand/primary/$value", e.target.value)}
                    className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-[10px] text-neutral-300">
                    {themeTokens.brandPrimary}
                  </span>
                </div>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-neutral-400">화면 바탕색</span>
                <div className="flex items-center gap-1.5 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-1">
                  <input
                    type="color"
                    value={themeTokens.canvasBg.startsWith("#") ? themeTokens.canvasBg : "#f8fafc"}
                    onChange={(e) => patchToken("/color/bg/canvas/$value", e.target.value)}
                    className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-[10px] text-neutral-300">
                    {themeTokens.canvasBg}
                  </span>
                </div>
              </label>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] text-neutral-400">모서리 둥글기 (radius.md)</span>
              <div className="grid grid-cols-4 gap-1">
                {["0px", "4px", "8px", "14px"].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => patchToken("/radius/md/$value", r)}
                    className={`rounded-[4px] border py-1 font-mono text-[10px] ${
                      themeTokens.radiusMd === r
                        ? "border-[#0d99ff] bg-[#0d99ff]/20 text-white font-semibold"
                        : "border-[#383838] bg-[#1e1e1e] text-neutral-400"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] text-neutral-400">기본 서체</span>
              <div className="grid grid-cols-2 gap-1">
                {[
                  { label: "모던 산스", val: "Inter, system-ui, sans-serif" },
                  { label: "에디토리얼 세리프", val: "Georgia, serif" },
                ].map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    onClick={() => patchToken("/typography/body/$value", f.val)}
                    className={`rounded-[4px] border px-2 py-1 text-[10px] ${
                      themeTokens.fontFamily === f.val
                        ? "border-[#0d99ff] bg-[#0d99ff]/20 text-white font-semibold"
                        : "border-[#383838] bg-[#1e1e1e] text-neutral-400"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 다른 테마에서 컴포넌트 스타일 부분 가져오기 */}
          {otherVariants.length > 0 && (
            <div className="p-3 space-y-2">
              <div className="text-[11px] font-semibold text-neutral-200">
                다른 테마 스타일 부분 가져오기
              </div>
              {otherVariants.map((fromVid) => {
                const vName =
                  workspace.variants[fromVid]?.$extensions["dev.strata"].variantName ?? fromVid;
                return (
                  <div
                    key={fromVid}
                    className="rounded-[5px] border border-[#383838] bg-[#1e1e1e] p-2.5 space-y-1.5"
                  >
                    <div className="text-[10px] font-medium text-neutral-400">
                      {vName} → 현재 테마
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {CHERRY_PICK_ROLES.map((item) => (
                        <button
                          key={item.role}
                          type="button"
                          data-testid={`cherry-pick-${fromVid}-${item.role}`}
                          onClick={() => void cherryPickRole(fromVid, activeVariantId, item.role)}
                          className="rounded-[4px] border border-[#383838] bg-[#2c2c2c] px-2 py-1 text-left text-[10px] text-neutral-200 hover:border-[#0d99ff] hover:text-white"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    );
  }

  // 탭 1: 개발자 친화 속성 Inspector + 설명 덧붙이기
  const selectedLock = selectedNode ? workspace.overrides.locks[selectedNode.uid] : undefined;
  const isInteractive = selectedNode ? INTERACTIVE_ROLES.has(selectedNode.role) : false;
  const overlaysOnActiveScreen = activeScreen
    ? Object.values(resolved.resolvedStructure.nodes).filter(
        (n) => n.role === "overlay.drawer" || n.role === "overlay.modal",
      )
    : [];

  return (
    <aside className="flex w-[280px] shrink-0 flex-col border-l border-[#343438] bg-[#242427] select-none">
      {renderModeSwitcher()}

      <div className="flex-1 overflow-y-auto divide-y divide-[#383838]">
        {/* 현재 화면 경로 및 개발 상태 지원 (항상 표시) */}
        {activeScreen && (
          <div className="p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-neutral-300">화면 라우트 · 상태</span>
              <span className="font-mono text-[10px] text-[#0d99ff]">{activeScreen.screenId}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                aria-label="화면 이름"
                value={draftScreenName}
                onChange={(e) => setDraftScreenName(e.target.value)}
                onBlur={() => {
                  const trimmed = draftScreenName.trim();
                  if (trimmed && trimmed !== activeScreen.name) {
                    void mutate({
                      action: "patch",
                      actor: "user",
                      stage: "stage1_structure",
                      layer: "structure",
                      patches: [
                        {
                          op: "replace",
                          path: `/screens/${activeScreen.screenId}/name`,
                          value: trimmed,
                        },
                      ],
                    });
                  }
                }}
                className="rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-[11px] text-white outline-none focus:border-[#0d99ff]"
              />
              <input
                aria-label="페이지 경로"
                value={draftRoute}
                onChange={(e) => setDraftRoute(e.target.value)}
                onBlur={() => {
                  const val = draftRoute.trim();
                  const route = val.startsWith("/") ? val : `/${val}`;
                  if (route !== activeScreen.route) {
                    void mutate({
                      action: "patch",
                      actor: "user",
                      stage: "stage1_structure",
                      layer: "structure",
                      patches: [
                        {
                          op: "replace",
                          path: `/screens/${activeScreen.screenId}/route`,
                          value: route,
                        },
                      ],
                    });
                  }
                }}
                className="rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-1 font-mono text-[11px] text-neutral-200 outline-none focus:border-[#0d99ff]"
              />
            </div>

            {rootNode && (
              <div className="space-y-1">
                <div className="text-[10px] text-neutral-400">
                  화면 예외 상태 정의 (AI 구현 필수)
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: "loading", label: "로딩중" },
                      { id: "empty", label: "빈화면" },
                      { id: "error", label: "오류" },
                    ] as const
                  ).map((st) => {
                    const enabled = rootNode.supportedStates.includes(st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          const next = enabled
                            ? rootNode.supportedStates.filter((s) => s !== st.id)
                            : [...rootNode.supportedStates, st.id];
                          void mutate({
                            action: "patch",
                            actor: "user",
                            stage: "stage1_structure",
                            layer: "structure",
                            patches: [
                              {
                                op: "replace",
                                path: `/nodes/${rootNode.uid}/supportedStates`,
                                value: next.length > 0 ? next : ["default"],
                              },
                            ],
                          });
                        }}
                        className={`rounded-[4px] border py-1 text-[10px] font-medium transition ${
                          enabled
                            ? "border-[#14ae5c]/60 bg-[#14ae5c]/15 text-[#34d399]"
                            : "border-[#383838] bg-[#1e1e1e] text-neutral-500 hover:text-neutral-300"
                        }`}
                      >
                        {enabled ? `✓ ${st.label}` : st.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {!selectedNode ? (
          <div className="p-3.5 text-[11px] text-neutral-400 leading-relaxed">
            캔버스의 <strong className="text-neutral-200">버튼·카드·입력칸</strong>을 클릭하면 동작
            연결, 텍스트, 예외 상태와 <strong className="text-neutral-200">설명 메모</strong>를 바로
            편집할 수 있어요. (글자는 더블클릭으로 즉시 수정!)
          </div>
        ) : (
          <div className="divide-y divide-[#383838] text-xs">
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Hash className="h-3.5 w-3.5 shrink-0 text-[#0d99ff]" />
                  <span className="truncate text-[13px] font-semibold text-white">
                    {getNodeFriendlyLabel(selectedNode)}
                  </span>
                </div>
                <button
                  type="button"
                  title="잠금 토글"
                  onClick={() => void toggleNodeLock(selectedNode.uid, selectedLock?.scope)}
                  className={`inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-[10px] transition ${
                    selectedLock
                      ? "border-[#ffa629]/50 bg-[#ffa629]/15 text-[#ffa629]"
                      : "border-[#383838] bg-[#1e1e1e] text-neutral-400 hover:text-white"
                  }`}
                >
                  <Lock className="h-2.5 w-2.5" />
                  <span>
                    {selectedLock
                      ? selectedLock.scope === "full"
                        ? "전체 잠금"
                        : "구조 잠금"
                      : "잠금"}
                  </span>
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-neutral-400">
                <span>역할</span>
                <span className="font-medium text-neutral-200">
                  {ROLE_KO_LABELS[selectedNode.role] ?? selectedNode.role}
                </span>
              </div>
            </div>

            {editableTextKey && (
              <div className="p-3 space-y-2">
                <span className="text-[11px] font-semibold text-neutral-300">
                  화면에 보이는 글자
                </span>
                <div className="flex gap-1.5">
                  <input
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    className="flex-1 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2.5 py-1 text-xs text-white outline-none focus:border-[#0d99ff]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void mutate({
                        action: "patch",
                        actor: "user",
                        stage: "stage1_structure",
                        layer: "structure",
                        patches: [
                          {
                            op: "replace",
                            path: `/nodes/${selectedNode.uid}/props/${editableTextKey}`,
                            value: draftText,
                          },
                        ],
                      })
                    }
                    className="rounded-[4px] bg-[#0d99ff] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0c8ce9]"
                  >
                    적용
                  </button>
                </div>
              </div>
            )}

            {isInteractive && (
              <div className="p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-neutral-300">버튼 동작 연결</span>
                  <Zap className="h-3 w-3 text-[#0d99ff]" />
                </div>

                <div className="rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2.5 py-2 text-[11px] text-neutral-200">
                  {getActionFriendlySummary(selectedNode)}
                </div>

                {/* 캔버스 클릭 연결 */}
                <button
                  type="button"
                  onClick={() => setWiringFromUid(selectedNode.uid)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[4px] bg-[#0d99ff] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0c8ce9] transition"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>캔버스에서 이동할 화면 찍기</span>
                </button>

                {/* 빠른 화면 이동 지정 */}
                {activeScreen && allScreens.length > 1 && (
                  <div className="flex gap-1">
                    <select
                      aria-label="이동할 화면"
                      value={navTargetScreenId}
                      onChange={(e) => setNavTargetScreenId(e.target.value)}
                      className="flex-1 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 py-1 text-[11px] text-neutral-200 outline-none focus:border-[#0d99ff]"
                    >
                      <option value="">화면 선택...</option>
                      {allScreens
                        .filter((s) => s.screenId !== activeScreen.screenId)
                        .map((s) => (
                          <option key={s.screenId} value={s.screenId}>
                            {s.name} ({s.route})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!navTargetScreenId}
                      onClick={() => {
                        if (!navTargetScreenId || !activeScreen) return;
                        const edgeId =
                          `edge_${activeScreen.screenId}_to_${navTargetScreenId}_${selectedNode.uid.slice(-4)}`.replace(
                            /[^a-zA-Z0-9_]/g,
                            "_",
                          );
                        void mutate({
                          action: "connect-edge",
                          actor: "user",
                          edge: {
                            edgeId,
                            fromScreenId: activeScreen.screenId,
                            toScreenId: navTargetScreenId,
                            triggerUid: selectedNode.uid,
                            triggerEvent: "onClick",
                            kind: "primary_flow",
                            payloadContract: [],
                          } satisfies FlowEdge,
                        }).then(() =>
                          bindNodeAction(selectedNode.uid, { type: "navigate", edgeId }),
                        );
                      }}
                      className="rounded-[4px] border border-[#383838] bg-[#2c2c2c] px-2.5 py-1 text-[11px] font-medium text-neutral-200 hover:border-[#0d99ff] disabled:opacity-40"
                    >
                      연결
                    </button>
                  </div>
                )}

                {overlaysOnActiveScreen[0] &&
                  (() => {
                    const ov = overlaysOnActiveScreen[0];
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          void bindNodeAction(selectedNode.uid, {
                            type: "ui_state",
                            targetUid: ov.uid,
                            toState: "open",
                          });
                        }}
                        className="w-full rounded-[4px] border border-[#14ae5c]/45 bg-[#14ae5c]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#34d399] hover:bg-[#14ae5c]/20"
                      >
                        ◫ 서랍창 열기 연결 ({getNodeFriendlyLabel(ov)})
                      </button>
                    );
                  })()}

                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    data-testid="bind-history-back"
                    onClick={() => {
                      const binding: ActionBinding = {
                        type: "system_utility",
                        utility: "history_back",
                      };
                      void bindNodeAction(selectedNode.uid, binding);
                    }}
                    className="w-full rounded-[4px] border border-[#383838] bg-[#2c2c2c] px-2.5 py-1.5 text-[11px] font-medium text-neutral-200 hover:border-[#0d99ff]"
                  >
                    ↶ 뒤로 가기 동작 연결
                  </button>
                  <button
                    type="button"
                    onClick={() => void mutate({ action: "reset-to-ai", uid: selectedNode.uid })}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2.5 py-1.5 text-[11px] text-neutral-300 hover:bg-[#383838]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>AI 추천안으로 되돌리기</span>
                  </button>
                </div>
              </div>
            )}

            {!selectedLock && selectedNode.role !== "layout.page" && (
              <div className="p-3">
                <button
                  type="button"
                  onClick={() => {
                    void mutate({ action: "remove-node", uid: selectedNode.uid });
                    setSelectedNodeUid(null);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[4px] border border-[#f24822]/40 bg-[#f24822]/10 px-2.5 py-1.5 text-[11px] text-[#ff8b73] hover:bg-[#f24822]/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>이 요소 삭제</span>
                </button>
              </div>
            )}
          </div>
        )}

        {activeScreen && (
          <AnnotationComposer
            activeScreenId={activeScreen.screenId}
            activeScreenName={activeScreen.name}
            selectedNodeUid={selectedNodeUid}
            selectedNodeLabel={selectedNode ? getNodeFriendlyLabel(selectedNode) : null}
          />
        )}
      </div>
    </aside>
  );
}
