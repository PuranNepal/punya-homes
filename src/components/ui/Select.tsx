import { useId, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type SelectOption = { value: string; label: string };
type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: SelectOption[];
  hideLabel?: boolean;
};

export function Select({ label, options, hideLabel, className, id, ...rest }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={selectId} className={cn("text-sm font-medium text-charcoal", hideLabel && "sr-only")}>
        {label}
      </label>
      <select
        id={selectId}
        className={cn("min-h-11 rounded-lg border border-border bg-white px-3 text-charcoal", className)}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
