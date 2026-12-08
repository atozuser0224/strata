import { z } from "zod";
import { JsonPatchOpSchema, LayerEnum, StageEnum } from "./common.js";

export const LockScopeEnum = z.enum(["full", "structure", "style"]);
export type LockScope = z.infer<typeof LockScopeEnum>;

export const TargetLockSchema = z.object({
  targetType: z.enum(["node", "edge"]),
  scope: LockScopeEnum,
  lockedBy: z.literal("user"),
  lockedAt: z.string().datetime(),
});
export type TargetLock = z.infer<typeof TargetLockSchema>;

export const ProtectedPatchSchema = z.object({
  patchId: z.string().min(1),
  layer: z.enum(["structure", "flow", "motion", "variant"]),
  variantId: z.string().optional(),
  op: z.enum(["add", "replace", "remove"]),
  path: z.string().startsWith("/"),
  value: z.unknown().optional(),
  createdAt: z.string().datetime(),
});
export type ProtectedPatch = z.infer<typeof ProtectedPatchSchema>;

export const PendingSuggestionSchema = z.object({
  suggestionId: z.string().min(1),
  createdAt: z.string().datetime(),
  rationale: z.string().min(1),
  actor: z.literal("agent"),
  stage: StageEnum,
  layer: LayerEnum,
  variantId: z.string().optional(),
  patch: JsonPatchOpSchema,
  conflictReason: z.string().min(1),
  status: z.enum(["pending", "accepted", "rejected"]),
});
export type PendingSuggestion = z.infer<typeof PendingSuggestionSchema>;

export const AnnotationCategoryEnum = z.enum(["purpose", "ux_note", "behavior", "copy_note"]);
export type AnnotationCategory = z.infer<typeof AnnotationCategoryEnum>;

export const AnnotationNoteSchema = z.object({
  id: z.string().min(1),
  targetType: z.enum(["screen", "node", "edge"]),
  targetId: z.string().min(1),
  category: AnnotationCategoryEnum,
  body: z.string().min(1),
  createdAt: z.string().datetime(),
});
export type AnnotationNote = z.infer<typeof AnnotationNoteSchema>;

export const OverridesSchema = z.object({
  schemaVersion: z.literal("2.1.0"),
  locks: z.record(z.string(), TargetLockSchema),
  protectedPatches: z.array(ProtectedPatchSchema),
  pendingSuggestions: z.array(PendingSuggestionSchema),
  annotations: z.array(AnnotationNoteSchema).optional(),
});
export type OverridesFile = z.infer<typeof OverridesSchema>;
