import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-[var(--radius-card)] border border-border bg-white shadow-[var(--shadow-card)]", className)}>
      {children}
    </div>
  );
}
