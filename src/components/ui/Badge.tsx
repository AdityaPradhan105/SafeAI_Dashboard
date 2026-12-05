import type { ReactNode } from "react";

export type BadgeVariant =
  | "critical"
  | "warning"
  | "info"
  | "healthy"
  | "neutral";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  critical:
    "border-rose-500/35 bg-rose-500/12 text-rose-300",
  warning:
    "border-amber-500/35 bg-amber-500/12 text-amber-300",
  info:
    "border-sky-500/35 bg-sky-500/12 text-sky-300",
  healthy:
    "border-emerald-500/35 bg-emerald-500/12 text-emerald-300",
  neutral:
    "border-slate-700/80 bg-slate-800/70 text-slate-300",
};

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

export function Badge({
  variant = "neutral",
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-tight ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
