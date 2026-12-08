import type { AnnotationCategory, Role, StructureNode } from "@strata-ui/ir-schema";

export const ANNOTATION_META: Record<
  AnnotationCategory,
  { label: string; border: string; badge: string; dot: string; presets: string[] }
> = {
  purpose: {
    label: "목적 · 의도",
    border: "border-[#0d99ff]/50 bg-[#0d99ff]/10",
    badge: "bg-[#0d99ff] text-white",
    dot: "bg-[#0d99ff]",
    presets: [
      "첫 화면에서 핵심 가치 3초 안에 전달",
      "사용자가 가장 먼저 눌러야 할 주 동선",
      "진행 전 꼭 확인해야 하는 요약 화면",
    ],
  },
  ux_note: {
    label: "사용자 경험",
    border: "border-[#14ae5c]/45 bg-[#14ae5c]/10",
    badge: "bg-[#14ae5c] text-neutral-950",
    dot: "bg-[#14ae5c]",
    presets: [
      "망설이지 않고 바로 누를 수 있게 여백 확보",
      "불안감을 줄이는 안심 문구를 바로 아래 배치",
      "모바일에서도 엄지로 닿기 쉬운 위치 유지",
    ],
  },
  behavior: {
    label: "동작 · 예외",
    border: "border-[#ffa629]/50 bg-[#ffa629]/12",
    badge: "bg-[#ffa629] text-neutral-950",
    dot: "bg-[#ffa629]",
    presets: [
      "비어 있을 때 예시 데이터와 안내 문구 표시",
      "로딩 중 중복 클릭 방지 스켈레톤 노출",
      "오류 시 원인과 다시 시도 버튼 함께 제공",
    ],
  },
  copy_note: {
    label: "문구 · 톤",
    border: "border-neutral-500/50 bg-[#252525]",
    badge: "bg-neutral-200 text-neutral-900",
    dot: "bg-neutral-300",
    presets: [
      "비개발자도 한눈에 이해하는 쉬운 해요체",
      "전문 용어·영어 약어 없이 한국어 표현 사용",
      "버튼 문구는 행동 결과가 바로 떠오르게 짧게",
    ],
  },
};

export const ROLE_KO_LABELS: Record<Role, string> = {
  "layout.page": "화면 전체 틀",
  "layout.section": "구역 묶음",
  "layout.row": "가로 줄 묶음",
  "layout.grid": "카드 격자 배치",
  "navigation.top": "상단 메뉴 바",
  "navigation.sidebar": "왼쪽 메뉴 바",
  "navigation.tabs": "상단 탭 메뉴",
  "content.hero": "메인 소개 배너",
  "content.card": "정보 카드",
  "content.list": "목록 리스트",
  "content.detail": "상세 본문",
  "action.primary": "핵심 버튼",
  "action.secondary": "보조 버튼",
  "action.ghost": "작은 링크 버튼",
  "input.submit": "완료·제출 버튼",
  "input.text": "글자 입력칸",
  "input.select": "선택 드롭다운",
  "feedback.banner": "안내·경고 배너",
  "feedback.toast": "잠깐 뜨는 알림",
  "overlay.modal": "중앙 팝업창",
  "overlay.drawer": "옆에서 열리는 서랍창",
};

export function getNodeFriendlyLabel(node: StructureNode): string {
  const props = node.props ?? {};
  if (typeof props.label === "string" && props.label.trim()) return props.label;
  if (typeof props.headline === "string" && props.headline.trim()) return props.headline;
  if (typeof props.title === "string" && props.title.trim()) return props.title;
  return ROLE_KO_LABELS[node.role] ?? node.semanticName;
}

export function getActionFriendlySummary(node: StructureNode): string {
  const b = node.actionBinding;
  if (!b) return "일반 표시 요소";
  switch (b.type) {
    case "navigate":
      return "다른 화면으로 이동";
    case "ui_state":
      return "화면 요소 상태 열기/전환";
    case "domain_command":
      return `기능 실행 (${b.commandName})`;
    case "system_utility":
      if (b.utility === "history_back") return "이전 화면으로 돌아가기";
      if (b.utility === "dismiss_overlay") return "열린 팝업/서랍 닫기";
      if (b.utility === "external_url") return "외부 링크 열기";
      return "내용 복사하기";
    case "unbound":
      return "동작 미연결 (연결 필요)";
  }
}
