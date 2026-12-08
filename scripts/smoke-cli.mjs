import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const cliBin = resolve(import.meta.dirname, "../packages/cli/dist/index.js");
const workDir = mkdtempSync(resolve(tmpdir(), "strata-smoke-"));

try {
  console.log(
    execFileSync(process.execPath, [cliBin, "init", "--dir", workDir, "--name", "SmokeApp"], {
      encoding: "utf-8",
    }),
  );
  console.log(
    execFileSync(process.execPath, [cliBin, "doctor", "--cwd", workDir], {
      encoding: "utf-8",
    }),
  );
  console.log(
    execFileSync(process.execPath, [cliBin, "export", "--cwd", workDir], {
      encoding: "utf-8",
    }),
  );

  const distDir = resolve(workDir, ".strata/dist");
  for (const file of ["tokens.css", "tailwind.theme.css", "DESIGN.md", "contract.resolved.json"]) {
    if (!existsSync(resolve(distDir, file))) {
      throw new Error(`Missing exported file: ${file}`);
    }
  }
  console.log("CLI smoke test passed!");
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
