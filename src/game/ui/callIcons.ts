import { Angry, HeartHandshake, Megaphone, TriangleAlert, type LucideIcon } from "lucide-react";
import type { CallKind } from "../sim/calls";

export const CALL_ICONS: Record<CallKind, LucideIcon> = {
  friendly: HeartHandshake,
  threat: Angry,
  neutral: Megaphone,
  alert: TriangleAlert,
};
