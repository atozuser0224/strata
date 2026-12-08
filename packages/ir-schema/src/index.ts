export * from "./common.js";
export * from "./diagnostics.js";
export * from "./project.js";
export * from "./structure.js";
export * from "./flow.js";
export * from "./tokens.js";
export * from "./motion.js";
export * from "./overrides.js";
export * from "./questions.js";

import type { FlowFile } from "./flow.js";
import type { MotionFile } from "./motion.js";
import type { OverridesFile } from "./overrides.js";
import type { ProjectConfig } from "./project.js";
import type { QuestionsFile } from "./questions.js";
import type { StructureFile } from "./structure.js";
import type { DtcgVariantFile } from "./tokens.js";

export interface StrataWorkspace {
  project: ProjectConfig;
  structure: StructureFile;
  flow: FlowFile;
  motion: MotionFile;
  overrides: OverridesFile;
  questions: QuestionsFile;
  variants: Record<string, DtcgVariantFile>;
}
