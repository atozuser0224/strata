import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Layers,
  LayoutGrid,
  Redo2,
  Sparkles,
  Undo2,
} from "lucide-react";
import { type PreviewState, type StudioTab, useStudioStore } from "../store";

const TABS: Array<{ id: StudioTab; label: string; icon: "canvas" | "code" }> = [
  { id: "Canvas", label: "통합 캔버스", icon: "canvas" },
  { id: "Export", label: "코드 · 계약", icon: "code" },
];

const STATES: Array<{ id: PreviewState; label: string }> = [
  { id: "default", label: "상태: 기본" },
  { id: "loading", label: "상태: 로딩중" },
  { id: "empty", label: "상태: 비어있음" },
  { id: "error", label: "상태: 오류" },
];

export function TopBar() {
  const {
    workspace,
    diagnostics,
    activeTab,
    setActiveTab,
    previewState,
    setPreviewState,
    wsConnected,
    conflictDrawerOpen,
    setConflictDrawerOpen,
    briefModalOpen,
    setBriefModalOpen,
    setRightPanelMode,
    mutate,
  } = useStudioStore();

  const pendingCount =
    workspace?.overrides.pendingSuggestions.filter((s) => s.status === "pending").length ?? 0;
  const issueCount = diagnostics.length;

  return (
    <header className="flex h-11 shrink-0 items-center justify-between border-b border-[#383838] bg-[#2c2c2c] px-3 text-xs select-none">
      {/* 좌측: 앱 마크, 프로젝트, 저장 상태 */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] bg-[#0d99ff] text-white">
          <Layers className="h-3.5 w-3.5 stroke-[2.2]" />
        </div>
        <span className="font-semibold tracking-tight text-white">STRATA</span>
        {workspace && (
          <div className="hidden md:flex items-center gap-1.5 text-[11px] text-neutral-400 min-w-0">
            <span className="text-neutral-600">/</span>
            <span className="truncate max-w-[160px] text-neutral-200 font-medium">
              {workspace.project.name}
            </span>
          </div>
        )}
        <span
          title={wsConnected ? "실시간 자동저장 연결됨" : "오프라인"}
          className={`ml-0.5 h-1.5 w-1.5 shrink-0 rounded-[2px] ${
            wsConnected ? "bg-[#14ae5c]" : "bg-neutral-500"
          }`}
        />
        <button
          type="button"
          data-testid="open-brief-btn"
          onClick={() => setBriefModalOpen(!briefModalOpen)}
          className={`ml-1 hidden sm:inline-flex h-6 items-center gap-1 rounded-[4px] border px-2 text-[11px] font-medium transition ${
            briefModalOpen
              ? "border-[#0d99ff] bg-[#0d99ff]/15 text-[#7cc4ff]"
              : "border-[#383838] bg-[#1e1e1e] text-neutral-300 hover:border-neutral-500 hover:text-white"
          }`}
        >
          <Sparkles className="h-3 w-3 text-[#0d99ff]" />
          <span>새 앱 스케치</span>
        </button>
      </div>

      {/* 중앙: 2개 핵심 뷰 전환 */}
      <nav
        className="flex items-center gap-0.5 rounded-[6px] border border-[#383838] bg-[#1e1e1e] p-0.5"
        aria-label="작업 뷰 전환"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 rounded-[4px] px-3 py-1 text-[11px] font-medium transition ${
                isActive
                  ? "bg-[#383838] text-white"
                  : "text-neutral-400 hover:bg-[#2c2c2c] hover:text-neutral-200"
              }`}
            >
              {tab.icon === "canvas" ? (
                <LayoutGrid className="h-3.5 w-3.5 text-[#0d99ff]" />
              ) : (
                <Code2 className="h-3.5 w-3.5 text-[#14ae5c]" />
              )}
              <span>{tab.label}</span>
              {tab.id === "Export" && (
                <span
                  className={`rounded-[3px] px-1.5 py-0.2 font-mono text-[9px] font-semibold ${
                    issueCount === 0
                      ? "bg-[#14ae5c]/20 text-[#34d399]"
                      : "bg-[#f24822]/20 text-[#fca5a5]"
                  }`}
                >
                  {issueCount === 0 ? "정상" : `${issueCount}건`}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* 우측: 실행취소, 테마, 상태, 누락 감시, AI 제안 */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-0.5 border-r border-[#383838] pr-1.5">
          <button
            type="button"
            title="되돌리기"
            onClick={() => void mutate({ action: "undo" })}
            className="flex h-6 w-6 items-center justify-center rounded-[4px] text-neutral-400 hover:bg-[#383838] hover:text-white"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="다시 실행"
            onClick={() => void mutate({ action: "redo" })}
            className="flex h-6 w-6 items-center justify-center rounded-[4px] text-neutral-400 hover:bg-[#383838] hover:text-white"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {workspace && (
          <select
            aria-label="선택 화면 테마"
            data-testid="topbar-variant-select"
            value={workspace.project.activeVariantId}
            onChange={(e) =>
              void mutate({ action: "set-active-variant", variantId: e.target.value })
            }
            className="h-6 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 text-[11px] text-neutral-200 outline-none focus:border-[#0d99ff]"
          >
            {workspace.project.variantIds.map((vid) => {
              const vName = workspace.variants[vid]?.$extensions["dev.strata"].variantName ?? vid;
              return (
                <option key={vid} value={vid}>
                  테마: {vName}
                </option>
              );
            })}
          </select>
        )}

        <select
          aria-label="미리보기 상태"
          data-testid="topbar-state-select"
          value={previewState}
          onChange={(e) => setPreviewState(e.target.value as PreviewState)}
          className="hidden xl:block h-6 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2 text-[11px] text-neutral-300 outline-none focus:border-[#0d99ff]"
        >
          {STATES.map((st) => (
            <option key={st.id} value={st.id}>
              {st.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          data-testid="topbar-guard-btn"
          onClick={() => {
            setActiveTab("Canvas");
            setRightPanelMode("guard");
          }}
          className={`flex h-6 items-center gap-1 rounded-[4px] border px-2 text-[11px] font-medium transition ${
            issueCount > 0
              ? "border-[#f24822]/60 bg-[#f24822]/15 text-[#fca5a5] hover:bg-[#f24822]/25"
              : "border-[#14ae5c]/50 bg-[#14ae5c]/15 text-[#34d399]"
          }`}
        >
          {issueCount > 0 ? (
            <>
              <AlertTriangle className="h-3 w-3" />
              <span>누락 {issueCount}</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-3 w-3" />
              <span>누락 0</span>
            </>
          )}
        </button>

        <button
          type="button"
          data-testid="suggestions-btn"
          onClick={() => setConflictDrawerOpen(!conflictDrawerOpen)}
          className={`flex h-6 items-center gap-1 rounded-[4px] border px-2 text-[11px] font-medium transition ${
            pendingCount > 0
              ? "border-[#f59e0b]/60 bg-[#f59e0b]/15 text-[#fbbf24]"
              : "border-[#383838] bg-[#1e1e1e] text-neutral-300 hover:border-neutral-500 hover:text-white"
          }`}
        >
          <span>AI 제안 ({pendingCount})</span>
        </button>
      </div>
    </header>
  );
}
