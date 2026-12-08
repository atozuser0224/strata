import { type ChildProcess, spawn } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

const minimalStoreFixture = resolve(import.meta.dirname, "../fixtures/minimal-store");
const cliBin = resolve(import.meta.dirname, "../packages/cli/dist/index.js");

let workDir: string;
let daemonUrl: string;
let daemonProc: ChildProcess;

test.beforeAll(async () => {
  workDir = mkdtempSync(resolve(tmpdir(), "strata-pw-"));
  cpSync(minimalStoreFixture, workDir, { recursive: true });

  daemonUrl = await new Promise<string>((resolvePromise, reject) => {
    daemonProc = spawn(
      process.execPath,
      [cliBin, "dev", "--no-open", "--port", "0", "--cwd", workDir],
      {
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, STRATA_REGISTRY_PATH: resolve(workDir, ".registry.json") },
      },
    );
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Daemon timeout")), 15000);
    daemonProc.stdout?.on("data", (chunk: Buffer) => {
      buf += chunk.toString("utf-8");
      const m = /STRATA_DAEMON_URL=(http:\/\/127\.0\.0\.1:\d+)/.exec(buf);
      if (m?.[1]) {
        clearTimeout(timer);
        resolvePromise(m[1]);
      }
    });
  });
});

test.afterAll(() => {
  daemonProc?.kill();
  if (workDir) {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test("Strata Studio unified sketch & guard workflow", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  // 1. Open unified Canvas directly
  await page.goto(daemonUrl);
  await expect(page.getByText("STRATA", { exact: true })).toBeVisible();
  await expect(page.getByTestId("tab-Canvas")).toBeVisible();
  await expect(page.getByTestId("tab-Export")).toBeVisible();

  // 2. Quick Theme switch updates selected screen live without leaving Canvas
  await page.getByTestId("quick-theme-editorial").click();
  await expect(page.getByTestId("topbar-variant-select")).toHaveValue("editorial");
  await expect(page.getByRole("main").getByText("Editorial Serif").first()).toBeVisible();

  // 3. Click edge pill on unified board -> Insert Screen Between
  await page.getByTestId("edge-edge_cart_to_checkout").click();
  await page.getByTestId("insert-screen-submit").click();
  await expect(page.getByText("VerifyScreen").first()).toBeVisible();

  // 4. Add unbound button -> red badge -> Export blocked -> bind history_back -> Export succeeds
  await page.getByTestId("add-button-node").click();
  await expect(page.getByText("기능 미연결").first()).toBeVisible();

  await page.getByTestId("tab-Export").click();
  await expect(page.getByTestId("export-blocked-alert")).toBeVisible();

  await page.getByTestId("tab-Canvas").click();
  await page.getByTestId("bind-history-back").click();

  await page.getByTestId("tab-Export").click();
  await page.getByTestId("export-btn").click();
  await expect(page.getByText("디자인 내보내기 완료!")).toBeVisible();

  // 5. Right panel Theme tab: Cherry-pick
  await page.getByTestId("tab-Canvas").click();
  await page.getByTestId("right-tab-theme").click();
  await page.getByTestId("cherry-pick-default-action.primary").click();

  // 6. Concurrent external MCP conflict mutation -> Conflict Drawer -> Reject
  await page.evaluate(async () => {
    await fetch("/api/mutate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "patch",
        actor: "agent",
        stage: "stage1_structure",
        layer: "structure",
        patches: [{ op: "replace", path: "/nodes/node_header/props/title", value: "AI Override" }],
        rationale: "External MCP conflict",
      }),
    });
  });

  await expect(page.getByTestId("suggestions-btn")).toContainText("AI 제안 (1)");
  await page.getByTestId("suggestions-btn").click();
  await page.getByTestId("reject-suggestion").click();
  await expect(page.getByTestId("suggestions-btn")).toContainText("AI 제안 (0)");

  // 7. Brief Sketch modal: Interview + Prompt generation back onto Canvas
  await page.getByTestId("open-brief-btn").click();
  await page.getByTestId("interview-opt-store").click();
  await page.getByTestId("interview-opt-hero_focus").click();
  await page.getByTestId("build-from-interview-btn").click();
  await expect(page.getByTestId("mode-selected-themed")).toBeVisible();

  await page.getByTestId("open-brief-btn").click();
  await page.getByTestId("app-prompt-input").fill("동네 병원 1분 예약 앱");
  await page.getByTestId("generate-blueprint-btn").click();
  await expect(page.getByRole("main").getByText("ScheduleScreen")).toBeVisible();

  // 8. Remote Studio control via /api/studio/control drives Guard + Rehearsal over WebSocket
  await page.evaluate(async () => {
    await fetch("/api/studio/control", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ activeTab: "Flow", rightPanelMode: "rehearsal" }),
    });
  });
  await expect(page.getByTestId("rehearsal-summary-card")).toBeVisible();

  // 9. Multi-category annotation notes right on the Canvas
  await page.getByTestId("right-tab-inspector").click();
  await page.getByTestId("note-cat-ux_note").click();
  await page.getByTestId("annotation-input").fill("첫 방문자가 안심하고 예약을 누를 수 있게 배치");
  await page.getByTestId("add-annotation-btn").click();
  await expect(
    page.getByText("첫 방문자가 안심하고 예약을 누를 수 있게 배치").first(),
  ).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
