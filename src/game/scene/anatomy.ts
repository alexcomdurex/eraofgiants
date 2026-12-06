import type { DinoSpec } from "../data/dinos";

/** Presentation-only reconstruction choices, not survival/flight balance. See anatomy-sources.md. */
export function anatomyFor(spec: DinoSpec) {
  const pterosaur = spec.plan === "pterosaur";
  const crocodilian = spec.plan === "crocodilian";
  const theropod = ["theropod", "raptor", "spinosaurid"].includes(spec.plan);
  return {
    teeth: theropod || crocodilian || spec.plan === "prosauropod",
    lips: theropod || spec.plan === "prosauropod",
    handDigits: spec.id === "carnotaurus" ? 4 : spec.plan === "prosauropod" ? 5 : 3,
    handClaws: spec.id !== "carnotaurus",
    feathered: !!spec.features.feathers,
    wingFeathers: spec.plan === "raptor" || spec.plan === "ornithomimid",
    bristles: spec.id === "psittacosaurus",
    stiffTail: spec.plan === "raptor" || spec.plan === "hadrosaur" || !!spec.features.club,
    pterosaur,
    crocodilian,
    spinosaur: spec.id === "spinosaurus",
    sauropod: spec.plan === "sauropod",
  };
}