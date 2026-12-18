// Local development: the backend (port 4000) and the Next.js app (port 3000) together.
// Ctrl+C stops both. Set BACKEND_URL=http://localhost:4000 and BACKEND_TOKEN in .env.local first.
import { spawn } from "node:child_process";

const run = (name, script) => {
  const child = spawn("npm", ["run", script], { stdio: ["ignore", "pipe", "pipe"], shell: true });
  const tag = (chunk) => String(chunk).split(/\r?\n/).filter(Boolean).map((l) => `[${name}] ${l}`).join("\n") + "\n";
  child.stdout.on("data", (c) => process.stdout.write(tag(c)));
  child.stderr.on("data", (c) => process.stderr.write(tag(c)));
  child.on("exit", (code) => {
    console.log(`[${name}] exited (${code})`);
    process.exit(code ?? 0);
  });
  return child;
};

const children = [run("backend", "backend"), run("web", "dev")];
process.on("SIGINT", () => children.forEach((c) => c.kill("SIGINT")));
