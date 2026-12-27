// Pure module (no `server-only`): imported by the proxy and by tests.
// Never import this from a client component.
import { z } from "zod";

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);

/** Accepts only the exact string "true"; empty/unset → false; anything else is an error. */
const strictBoolean = z.preprocess(
  emptyToUndefined,
  z
    .enum(["true"], { message: 'must be exactly "true" or empty' })
    .optional()
    .transform((v) => v === "true"),
);

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(emptyToUndefined, z.enum(values).optional());

/** Comma-separated emails: trimmed, lowercased, deduplicated; each must be a valid email. Empty/unset gives []. */
const emailList = z.preprocess(
  (v) => {
    if (v === undefined || v === null || v === "") return [];
    if (typeof v !== "string") return v;
    const parts = v.split(",").map((p) => p.trim().toLowerCase()).filter((p) => p !== "");
    return [...new Set(parts)];
  },
  z.array(z.email()),
);

const schema = z.object({
  APP_MODE: z.preprocess(emptyToUndefined, z.enum(["development", "production"]).default("development")),
  PROPERTY_DATA_PROVIDER: z.preprocess(
    emptyToUndefined,
    z.enum(["mock", "authorized_idx"]).default("mock"),
  ),
  IDX_INTEGRATION_KIND: optionalEnum(["api", "widget"] as const),
  MOCK_WIDGET_MODE: strictBoolean,
  IDX_AUTHORIZATION_CONFIRMED: strictBoolean,
  PUBLIC_ACCESS: z.preprocess(emptyToUndefined, z.enum(["private", "public"]).default("private")),
  SITE_ACCESS_PASSWORD: z.preprocess(
    emptyToUndefined,
    z.string().min(8, { message: "must be at least 8 characters" }).optional(),
  ),
  LAUNCH_APPROVED: strictBoolean,
  MOCK_LATENCY_MS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(10_000).default(0)),
  MOCK_FAILURE_RATE: z.preprocess(emptyToUndefined, z.coerce.number().min(0).max(1).default(0)),
  MAP_TILE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  MAP_TILE_ATTRIBUTION: z.preprocess(emptyToUndefined, z.string().optional()),
  TOKEN_SIGNING_SECRET: z.preprocess(
    emptyToUndefined,
    z.string().min(32, { message: "must be at least 32 characters" }).optional(),
  ),
  EMAIL_PROVIDER: optionalEnum(["file", "none"] as const),
  EMAIL_FROM: z.preprocess(emptyToUndefined, z.string().default("Punya Homes <no-reply@punyahomes.invalid>")),
  AGENT_NOTIFICATION_EMAIL: z.preprocess(emptyToUndefined, z.email().optional()),
  ADMIN_EMAILS: emailList,
  DATABASE_POOL_MAX: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).optional()),
  // Set by Next.js itself: "development" under `next dev`, "production" under `next start`.
  NODE_ENV: z.preprocess(emptyToUndefined, z.string().optional()),
  SITE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
});

export type AppEnv = {
  APP_MODE: "development" | "production";
  PROPERTY_DATA_PROVIDER: "mock" | "authorized_idx";
  IDX_INTEGRATION_KIND: "api" | "widget" | undefined;
  MOCK_WIDGET_MODE: boolean;
  IDX_AUTHORIZATION_CONFIRMED: boolean;
  PUBLIC_ACCESS: "private" | "public";
  SITE_ACCESS_PASSWORD: string | undefined;
  LAUNCH_APPROVED: boolean;
  /** Development only: simulated provider latency (ms). */
  MOCK_LATENCY_MS: number;
  /** Development only: probability (0–1) that a provider call fails. */
  MOCK_FAILURE_RATE: number;
  /** Raster tile URL template ({z}/{x}/{y}). Required for the map in production (decision D2). */
  MAP_TILE_URL: string | undefined;
  MAP_TILE_ATTRIBUTION: string | undefined;
  /** Signs form tokens and keys IP hashes. Required in production (>= 32 chars). */
  TOKEN_SIGNING_SECRET: string | undefined;
  /** "file" writes messages to .dev-mail/ (default only on the dev server); "none" sends nothing (every other default until D3). */
  EMAIL_PROVIDER: "file" | "none";
  EMAIL_FROM: string;
  /** Where agent notification emails go. Unset = notifications are skipped. */
  AGENT_NOTIFICATION_EMAIL: string | undefined;
  /** Only these emails can sign in to /admin. Empty = nobody can. */
  ADMIN_EMAILS: string[];
  /**
   * Max Postgres connections per process. Development defaults to 1: the local `prisma dev`
   * database corrupts under concurrent connections. Unset in production = the driver default.
   */
  DATABASE_POOL_MAX: number | undefined;
  /**
   * The Node/Next.js environment. Dev-only conveniences (the /dev/mail viewer, the file email
   * default, the built-in signing secret) need NODE_ENV=development as well as APP_MODE=development,
   * so a hosted demo (APP_MODE=development on `next start`) never gets them.
   */
  NODE_ENV: string | undefined;
  /** Public base URL for absolute links in emails. Required on a production server; development falls back to http://localhost:3000. */
  SITE_URL: string | undefined;
};

/** True only on the local dev server (`next dev`) in development mode. */
export function isDevServer(env: { APP_MODE: string; NODE_ENV?: string | undefined }): boolean {
  return env.APP_MODE === "development" && env.NODE_ENV === "development";
}

export class EnvError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(`Invalid environment configuration:\n- ${issues.join("\n- ")}`);
    this.name = "EnvError";
    this.issues = issues;
  }
}

export function parseEnv(raw: Record<string, string | undefined>): AppEnv {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new EnvError(
      result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    );
  }
  const d = result.data;
  return {
    APP_MODE: d.APP_MODE,
    PROPERTY_DATA_PROVIDER: d.PROPERTY_DATA_PROVIDER,
    IDX_INTEGRATION_KIND: d.IDX_INTEGRATION_KIND,
    MOCK_WIDGET_MODE: d.MOCK_WIDGET_MODE,
    IDX_AUTHORIZATION_CONFIRMED: d.IDX_AUTHORIZATION_CONFIRMED,
    PUBLIC_ACCESS: d.PUBLIC_ACCESS,
    SITE_ACCESS_PASSWORD: d.SITE_ACCESS_PASSWORD,
    LAUNCH_APPROVED: d.LAUNCH_APPROVED,
    MOCK_LATENCY_MS: d.MOCK_LATENCY_MS,
    MOCK_FAILURE_RATE: d.MOCK_FAILURE_RATE,
    MAP_TILE_URL: d.MAP_TILE_URL,
    MAP_TILE_ATTRIBUTION: d.MAP_TILE_ATTRIBUTION,
    TOKEN_SIGNING_SECRET: d.TOKEN_SIGNING_SECRET,
    EMAIL_PROVIDER: d.EMAIL_PROVIDER ?? (isDevServer(d) ? "file" : "none"),
    EMAIL_FROM: d.EMAIL_FROM,
    AGENT_NOTIFICATION_EMAIL: d.AGENT_NOTIFICATION_EMAIL,
    ADMIN_EMAILS: d.ADMIN_EMAILS,
    DATABASE_POOL_MAX: d.DATABASE_POOL_MAX ?? (d.APP_MODE === "development" ? 1 : undefined),
    NODE_ENV: d.NODE_ENV,
    SITE_URL: d.SITE_URL,
  };
}

let cached: AppEnv | undefined;

/** Parsed `process.env`, cached for the life of the process. */
export function getEnv(): AppEnv {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Clears the getEnv cache. Tests only. */
export function __resetEnvCacheForTests(): void {
  cached = undefined;
}
