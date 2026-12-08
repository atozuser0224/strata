import { INTERACTIVE_ROLES } from "@strata-ui/ir-schema";
import { AlertTriangle, Check, CheckCircle2, Code2, Copy, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { getActionFriendlySummary } from "../ko-labels";
import { analyzeScreenGuard, collectScreenNodeSet, orderScreensByFlow } from "../sketch-helpers";
import { useStudioStore } from "../store";

export function CodeExportView() {
  const {
    workspace,
    resolved,
    diagnostics,
    exportResult,
    runExport,
    setActiveTab,
    setSelectedNodeUid,
    setRightPanelMode,
    mutate,
  } = useStudioStore();
  const [exportPreviewFile, setExportPreviewFile] = useState<
    "DESIGN.md" | "tokens.css" | "tailwind.theme.css" | "contract.resolved.json"
  >("DESIGN.md");
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  if (!workspace || !resolved) return null;

  const screensList = orderScreensByFlow(
    Object.values(resolved.resolvedStructure.screens),
    Object.values(resolved.resolvedFlow.edges),
    resolved.resolvedFlow.entryScreenId,
  );
  const nodesMap = resolved.resolvedStructure.nodes;
  const unboundDiags = diagnostics.filter((d) => d.code === "DEAD_INTERACTIVE_CONTROL");
  const isBlocked = exportResult.status === "blocked" || unboundDiags.length > 0;

  return (
    <main className="strata-canvas flex flex-1 flex-col overflow-hidden">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#343438] bg-[#242427]/90 px-4 text-xs">
        <div className="flex items-center gap-2">
          <Code2 className="h-3.5 w-3.5 text-[#14ae5c]" />
          <span className="font-semibold text-white">개발 라우트 계약 & 코드 내보내기</span>
        </div>
        <span className="text-[11px] text-neutral-400">
          출력 경로: <code className="font-mono text-neutral-200">.strata/dist/</code>
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-4xl space-y-5">
          {/* 라우트 · 기능 완성도 개발자 계약 테이블 */}
          <div className="rounded-[6px] border border-[#383838] bg-[#242427] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#383838] bg-[#2c2c2c] px-4 py-2.5 text-xs">
              <span className="font-semibold text-white">
                페이지별 라우트 & 기능 누락 검증표 ({screensList.length}개 라우트)
              </span>
              <span className="text-[11px] text-neutral-400">
                모든 페이지·버튼·예외상태가 실제 코드 계약으로 동기화됩니다
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-[#383838] bg-[#1e1e1e] text-neutral-400">
                  <tr>
                    <th className="px-3.5 py-2 font-medium">경로 (Route)</th>
                    <th className="px-3.5 py-2 font-medium">화면 이름</th>
                    <th className="px-3.5 py-2 font-medium">버튼 / 핸들러 연결</th>
                    <th className="px-3.5 py-2 font-medium">지원 상태</th>
                    <th className="px-3.5 py-2 font-medium">누락 검증</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#343438]">
                  {screensList.map((scr) => {
                    const uids = collectScreenNodeSet(scr.rootNodeUid, nodesMap);
                    const interactiveNodes = [...uids]
                      .map((uid) => nodesMap[uid])
                      .filter((n): n is NonNullable<typeof n> =>
                        Boolean(n && INTERACTIVE_ROLES.has(n.role)),
                      );
                    const guard = analyzeScreenGuard(scr, nodesMap, diagnostics);
                    const root = nodesMap[scr.rootNodeUid];
                    const hasIssue =
                      guard.unboundButtonUids.length > 0 || guard.isDeadEnd || guard.isUnreachable;

                    return (
                      <tr key={scr.screenId} className="hover:bg-[#2c2c2c]/60">
                        <td className="px-3.5 py-2.5 font-mono text-[#7cc4ff]">{scr.route}</td>
                        <td className="px-3.5 py-2.5 font-medium text-white">
                          <button
                            type="button"
                            onClick={() => {
                              void mutate({ action: "set-active-screen", screenId: scr.screenId });
                              setActiveTab("Canvas");
                            }}
                            className="hover:underline text-left"
                          >
                            {scr.name}
                          </button>
                        </td>
                        <td className="px-3.5 py-2.5 text-neutral-300">
                          {interactiveNodes.length === 0 ? (
                            <span className="text-neutral-500">버튼 없음</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {interactiveNodes.map((btn) => {
                                const unbound =
                                  !btn.actionBinding || btn.actionBinding.type === "unbound";
                                return (
                                  <button
                                    key={btn.uid}
                                    type="button"
                                    onClick={() => {
                                      void mutate({
                                        action: "set-active-screen",
                                        screenId: scr.screenId,
                                      });
                                      setSelectedNodeUid(btn.uid);
                                      setActiveTab("Canvas");
                                    }}
                                    title={getActionFriendlySummary(btn)}
                                    className={`rounded-[3px] px-1.5 py-0.5 text-[10px] font-medium ${
                                      unbound
                                        ? "bg-[#f24822] text-white"
                                        : "border border-[#383838] bg-[#1e1e1e] text-neutral-200 hover:border-[#0d99ff]"
                                    }`}
                                  >
                                    {String(btn.props?.label ?? btn.semanticName)}
                                    {unbound ? " (미연결)" : ""}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[10px] text-neutral-400">
                          {(root?.supportedStates ?? ["default"]).join(", ")}
                        </td>
                        <td className="px-3.5 py-2.5">
                          {hasIssue ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab("Canvas");
                                setRightPanelMode("guard");
                              }}
                              className="inline-flex items-center gap-1 rounded-[3px] bg-[#f24822]/20 px-2 py-0.5 text-[10px] font-semibold text-[#fca5a5] hover:bg-[#f24822]/30"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              <span>보완 필요</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#14ae5c]/15 px-2 py-0.5 text-[10px] font-semibold text-[#34d399]">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>정상</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 내보내기 제어 및 차단 가드 */}
          <div className="flex items-center justify-between rounded-[6px] border border-[#383838] bg-[#2c2c2c] p-4">
            <div className="space-y-1">
              <div className="text-sm font-semibold text-white">
                DESIGN.md & CSS 디자인 토큰 내보내기
              </div>
              <div className="text-xs text-neutral-400">
                현재 테마:{" "}
                <strong className="text-neutral-200">
                  {resolved.resolvedVariant.$extensions["dev.strata"].variantName}
                </strong>{" "}
                · 잠금 규칙 {Object.keys(workspace.overrides.locks).length}개 · 설명 메모{" "}
                {(workspace.overrides.annotations ?? []).length}개
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isBlocked && (
                <button
                  type="button"
                  onClick={() => void runExport(true)}
                  className="rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-3 py-1.5 text-xs font-medium text-neutral-200 hover:bg-[#383838]"
                >
                  초안 강제 생성
                </button>
              )}
              <button
                type="button"
                data-testid="export-btn"
                onClick={() => void runExport(false)}
                className="rounded-[4px] bg-[#0d99ff] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c8ce9] transition"
              >
                코드 계약 내보내기
              </button>
            </div>
          </div>

          {isBlocked && (
            <div
              data-testid="export-blocked-alert"
              className="rounded-[6px] border border-[#f24822]/50 bg-[#f24822]/10 p-4 text-xs space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-[#ff8b73]">
                  <ShieldAlert className="h-4 w-4" />
                  <span>내보내기 차단됨 — 아직 연결되지 않은 버튼/기능이 있어요</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("Canvas");
                    setRightPanelMode("guard");
                  }}
                  className="rounded-[4px] bg-[#f24822] px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  누락 감시판에서 수정
                </button>
              </div>
              <p className="text-neutral-300">
                연결되지 않은 버튼을 방치하면 AI가 빈 껍데기 버튼이나 가짜 동작을 만들어 버립니다.
                모든 버튼을 연결한 뒤 다시 시도해 주세요.
              </p>
              {unboundDiags.map((d) => (
                <div
                  key={d.targetId ?? d.message}
                  className="rounded-[4px] border border-[#f24822]/30 bg-[#1e1e1e] px-3 py-1.5 font-mono text-[11px] text-[#ff8b73]"
                >
                  {d.targetId}: {d.message}
                </div>
              ))}
            </div>
          )}

          {exportResult.status === "exported" && (
            <div className="rounded-[6px] border border-[#14ae5c]/45 bg-[#14ae5c]/10 p-4 text-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-[#14ae5c]">
                  <Check className="h-4 w-4" />
                  <span>디자인 내보내기 완료!</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const promptText =
                      "다음 Strata 디자인 계약 파일을 읽고 그대로 구현해 주세요:\n- .strata/dist/DESIGN.md (화면 구성, 버튼 동작 연결, 예외 상태 규칙, 잠금 기준)\n- .strata/dist/tokens.css (색상, 간격, 글꼴 변수)\n- .strata/dist/tailwind.theme.css (Tailwind 테마)\n- .strata/dist/contract.resolved.json (화면·동선·잠금 통합 명세)\n\nDESIGN.md에 적힌 모든 페이지, 버튼 동작, 잠금 요소와 설명 메모를 누락 없이 반영해 주세요.";
                    void navigator.clipboard?.writeText(promptText);
                    setCopiedPrompt(true);
                    setTimeout(() => setCopiedPrompt(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#14ae5c] px-3 py-1.5 text-[11px] font-semibold text-neutral-950 hover:bg-[#16c267] transition"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>복사 완료!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>AI 구현 프롬프트 복사</span>
                    </>
                  )}
                </button>
              </div>

              {exportResult.files && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        "DESIGN.md",
                        "tokens.css",
                        "tailwind.theme.css",
                        "contract.resolved.json",
                      ] as const
                    ).map((fname) => (
                      <button
                        key={fname}
                        type="button"
                        onClick={() => setExportPreviewFile(fname)}
                        className={`rounded-[4px] px-2.5 py-1 font-mono text-[11px] transition ${
                          exportPreviewFile === fname
                            ? "bg-[#0d99ff] text-white font-semibold"
                            : "bg-[#1e1e1e] text-neutral-400 hover:text-white"
                        }`}
                      >
                        {fname}
                      </button>
                    ))}
                  </div>
                  <pre className="max-h-72 overflow-auto rounded-[4px] border border-[#383838] bg-[#1e1e1e] p-3 font-mono text-[11px] text-neutral-300">
                    {exportResult.files[exportPreviewFile] ?? ""}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
