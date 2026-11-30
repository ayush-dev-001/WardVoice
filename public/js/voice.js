// Voice layer: push-to-talk capture, live mic level, spoken read-backs.
//
// Speech-to-text engines:
//   "browser" (default, no key): the Web Speech API with lang en-IN.
//   "sarvam"  (optional): audio is recorded and sent to /api/transcribe,
//             which forwards it to Sarvam AI if SARVAM_API_KEY is set.

const SR = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export const voiceSupport = {
  recognition: !!SR,
  mic: typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
  tts: typeof window !== "undefined" && "speechSynthesis" in window,
  secure: typeof window !== "undefined" && window.isSecureContext,
};

const MIC_CONSTRAINTS = {
  audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true, channelCount: 1 },
};

export class PushToTalk {
  constructor({ lang = "en-IN", engine = "browser", onInterim, onLevel } = {}) {
    this.lang = lang;
    this.engine = engine;
    this.onInterim = onInterim || (() => {});
    this.onLevel = onLevel || (() => {});
    this.active = false;
  }

  async start() {
    if (this.active) return;
    this.active = true;
    this.startedAt = performance.now();
    this.finals = [];
    this.interim = "";
    this.peak = 0;
    this.levelSum = 0;
    this.levelFrames = 0;
    this.clippedFrames = 0;
    this.error = null;

    try {
      this.stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
    } catch (e) {
      this.active = false;
      throw new Error(e.name === "NotAllowedError" ? "Microphone permission was denied." : "No microphone found.");
    }
    this.#startMeter();

    if (this.engine === "sarvam") {
      this.chunks = [];
      this.recorder = new MediaRecorder(this.stream);
      this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
      this.recorder.start();
      return;
    }

    if (!SR) throw new Error("Speech recognition needs Chrome or Edge.");
    const rec = new SR();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) this.finals.push({ text: r[0].transcript.trim(), confidence: r[0].confidence || 0 });
        else interim += r[0].transcript;
      }
      this.interim = interim;
      this.onInterim(this.#joined() + (interim ? " " + interim : ""));
    };
    rec.onerror = (ev) => { if (ev.error !== "no-speech" && ev.error !== "aborted") this.error = ev.error; };
    this.ended = new Promise((resolve) => { rec.onend = resolve; });
    this.rec = rec;
    rec.start();
  }

  async stop() {
    if (!this.active) return null;
    this.active = false;
    const durationMs = performance.now() - this.startedAt;
    let segments = [];

    if (this.engine === "sarvam" && this.recorder) {
      const done = new Promise((r) => (this.recorder.onstop = r));
      this.recorder.stop();
      await done;
      this.#stopMeter();
      const blob = new Blob(this.chunks, { type: this.recorder.mimeType || "audio/webm" });
      const res = await fetch(`/api/transcribe?lang=${encodeURIComponent(this.lang)}`, { method: "POST", body: blob, headers: { "Content-Type": blob.type } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Transcription failed.");
      segments = [{ text: data.transcript || "", confidence: 0.9 }];
    } else {
      // Give the recogniser a moment to flush its last final result.
      try { this.rec.stop(); } catch { /* already stopped */ }
      await Promise.race([this.ended, new Promise((r) => setTimeout(r, 1500))]);
      this.#stopMeter();
      segments = this.finals.slice();
      if (!segments.length && this.interim.trim()) segments = [{ text: this.interim.trim(), confidence: 0.5 }];
    }

    const text = segments.map((s) => s.text).join(" ").replace(/\s+/g, " ").trim();
    const avgLevel = this.levelFrames ? this.levelSum / this.levelFrames : 0;
    return {
      text, segments, durationMs, peak: this.peak, avgLevel,
      clipped: this.levelFrames > 0 && this.clippedFrames / this.levelFrames > 0.08,
      error: this.error,
    };
  }

  cancel() {
    this.active = false;
    try { this.rec?.abort(); } catch { /* noop */ }
    try { this.recorder?.state === "recording" && this.recorder.stop(); } catch { /* noop */ }
    this.#stopMeter();
  }

  #joined() { return this.finals.map((f) => f.text).join(" "); }

  #startMeter() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    src.connect(this.analyser);
    const buf = new Uint8Array(this.analyser.fftSize);
    const freq = new Uint8Array(this.analyser.frequencyBinCount);
    const tick = () => {
      if (!this.analyser) return;
      this.analyser.getByteTimeDomainData(buf);
      this.analyser.getByteFrequencyData(freq);
      let sum = 0, max = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = Math.abs(buf[i] - 128) / 128;
        sum += v * v;
        if (v > max) max = v;
      }
      const rms = Math.sqrt(sum / buf.length);
      this.peak = Math.max(this.peak, rms);
      this.levelSum += rms;
      this.levelFrames++;
      if (max > 0.97) this.clippedFrames++;
      this.onLevel(rms, freq);
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  #stopMeter() {
    cancelAnimationFrame(this.raf);
    this.analyser = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.onLevel(0, null);
  }
}

// Decide whether a capture is usable before anything is parsed or saved.
export function assessCapture(cap) {
  if (!cap) return { ok: false, reason: "none", speech: "" };
  if (cap.error === "not-allowed") return { ok: false, reason: "permission", speech: "Microphone permission is blocked." };
  if (cap.error === "network") return { ok: false, reason: "network", speech: "Speech service is offline. Type the note instead." };
  if (cap.durationMs < 500) return { ok: false, reason: "short", speech: "Hold the button while you speak." };
  if (!cap.text) {
    if (cap.peak < 0.02) return { ok: false, reason: "quiet", speech: "I couldn't hear you. Hold the phone closer and repeat." };
    return { ok: false, reason: "noise", speech: "Too noisy. Hold the phone closer and repeat." };
  }
  if (cap.clipped) return { ok: true, warn: "Audio was very loud and may be distorted. Check the transcript." };
  return { ok: true };
}

/* ---------------------------- Speech output ---------------------------- */

let voicesCache = [];
function loadVoices() {
  if (!voiceSupport.tts) return [];
  voicesCache = window.speechSynthesis.getVoices();
  return voicesCache;
}
if (voiceSupport.tts) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

function pickVoice(lang) {
  const voices = voicesCache.length ? voicesCache : loadVoices();
  return voices.find((v) => v.lang === lang) ||
    voices.find((v) => v.lang?.startsWith(lang.split("-")[0]) && /india/i.test(v.name)) ||
    voices.find((v) => v.lang?.startsWith(lang.split("-")[0])) || null;
}

// Read-back voice. "eleven" uses /api/speak (ElevenLabs via our server);
// anything else, or any failure, falls back to the browser's own voice.
let ttsEngine = "browser";
let currentAudio = null;
let onFallback = () => {};
export function setTtsEngine(engine) { ttsEngine = engine; }
export function onTtsFallback(fn) { onFallback = fn; }

export async function speak(text, opts = {}) {
  if (!text) return;
  if (ttsEngine === "eleven") {
    try {
      stopSpeaking();
      const r = await fetch("/api/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "voice failed");
      const url = URL.createObjectURL(await r.blob());
      const audio = new Audio(url);
      currentAudio = audio;
      await new Promise((resolve) => {
        audio.onended = audio.onerror = () => { URL.revokeObjectURL(url); resolve(); };
        audio.play().catch(resolve);
        setTimeout(resolve, 20000);
      });
      if (currentAudio === audio) currentAudio = null;
      return;
    } catch (e) {
      console.warn("ElevenLabs voice unavailable, using browser voice:", e.message);
      ttsEngine = "browser"; // don't retry on every read-back
      onFallback(e.message);
    }
  }
  return speakBrowser(text, opts);
}

function speakBrowser(text, { lang = "en-IN", rate = 1.05 } = {}) {
  return new Promise((resolve) => {
    if (!voiceSupport.tts || !text) return resolve();
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = rate;
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.onend = u.onerror = () => resolve();
    window.speechSynthesis.speak(u);
    setTimeout(resolve, Math.min(15000, 900 + text.length * 70)); // never hang the UI
  });
}

export function stopSpeaking() {
  if (voiceSupport.tts) window.speechSynthesis.cancel();
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
}

/* ------------------------------ Earcons ------------------------------ */

let earCtx;
export function chime(kind = "ok") {
  try {
    earCtx = earCtx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = { ok: [660, 880], warn: [520, 520], block: [330, 220], start: [740] }[kind] || [660];
    notes.forEach((f, i) => {
      const o = earCtx.createOscillator();
      const g = earCtx.createGain();
      o.type = kind === "block" ? "square" : "sine";
      o.frequency.value = f;
      const t = earCtx.currentTime + i * 0.12;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(kind === "block" ? 0.08 : 0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(earCtx.destination);
      o.start(t);
      o.stop(t + 0.2);
    });
  } catch { /* audio not available */ }
}
