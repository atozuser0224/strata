import type { FlowFile, QuestionCard, StructureFile, StructureNode } from "@strata-ui/ir-schema";

export interface AppBlueprintResult {
  projectName: string;
  summary: string;
  structure: StructureFile;
  flow: FlowFile;
  questions: QuestionCard[];
}

function makeNavNode(
  uid: string,
  semanticName: string,
  title: string,
  ctaUid: string,
): StructureNode {
  return {
    uid,
    semanticName,
    role: "navigation.top",
    layout: {
      type: "flex",
      direction: "row",
      gapToken: "spacing.md",
      justify: "between",
      align: "center",
    },
    children: [ctaUid],
    supportedStates: ["default"],
    props: { title },
  };
}

export function generateAppBlueprint(rawPrompt: string): AppBlueprintResult {
  const prompt = rawPrompt.trim();
  const lower = prompt.toLowerCase();

  const isBooking = /예약|병원|클리닉|미용실|상담|일정|캘린더|booking|clinic|salon|calendar/.test(
    lower,
  );
  const isDashboard = /대시보드|관리|정산|통계|매출|분석|어드민|admin|dashboard|analytics|crm/.test(
    lower,
  );
  const isCommunity = /커뮤니티|게시판|리뷰|블로그|피드|sns|모임|forum|community|review/.test(
    lower,
  );

  if (isBooking) {
    const projectName = prompt.slice(0, 24) || "스마트 예약 앱";
    return {
      projectName,
      summary:
        "서비스 소개 → 날짜·시간 고르기 → 예약자 정보 입력 → 예약 완료의 4단계 예약 흐름을 구성했어요.",
      structure: {
        schemaVersion: "2.1.0",
        screens: {
          screen_home: {
            screenId: "screen_home",
            name: "HomeScreen",
            route: "/",
            rootNodeUid: "node_home_page",
          },
          screen_schedule: {
            screenId: "screen_schedule",
            name: "ScheduleScreen",
            route: "/schedule",
            rootNodeUid: "node_schedule_page",
          },
          screen_confirm: {
            screenId: "screen_confirm",
            name: "ConfirmScreen",
            route: "/confirm",
            rootNodeUid: "node_confirm_page",
          },
        },
        nodes: {
          node_home_page: {
            uid: "node_home_page",
            semanticName: "HomePageRoot",
            role: "layout.page",
            layout: { type: "flex", direction: "column", gapToken: "spacing.lg" },
            children: ["node_nav", "node_hero", "node_service_grid"],
            supportedStates: ["default"],
          },
          node_nav: makeNavNode("node_nav", "TopHeader", projectName, "node_start_booking_btn"),
          node_start_booking_btn: {
            uid: "node_start_booking_btn",
            semanticName: "StartBookingButton",
            role: "action.primary",
            layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
            children: [],
            supportedStates: ["default", "hover"],
            props: { label: "지금 예약하기" },
            actionBinding: { type: "navigate", edgeId: "edge_home_to_schedule" },
          },
          node_hero: {
            uid: "node_hero",
            semanticName: "BookingHero",
            role: "content.hero",
            layout: { type: "flex", direction: "column", gapToken: "spacing.sm" },
            children: [],
            supportedStates: ["default"],
            props: {
              headline: `${projectName}`,
              subheadline: "원하는 시간과 담당자를 1분 만에 예약하세요.",
            },
          },
          node_service_grid: {
            uid: "node_service_grid",
            semanticName: "ServiceOptionGrid",
            role: "layout.grid",
            layout: { type: "grid", columns: 2, gapToken: "spacing.md" },
            children: ["node_service_card"],
            supportedStates: ["default", "loading", "empty"],
            stateCopy: {
              loading: "예약 가능한 항목을 불러오는 중입니다...",
              empty: "현재 예약 가능한 항목이 없습니다.",
            },
          },
          node_service_card: {
            uid: "node_service_card",
            semanticName: "PrimaryServiceCard",
            role: "content.card",
            layout: { type: "flex", direction: "column", gapToken: "spacing.sm" },
            children: [],
            supportedStates: ["default"],
            props: { title: "1:1 기본 상담 (30분)", price: "무료" },
          },
          node_schedule_page: {
            uid: "node_schedule_page",
            semanticName: "SchedulePageRoot",
            role: "layout.page",
            layout: { type: "flex", direction: "column", gapToken: "spacing.lg" },
            children: ["node_date_input", "node_schedule_submit", "node_schedule_back"],
            supportedStates: ["default"],
          },
          node_date_input: {
            uid: "node_date_input",
            semanticName: "BookingDateTimeInput",
            role: "input.text",
            layout: { type: "flex", direction: "column", gapToken: "spacing.xs" },
            children: [],
            supportedStates: ["default", "error"],
            props: { label: "희망 날짜 및 시간", placeholder: "예: 내일 오후 2시" },
          },
          node_schedule_submit: {
            uid: "node_schedule_submit",
            semanticName: "ConfirmScheduleButton",
            role: "action.primary",
            layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
            children: [],
            supportedStates: ["default", "loading"],
            props: { label: "예약 확정하기" },
            actionBinding: { type: "navigate", edgeId: "edge_schedule_to_confirm" },
          },
          node_schedule_back: {
            uid: "node_schedule_back",
            semanticName: "ScheduleBackButton",
            role: "action.ghost",
            layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
            children: [],
            supportedStates: ["default"],
            props: { label: "이전 화면" },
            actionBinding: { type: "system_utility", utility: "history_back" },
          },
          node_confirm_page: {
            uid: "node_confirm_page",
            semanticName: "ConfirmPageRoot",
            role: "layout.page",
            layout: { type: "flex", direction: "column", gapToken: "spacing.lg" },
            children: ["node_confirm_banner", "node_done_home_btn"],
            supportedStates: ["default"],
          },
          node_confirm_banner: {
            uid: "node_confirm_banner",
            semanticName: "BookingDoneBanner",
            role: "feedback.banner",
            layout: { type: "flex", direction: "row", gapToken: "spacing.sm" },
            children: [],
            supportedStates: ["default"],
            stateCopy: { default: "예약이 정상적으로 접수되었습니다." },
          },
          node_done_home_btn: {
            uid: "node_done_home_btn",
            semanticName: "BackToHomeButton",
            role: "action.secondary",
            layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
            children: [],
            supportedStates: ["default"],
            props: { label: "처음으로" },
            actionBinding: { type: "system_utility", utility: "history_back" },
          },
        },
      },
      flow: {
        schemaVersion: "2.1.0",
        entryScreenId: "screen_home",
        graphNodes: {
          screen_home: { screenId: "screen_home", position: { x: 0, y: 0 }, terminal: false },
          screen_schedule: {
            screenId: "screen_schedule",
            position: { x: 320, y: 0 },
            terminal: false,
          },
          screen_confirm: {
            screenId: "screen_confirm",
            position: { x: 640, y: 0 },
            terminal: true,
          },
        },
        edges: {
          edge_home_to_schedule: {
            edgeId: "edge_home_to_schedule",
            fromScreenId: "screen_home",
            toScreenId: "screen_schedule",
            triggerUid: "node_start_booking_btn",
            triggerEvent: "onClick",
            kind: "primary_flow",
            payloadContract: ["serviceId"],
          },
          edge_schedule_to_confirm: {
            edgeId: "edge_schedule_to_confirm",
            fromScreenId: "screen_schedule",
            toScreenId: "screen_confirm",
            triggerUid: "node_schedule_submit",
            triggerEvent: "onClick",
            kind: "primary_flow",
            payloadContract: ["dateTime"],
          },
        },
        globalNavScreenIds: ["screen_home"],
      },
      questions: [
        {
          id: "q_grid_columns",
          title: "서비스 카드 배치 열 수",
          selectedOptionId: "opt_2col",
          skipped: false,
          options: [
            {
              id: "opt_2col",
              label: "2열로 크게 보기",
              summary: "서비스 설명을 여유 있게 보여줘요.",
              previewPatches: [
                {
                  layer: "structure",
                  patch: {
                    op: "replace",
                    path: "/nodes/node_service_grid/layout/columns",
                    value: 2,
                  },
                },
              ],
            },
            {
              id: "opt_3col",
              label: "3열로 한눈에 보기",
              summary: "여러 서비스를 한 화면에 모아봐요.",
              previewPatches: [
                {
                  layer: "structure",
                  patch: {
                    op: "replace",
                    path: "/nodes/node_service_grid/layout/columns",
                    value: 3,
                  },
                },
              ],
            },
          ],
        },
      ],
    };
  }

  if (isDashboard) {
    const projectName = prompt.slice(0, 24) || "비즈니스 대시보드";
    return {
      projectName,
      summary: "핵심 지표 요약 화면과 상세 내역·설정 화면으로 구성된 관리 대시보드예요.",
      structure: {
        schemaVersion: "2.1.0",
        screens: {
          screen_home: {
            screenId: "screen_home",
            name: "DashboardScreen",
            route: "/",
            rootNodeUid: "node_home_page",
          },
          screen_detail: {
            screenId: "screen_detail",
            name: "RecordsScreen",
            route: "/records",
            rootNodeUid: "node_detail_page",
          },
        },
        nodes: {
          node_home_page: {
            uid: "node_home_page",
            semanticName: "DashboardRoot",
            role: "layout.page",
            layout: { type: "flex", direction: "column", gapToken: "spacing.lg" },
            children: ["node_nav", "node_kpi_grid", "node_recent_list"],
            supportedStates: ["default"],
          },
          node_nav: makeNavNode("node_nav", "TopHeader", projectName, "node_goto_records_btn"),
          node_goto_records_btn: {
            uid: "node_goto_records_btn",
            semanticName: "ViewRecordsButton",
            role: "action.primary",
            layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
            children: [],
            supportedStates: ["default"],
            props: { label: "전체 내역 보기" },
            actionBinding: { type: "navigate", edgeId: "edge_dash_to_records" },
          },
          node_kpi_grid: {
            uid: "node_kpi_grid",
            semanticName: "SummaryMetricGrid",
            role: "layout.grid",
            layout: { type: "grid", columns: 3, gapToken: "spacing.md" },
            children: ["node_kpi_card"],
            supportedStates: ["default", "loading"],
          },
          node_kpi_card: {
            uid: "node_kpi_card",
            semanticName: "MonthlyRevenueCard",
            role: "content.card",
            layout: { type: "flex", direction: "column", gapToken: "spacing.sm" },
            children: [],
            supportedStates: ["default"],
            props: { title: "이번 달 합계", price: "₩12,480,000" },
          },
          node_recent_list: {
            uid: "node_recent_list",
            semanticName: "RecentActivityList",
            role: "content.list",
            layout: { type: "flex", direction: "column", gapToken: "spacing.sm" },
            children: [],
            supportedStates: ["default", "loading", "empty", "error"],
            stateCopy: {
              loading: "데이터를 집계하는 중입니다...",
              empty: "표시할 최근 내역이 없습니다.",
              error: "집계 데이터를 불러오지 못했습니다.",
            },
          },
          node_detail_page: {
            uid: "node_detail_page",
            semanticName: "RecordsPageRoot",
            role: "layout.page",
            layout: { type: "flex", direction: "column", gapToken: "spacing.lg" },
            children: ["node_records_list", "node_records_back"],
            supportedStates: ["default"],
          },
          node_records_list: {
            uid: "node_records_list",
            semanticName: "FullRecordsList",
            role: "content.list",
            layout: { type: "flex", direction: "column", gapToken: "spacing.sm" },
            children: [],
            supportedStates: ["default", "empty"],
            stateCopy: { empty: "검색된 내역이 없습니다." },
          },
          node_records_back: {
            uid: "node_records_back",
            semanticName: "RecordsBackButton",
            role: "action.ghost",
            layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
            children: [],
            supportedStates: ["default"],
            props: { label: "대시보드로 돌아가기" },
            actionBinding: { type: "system_utility", utility: "history_back" },
          },
        },
      },
      flow: {
        schemaVersion: "2.1.0",
        entryScreenId: "screen_home",
        graphNodes: {
          screen_home: { screenId: "screen_home", position: { x: 0, y: 0 }, terminal: false },
          screen_detail: { screenId: "screen_detail", position: { x: 340, y: 0 }, terminal: true },
        },
        edges: {
          edge_dash_to_records: {
            edgeId: "edge_dash_to_records",
            fromScreenId: "screen_home",
            toScreenId: "screen_detail",
            triggerUid: "node_goto_records_btn",
            triggerEvent: "onClick",
            kind: "primary_flow",
            payloadContract: ["filterRange"],
          },
        },
        globalNavScreenIds: ["screen_home", "screen_detail"],
      },
      questions: [
        {
          id: "q_grid_columns",
          title: "상단 핵심 지표 카드 열 수",
          selectedOptionId: "opt_3col",
          skipped: false,
          options: [
            {
              id: "opt_3col",
              label: "3열 요약 카드",
              summary: "주요 숫자 3개를 가로로 배치해요.",
              previewPatches: [
                {
                  layer: "structure",
                  patch: { op: "replace", path: "/nodes/node_kpi_grid/layout/columns", value: 3 },
                },
              ],
            },
            {
              id: "opt_2col",
              label: "2열 넓은 카드",
              summary: "숫자와 그래프 공간을 넓게 잡아요.",
              previewPatches: [
                {
                  layer: "structure",
                  patch: { op: "replace", path: "/nodes/node_kpi_grid/layout/columns", value: 2 },
                },
              ],
            },
          ],
        },
      ],
    };
  }

  // Default: Storefront / Community / Custom App Blueprint
  const projectName = prompt.slice(0, 24) || (isCommunity ? "커뮤니티 라운지" : "나만의 웹 앱");
  return {
    projectName,
    summary: isCommunity
      ? "피드 목록 → 게시글 작성·확인 → 완료 흐름으로 구성된 커뮤니티 앱이에요."
      : `'${projectName}'을 위해 첫 화면 → 상세·담기 → 확인·완료의 3단계 기본 구조를 짰어요.`,
    structure: {
      schemaVersion: "2.1.0",
      screens: {
        screen_home: {
          screenId: "screen_home",
          name: "HomeScreen",
          route: "/",
          rootNodeUid: "node_home_page",
        },
        screen_detail: {
          screenId: "screen_detail",
          name: "DetailScreen",
          route: "/detail",
          rootNodeUid: "node_detail_page",
        },
        screen_checkout: {
          screenId: "screen_checkout",
          name: "SubmitScreen",
          route: "/submit",
          rootNodeUid: "node_checkout_page",
        },
      },
      nodes: {
        node_home_page: {
          uid: "node_home_page",
          semanticName: "HomePageRoot",
          role: "layout.page",
          layout: { type: "flex", direction: "column", gapToken: "spacing.lg" },
          children: ["node_nav", "node_hero", "node_main_grid"],
          supportedStates: ["default"],
        },
        node_nav: makeNavNode("node_nav", "TopHeader", projectName, "node_primary_nav_btn"),
        node_primary_nav_btn: {
          uid: "node_primary_nav_btn",
          semanticName: "MainActionButton",
          role: "action.primary",
          layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
          children: [],
          supportedStates: ["default", "hover"],
          props: { label: isCommunity ? "새 글 쓰기" : "자세히 보기" },
          actionBinding: { type: "navigate", edgeId: "edge_home_to_detail" },
        },
        node_hero: {
          uid: "node_hero",
          semanticName: "IntroHeroSection",
          role: "content.hero",
          layout: { type: "flex", direction: "column", gapToken: "spacing.sm" },
          children: [],
          supportedStates: ["default"],
          props: {
            headline: projectName,
            subheadline: "원하는 항목을 고르고 바로 시작해 보세요.",
          },
        },
        node_main_grid: {
          uid: "node_main_grid",
          semanticName: "ItemCatalogGrid",
          role: "layout.grid",
          layout: { type: "grid", columns: 3, gapToken: "spacing.md" },
          children: ["node_sample_card"],
          supportedStates: ["default", "loading", "empty"],
          stateCopy: {
            loading: "목록을 불러오는 중입니다...",
            empty: "아직 등록된 항목이 없습니다.",
          },
        },
        node_sample_card: {
          uid: "node_sample_card",
          semanticName: "FeaturedItemCard",
          role: "content.card",
          layout: { type: "flex", direction: "column", gapToken: "spacing.sm" },
          children: [],
          supportedStates: ["default"],
          props: {
            title: isCommunity ? "추천 베스트 후기" : "인기 추천 항목",
            price: isCommunity ? "댓글 14" : "₩29,000",
          },
        },
        node_detail_page: {
          uid: "node_detail_page",
          semanticName: "DetailPageRoot",
          role: "layout.page",
          layout: { type: "flex", direction: "column", gapToken: "spacing.lg" },
          children: ["node_detail_banner", "node_detail_next_btn", "node_detail_back_btn"],
          supportedStates: ["default"],
        },
        node_detail_banner: {
          uid: "node_detail_banner",
          semanticName: "DetailInfoBanner",
          role: "feedback.banner",
          layout: { type: "flex", direction: "row", gapToken: "spacing.sm" },
          children: [],
          supportedStates: ["default"],
          stateCopy: { default: "상세 정보를 확인한 뒤 다음 단계로 진행하세요." },
        },
        node_detail_next_btn: {
          uid: "node_detail_next_btn",
          semanticName: "ProceedNextButton",
          role: "action.primary",
          layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
          children: [],
          supportedStates: ["default"],
          props: { label: "다음 단계로" },
          actionBinding: { type: "navigate", edgeId: "edge_detail_to_submit" },
        },
        node_detail_back_btn: {
          uid: "node_detail_back_btn",
          semanticName: "DetailBackButton",
          role: "action.ghost",
          layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
          children: [],
          supportedStates: ["default"],
          props: { label: "뒤로 가기" },
          actionBinding: { type: "system_utility", utility: "history_back" },
        },
        node_checkout_page: {
          uid: "node_checkout_page",
          semanticName: "SubmitPageRoot",
          role: "layout.page",
          layout: { type: "flex", direction: "column", gapToken: "spacing.lg" },
          children: ["node_user_input", "node_submit_btn", "node_submit_back"],
          supportedStates: ["default"],
        },
        node_user_input: {
          uid: "node_user_input",
          semanticName: "UserInputField",
          role: "input.text",
          layout: { type: "flex", direction: "column", gapToken: "spacing.xs" },
          children: [],
          supportedStates: ["default"],
          props: { label: "내용 입력", placeholder: "여기에 내용을 입력하세요" },
        },
        node_submit_btn: {
          uid: "node_submit_btn",
          semanticName: "FinalSubmitButton",
          role: "input.submit",
          layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
          children: [],
          supportedStates: ["default", "loading"],
          props: { label: "완료하기" },
          actionBinding: {
            type: "domain_command",
            commandName: "submitEntry",
            inputUids: ["node_user_input"],
            loadingTargetUid: "node_submit_btn",
            onSuccess: {
              kind: "show_state",
              targetUid: "node_detail_banner",
              toState: "default",
              message: "정상적으로 처리되었습니다.",
            },
            onError: {
              kind: "show_state",
              targetUid: "node_detail_banner",
              toState: "error",
              message: "처리 중 오류가 발생했습니다. 다시 시도해주세요.",
            },
          },
        },
        node_submit_back: {
          uid: "node_submit_back",
          semanticName: "SubmitBackButton",
          role: "action.ghost",
          layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
          children: [],
          supportedStates: ["default"],
          props: { label: "이전으로" },
          actionBinding: { type: "system_utility", utility: "history_back" },
        },
      },
    },
    flow: {
      schemaVersion: "2.1.0",
      entryScreenId: "screen_home",
      graphNodes: {
        screen_home: { screenId: "screen_home", position: { x: 0, y: 0 }, terminal: false },
        screen_detail: { screenId: "screen_detail", position: { x: 320, y: 0 }, terminal: false },
        screen_checkout: {
          screenId: "screen_checkout",
          position: { x: 640, y: 0 },
          terminal: true,
        },
      },
      edges: {
        edge_home_to_detail: {
          edgeId: "edge_home_to_detail",
          fromScreenId: "screen_home",
          toScreenId: "screen_detail",
          triggerUid: "node_primary_nav_btn",
          triggerEvent: "onClick",
          kind: "primary_flow",
          payloadContract: ["itemId"],
        },
        edge_detail_to_submit: {
          edgeId: "edge_detail_to_submit",
          fromScreenId: "screen_detail",
          toScreenId: "screen_checkout",
          triggerUid: "node_detail_next_btn",
          triggerEvent: "onClick",
          kind: "primary_flow",
          payloadContract: ["itemId"],
        },
      },
      globalNavScreenIds: ["screen_home"],
    },
    questions: [
      {
        id: "q_grid_columns",
        title: "목록 카드 배치 방식",
        selectedOptionId: "opt_3col",
        skipped: false,
        options: [
          {
            id: "opt_3col",
            label: "3열 그리드",
            summary: "한 줄에 3개씩 알차게 보여줍니다.",
            previewPatches: [
              {
                layer: "structure",
                patch: { op: "replace", path: "/nodes/node_main_grid/layout/columns", value: 3 },
              },
            ],
          },
          {
            id: "opt_2col",
            label: "2열 그리드",
            summary: "한 줄에 2개씩 시원하게 보여줍니다.",
            previewPatches: [
              {
                layer: "structure",
                patch: { op: "replace", path: "/nodes/node_main_grid/layout/columns", value: 2 },
              },
            ],
          },
        ],
      },
    ],
  };
}

export interface InterviewRoundOption {
  id: string;
  label: string;
  desc: string;
}

export interface InterviewRoundDef {
  id: "purpose" | "firstImpression" | "journeyDepth" | "frictionDefense" | "toneStyle";
  step: number;
  question: string;
  hint: string;
  options: InterviewRoundOption[];
}

export const INTERVIEW_ROUNDS: InterviewRoundDef[] = [
  {
    id: "purpose",
    step: 1,
    question: "먼저, 어떤 목적의 앱을 만들려고 하시나요?",
    hint: "누가, 왜 들어오는지 정하면 필요한 화면의 큰 틀이 잡혀요.",
    options: [
      { id: "store", label: "상품 판매 · 정기구독", desc: "제품을 구경하고 담아 주문하는 쇼핑몰" },
      { id: "booking", label: "예약 · 상담 신청", desc: "날짜와 시간을 골라 예약하는 서비스" },
      {
        id: "dashboard",
        label: "업무 · 매출 관리",
        desc: "숫자와 내역을 한눈에 점검하는 대시보드",
      },
      { id: "community", label: "후기 · 커뮤니티", desc: "글과 후기를 탐색하고 직접 올리는 공간" },
    ],
  },
  {
    id: "firstImpression",
    step: 2,
    question: "첫 방문자가 화면에 들어오자마자 가장 먼저 무엇을 보면 좋을까요?",
    hint: "첫 3초 동안 사용자가 헤매지 않게 시선을 모으는 방식을 골라주세요.",
    options: [
      {
        id: "hero_focus",
        label: "대표 1개 크게 + 핵심 설명",
        desc: "가장 중요한 가치나 상품을 2열로 여유 있게 강조",
      },
      {
        id: "catalog_scan",
        label: "여러 항목 한눈에 비교",
        desc: "3열 격자로 다양한 선택지를 빠르게 탐색",
      },
    ],
  },
  {
    id: "journeyDepth",
    step: 3,
    question: "사용자가 목표(결제·예약·완료)까지 가는 단계는 몇 단계가 적당할까요?",
    hint: "단계가 짧으면 빠르고, 확인 단계가 있으면 실수가 줄어듭니다.",
    options: [
      {
        id: "2step",
        label: "초고속 2단계 (홈 → 바로 완료)",
        desc: "재방문자나 단순 신청에 유리한 최단 동선",
      },
      {
        id: "3step",
        label: "안심 3단계 (홈 → 확인 → 완료)",
        desc: "장바구니/일정 확인 후 마무리하는 표준 동선",
      },
      {
        id: "4step",
        label: "꼼꼼 4단계 (확인 전 본인·조건 검증 포함)",
        desc: "고가 결제나 중요 예약 전 실수를 막는 동선",
      },
    ],
  },
  {
    id: "frictionDefense",
    step: 4,
    question: "첫 방문자가 망설이거나 오류가 났을 때 어떤 안전장치를 둘까요?",
    hint: "사용자가 당황해서 나가지 않게 미리 배려하는 장치예요.",
    options: [
      {
        id: "drawer_and_banner",
        label: "미리보기 서랍 + 친절한 오류·빈 화면 안내",
        desc: "부담 없이 눌러보고, 비거나 실패해도 바로 안내",
      },
      {
        id: "banner_only",
        label: "깔끔한 상태 안내 배너 + 이전 복귀 버튼",
        desc: "화면 이동을 단순화하고 언제든 뒤로 돌아가게 구성",
      },
    ],
  },
  {
    id: "toneStyle",
    step: 5,
    question: "마지막으로, 전체적인 분위기는 어떤 느낌이 좋을까요?",
    hint: "4단계 테마에서 언제든 바꿀 수 있지만 기본 톤을 맞춰드릴게요.",
    options: [
      {
        id: "default",
        label: "깔끔한 모던 카탈로그",
        desc: "선명한 대비와 여백으로 상품·기능이 돋보이는 톤",
      },
      {
        id: "editorial",
        label: "차분한 매거진·스토리형",
        desc: "글과 브랜드 무드가 따뜻하게 느껴지는 톤",
      },
    ],
  },
];

export interface InterviewAnswers {
  appName?: string;
  purpose: string;
  firstImpression: string;
  journeyDepth: string;
  frictionDefense: string;
  toneStyle: string;
}

export function generateBlueprintFromInterview(
  answers: InterviewAnswers,
): AppBlueprintResult & { recommendedVariantId: string } {
  const promptMap: Record<string, string> = {
    store: `${answers.appName?.trim() || "큐레이션 스토어"}`,
    booking: `${answers.appName?.trim() || "1분 간편 예약"} 예약`,
    dashboard: `${answers.appName?.trim() || "비즈니스 대시보드"} 대시보드`,
    community: `${answers.appName?.trim() || "취향 커뮤니티"} 커뮤니티`,
  };
  const base = generateAppBlueprint(promptMap[answers.purpose] ?? "나만의 앱");

  // 1. Apply firstImpression -> 2col or 3col on any layout.grid
  const targetCols = answers.firstImpression === "hero_focus" ? 2 : 3;
  for (const node of Object.values(base.structure.nodes)) {
    if (node.layout.type === "grid") {
      node.layout.columns = targetCols;
    }
  }

  // 2. Apply frictionDefense -> ensure overlay.drawer or feedback.banner on entry if requested
  const entryScreen = base.structure.screens[base.flow.entryScreenId];
  const entryRoot = entryScreen ? base.structure.nodes[entryScreen.rootNodeUid] : undefined;
  if (answers.frictionDefense === "drawer_and_banner" && entryRoot) {
    if (!base.structure.nodes.node_quick_drawer) {
      base.structure.nodes.node_quick_drawer = {
        uid: "node_quick_drawer",
        semanticName: "QuickPreviewDrawer",
        role: "overlay.drawer",
        layout: { type: "flex", direction: "column", gapToken: "spacing.md" },
        children: ["node_close_preview_btn"],
        supportedStates: ["closed", "open"],
        props: { title: "미리보기 서랍" },
      };
      base.structure.nodes.node_close_preview_btn = {
        uid: "node_close_preview_btn",
        semanticName: "ClosePreviewButton",
        role: "action.ghost",
        layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
        children: [],
        supportedStates: ["default"],
        props: { label: "닫기" },
        actionBinding: {
          type: "system_utility",
          utility: "dismiss_overlay",
          targetUid: "node_quick_drawer",
        },
      };
      entryRoot.children.push("node_quick_drawer");
    }
  }

  // 3. Apply journeyDepth -> 2step trims middle screen if 3 screens exist; 4step adds verification screen
  const screenIds = Object.keys(base.structure.screens);
  if (answers.journeyDepth === "2step" && screenIds.length >= 3) {
    const midId = screenIds[1];
    const lastId = screenIds[2];
    if (midId && lastId) {
      const firstToMid = Object.values(base.flow.edges).find(
        (e) => e.fromScreenId === base.flow.entryScreenId && e.toScreenId === midId,
      );
      const midToLast = Object.values(base.flow.edges).find(
        (e) => e.fromScreenId === midId && e.toScreenId === lastId,
      );
      if (firstToMid) {
        firstToMid.toScreenId = lastId;
      }
      if (midToLast) {
        delete base.flow.edges[midToLast.edgeId];
      }
      delete base.structure.screens[midId];
      delete base.flow.graphNodes[midId];
    }
  } else if (answers.journeyDepth === "4step") {
    const verifyId = "screen_verify";
    const lastId = screenIds[screenIds.length - 1];
    const incomingToLast = Object.values(base.flow.edges).find((e) => e.toScreenId === lastId);
    if (lastId && incomingToLast) {
      base.structure.screens[verifyId] = {
        screenId: verifyId,
        name: "VerifyScreen",
        route: "/verify",
        rootNodeUid: "node_verify_page",
      };
      base.structure.nodes.node_verify_page = {
        uid: "node_verify_page",
        semanticName: "VerifyPageRoot",
        role: "layout.page",
        layout: { type: "flex", direction: "column", gapToken: "spacing.lg" },
        children: ["node_verify_banner", "node_verify_next", "node_verify_back"],
        supportedStates: ["default"],
      };
      base.structure.nodes.node_verify_banner = {
        uid: "node_verify_banner",
        semanticName: "VerifyInfoBanner",
        role: "feedback.banner",
        layout: { type: "flex", direction: "row", gapToken: "spacing.sm" },
        children: [],
        supportedStates: ["default", "error"],
        stateCopy: {
          default: "진행 전 입력 정보와 안내사항을 한 번 더 확인하세요.",
          error: "확인에 실패했습니다. 다시 시도해 주세요.",
        },
      };
      base.structure.nodes.node_verify_next = {
        uid: "node_verify_next",
        semanticName: "VerifyContinueButton",
        role: "action.primary",
        layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
        children: [],
        supportedStates: ["default"],
        props: { label: "확인 완료하고 계속" },
        actionBinding: { type: "navigate", edgeId: "edge_verify_to_last" },
      };
      base.structure.nodes.node_verify_back = {
        uid: "node_verify_back",
        semanticName: "VerifyBackButton",
        role: "action.ghost",
        layout: { type: "flex", direction: "row", gapToken: "spacing.xs" },
        children: [],
        supportedStates: ["default"],
        props: { label: "이전으로" },
        actionBinding: { type: "system_utility", utility: "history_back" },
      };

      const oldLastPos = base.flow.graphNodes[lastId]?.position ?? { x: 640, y: 0 };
      base.flow.graphNodes[verifyId] = {
        screenId: verifyId,
        position: { x: oldLastPos.x, y: oldLastPos.y },
        terminal: false,
      };
      if (base.flow.graphNodes[lastId]) {
        base.flow.graphNodes[lastId].position.x = oldLastPos.x + 320;
      }
      incomingToLast.toScreenId = verifyId;
      base.flow.edges.edge_verify_to_last = {
        edgeId: "edge_verify_to_last",
        fromScreenId: verifyId,
        toScreenId: lastId,
        triggerUid: "node_verify_next",
        triggerEvent: "onClick",
        kind: "primary_flow",
        payloadContract: ["verified"],
      };
    }
  }

  const stepSummary =
    answers.journeyDepth === "2step"
      ? "초고속 2단계"
      : answers.journeyDepth === "4step"
        ? "꼼꼼 4단계"
        : "안심 3단계";

  return {
    ...base,
    summary: `인터뷰 답변을 바탕으로 '${base.projectName}' (${stepSummary}, ${targetCols}열 배치) 개요를 조립했어요.`,
    recommendedVariantId: answers.toneStyle === "editorial" ? "editorial" : "default",
  };
}
