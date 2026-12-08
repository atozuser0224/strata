# Project Strata (`@strata-ui/*`)

**Multi-Page Design Sketch Studio & Anti-Feature-Drop Contract Engine for AI Coding Agents**

AI로 여러 페이지가 연결된 웹사이트나 웹앱을 만들 때, 버튼 연결이 빠지거나, 보조 화면이 고립되거나, 로딩·빈 화면·오류 같은 예외 상태가 누락되는 문제를 막기 위한 **피그마 스타일 멀티페이지 스케치 스튜디오 & 디자인 계약(IR) 엔진**입니다.

Offline-first, Git-diffable `.strata/` design contracts keep multi-page screens, button routes, detached drawers/modals, 4-state UI fallbacks (`default` / `loading` / `empty` / `error`), W3C DTCG tokens, and human locks organically connected so neither humans nor AI coding agents drop features.

---

## Key Capabilities (핵심 기능)

- **2-View Unified Workbench (`통합 캔버스` + `코드 · 계약`)**
  - **전체 화면은 흑백 와이어프레임으로 한눈에**: 페이지가 많아져도 전체 동선과 화면 구성을 깔끔하게 파악할 수 있어요.
  - **선택한 화면만 즉시 테마 미리보기**: 상단 테마 칩(`Default Clean`, `Editorial Serif` 등)이나 색상·모서리·서체를 바꾸면 **선택한 화면만 실시간으로 스타일이 즉시 반영**돼요.
- **Sketch Directly Like a Human (`사람이 스케치하듯 직접 수정`)**
  - **더블클릭 인라인 수정**: 화면 안의 제목·버튼·카드·입력칸·배너 문구를 더블클릭해 바로 고칠 수 있어요.
  - **원클릭 요소 스케치**: 선택 화면 하단의 `+ 버튼`, `+ 카드`, `+ 입력칸`, `+ 안내배너`, `+ 서랍`으로 요소를 즉시 추가할 수 있어요.
  - **분리된 팝업 · 서랍 프레임**: 화면 안에 겹쳐 있던 서랍·모달 오버레이를 부모 화면 밖의 **독립 서브 프레임**으로 분리해 초록 점선 베지어 곡선으로 연결해요.
  - **클릭-연결(Wiring)**: 버튼 우측 연결 아이콘을 클릭하고 대상 화면을 누르면 실제 이동(`navigate`)과 베지어 흐름선이 즉시 연결돼요.
- **Anti-Feature-Drop Guard (`AI 기능 누락 감시판`)**
  - `DEAD_INTERACTIVE_CONTROL`(미연결 버튼), `DEAD_END_SCREEN`(출구 없는 화면), `UNREACHABLE_SCREEN`(고립된 페이지), 예외 상태(`loading / empty / error`) 누락을 실시간 감지하고 **1클릭 자동 보완** 및 **첫 방문자 동선 리허설**을 제공해요.
- **MCP-First Auto-Discovery (`AI 에이전트 자동 제어`)**
  - 스튜디오가 켜져 있으면 Antigravity, Claude Code, Codex, Cursor, Windsurf, OpenCode, Pi가 실행 중인 로컬 데몬을 자동 탐색해 실시간으로 화면을 설계·제어하고 `.strata/dist/` 설계 계약서를 기반으로 코드까지 구현할 수 있어요.

---

## Installation & Quickstart (설치 및 빠른 시작)

### Prerequisites
- **Node.js** `>= 22.0.0`
- **pnpm** (Corepack 지원: `corepack enable`)

### 1. 저장소 클론 및 빌드 (로컬 실행)

```bash
git clone https://github.com/atozuser0224/strata.git
cd strata
pnpm install
pnpm build
```

### 2. 내 프로젝트에 `.strata/` 시작하기

```bash
# 작업할 프론트엔드/웹 프로젝트 폴더로 이동 후 실행
strata init --name "My Storefront"

# 피그마 스타일 스튜디오 데스크톱 창(또는 브라우저) 실행
strata desktop

# AI 코딩 에이전트 MCP 설정 자동 연결
strata connect
```

> **모노레포 루트에서 바로 체험해 보려면:**
> `pnpm desktop` 또는 `pnpm studio` 명령으로 기본 예제(`fixtures/minimal-store`)를 바로 띄워 볼 수 있어요.

---

## Studio Usage Guide (스튜디오 상세 사용법)

### Step 1. 통합 캔버스에서 멀티페이지 스케치하기

1. **새 앱 뼈대 빠르게 만들기**
   - 좌측 상단 **`새 앱 스케치`** 버튼을 누르면 한 줄 프롬프트(예: `"병원 1분 예약 앱"`) 또는 선택형 질문으로 여러 페이지와 연결선 초안을 한 번에 펼칠 수 있어요.
   - 캔버스 상단의 **`+ 새 화면`** 또는 좌측 사이드바 **`페이지 +`** 로 언제든 페이지를 추가할 수 있어요.

2. **화면 내부 요소 직접 고치기 (인라인 스케치)**
   - **문구 수정**: 캔버스 안의 버튼·제목·카드·입력칸 글자를 **더블클릭**하면 그 자리에서 바로 텍스트를 고칠 수 있어요.
   - **요소 추가**: 선택한 화면 카드 아래에 나타나는 **`+ 버튼` · `+ 카드` · `+ 입력칸` · `+ 안내배너` · `+ 서랍`** 을 누르면 즉시 화면에 추가돼요.
   - **순서 및 잠금**: 좌측 **레이어** 목록에서 드래그로 순서를 바꾸거나 자물쇠 아이콘을 눌러 AI가 임의로 구조를 바꾸지 못하게 잠글 수 있어요.

3. **버튼과 화면 · 서랍 연결하기 (유기적 흐름)**
   - 버튼 오른쪽 끝에 있는 **연결 포트 아이콘**을 클릭한 뒤, 보드 위의 다른 화면 카드를 클릭하면 파란색 베지어 연결선이 생성돼요.
   - 아직 이동할 화면이 없다면 상단 가이드 바의 **`+ 새 화면 만들어 연결`** 또는 **`↶ 뒤로 가기`** 를 1클릭으로 연결할 수 있어요.
   - 두 화면 사이를 잇는 파란 **연결선 라벨**을 클릭하면 두 페이지 사이에 **중간 화면(`VerifyScreen` 등)을 바로 끼워 넣을 수 있어요.**

4. **테마와 4가지 UI 상태 빠르게 확인하기**
   - 상단 빠른 테마 칩(**`Default Clean`**, **`Editorial Serif`** 등)을 누르면 전체 보드는 흑백 와이어프레임으로 선명하게 유지되면서 **선택한 화면만 즉시 새 테마로 바뀌어 보여요.**
   - 우측 상단 **`상태: 기본 / 로딩중 / 비어있음 / 오류`** 드롭다운을 바꾸면 선택한 화면의 예외 상태 표현도 바로 검증할 수 있어요.
   - 우측 **`테마`** 탭에서는 포인트 컬러, 바탕색, 모서리 둥글기(`radius.md`), 기본 서체를 실시간으로 미세 조정하거나 다른 테마의 버튼/카드 스타일만 부분 가져오기(`Cherry-pick`)할 수 있어요.

5. **AI 기능 누락 감시 및 설명·메모 덧붙이기**
   - 우측 **`누락`** 탭(또는 상단 **`누락 N건`** 배지)을 열면 연결 안 된 버튼, 돌아가기 없는 막다른 화면, 고립 페이지, `loading / empty / error` 미설정 화면이 목록으로 떠요. 각 항목의 **1클릭 보완 버튼**으로 즉시 고칠 수 있고, 아래 **첫 방문자 동선 리허설**로 실제 클릭 흐름이 막히지 않는지 점검해요.
   - 우측 **`속성·메모`** 탭에서 화면 라우트(`/cart`), 예외 상태 지원 여부(`로딩중 / 빈화면 / 오류`), 그리고 **`목적·의도 / 사용자 경험 / 동작·예외 / 문구·톤`** 4가지 메모를 덧붙일 수 있어요. 남긴 메모는 보드 아래 카드에 표시되고 `DESIGN.md`에도 함께 내보내져요.

### Step 2. `코드 · 계약` 뷰에서 검증 및 내보내기

1. 상단 중앙 **`코드 · 계약`** 탭으로 전환하면 **페이지별 라우트 & 기능 누락 검증표**에서 모든 경로(`/`, `/cart`, ...), 버튼 핸들러, 지원 상태를 개발자 관점에서 한 번에 확인할 수 있어요.
2. 미연결 버튼이 1개라도 있으면 **`코드 계약 내보내기`** 가 안전하게 차단되어 AI가 껍데기 UI를 구현하는 사고를 막아줘요.
3. 모든 연결이 `정상`이 되면 **`코드 계약 내보내기`** 를 눌러 `.strata/dist/` 폴더에 4개 산출물을 생성하고, **`AI 구현 프롬프트 복사`** 버튼으로 코딩 에이전트에 그대로 전달하면 됩니다.
   - `.strata/dist/DESIGN.md` (화면 구조, 버튼 동작, 예외 상태, 잠금, 메모 통합 설계서)
   - `.strata/dist/tokens.css` (CSS 디자인 토큰 변수)
   - `.strata/dist/tailwind.theme.css` (Tailwind CSS v4 `@theme` 연동 파일)
   - `.strata/dist/contract.resolved.json` (정규화된 전체 계약 JSON)

---

## CLI Command Reference (명령어 요약)

| Command | Description (설명) |
| --- | --- |
| `strata init [--name "..."] [--cwd <dir>]` | 프로젝트에 `.strata/` 디자인 계약 워크스페이스 초기화 |
| `strata desktop [--cwd <dir>]` | 전용 데스크톱 창 모드로 스튜디오 실행 (루프백 데몬 자동 등록) |
| `strata dev [--port 4820] [--no-open] [--cwd <dir>]` | 로컬 브라우저 개발 서버로 스튜디오 실행 |
| `strata connect` | Claude Code, Codex, Cursor, Windsurf, Antigravity, OpenCode, Pi에 `strata` MCP 서버 자동 등록 |
| `strata mcp [--cwd <dir>]` | stdio 기반 MCP 서버 실행 (실행 중인 데몬 자동 탐색) |
| `strata doctor [--cwd <dir>]` | 미연결 버튼, 도달 불가 화면, 데드엔드 등 계약 무결성 검사 |
| `strata export [--variant <id>] [--allow-draft] [--cwd <dir>]` | `.strata/dist/`로 `DESIGN.md`, `tokens.css`, `tailwind.theme.css`, `contract.resolved.json` 컴파일 |

---

## MCP Agent Integration (AI 에이전트 연동)

`strata connect` 실행 또는 아래 MCP 설정 추가 시 AI 에이전트가 다음 도구를 직접 사용할 수 있어요.

```json
{
  "mcpServers": {
    "strata": {
      "command": "npx",
      "args": ["@strata-ui/cli", "mcp"]
    }
  }
}
```

### 주요 MCP 도구 (`@strata-ui/mcp-server`, 16종)
- **컨텍스트 · 리허설**: `strata_get_context` (진단 결과 포함), `strata_rehearse_journey`
- **스튜디오 원격 제어**: `strata_studio_control` (뷰 탭, 선택 화면, 선택 요소, 상태 미리보기 실시간 제어), `strata_generate_blueprint`
- **구조 · 흐름 편집**: `strata_propose_questions`, `strata_init_structure`, `strata_patch_structure`, `strata_insert_screen_between`, `strata_connect_flow_edge`, `strata_bind_node_action`
- **테마 · 모션 · 잠금 · 내보내기**: `strata_create_variant`, `strata_patch_tokens`, `strata_cherry_pick_recipe`, `strata_bind_motion`, `strata_resolve_suggestion`, `strata_export_contract`

---

## Architecture & Packages

```text
packages/ir-schema      -> .strata/ v2.1.0 Zod schemas & diagnostics
packages/patch-engine   -> Non-destructive JSON Patch engine, locks, integrity & rehearsal
packages/dtcg-compiler  -> W3C DTCG 2025.10 + Style Dictionary v4 -> DESIGN.md / CSS / Tailwind
packages/sync-daemon    -> Loopback-only (127.0.0.1) Fastify + WebSocket daemon
packages/mcp-server     -> MCP stdio server with live daemon auto-discovery
packages/cli            -> Public `strata` CLI bundling Studio assets
apps/studio             -> React + Vite + Tailwind v4 Figma-style Studio frontend
apps/plugin-orca        -> Orca IDE bridge extension
```

---

## Verification & Contributing

```bash
pnpm verify:all   # Lint, typecheck, build, unit/fuzz/golden/integration tests, CLI smoke & Playwright E2E
```

- Contribution rules: [CONTRIBUTING.md](CONTRIBUTING.md)
- Code of conduct: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- Security model & reporting: [SECURITY.md](SECURITY.md)
- License: [Apache-2.0](LICENSE) · [NOTICE](NOTICE)
