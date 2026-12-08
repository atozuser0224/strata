import { z } from "zod";
import { UidSchema } from "./common.js";

export const ProjectSchema = z.object({
  schemaVersion: z.literal("2.1.0"),
  projectId: UidSchema,
  name: z.string().min(1),
  activeScreenId: UidSchema,
  activeVariantId: z.string().min(1),
  variantIds: z.array(z.string().min(1)).min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ProjectConfig = z.infer<typeof ProjectSchema>;
