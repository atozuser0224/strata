# Contributing to Project Strata

Thank you for helping build Project Strata!

## Prerequisites

- **Node.js:** `>=22.0.0`
- **pnpm:** Managed via `packageManager` in root `package.json` (`corepack enable` supported)
- **Playwright Chromium:** `pnpm exec playwright install chromium` (for E2E tests)

## Monorepo DAG & Package Boundaries

```text
ir-schema -> patch-engine -> dtcg-compiler -> sync-daemon -> mcp-server -> cli
```

- `@strata-ui/ir-schema`: Pure Zod schemas & TypeScript contracts (zero runtime side effects)
- `@strata-ui/patch-engine`: Deterministic mutations, locks/conflicts, integrity checks, persona rehearsal
- `@strata-ui/dtcg-compiler`: Deterministic `DESIGN.md`, `tokens.css`, `tailwind.theme.css`, `contract.resolved.json` compiler
- `@strata-ui/sync-daemon`: Loopback (`127.0.0.1`) Fastify + WebSocket daemon
- `@strata-ui/mcp-server`: MCP stdio tools + live daemon auto-discovery
- `@strata-ui/cli`: CLI wrapper bundling built `apps/studio/dist` into `packages/cli/public`

## Local Development Workflow

```bash
pnpm install
pnpm build
pnpm studio         # Launch Studio against fixtures/minimal-store
```

## Verification Checklist

All PRs must pass the full verification suite:

```bash
pnpm lint           # Biome format + lint check across repo
pnpm typecheck      # tsc --noEmit across all 8 workspace packages
pnpm verify:all     # Lint + Typecheck + Build + Unit/Fuzz/Golden/Integration + CLI Smoke + Playwright E2E
```

If you are modifying `apps/studio/src`, keep visual tokens consistent, avoid hardcoded personal paths, and ensure Playwright E2E (`e2e/studio.spec.ts`) covers any interactive canvas or guard workflow changes.
