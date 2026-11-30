// WardVoice server: zero dependencies (Node's built-in http module only).
// Serves the app and two optional API routes. The app works fully without
// any API key; keys only unlock the optional Sarvam speech engine.

import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, "public");

// Minimal .env loader (optional file; never required to start)
const envPath = path.join(__dirname, ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const PORT = Number(process.env.PORT) || 3000;
const SARVAM_KEY = (process.env.SARVAM_API_KEY || "").trim();
const hasKey = (k) => !!k && !/^(your|changeme|placeholder|xxx)/i.test(k);
// Leave empty to use Sarvam's current default model.
const SARVAM_MODEL = (process.env.SARVAM_STT_MODEL || "").trim();
// Optional: transcribe | translit | codemix | verbatim | translate (empty = Sarvam default)
const SARVAM_MODE = (process.env.SARVAM_STT_MODE || "").trim();
const SARVAM_URL = process.env.SARVAM_STT_URL || "https://api.sarvam.ai/speech-to-text";

// Optional: ElevenLabs voice for spoken read-backs and the Hindi explanation
const ELEVEN_KEY = (process.env.ELEVENLABS_API_KEY || "").trim();
const ELEVEN_VOICE = (process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb").trim();
const ELEVEN_MODEL = (process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2").trim();
const ttsCache = new Map(); // text -> mp3 Buffer (read-backs repeat a lot; saves credits)

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".mp3": "audio/mpeg",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "microphone=(self), camera=(self)",
  "Cross-Origin-Opener-Policy": "same-origin",
};

function send(res, status, body, type = "application/json; charset=utf-8", extra = {}) {
  res.writeHead(status, { "Content-Type": type, ...SECURITY_HEADERS, ...extra });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req, limit = 10 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error("Audio too large (max 10 MB)."), { status: 413 });
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

async function transcribe(req, res, url) {
  if (!hasKey(SARVAM_KEY)) {
    return send(res, 501, { error: "Sarvam key not set. Add SARVAM_API_KEY to .env, or use the browser speech engine." });
  }
  try {
    const audio = await readBody(req);
    if (!audio.length) return send(res, 400, { error: "No audio received." });
    const lang = url.searchParams.get("lang") || "en-IN";
    const type = (req.headers["content-type"] || "audio/webm").split(";")[0];
    const form = new FormData();
    form.append("file", new Blob([audio], { type }), `speech.${type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : "webm"}`);
    if (SARVAM_MODEL) form.append("model", SARVAM_MODEL);
    if (SARVAM_MODE) form.append("mode", SARVAM_MODE);
    form.append("language_code", lang);
    const r = await fetch(SARVAM_URL, { method: "POST", headers: { "api-subscription-key": SARVAM_KEY }, body: form, signal: AbortSignal.timeout(20000) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return send(res, 502, { error: data?.error?.message || data?.message || `Sarvam returned ${r.status}` });
    return send(res, 200, { transcript: data.transcript || "", language: data.language_code || lang, engine: "sarvam" });
  } catch (e) {
    return send(res, e.status || 502, { error: e.name === "TimeoutError" ? "Speech service timed out." : e.message });
  }
}

async function speakEleven(req, res) {
  if (!hasKey(ELEVEN_KEY)) return send(res, 501, { error: "ElevenLabs key not set. Add ELEVENLABS_API_KEY to .env, or use the browser voice." });
  try {
    const body = JSON.parse((await readBody(req, 20000)).toString("utf8") || "{}");
    const text = String(body.text || "").trim().slice(0, 600);
    if (!text) return send(res, 400, { error: "No text." });
    if (ttsCache.has(text)) return send(res, 200, ttsCache.get(text), "audio/mpeg", { "Cache-Control": "no-store" });
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(ELEVEN_VOICE)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": ELEVEN_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: ELEVEN_MODEL, voice_settings: { stability: 0.55, similarity_boost: 0.75 } }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      return send(res, 502, { error: err?.detail?.message || err?.detail || `ElevenLabs returned ${r.status}` });
    }
    const audio = Buffer.from(await r.arrayBuffer());
    if (ttsCache.size > 200) ttsCache.clear();
    ttsCache.set(text, audio);
    return send(res, 200, audio, "audio/mpeg", { "Cache-Control": "no-store" });
  } catch (e) {
    return send(res, 502, { error: e.name === "TimeoutError" ? "Voice service timed out." : e.message });
  }
}

async function serveStatic(res, urlPath) {
  let rel = decodeURIComponent(urlPath.split("?")[0]);
  if (rel === "/" || rel === "") rel = "/index.html";
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return send(res, 403, { error: "Forbidden" });
  try {
    const s = await stat(file);
    if (s.isFile()) {
      const ext = path.extname(file);
      const body = await readFile(file);
      return send(res, 200, body, MIME[ext] || "application/octet-stream", { "Cache-Control": "no-cache" });
    }
  } catch { /* fall through to SPA */ }
  // Single-page app: unknown paths get the app shell
  const html = await readFile(path.join(PUBLIC, "index.html"));
  return send(res, 200, html, MIME[".html"], { "Cache-Control": "no-cache" });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname === "/api/health") return send(res, 200, { ok: true, service: "wardvoice", time: new Date().toISOString() });
    if (url.pathname === "/api/config") return send(res, 200, { sarvam: hasKey(SARVAM_KEY), elevenlabs: hasKey(ELEVEN_KEY), version: "1.1.0" });
    if (url.pathname === "/api/speak") {
      if (req.method !== "POST") return send(res, 405, { error: "Use POST" });
      return speakEleven(req, res);
    }
    if (url.pathname === "/api/transcribe") {
      if (req.method !== "POST") return send(res, 405, { error: "Use POST" });
      return transcribe(req, res, url);
    }
    if (url.pathname.startsWith("/api/")) return send(res, 404, { error: "Not found" });
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "Method not allowed" });
    return serveStatic(res, url.pathname);
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: "Server error" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`WardVoice running on http://localhost:${PORT}`);
  console.log(`Speech-to-text: browser (always) · Sarvam ${hasKey(SARVAM_KEY) ? "enabled" : "key not set"}`);
  console.log(`Read-back voice: browser (always) · ElevenLabs ${hasKey(ELEVEN_KEY) ? "enabled" : "key not set"}`);
});

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => server.close(() => process.exit(0)));
