/**
 * npm run voice: pre-record the lines that never change (the scripted interview questions)
 * as MP3 files in public/voice/, so playing them costs no API call and starts instantly.
 *
 * Re-run after changing a question, the voice or the speed: file names come from voiceKey(),
 * so changed lines get new files, unchanged ones are skipped, and stale files are deleted.
 * Runs with the react-server condition so the server-only Sarvam module can load outside Next.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

process.loadEnvFile?.(".env.local");

const DIR = join(process.cwd(), "public", "voice");

async function main() {
  const { fixedLines, voiceKey } = await import("../lib/voice/config");
  const { speak, voiceEnabled } = await import("../lib/voice/sarvam");
  if (!voiceEnabled()) throw new Error("SARVAM_API_KEY is not set in .env.local");
  mkdirSync(DIR, { recursive: true });

  const lines = fixedLines();
  const wanted = new Set(lines.map((l) => `${voiceKey(l.text, l.lang)}.mp3`));
  let made = 0;
  let bytes = 0;
  for (const { text, lang } of lines) {
    const file = join(DIR, `${voiceKey(text, lang)}.mp3`);
    if (existsSync(file)) continue;
    const mp3 = await speak(text, lang);
    writeFileSync(file, mp3);
    made++;
    bytes += mp3.length;
    console.log(`  ${lang}  ${text}`);
  }
  const stale = readdirSync(DIR).filter((f) => f.endsWith(".mp3") && !wanted.has(f));
  for (const f of stale) rmSync(join(DIR, f));
  console.log(`Voice: ${made} new (${Math.round(bytes / 1024)} KB), ${lines.length - made} already there, ${stale.length} stale removed.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
