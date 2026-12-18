import "server-only";
import { createServer } from "node:http";
import { db, disconnectDb } from "@/lib/db/mongo";
import { handler } from "./http";

/**
 * Pehchaan backend: owns MongoDB, Gemini and Sarvam. Runs on the VM (see deploy/), behind Caddy.
 * Local: `npm run backend` (port 4000), with the Vercel app's BACKEND_URL pointing here.
 */

const port = Number(process.env.PORT ?? 4000);
const server = createServer(handler());
// Generating 3 versions can take a minute or two: keep slow requests open.
server.requestTimeout = 5 * 60_000;
server.headersTimeout = 60_000;

server.listen(port, () => {
  console.log(`[backend] listening on :${port}`);
  // Connect (and seed the demo shop) now, so the first real request isn't the slow one.
  db().then(
    () => console.log("[backend] database ready"),
    (e) => console.error("[backend] database not reachable yet:", (e as Error).message),
  );
});

function shutdown(signal: string) {
  console.log(`[backend] ${signal}: closing`);
  server.close(() => void disconnectDb().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
