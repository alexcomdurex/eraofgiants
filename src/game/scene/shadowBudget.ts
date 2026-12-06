export const MOBILE_TREE_SHADOW_LIMIT = 96; // per species, shared by trunk/crown layers
export const MOBILE_TREE_SHADOW_RADIUS = 110; // includes tall crowns outside the 70m ground box
export const TREE_SHADOW_LAYER = 1;

export function nearbyShadowProps<T extends { x: number; z: number }>(props: readonly T[], x: number, z: number): T[] {
  const distance = (p: T) => (p.x - x) ** 2 + (p.z - z) ** 2;
  return props.filter((p) => distance(p) <= MOBILE_TREE_SHADOW_RADIUS ** 2)
    .sort((a, b) => distance(a) - distance(b)).slice(0, MOBILE_TREE_SHADOW_LIMIT);
}