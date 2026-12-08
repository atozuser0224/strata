import { z } from "zod";
import { JsonPatchOpSchema } from "./common.js";

export const QuestionOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  summary: z.string(),
  previewPatches: z
    .array(
      z.object({
        layer: z.enum(["structure", "flow"]),
        patch: JsonPatchOpSchema,
      }),
    )
    .default([]),
});
export type QuestionOption = z.infer<typeof QuestionOptionSchema>;

export const QuestionCardSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  selectedOptionId: z.string().optional(),
  skipped: z.boolean().default(false),
  options: z.array(QuestionOptionSchema).min(1),
});
export type QuestionCard = z.infer<typeof QuestionCardSchema>;

export const QuestionsSchema = z.object({
  schemaVersion: z.literal("2.1.0"),
  questions: z.array(QuestionCardSchema),
});
export type QuestionsFile = z.infer<typeof QuestionsSchema>;
