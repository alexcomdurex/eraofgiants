import { Html } from "@react-three/drei";
import { useEffect, useRef } from "react";
import { CALL_NAMES, type CallKind } from "../sim/calls";
import { CALL_ICONS } from "./callIcons";

/** Floating label over a dinosaur while it calls. */
export function CallBubble({ kind, y, onDone }: { kind: CallKind; y: number; onDone?: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current?.(), 2000);
    return () => clearTimeout(t);
  }, []);
  const Icon = CALL_ICONS[kind];
  return (
    <Html position={[0, y, 0]} center zIndexRange={[11, 0]}>
      <div className={`call-bubble call-bubble--${kind}`}>
        <Icon /> {CALL_NAMES[kind]}
      </div>
    </Html>
  );
}
