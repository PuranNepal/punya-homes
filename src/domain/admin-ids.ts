import { z } from "zod";

/** Record ids are cuids or short slugs. Anything else (NUL, slashes, huge strings) is a 404, never a database error. */
const recordIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);

export function isValidRecordId(value: string): boolean {
  return recordIdSchema.safeParse(value).success;
}
