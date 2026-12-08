import { z } from "zod";
import { NodeStateEnum, UidSchema } from "./common.js";

export const MotionEffectSchema = z.object({
  targetUid: UidSchema,
  type: z.enum(["stateTransition", "microTransform"]),
  toState: NodeStateEnum.optional(),
  properties: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  animation: z.object({
    preset: z.string().min(1),
    physics: z.enum(["spring", "tween"]),
    springPresetRef: z.string().optional(),
    durationToken: z.string().optional(),
    easeToken: z.string().optional(),
  }),
});
export type MotionEffect = z.infer<typeof MotionEffectSchema>;

export const MotionInteractionSchema = z.object({
  id: UidSchema,
  name: z.string().min(1),
  trigger: z.object({
    sourceUid: UidSchema,
    event: z.enum(["onClick", "onHover", "onPress", "onMount"]),
  }),
  effects: z.array(MotionEffectSchema).min(1),
});
export type MotionInteraction = z.infer<typeof MotionInteractionSchema>;

export const MotionSchema = z.object({
  schemaVersion: z.literal("2.1.0"),
  interactions: z.array(MotionInteractionSchema),
});
export type MotionFile = z.infer<typeof MotionSchema>;
