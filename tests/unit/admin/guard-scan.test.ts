import * as fs from "node:fs";
import { describe, expect, it } from "vitest";

const { readFileSync } = fs;
// Node 24 has fs.globSync, but the installed @types/node (20) does not declare it.
const { globSync } = fs as unknown as { globSync(pattern: string): string[] };

type Fn = { name: string; body: string };

/** Body of each `export [default] async function`, found by matching braces from the first `{` after the signature. */
function exportedAsyncFunctions(src: string): Fn[] {
  const out: Fn[] = [];
  const re = /export\s+(?:default\s+)?async\s+function\s*(\w*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    // Skip the parameter list (may contain braces in destructuring/types) by matching parentheses.
    let i = src.indexOf("(", m.index);
    let depth = 0;
    for (; i < src.length; i++) {
      if (src[i] === "(") depth++;
      else if (src[i] === ")" && --depth === 0) break;
    }
    // The body opens at the first `{` after the return type; a `{` inside a return type is not used here.
    const start = src.indexOf("{", i);
    let d = 0;
    let end = start;
    for (; end < src.length; end++) {
      if (src[end] === "{") d++;
      else if (src[end] === "}" && --d === 0) break;
    }
    out.push({ name: m[1] || "default", body: src.slice(start + 1, end) });
  }
  return out;
}

/** The first awaited expression (from `await` to the next `;` or newline), after an allowed leading dev-server check. */
function firstAwait(fn: Fn): string {
  const body = fn.body
    .replace(/^\s*if\s*\(\s*!isDevServer\(getEnv\(\)\)\s*\)\s*(?:notFound\(\)|return[^;]*);?/, "")
    .replace(/^\s*if\s*\(\s*!isDevServer\(getEnv\(\)\)\s*\)\s*\{[^}]*\}/, "");
  const idx = body.indexOf("await ");
  if (idx === -1) return "";
  return body.slice(idx).split(/[;\n]/)[0];
}

describe("admin guard scan", () => {
  it("finds the protected pages and actions", () => {
    const files = globSync("src/app/admin/(protected)/**/{page,actions}.{ts,tsx}");
    expect(files.length).toBeGreaterThan(0);
  });

  it("every exported async function awaits requireAdmin() before any other await", () => {
    const files = globSync("src/app/admin/(protected)/**/{page,actions}.{ts,tsx}");
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const fns = exportedAsyncFunctions(readFileSync(f, "utf8"));
      expect(fns.length, `${f}: no exported async functions found`).toBeGreaterThan(0);
      for (const fn of fns) {
        expect(firstAwait(fn), `${f}: ${fn.name}`).toMatch(/^await requireAdmin\(\)/);
      }
    }
  });

  it("the scanner flags a function whose first await is something else", () => {
    const bad = exportedAsyncFunctions("export async function a() { const x = await load(); await requireAdmin(); }");
    expect(firstAwait(bad[0])).toBe("await load()");
    const good = exportedAsyncFunctions(
      "export default async function P() { if (!isDevServer(getEnv())) notFound(); await requireAdmin(); await x(); }",
    );
    expect(firstAwait(good[0])).toMatch(/^await requireAdmin\(\)/);
  });
});
