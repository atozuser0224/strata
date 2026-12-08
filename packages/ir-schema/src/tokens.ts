import { z } from "zod";

export const DtcgTokenTypeEnum = z.enum([
  "color",
  "dimension",
  "duration",
  "cubicBezier",
  "fontFamily",
  "fontWeight",
  "number",
]);
export type DtcgTokenType = z.infer<typeof DtcgTokenTypeEnum>;

export const DtcgTokenSchema = z.object({
  $type: DtcgTokenTypeEnum,
  $value: z.union([z.string(), z.number(), z.array(z.number())]),
  $description: z.string().optional(),
});
export type DtcgToken = z.infer<typeof DtcgTokenSchema>;

export const SpringPresetSchema = z.object({
  stiffness: z.number().positive(),
  damping: z.number().positive(),
  mass: z.number().positive(),
});
export type SpringPreset = z.infer<typeof SpringPresetSchema>;

export const RoleRecipeSchema = z
  .record(z.string(), z.union([z.string(), z.record(z.string(), z.record(z.string(), z.string()))]))
  .describe("CSS properties or state overrides for a role");
export type RoleRecipe = z.infer<typeof RoleRecipeSchema>;

export const StrataVariantExtensionSchema = z.object({
  variantId: z.string().min(1),
  variantName: z.string().min(1),
  springPresets: z.record(z.string(), SpringPresetSchema).default({}),
  roleRecipes: z.record(z.string(), RoleRecipeSchema).default({}),
});
export type StrataVariantExtension = z.infer<typeof StrataVariantExtensionSchema>;

export const DtcgVariantFileSchema = z
  .object({
    $extensions: z.object({
      "dev.strata": StrataVariantExtensionSchema,
    }),
  })
  .catchall(z.unknown());
export type DtcgVariantFile = z.infer<typeof DtcgVariantFileSchema>;
