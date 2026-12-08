# Project Strata (`@strata-ui/*`)

**Multi-Page Design Sketch Studio & Anti-Feature-Drop Contract Engine for AI Coding Agents.**

Offline-first, Git-diffable `.strata/` design contracts that keep multi-page screens, button links, drawers/modals, 4-state UI fallbacks (`default` / `loading` / `empty` / `error`), W3C DTCG tokens, and human locks organically wired together so AI agents cannot skip features or leave dead buttons behind.

---

## Why Project Strata?

When AI builds multi-page web apps, it commonly drops secondary flows, leaves unlinked buttons, or forgets `loading` / `empty` / `error` edge states. Project Strata solves this by giving humans and coding agents a shared, deterministic workbench:

- **2-View Workbench (`통합 캔버스` + `코드 · 계약`)**:
  - **Unified Canvas**: Monochrome wireframes across all routes so large multi-page maps stay scannable, while the selected screen switches instantaneously to live W3C DTCG theme previews (`Default Clean`, `Editorial Serif`, custom colors/radii/fonts).
  - **Inline Sketching & Port Wiring**: Double-click any text to edit in place, quick-add buttons/cards/inputs/banners/drawers, detach overlays outside screen viewports, and click ports (`data-wf-port`) to draw organic Bezier flow connections.
  - **Anti-Feature-Drop Guard & First-Visitor Rehearsal**: Live detection for `DEAD_INTERACTIVE_CONTROL`, `DEAD_END_SCREEN`, `UNREACHABLE_SCREEN`, and missing state coverage with 1-click fixes.
  - **Code & Contract View**: Route completeness table + deterministic exports (`DESIGN.md`, `tokens.css`, `tailwind.theme.css`, `contract.resolved.json`).

---

## Quickstart (English)

```bash
# 1. Install dependencies & build monorepo (Node >= 22, pnpm)
pnpm install
pnpm build

# 2. Initialize a .strata/ workspace in your project
strata init --name "My App"

# 3. Launch Studio desktop window or local browser dev server
strata desktop
# or: strata dev

# 4. Auto-connect MCP config for Claude Code / Codex / Cursor / Windsurf / Antigravity / OpenCode / Pi
strata connect

# 5. Run contract integrity & anti-feature-drop diagnostics
strata doctor

# 6. Export deterministic code artifacts into .strata/dist/
strata export
```

### Standard MCP Server Configuration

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

When `strata desktop` or `strata dev` is running, the MCP server auto-discovers the active loopback daemon (`~/.strata/active-daemon.json`) with zero manual path setup.

---

## 빠른 시작 (한국어)

```bash
pnpm install
pnpm build

# 1. 워크스페이스 초기화
strata init --name "내 앱"

# 2. 피그마 스타일 멀티페이지 스튜디오 실행
strata desktop

# 3. 에이전트(Antigravity, Claude Code, Codex, Cursor, Windsurf, OpenCode, Pi) MCP 자동 연동
strata connect

# 4. 미연결 버튼·막다른 화면·고립 페이지 진단
strata doctor

# 5. DESIGN.md, tokens.css, tailwind.theme.css 내보내기
strata export
```

---

## Architecture & Packages

```text
@strata-ui/ir-schema      -> Zod schemas for .strata/ v2.1.0 IR & diagnostics
@strata-ui/patch-engine   -> Non-destructive JSON Patch engine, locks, rehearsal, blueprint generator
@strata-ui/dtcg-compiler  -> W3C DTCG 2025.10 + Style Dictionary v4 -> CSS / Tailwind / DESIGN.md
@strata-ui/sync-daemon    -> Loopback-only (127.0.0.1) HTTP/WS daemon + live studio control API
@strata-ui/mcp-server     -> MCP stdio server (16 design-contract & live Studio control tools)
@strata-ui/cli            -> Public CLI (`strata init|dev|desktop|mcp|connect|export|doctor`)
apps/studio               -> React + Tailwind v4 Figma-style Studio frontend
apps/plugin-orca          -> Orca IDE bridge extension
```

---

## Verification

Run the full quality pipeline locally before submitting any PR:

```bash
pnpm verify:all
```

This runs Biome lint/format checks, TypeScript typechecking across all packages, monorepo builds, Vitest unit/fuzz/golden/integration tests, CLI smoke verification, and Playwright end-to-end tests.

---

## Contributing & Security

- Read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- For security reporting and local loopback trust boundaries, see [SECURITY.md](SECURITY.md).
- Licensed under [Apache-2.0](LICENSE) (see [NOTICE](NOTICE)).
