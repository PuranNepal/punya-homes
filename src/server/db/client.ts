import "server-only";

/** Shared Prisma client, reused across dev hot reloads. Server only. */
export { getDb } from "./shared-client";
