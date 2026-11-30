// Generates the demo-video narration with ElevenLabs.
// Usage (from the project folder, Node 20+):
//   node scripts/make-voiceover.mjs
// Reads ELEVENLABS_API_KEY (and optional ELEVENLABS_VOICE_ID / ELEVENLABS_MODEL)
// from the environment or from .env. Writes one MP3 per segment to video/voiceover/.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = path.join(root, ".env");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const KEY = (process.env.ELEVENLABS_API_KEY || "").trim();
const VOICE = (process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb").trim();
const MODEL = (process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2").trim();
if (!KEY || /^your_/.test(KEY)) {
  console.error("ELEVENLABS_API_KEY is not set. Add it to .env first.");
  process.exit(1);
}

const { segments } = JSON.parse(readFileSync(path.join(root, "video", "narration.json"), "utf8"));
const outDir = path.join(root, "video", "voiceover");
mkdirSync(outDir, { recursive: true });

const only = process.argv[2]; // optional: regenerate a single segment, e.g. 04-safety
for (const seg of segments) {
  if (only && seg.id !== only) continue;
  process.stdout.write(`Generating ${seg.id} ... `);
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(VOICE)}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text: seg.text, model_id: MODEL, voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
  });
  if (!r.ok) {
    const err = await r.text();
    console.error(`failed (${r.status}): ${err.slice(0, 300)}`);
    process.exit(1);
  }
  const file = path.join(outDir, `${seg.id}.mp3`);
  writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  console.log(`saved ${path.relative(root, file)}`);
}
console.log("\nDone. Drop the MP3s onto your video timeline in order (see video/VIDEO.md).");
