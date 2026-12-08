import { z } from "zod";
import { UidSchema } from "./common.js";

export const FlowGraphNodeSchema = z.object({
  screenId: UidSchema,
  position: z.object({
    x: z.number(),
    y: z.number(),
  }),
  group: z.string().optional(),
  terminal: z.boolean().default(false),
});
export type FlowGraphNode = z.infer<typeof FlowGraphNodeSchema>;

export const FlowEdgeKindEnum = z.enum([
  "primary_flow",
  "conditional_branch",
  "return_flow",
  "overlay_intercept",
]);
export type FlowEdgeKind = z.infer<typeof FlowEdgeKindEnum>;

export const FlowEdgeGuardSchema = z.object({
  condition: z.string().min(1),
  onFail: z.object({
    type: z.enum(["show_feedback", "redirect"]),
    targetUid: UidSchema.optional(),
    screenId: UidSchema.optional(),
  }),
});

export const FlowEdgeSchema = z.object({
  edgeId: UidSchema,
  fromScreenId: UidSchema,
  toScreenId: UidSchema,
  triggerUid: UidSchema,
  triggerEvent: z.enum(["onClick", "onSubmit", "onAuto"]).default("onClick"),
  kind: FlowEdgeKindEnum,
  guard: FlowEdgeGuardSchema.optional(),
  payloadContract: z.array(z.string()).default([]),
});
export type FlowEdge = z.infer<typeof FlowEdgeSchema>;

export const FlowSchema = z.object({
  schemaVersion: z.literal("2.1.0"),
  entryScreenId: UidSchema,
  graphNodes: z.record(UidSchema, FlowGraphNodeSchema),
  edges: z.record(UidSchema, FlowEdgeSchema),
  globalNavScreenIds: z.array(UidSchema).default([]),
});
export type FlowFile = z.infer<typeof FlowSchema>;
