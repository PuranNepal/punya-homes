import { z } from "zod";
import { MORTGAGE_DEFAULTS } from "@/domain/mortgage";

const priceParam = z
  .string()
  .regex(/^\d+(\.\d+)?$/)
  .transform(Number)
  .pipe(z.number().positive().max(100_000_000));

/** The calculator's starting price from `?price=`; anything unusable falls back to the default. */
export function priceFromParam(value: string | string[] | undefined): number {
  const parsed = priceParam.safeParse(value);
  return parsed.success ? parsed.data : MORTGAGE_DEFAULTS.price;
}
