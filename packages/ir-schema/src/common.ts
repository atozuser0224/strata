import { z } from "zod";

export const SCHEMA_VERSION = "2.1.0" as const;

export const UidSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{1,63}$/, "ID must match /^[a-z][a-z0-9_]{1,63}$/");

export const SemanticNameSchema = z
  .string()
  .regex(/^[A-Z][A-Za-z0-9]{1,63}$/, "semanticName must match /^[A-Z][A-Za-z0-9]{1,63}$/");

export const RoleEnum = z.enum([
  "layout.page",
  "layout.section",
  "layout.row",
  "layout.grid",
  "navigation.top",
  "navigation.sidebar",
  "navigation.tabs",
  "content.hero",
  "content.card",
  "content.list",
  "content.detail",
  "action.primary",
  "action.secondary",
  "action.ghost",
  "input.submit",
  "input.text",
  "input.select",
  "feedback.banner",
  "feedback.toast",
  "overlay.modal",
  "overlay.drawer",
]);
export type Role = z.infer<typeof RoleEnum>;

export const INTERACTIVE_ROLES: ReadonlySet<Role> = new Set<Role>([
  "action.primary",
  "action.secondary",
  "action.ghost",
  "input.submit",
]);

export const NodeStateEnum = z.enum([
  "default",
  "loading",
  "empty",
  "error",
  "hover",
  "disabled",
  "open",
  "closed",
]);
export type NodeState = z.infer<typeof NodeStateEnum>;

export const ActorEnum = z.enum(["user", "agent"]);
export type Actor = z.infer<typeof ActorEnum>;

export const StageEnum = z.enum([
  "stage0_brief",
  "stage1_structure",
  "stage2_variants",
  "stage3_motion",
]);
export type Stage = z.infer<typeof StageEnum>;

export const LayerEnum = z.enum([
  "structure",
  "flow",
  "motion",
  "variant",
  "overrides",
  "questions",
]);
export type Layer = z.infer<typeof LayerEnum>;

export const JsonPatchOpSchema = z.object({
  op: z.enum(["add", "replace", "remove", "move", "copy", "test"]),
  path: z.string().startsWith("/"),
  value: z.unknown().optional(),
  from: z.string().startsWith("/").optional(),
});
export type JsonPatchOp = z.infer<typeof JsonPatchOpSchema>;
