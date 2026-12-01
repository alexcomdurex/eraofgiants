import { Html } from "@react-three/drei";
import { useEffect, useRef } from "react";

/** Speech bubble over a dinosaur after its player writes in the chat. */
export function ChatBubble({ text, y, admin = false, onDone }: { text: string; y: number; admin?: boolean; onDone?: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current?.(), 6000);
    return () => clearTimeout(t);
  }, []);
  return (
    <Html position={[0, y, 0]} center zIndexRange={[12, 0]}>
      <div className="chat-bubble">{admin && <span className="admin-tag">ADM</span>} {text}</div>
    </Html>
  );
}
