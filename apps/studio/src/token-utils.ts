import type { DtcgVariantFile, Role } from "@strata-ui/ir-schema";
import type { CSSProperties } from "react";

export function resolveTokenValue(variant: DtcgVariantFile | undefined, refOrVal: string): string {
  if (!variant) return refOrVal;
  const match = /^\{([a-zA-Z0-9_.]+)\}$/.exec(refOrVal.trim());
  if (!match?.[1]) return refOrVal;
  const parts = match[1].split(".");
  let current: unknown = variant;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return refOrVal;
    }
  }
  if (current && typeof current === "object" && "$value" in current) {
    const v = (current as { $value: unknown }).$value;
    if (Array.isArray(v)) return `cubic-bezier(${v.join(", ")})`;
    return String(v);
  }
  return refOrVal;
}

export function getTokenRaw(
  variant: DtcgVariantFile | undefined,
  path: string,
  fallback = "",
): string {
  return resolveTokenValue(variant, `{${path}}`) === `{${path}}`
    ? fallback
    : resolveTokenValue(variant, `{${path}}`);
}

export function buildRoleStyle(
  variant: DtcgVariantFile | undefined,
  role: Role | string,
  state?: string,
): CSSProperties {
  if (!variant) return {};
  const recipe = variant.$extensions["dev.strata"].roleRecipes[role];
  if (!recipe) return {};

  const style: Record<string, string> = {};
  for (const [k, v] of Object.entries(recipe)) {
    if (k === "states" || typeof v !== "string") continue;
    style[k] = resolveTokenValue(variant, v);
  }

  if (state && recipe.states && typeof recipe.states === "object") {
    const stateMap = recipe.states as Record<string, Record<string, string>>;
    const override = stateMap[state];
    if (override) {
      for (const [k, v] of Object.entries(override)) {
        style[k] = resolveTokenValue(variant, v);
      }
    }
  }

  return style as CSSProperties;
}
