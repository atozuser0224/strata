import { resolve } from "node:path";
import { runStdioMcpServer } from "./server.js";

export * from "./server.js";

const isDirectRun =
  process.argv[1] && (process.argv[1].endsWith("index.js") || process.argv[1].endsWith("index.ts"));

if (isDirectRun) {
  const cwdIdx = process.argv.indexOf("--cwd");
  const cwd =
    cwdIdx >= 0 && process.argv[cwdIdx + 1]
      ? resolve(process.argv[cwdIdx + 1] as string)
      : process.cwd();
  runStdioMcpServer(cwd).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
