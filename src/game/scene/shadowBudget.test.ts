import { expect, it } from "vitest";
import { nearbyShadowProps, MOBILE_TREE_SHADOW_LIMIT } from "./shadowBudget";

it("bounds mobile tree shadow work and prioritizes nearby trees", () => {
  const props = Array.from({ length: 250 }, (_, i) => ({ x: i, z: 0 }));
  const selected = nearbyShadowProps(props, 0, 0);
  expect(selected).toHaveLength(MOBILE_TREE_SHADOW_LIMIT);
  expect(selected[0]?.x).toBe(0);
  expect(selected.at(-1)?.x).toBe(95);
  expect(props).toHaveLength(250);
});

it("updates selection around a moving player and excludes remote trees", () => {
  expect(nearbyShadowProps([{ x: 0, z: 0 }, { x: 500, z: 500 }], 500, 500)).toEqual([{ x: 500, z: 500 }]);
});