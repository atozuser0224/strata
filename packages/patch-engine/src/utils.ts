import type { Layer, StructureFile } from "@strata-ui/ir-schema";

export function deepClone<T>(value: T): T {
  return structuredClone(value);
}

export function jsonPointersOverlap(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.startsWith(`${b}/`)) return true;
  if (b.startsWith(`${a}/`)) return true;
  return false;
}

export function extractTargetFromPath(
  layer: Layer,
  path: string,
): { targetType: "node" | "edge" | "roleRecipe"; targetId: string } | null {
  const parts = path.split("/").filter(Boolean);
  if ((layer === "structure" || layer === "motion") && parts[0] === "nodes" && parts[1]) {
    return { targetType: "node", targetId: parts[1] };
  }
  if (layer === "flow" && parts[0] === "edges" && parts[1]) {
    return { targetType: "edge", targetId: parts[1] };
  }
  if (
    layer === "variant" &&
    parts[0] === "$extensions" &&
    parts[1] === "dev.strata" &&
    parts[2] === "roleRecipes" &&
    parts[3]
  ) {
    return { targetType: "roleRecipe", targetId: parts[3] };
  }
  return null;
}

export function detectStructureCycle(structure: StructureFile): string | null {
  const visited = new Set<string>();
  const inStack = new Set<string>();

  function dfs(uid: string): string | null {
    if (inStack.has(uid)) return uid;
    if (visited.has(uid)) return null;
    visited.add(uid);
    inStack.add(uid);
    const node = structure.nodes[uid];
    if (node) {
      for (const childUid of node.children) {
        const cycle = dfs(childUid);
        if (cycle) return cycle;
      }
    }
    inStack.delete(uid);
    return null;
  }

  for (const uid of Object.keys(structure.nodes)) {
    const cycle = dfs(uid);
    if (cycle) return cycle;
  }
  return null;
}
