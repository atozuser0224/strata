import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import {
  type DtcgVariantFile,
  DtcgVariantFileSchema,
  FlowSchema,
  MotionSchema,
  OverridesSchema,
  ProjectSchema,
  QuestionsSchema,
  type StrataWorkspace,
  StructureSchema,
} from "@strata-ui/ir-schema";

export interface DaemonLockInfo {
  pid: number;
  port: number;
  workspaceDir: string;
  startedAt: string;
}

export interface ActiveDaemonEntry extends DaemonLockInfo {
  url: string;
}

export interface ActiveDaemonRegistry {
  current?: ActiveDaemonEntry;
  instances: Record<string, ActiveDaemonEntry>;
}

export function getStrataDir(workspaceDir: string): string {
  return resolve(workspaceDir, ".strata");
}

export function loadWorkspace(workspaceDir: string): StrataWorkspace {
  const strataDir = getStrataDir(workspaceDir);
  const readJson = (rel: string): unknown =>
    JSON.parse(readFileSync(resolve(strataDir, rel), "utf-8"));

  const project = ProjectSchema.parse(readJson("project.json"));
  const structure = StructureSchema.parse(readJson("structure.json"));
  const flow = FlowSchema.parse(readJson("flow.json"));
  const motion = MotionSchema.parse(readJson("motion.json"));
  const overrides = OverridesSchema.parse(readJson("overrides.json"));
  const questions = QuestionsSchema.parse(readJson("questions.json"));

  const variants: Record<string, DtcgVariantFile> = {};
  for (const variantId of project.variantIds) {
    variants[variantId] = DtcgVariantFileSchema.parse(
      readJson(`variants/${variantId}.tokens.dtcg.json`),
    );
  }

  return {
    project,
    structure,
    flow,
    motion,
    overrides,
    questions,
    variants,
  };
}

export function saveWorkspace(workspaceDir: string, ws: StrataWorkspace): void {
  const strataDir = getStrataDir(workspaceDir);
  const variantsDir = resolve(strataDir, "variants");
  mkdirSync(variantsDir, { recursive: true });

  const writeJson = (rel: string, data: unknown) => {
    writeFileSync(resolve(strataDir, rel), `${JSON.stringify(data, null, 2)}\n`, "utf-8");
  };

  writeJson("project.json", ws.project);
  writeJson("structure.json", ws.structure);
  writeJson("flow.json", ws.flow);
  writeJson("motion.json", ws.motion);
  writeJson("overrides.json", ws.overrides);
  writeJson("questions.json", ws.questions);

  for (const [variantId, variantData] of Object.entries(ws.variants)) {
    writeJson(`variants/${variantId}.tokens.dtcg.json`, variantData);
  }
}

export function getDaemonLockPath(workspaceDir: string): string {
  return resolve(getStrataDir(workspaceDir), ".daemon.lock");
}

export function readDaemonLock(workspaceDir: string): DaemonLockInfo | null {
  const lockPath = getDaemonLockPath(workspaceDir);
  if (!existsSync(lockPath)) return null;
  try {
    return JSON.parse(readFileSync(lockPath, "utf-8")) as DaemonLockInfo;
  } catch {
    return null;
  }
}

export function writeDaemonLock(workspaceDir: string, info: DaemonLockInfo): void {
  const strataDir = getStrataDir(workspaceDir);
  mkdirSync(strataDir, { recursive: true });
  writeFileSync(getDaemonLockPath(workspaceDir), `${JSON.stringify(info, null, 2)}\n`, "utf-8");
}

export function removeDaemonLock(workspaceDir: string): void {
  const lockPath = getDaemonLockPath(workspaceDir);
  if (existsSync(lockPath)) {
    rmSync(lockPath, { force: true });
  }
}

export function getGlobalStrataRegistryPath(): string {
  const override = process.env.STRATA_REGISTRY_PATH;
  if (override && override.trim().length > 0) {
    return resolve(override);
  }
  return resolve(homedir(), ".strata", "active-daemon.json");
}

export function readActiveDaemonRegistry(): ActiveDaemonRegistry {
  const regPath = getGlobalStrataRegistryPath();
  if (!existsSync(regPath)) {
    return { instances: {} };
  }
  try {
    const parsed = JSON.parse(readFileSync(regPath, "utf-8")) as Partial<ActiveDaemonRegistry>;
    return {
      current: parsed.current,
      instances: parsed.instances ?? {},
    };
  } catch {
    return { instances: {} };
  }
}

function writeActiveDaemonRegistry(registry: ActiveDaemonRegistry): void {
  const regPath = getGlobalStrataRegistryPath();
  mkdirSync(dirname(regPath), { recursive: true });
  writeFileSync(regPath, `${JSON.stringify(registry, null, 2)}\n`, "utf-8");
}

export function registerActiveDaemon(entry: ActiveDaemonEntry): void {
  const key = resolve(entry.workspaceDir);
  const registry = readActiveDaemonRegistry();
  const normalized: ActiveDaemonEntry = { ...entry, workspaceDir: key };
  registry.instances[key] = normalized;
  registry.current = normalized;
  writeActiveDaemonRegistry(registry);
}

export function unregisterActiveDaemon(workspaceDir: string, pid?: number): void {
  const key = resolve(workspaceDir);
  const registry = readActiveDaemonRegistry();
  const existing = registry.instances[key];
  if (existing && (pid === undefined || existing.pid === pid)) {
    delete registry.instances[key];
  }
  if (
    registry.current &&
    resolve(registry.current.workspaceDir) === key &&
    (pid === undefined || registry.current.pid === pid)
  ) {
    const remaining = Object.values(registry.instances).sort((a, b) =>
      b.startedAt.localeCompare(a.startedAt),
    );
    registry.current = remaining[0];
  }
  writeActiveDaemonRegistry(registry);
}
