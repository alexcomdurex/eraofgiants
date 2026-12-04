// Mutable per-frame game state shared between the stepper, scene and HUD.
// Lives outside React on purpose: nothing here triggers re-renders.
import type { DinoSpec } from "./data/dinos";
import type { Bot } from "./sim/bots";
import type { CallKind } from "./sim/calls";
import type { Critter } from "./sim/critters";
import type { Vitals } from "./sim/survival";
import type { Prop, PropGrid } from "./sim/world";

export type Action = "eat" | "drink" | "attack" | "sleep" | "fly" | `call:${CallKind}`;

export type RemoteState = {
  id: string; userId: string; name: string; sp: string; g: number; admin: boolean;
  x: number; y: number; z: number; ry: number; m: number; // m: 0 idle 1 walk 2 run 3 sleep 4 dead 5 flying
  hp: number;
};

export type Runtime = {
  spec: DinoSpec;
  userId: string;
  username: string;
  isAdmin: boolean;
  godMode: boolean;
  mutedUntil: number;
  player: {
    x: number; y: number; z: number; heading: number; speed: number;
    swimming: boolean; sleeping: boolean; attackAnim: number; roarAnim: number; alive: boolean; sprinting: boolean;
    flying: boolean; landing: boolean; vy: number; takeoff: number;
    /** out of energy in deep water: sinks and drowns until energy recovers */
    sinking: boolean;
    /** metres below the floating line a semi-aquatic swimmer has dived */
    dive: number;
  };
  vitals: Vitals;
  input: { jx: number; jy: number; keys: Set<string>; sprintHeld: boolean; flyUp: boolean; flyDown: boolean; camYaw: number; camPitch: number; camZoom: number };
  actions: Action[];
  bots: Bot[];
  /** small non-playable animals around this player (local, not synced) */
  critters: Critter[];
  props: Prop[];
  grid: PropGrid;
  bushes: Prop[];
  remotes: Map<string, RemoteState>;
  hurt: number;
  actionCd: number;
  sendHit: ((target: string, dmg: number) => void) | null;
  sendCall: ((kind: CallKind) => void) | null;
  callCd: number;
  /** latest call heard from each remote player (performance.now() ms) */
  remoteCalls: Map<string, { kind: CallKind; at: number }>;
  sendChat: ((text: string) => void) | null;
  /** latest chat message from each remote player (performance.now() ms) */
  remoteChats: Map<string, { text: string; at: number }>;
};

let current: Runtime | null = null;
export function setRuntime(r: Runtime) { current = r; }
export function rt(): Runtime {
  if (!current) throw new Error("runtime not initialised");
  return current;
}
export function hasRuntime() { return current !== null; }
