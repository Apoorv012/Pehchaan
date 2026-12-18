import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The Vercel app (app/, components/) must not reach the database, the AI clients or the backend's code
 * at runtime: those live on the backend (server/). Type-only imports are fine (they vanish at build).
 * Follows every runtime import from app/ and components/ through lib/ and fails on a forbidden one.
 */

const ROOT = path.resolve(__dirname, "..");
const FORBIDDEN = [
  /^server\//,
  /^lib\/db\//,
  /^lib\/ai\//,
  /^lib\/voice\/sarvam/,
  /^lib\/menu\/extract/,
  /^lib\/style\/analyse/,
  /^lib\/site\/(generate|consolidate)/,
  /^lib\/interview\/ai/,
  /^lib\/copilot\/interpret/,
  /^lib\/net\//,
  /^(mongoose|mongodb|mongodb-memory-server|@google\/genai)(\/|$)/,
];

function resolve(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = spec.slice(2);
  else if (spec.startsWith(".")) base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  else return spec; // a package
  for (const ext of ["", ".ts", ".tsx", "/index.ts"]) {
    const p = path.join(ROOT, base + ext);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return base + ext;
  }
  return null;
}

function runtimeImports(file: string): string[] {
  const src = fs.readFileSync(path.join(ROOT, file), "utf8");
  const out: string[] = [];
  for (const m of src.matchAll(/^\s*(?:import|export)\s+(type\s+)?([^;]*?)\s+from\s+"([^"]+)"/gm)) {
    if (m[1]) continue;
    const names = m[2].trim();
    const allTypes = /^\{[^}]*\}$/.test(names) && names.replace(/[{}\s]/g, "").split(",").filter(Boolean).every((n) => n.startsWith("type"));
    if (!allTypes) out.push(m[3]);
  }
  for (const m of src.matchAll(/^\s*import\s+"([^"]+)"/gm)) out.push(m[1]);
  for (const m of src.matchAll(/import\("([^"]+)"\)/g)) out.push(m[1]);
  return out;
}

function files(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const p = `${dir}/${d.name}`;
    return d.isDirectory() ? files(p) : /\.tsx?$/.test(d.name) ? [p] : [];
  });
}

describe("Vercel app / backend boundary", () => {
  it("app/ and components/ never load backend-only code at runtime", () => {
    const seen = new Set<string>();
    const problems: string[] = [];
    const visit = (file: string, chain: string[]) => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const spec of runtimeImports(file)) {
        const r = resolve(file, spec);
        if (!r) continue;
        if (FORBIDDEN.some((f) => f.test(r))) problems.push([...chain, file, r].join(" → "));
        else if (/^(app|components|lib|seed)\//.test(r)) visit(r, [...chain, file]);
      }
    };
    for (const f of [...files("app"), ...files("components")]) visit(f, []);
    expect(seen.size).toBeGreaterThan(50); // it really walked the app
    expect(problems).toEqual([]);
  });
});
