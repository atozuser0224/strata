import { z } from "zod";
import { NodeStateEnum, RoleEnum, SemanticNameSchema, UidSchema } from "./common.js";

export const AutoLayoutSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("flex"),
    direction: z.enum(["row", "column"]),
    gapToken: z.string().min(1),
    justify: z.enum(["start", "center", "end", "between"]).optional(),
    align: z.enum(["start", "center", "end", "stretch"]).optional(),
  }),
  z.object({
    type: z.literal("grid"),
    columns: z.number().int().min(1).max(12),
    gapToken: z.string().min(1),
  }),
]);
export type AutoLayout = z.infer<typeof AutoLayoutSchema>;

export const DomainCommandSuccessSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("navigate"),
    edgeId: UidSchema,
  }),
  z.object({
    kind: z.literal("show_state"),
    targetUid: UidSchema,
    toState: NodeStateEnum,
    message: z.string().optional(),
  }),
]);

export const DomainCommandErrorSchema = z.object({
  kind: z.literal("show_state"),
  targetUid: UidSchema,
  toState: NodeStateEnum,
  message: z.string().min(1),
});

export const ActionBindingSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("navigate"),
    edgeId: UidSchema,
  }),
  z.object({
    type: z.literal("ui_state"),
    interactionId: UidSchema.optional(),
    targetUid: UidSchema,
    toState: NodeStateEnum,
  }),
  z.object({
    type: z.literal("domain_command"),
    commandName: z.string().min(1),
    inputUids: z.array(UidSchema),
    loadingTargetUid: UidSchema.optional(),
    onSuccess: DomainCommandSuccessSchema,
    onError: DomainCommandErrorSchema,
  }),
  z.object({
    type: z.literal("system_utility"),
    utility: z.enum(["history_back", "dismiss_overlay", "external_url", "copy_text"]),
    targetUid: UidSchema.optional(),
    url: z.string().optional(),
    textSourceUid: UidSchema.optional(),
  }),
  z.object({
    type: z.literal("unbound"),
    reason: z.string().optional(),
  }),
]);
export type ActionBinding = z.infer<typeof ActionBindingSchema>;

export const StructureNodeSchema = z.object({
  uid: UidSchema,
  semanticName: SemanticNameSchema,
  role: RoleEnum,
  layout: AutoLayoutSchema,
  children: z.array(UidSchema),
  supportedStates: z.array(NodeStateEnum).min(1),
  stateCopy: z.record(z.string(), z.string()).optional(),
  props: z.record(z.string(), z.unknown()).optional(),
  actionBinding: ActionBindingSchema.optional(),
});
export type StructureNode = z.infer<typeof StructureNodeSchema>;

export const ScreenSchema = z.object({
  screenId: UidSchema,
  name: SemanticNameSchema,
  route: z.string().startsWith("/"),
  rootNodeUid: UidSchema,
});
export type Screen = z.infer<typeof ScreenSchema>;

export const StructureSchema = z.object({
  schemaVersion: z.literal("2.1.0"),
  screens: z.record(UidSchema, ScreenSchema),
  nodes: z.record(UidSchema, StructureNodeSchema),
});
export type StructureFile = z.infer<typeof StructureSchema>;
