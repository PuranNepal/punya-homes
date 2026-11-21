import { useId, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hideLabel?: boolean };

export function Input({ label, hideLabel, className, id, ...rest }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className={cn("text-sm font-medium text-charcoal", hideLabel && "sr-only")}>
        {label}
      </label>
      <input
        id={inputId}
        className={cn("min-h-11 rounded-lg border border-border bg-white px-3 text-charcoal placeholder:text-gray-500", className)}
        {...rest}
      />
    </div>
  );
}
