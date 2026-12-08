import { INTERVIEW_ROUNDS, type InterviewAnswers } from "@strata-ui/patch-engine";
import { Sparkles, X } from "lucide-react";
import { useState } from "react";
import { useStudioStore } from "../store";

export function BriefSketchModal() {
  const {
    workspace,
    briefModalOpen,
    setBriefModalOpen,
    interviewAnswers,
    setInterviewAnswer,
    mutate,
  } = useStudioStore();
  const [appPrompt, setAppPrompt] = useState("");
  const [building, setBuilding] = useState(false);

  if (!briefModalOpen || !workspace) return null;

  const isInterviewReady = Boolean(interviewAnswers.purpose && interviewAnswers.firstImpression);

  const handleGenerateFromPrompt = async () => {
    const clean = appPrompt.trim();
    if (!clean || building) return;
    setBuilding(true);
    try {
      await mutate({ action: "generate-blueprint", prompt: clean });
      setAppPrompt("");
      setBriefModalOpen(false);
    } finally {
      setBuilding(false);
    }
  };

  const handleGenerateFromInterview = async () => {
    if (!interviewAnswers.purpose || !interviewAnswers.firstImpression || building) return;
    setBuilding(true);
    try {
      const fullAnswers: InterviewAnswers = {
        appName: interviewAnswers.appName?.trim() || workspace.project.name || "Minimal App",
        purpose: interviewAnswers.purpose,
        firstImpression: interviewAnswers.firstImpression,
        journeyDepth: interviewAnswers.journeyDepth ?? "three_step",
        frictionDefense: interviewAnswers.frictionDefense ?? "preview_drawer",
        toneStyle: interviewAnswers.toneStyle ?? "modern_clean",
      };
      await mutate({ action: "generate-from-interview", answers: fullAnswers });
      setBriefModalOpen(false);
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-2xl rounded-[8px] border border-[#383838] bg-[#242427] shadow-2xl overflow-hidden">
        <div className="flex h-11 items-center justify-between border-b border-[#383838] bg-[#2c2c2c] px-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Sparkles className="h-3.5 w-3.5 text-[#0d99ff]" />
            <span>새 앱 멀티페이지 뼈대 스케치하기</span>
          </div>
          <button
            type="button"
            onClick={() => setBriefModalOpen(false)}
            className="rounded-[4px] p-1 text-neutral-400 hover:bg-[#383838] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[78vh] overflow-y-auto p-5 space-y-5 text-xs">
          <div className="space-y-2 rounded-[6px] border border-[#0d99ff]/40 bg-[#1e1e1e] p-3.5">
            <div className="font-semibold text-white">한 줄로 앱 설명해서 바로 화면 펼치기</div>
            <div className="flex gap-2">
              <input
                data-testid="app-prompt-input"
                value={appPrompt}
                onChange={(e) => setAppPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleGenerateFromPrompt();
                  }
                }}
                placeholder="예: AI 콜센터 고객 상담 및 실시간 예약 관리 대시보드"
                className="flex-1 rounded-[4px] border border-[#383838] bg-[#2c2c2c] px-3 py-1.5 text-xs text-white placeholder-neutral-500 outline-none focus:border-[#0d99ff]"
              />
              <button
                type="button"
                data-testid="generate-blueprint-btn"
                disabled={!appPrompt.trim() || building}
                onClick={() => void handleGenerateFromPrompt()}
                className="rounded-[4px] bg-[#0d99ff] px-3.5 py-1.5 font-semibold text-white hover:bg-[#0c8ce9] disabled:opacity-40"
              >
                {building ? "생성중..." : "화면 생성"}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-neutral-200">선택형 빠른 설계 (선택 사항)</span>
              <input
                value={interviewAnswers.appName ?? ""}
                onChange={(e) => setInterviewAnswer("appName", e.target.value)}
                placeholder="앱 이름 입력 (선택)"
                className="w-44 rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-2.5 py-1 text-[11px] text-white outline-none focus:border-[#0d99ff]"
              />
            </div>

            {INTERVIEW_ROUNDS.map((round) => {
              const selectedOpt = interviewAnswers[round.id];
              return (
                <div
                  key={round.id}
                  className="rounded-[6px] border border-[#383838] bg-[#1e1e1e] p-3 space-y-2"
                >
                  <div className="font-medium text-neutral-200">{round.question}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {round.options.map((opt) => {
                      const active = selectedOpt === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`interview-opt-${opt.id}`}
                          onClick={() => setInterviewAnswer(round.id, opt.id)}
                          className={`rounded-[4px] border px-2.5 py-1.5 text-left transition ${
                            active
                              ? "border-[#0d99ff] bg-[#0d99ff]/15 text-white font-semibold"
                              : "border-[#383838] bg-[#242427] text-neutral-300 hover:border-neutral-500"
                          }`}
                        >
                          <div className="text-[11px]">{opt.label}</div>
                          <div className="text-[10px] text-neutral-400 truncate">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBriefModalOpen(false)}
                className="rounded-[4px] border border-[#383838] bg-[#1e1e1e] px-3 py-1.5 text-neutral-300 hover:bg-[#383838]"
              >
                닫기
              </button>
              <button
                type="button"
                data-testid="build-from-interview-btn"
                disabled={!isInterviewReady || building}
                onClick={() => void handleGenerateFromInterview()}
                className="rounded-[4px] bg-[#14ae5c] px-4 py-1.5 font-semibold text-neutral-950 hover:bg-[#16c267] disabled:opacity-40"
              >
                선택한 조건으로 화면 구성하기
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
