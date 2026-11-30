// WardVoice UI. Plain JavaScript modules, no framework, no build step.

import { PATIENTS, WARD, DOCTOR, FREQUENCIES, ROUTES, SENSITIVE_OPTIONS } from "./data.js";
import { parseUtterance, parseConfirm, isPureIntent, describeOrder, speakOrder, buildNote, fmtNum, normalise, similarity } from "./parser.js";
import { checkAll } from "./safety.js";
import { attendantSummary } from "./attendant.js";
import { PushToTalk, assessCapture, speak, stopSpeaking, chime, voiceSupport, setTtsEngine, onTtsFallback } from "./voice.js";
import { store, patientById, patientByQr, eventsFor, buildHandover, openTasks } from "./store.js";

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
const initials = (name) => name.split(" ").map((w) => w[0]).slice(0, 2).join("");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const ICON = {
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg>',
  scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/></svg>',
  nfc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 8.3a6 6 0 0 1 0 7.4M9.5 6a9.5 9.5 0 0 1 0 12M13 3.7a13 13 0 0 1 0 16.6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5L6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M20 6L9 17l-5-5"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
  print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
};

const DEMO_PHRASES = [
  "Fever 102 hai, PCM 650 TDS start karo, blood culture abhi, review at 6",
  "Paracetamol 6500 mg TDS",
  "Start amoxicillin 500 TDS",
  "Stop Lasix",
  "BP low hai, NS bolus 500 ml start karo, repeat BP in 1 hour",
  "Fever down, stop IV antibiotic, switch to oral, recheck CBC tomorrow",
  "SpO2 92, repeat BP in 1 minute",
];

const DEMO_STEPS = [
  { key: "open", label: "Open Bed 12A, Ramesh Kumar" },
  { key: "order", label: 'Hold the mic: "Fever 102 hai, PCM 650 TDS start karo, blood culture abhi, review at 6" — then say "confirm"' },
  { key: "block", label: 'Try a dangerous dose: "Paracetamol 6500 mg TDS"' },
  { key: "allergy", label: 'Try "Start amoxicillin 500 TDS" (he is allergic to penicillin)' },
  { key: "attendant", label: "Tap “Explain to attendant (Hindi)” on any order" },
  { key: "sign", label: "Night log → Sign all" },
  { key: "handover", label: "Open the morning handover" },
];

function demo(step) {
  if (store.markDemo(step)) {
    const done = DEMO_STEPS.filter((s) => (store.get().demo || {})[s.key]).length;
    updateDemoPill();
    if (done === DEMO_STEPS.length) toast("Guided demo complete. That is the whole night in under two minutes.", "green");
  }
}

function updateDemoPill() {
  const el = $("#demo-pill");
  if (!el) return;
  const done = DEMO_STEPS.filter((s) => (store.get().demo || {})[s.key]).length;
  el.hidden = done === DEMO_STEPS.length || store.get().settings.hideDemo;
  el.querySelector("b").textContent = `${done}/${DEMO_STEPS.length}`;
}

function demoCard() {
  const s = store.get();
  if (s.settings?.hideDemo) return "";
  const demoState = s.demo || {};
  const done = DEMO_STEPS.filter((d) => demoState[d.key]).length;
  const next = DEMO_STEPS.find((d) => !demoState[d.key]);
  return `
    <section class="demo-card card">
      <div class="demo-head">
        <div><p class="eyebrow">First time here?</p><h3>60-second guided demo <span class="chip ${done === DEMO_STEPS.length ? "green" : ""}">${done}/${DEMO_STEPS.length}</span></h3></div>
        <button class="btn ghost sm" id="hide-demo">Hide</button>
      </div>
      <ol class="demo-steps">
        ${DEMO_STEPS.map((d) => `<li class="${demoState[d.key] ? "done" : d === next ? "next" : ""}"><span class="demo-tick">${demoState[d.key] ? ICON.check : ""}</span>${esc(d.label)}</li>`).join("")}
      </ol>
      <p class="muted small">No microphone? Every step also works by typing in “No mic? Type what you would say”.</p>
    </section>`;
}

const fmtDur = (ms) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};

/* ------------------------------------------------------------------ */
/* UI state (not persisted)                                             */
/* ------------------------------------------------------------------ */

const ui = {
  view: "ward",
  patientId: null,
  identifiedBy: null,   // "wristband-qr" | "wristband-nfc" | "manual"
  phase: "idle",        // idle | listening | processing | review | confirm-listening
  live: "",
  pending: null,        // { checked, capture, transcript }
  ptt: null,
  serverConfig: { sarvam: false, elevenlabs: false, server: false },
};

/* ------------------------------------------------------------------ */
/* Shell                                                                */
/* ------------------------------------------------------------------ */

function renderShell() {
  document.body.innerHTML = `
    <a class="skip" href="#view">Skip to content</a>
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">${ICON.mic}</div>
        <div>
          <div class="brand-name">WardVoice</div>
          <div class="brand-sub">${esc(WARD.name)} · ${esc(WARD.shift)}</div>
        </div>
      </div>
      <nav class="tabs" aria-label="Main">
        <button data-nav="ward">Ward</button>
        <button data-nav="log">Night log <span class="badge" id="draft-badge" hidden></span></button>
        <button data-nav="handover">Handover</button>
      </nav>
      <div class="top-right">
        <div class="clock" id="clock"></div>
        <button class="icon-btn" id="settings-btn" aria-label="Settings">${ICON.gear}</button>
      </div>
    </header>
    <main id="view" tabindex="-1"></main>
    <button class="demo-pill" id="demo-pill" hidden>Guided demo <b>0/7</b></button>
    <div id="toasts" aria-live="polite"></div>
    <div id="modal-root"></div>
  `;
  document.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => go(b.dataset.nav)));
  $("#settings-btn").addEventListener("click", openSettings);
  $("#demo-pill").addEventListener("click", () => go("ward"));
  tickClock();
  setInterval(tickClock, 15000);
}

function tickClock() {
  const el = $("#clock");
  if (el) el.textContent = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function go(view, patientId = null) {
  if (ui.ptt) ui.ptt.cancel();
  stopSpeaking();
  ui.view = view;
  if (view !== "patient") { ui.patientId = null; ui.pending = null; ui.phase = "idle"; }
  if (patientId) ui.patientId = patientId;
  location.hash = view === "patient" ? `patient/${patientId}` : view;
  render();
  $("#view").focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "instant" });
}

function render() {
  document.querySelectorAll("[data-nav]").forEach((b) => b.classList.toggle("active", b.dataset.nav === ui.view || (ui.view === "patient" && b.dataset.nav === "ward")));
  const drafts = store.get().events.filter((e) => e.status === "draft").length;
  const badge = $("#draft-badge");
  badge.hidden = !drafts;
  badge.textContent = drafts;
  const view = $("#view");
  view.className = `view view-${ui.view}`;
  if (ui.view === "ward") view.innerHTML = wardView();
  if (ui.view === "patient") view.innerHTML = patientView();
  if (ui.view === "log") view.innerHTML = logView();
  if (ui.view === "handover") view.innerHTML = handoverView();
  bindView();
  updateDemoPill();
}

/* ------------------------------------------------------------------ */
/* Ward view                                                            */
/* ------------------------------------------------------------------ */

function wardView() {
  const s = store.get();
  const drafts = s.events.filter((e) => e.status === "draft").length;
  const signed = s.events.filter((e) => e.status === "signed").length;
  const nfc = "NDEFReader" in window;
  const spokenMs = s.events.reduce((n, e) => n + (e.speakingMs || 0), 0);
  return `
    <section class="hero">
      <div>
        <p class="eyebrow">Night duty · ${esc(DOCTOR.name)}</p>
        <h1>Speak it at the bedside. <span class="grad">Hand it over by morning.</span></h1>
        <p class="lede">Identify the patient from the wristband, hold to talk, confirm the read-back. Every overnight event lands in the morning handover.</p>
        <div class="hero-actions">
          <button class="btn primary lg" id="scan-btn">${ICON.scan} Scan wristband</button>
          ${nfc ? `<button class="btn ghost lg" id="nfc-btn">${ICON.nfc} Tap NFC band</button>` : ""}
        </div>
      </div>
      <div class="stats">
        ${stat(PATIENTS.length, "Patients")}
        ${stat(s.events.length, "Notes tonight")}
        ${stat(drafts, "Unsigned drafts", drafts ? "amber" : "")}
        ${stat(s.catches.length, "Safety catches", s.catches.length ? "red" : "")}
        ${stat(signed, "Signed")}
        ${stat(spokenMs ? fmtDur(spokenMs) : "0 s", "Time spent speaking")}
      </div>
    </section>
    ${dueRail()}
    ${demoCard()}
    <div class="section-head">
      <h2>Patients</h2>
      <p class="muted">No scanner handy? Tap a card to open it (marked as manual selection).</p>
    </div>
    <section class="grid" role="list">
      ${PATIENTS.map(patientCard).join("")}
    </section>
  `;
}

const stat = (n, label, tone = "") => `<div class="stat ${tone}"><div class="stat-n">${n}</div><div class="stat-l">${label}</div></div>`;

function patientCard(p) {
  const evts = eventsFor(p.id);
  const drafts = evts.filter((e) => e.status === "draft").length;
  return `
    <button class="pcard sev-${p.severity}" data-open="${p.id}" role="listitem">
      <div class="pcard-top">
        <span class="bed"><span class="bed-l">Bed</span>${esc(p.bed)}</span>
        <span class="sev sev-${p.severity}">${p.severity}</span>
      </div>
      <div class="pcard-name">${esc(p.name)}</div>
      <div class="pcard-meta">${p.age} ${p.sex} · ${esc(p.diagnosis)}</div>
      <div class="pcard-foot">
        ${p.allergies.length ? `<span class="chip red">Allergy: ${esc(p.allergies.map(allergyLabel).join(", "))}</span>` : `<span class="chip">No known allergies</span>`}
        ${evts.length ? `<span class="chip ${drafts ? "amber" : "green"}">${evts.length} note${evts.length > 1 ? "s" : ""}${drafts ? ` · ${drafts} draft` : ""}</span>` : ""}
      </div>
    </button>`;
}

const allergyLabel = (a) => (a === "nsaid" ? "NSAIDs" : cap(a));

/* ------------------------------------------------------------------ */
/* Patient view                                                         */
/* ------------------------------------------------------------------ */

function patientView() {
  const p = patientById(ui.patientId);
  if (!p) return `<p>Patient not found.</p>`;
  const evts = eventsFor(p.id).slice().reverse();
  const idLabel = { "wristband-qr": "Identified by wristband QR", "wristband-nfc": "Identified by NFC wristband", manual: "Selected manually (demo)" }[ui.identifiedBy] || "Selected manually (demo)";
  const idTone = ui.identifiedBy && ui.identifiedBy !== "manual" ? "green" : "amber";
  const engineOk = voiceSupport.recognition || store.get().settings.engine === "sarvam";
  return `
    <button class="btn ghost sm back" data-nav-back>${ICON.back} Ward</button>
    <section class="identity sev-${p.severity}">
      <div class="avatar">${initials(p.name)}</div>
      <div class="id-main">
        <div class="id-row"><span class="bed big">Bed ${esc(p.bed)}</span><span class="chip ${idTone}">${idLabel}</span></div>
        <h1 class="id-name">${esc(p.name)}</h1>
        <div class="id-meta">${p.age} ${p.sex} · ${esc(p.diagnosis)} · <span class="sev sev-${p.severity}">${p.severity}</span></div>
        <div class="id-chips">
          ${p.allergies.length ? p.allergies.map((a) => `<span class="chip red solid">${ICON.alert} Allergic to ${esc(allergyLabel(a))}</span>`).join("") : `<span class="chip">No known allergies</span>`}
        </div>
      </div>
    </section>

    <div class="patient-layout">
      <section class="voice-panel card">
        <div class="ptt-wrap">
          <canvas id="wave" width="320" height="320" aria-hidden="true"></canvas>
          <button class="ptt is-${ui.phase}" id="ptt" aria-label="Hold to talk" ${engineOk ? "" : "disabled"}>
            ${ICON.mic}
          </button>
        </div>
        <div class="ptt-status" id="ptt-status">${pttStatus()}</div>
        <div class="live ${ui.live ? "" : "empty"}" id="live" aria-live="polite">${ui.live ? esc(ui.live) : "Your words appear here as you speak."}</div>
        ${engineOk ? "" : `<p class="notice">${ICON.alert} Live voice needs Chrome or Edge${voiceSupport.secure ? "" : " on https or localhost"}. You can type below to test the same flow.</p>`}

        <details class="type-box" ${engineOk ? "" : "open"}>
          <summary>No mic? Type what you would say</summary>
          <form id="type-form" class="type-form">
            <input id="type-input" autocomplete="off" placeholder='e.g. "PCM 650 TDS start karo"' />
            <button class="btn primary sm" type="submit">Process</button>
          </form>
          <div class="demo-chips">
            <span class="muted small">Demo phrases (fill the box):</span>
            ${DEMO_PHRASES.map((d) => `<button class="chip btn-chip" data-demo="${esc(d)}">${esc(d)}</button>`).join("")}
          </div>
        </details>

        <div class="voice-foot">
          <button class="btn ghost sm" id="private-btn">${ICON.lock} Private (tap, don't speak)</button>
          <span class="muted small">Hold <kbd>Space</kbd> to talk on a keyboard</span>
        </div>
        <div id="review">${ui.pending ? reviewPanel(ui.pending, p) : ""}</div>
      </section>

      <aside class="side">
        ${dueRail(p.id)}
        <section class="card">
          <h3>Current medicines</h3>
          <ul class="meds">
            ${p.meds.map((m) => `<li><b>${esc(cap(m.drug))}</b> <span class="muted">${fmtNum(m.dose)} ${m.unit} · ${m.route} · ${m.freq}</span></li>`).join("")}
          </ul>
          <p class="muted small">${esc(p.summary)}</p>
        </section>
        <section class="card">
          <h3>Tonight</h3>
          ${evts.length ? `<ol class="timeline">${evts.map(timelineItem).join("")}</ol>` : `<p class="muted">No notes yet for this patient.</p>`}
        </section>
      </aside>
    </div>
  `;
}

function pttStatus() {
  return {
    idle: "<b>Hold to talk.</b> Release when you finish.",
    listening: '<b class="rec-dot">Listening…</b> release to finish',
    processing: "<b>Processing…</b>",
    review: "<b>Check the read-back below.</b>",
    "confirm-listening": '<b class="rec-dot">Say "confirm" or "cancel"…</b>',
  }[ui.phase];
}

function timelineItem(e) {
  return `<li class="tl ${e.status}">
    <div class="tl-time">${timeOf(e.time)}</div>
    <div class="tl-body">
      <div>${e.private ? `${ICON.lock} ` : ""}${esc(e.note)}</div>
      <div class="tl-tags"><span class="chip ${e.status === "signed" ? "green" : "amber"}">${e.status}</span>${e.confirmedCritical ? `<span class="chip">confirmed at bedside</span>` : ""}</div>
    </div>
  </li>`;
}

/* ------------------------------ Review ------------------------------ */

function reviewPanel(pending, p) {
  const c = pending.checked;
  const banner = {
    ok: { tone: "green", title: c.critical ? "Ready to confirm" : "Routine note", sub: c.critical ? 'Say "confirm" or tap Confirm.' : "Saved as a draft." },
    warn: { tone: "amber", title: "Check before confirming", sub: "Read the flags below." },
    block: { tone: "red", title: c.unclear.length && !c.orders.some((o) => o.status === "block") ? "I need one more detail" : "Blocked — cannot be saved", sub: c.unclear.length ? "Answer the question below." : "Repeat the order with a safe dose." },
  }[c.status];

  const lowConf = pending.capture?.segments?.some((s) => s.confidence && s.confidence < 0.6);
  return `
    <div class="review tone-${banner.tone}" role="region" aria-label="Read-back">
      <div class="review-banner">
        <div class="rb-icon">${c.status === "ok" ? ICON.check : ICON.alert}</div>
        <div><div class="rb-title">${banner.title}</div><div class="rb-sub">${banner.sub}</div></div>
      </div>

      <div class="heard">
        <span class="muted small">Heard</span>
        <div class="heard-text">${renderTranscript(pending)}</div>
        ${lowConf ? `<div class="muted small">Underlined words were heard with low confidence. Tap Edit to fix.</div>` : ""}
        ${pending.assessWarn ? `<div class="notice small">${esc(pending.assessWarn)}</div>` : ""}
      </div>

      ${c.unclear.map((u) => `
        <div class="unclear">
          <div>${ICON.alert} ${esc(u.prompt)}</div>
          <form class="answer-form" data-answer>
            <input name="answer" placeholder="${u.field === "dose" ? "e.g. 650 mg" : u.field === "frequency" ? "e.g. TDS" : "e.g. pantoprazole"}" autocomplete="off" />
            <button class="btn sm" type="submit">Add</button>
            <button class="btn sm ghost" type="button" data-answer-voice>${ICON.mic} Say it</button>
          </form>
        </div>`).join("")}

      ${c.orders.length ? `<div class="rsec"><h4>Medicine orders</h4>${c.orders.map(orderCard).join("")}</div>` : ""}
      ${c.tasks.length ? `<div class="rsec"><h4>Tasks</h4>${c.tasks.map((t) => `<div class="row-item"><span class="dot ${t.due === "now" ? "red" : "blue"}"></span>${esc(t.text)} <span class="chip">${esc(t.dueLabel)}</span></div>`).join("")}</div>` : ""}
      ${Object.keys(c.vitals).length ? `<div class="rsec"><h4>Vitals</h4><div class="vitals">${Object.entries(c.vitals).map(([k, v]) => `<span class="vital"><span>${k.toUpperCase()}</span>${esc(v)}</span>`).join("")}</div></div>` : ""}
      ${c.observations.length ? `<div class="rsec"><h4>Notes</h4>${c.observations.map((o) => `<div class="row-item">${esc(o)}</div>`).join("")}</div>` : ""}

      <div class="review-actions">
        ${c.status !== "block" && c.critical ? `<button class="btn primary" id="confirm-btn">${ICON.check} Confirm${c.status === "warn" ? " anyway" : ""}</button>` : ""}
        ${c.status === "block" ? `<button class="btn primary" id="redictate-btn">${ICON.mic} Re-dictate</button>` : ""}
        <button class="btn ghost" id="edit-btn">Edit text</button>
        <button class="btn ghost" id="attendant-btn">${ICON.speaker} Explain to attendant (Hindi)</button>
        <button class="btn ghost danger" id="cancel-btn">${ICON.x} Discard</button>
      </div>
      <div id="attendant-out"></div>
    </div>`;
}

function renderTranscript(pending) {
  const segs = pending.capture?.segments;
  if (!segs?.length) return esc(pending.transcript);
  return segs.map((s) => (s.confidence && s.confidence < 0.6 ? `<u title="Low confidence">${esc(s.text)}</u>` : esc(s.text))).join(" ");
}

function orderCard(o) {
  const tone = { ok: "green", warn: "amber", block: "red" }[o.status];
  return `
    <div class="order tone-${tone}">
      <div class="order-main">
        <span class="action ${o.action}">${o.action}</span>
        <div>
          <div class="order-title">${esc(cap(o.drug))}</div>
          <div class="order-sub">${o.action === "stop" ? "Discontinue" : `${o.dose !== null ? `${fmtNum(o.dose)} ${o.unit}` : "dose ?"} · ${ROUTES[o.route]?.label || o.route} · ${o.freq ? FREQUENCIES[o.freq].label : "frequency ?"}`}</div>
        </div>
        <span class="status-pill ${tone}">${{ ok: "OK", warn: "Check", block: "Blocked" }[o.status]}</span>
      </div>
      ${o.issues.length ? `<ul class="issues">${o.issues.map((i) => `<li class="${i.level}">${esc(i.message)}</li>`).join("")}</ul>` : ""}
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Voice flow                                                           */
/* ------------------------------------------------------------------ */

async function startTalk() {
  if (ui.phase === "listening" || ui.phase === "processing") return;
  stopSpeaking();
  const s = store.get().settings;
  ui.live = "";
  ui.ptt = new PushToTalk({
    lang: s.lang, engine: s.engine,
    onInterim: (t) => { ui.live = t; const el = $("#live"); if (el) { el.textContent = t; el.classList.remove("empty"); } },
    onLevel: drawWave,
  });
  try {
    chime("start");
    setPhase("listening");
    await ui.ptt.start();
  } catch (e) {
    setPhase(ui.pending ? "review" : "idle");
    toast(e.message, "red");
  }
}

async function endTalk() {
  if (ui.phase !== "listening" || !ui.ptt) return;
  setPhase("processing");
  let cap;
  try { cap = await ui.ptt.stop(); } catch (e) { toast(e.message, "red"); setPhase("idle"); return; }
  ui.ptt = null;
  const verdict = assessCapture(cap);
  if (!verdict.ok) {
    chime("warn");
    toast(verdict.speech || "Nothing heard.", "amber");
    if (store.get().settings.readback && verdict.speech) speak(verdict.speech);
    setPhase(ui.pending ? "review" : "idle");
    return; // nothing is saved from an unusable capture
  }
  if (!ui.answering && handleIntent(cap.text)) return;
  if (ui.answering) {
    const base = ui.pending.transcript;
    ui.answering = false;
    processTranscript(`${base} ${cap.text}`, null);
    return;
  }
  processTranscript(cap.text, cap, verdict.warn);
}

// "confirm" / "haan" / "cancel" / "nahi" while a read-back is waiting.
// Returns true when the words were a confirmation, not a new clinical note.
function handleIntent(text) {
  if (!isPureIntent(text)) return false;
  const intent = parseConfirm(text);
  if (ui.pending?.checked.critical && ui.pending.checked.status !== "block") {
    if (intent === "confirm") saveDraft(true); else discard();
    return true;
  }
  if (ui.pending && intent === "cancel") { discard(); return true; }
  setPhase(ui.pending ? "review" : "idle");
  toast(intent === "confirm" ? (ui.pending ? "This order is blocked and can't be confirmed." : "Nothing waiting to be confirmed.") : "Nothing to cancel.", "amber");
  return true;
}

function processTranscript(text, capture = null, assessWarn = null) {
  const p = patientById(ui.patientId);
  const parsed = parseUtterance(text, p);
  const checked = checkAll(parsed, p);
  ui.pending = { transcript: text, checked, capture, assessWarn };
  ui.live = text;
  const liveEl = $("#live");
  if (liveEl) { liveEl.textContent = text; liveEl.classList.remove("empty"); }

  // Safety catches are logged even if the order is never saved.
  checked.orders.forEach((o) => o.issues.filter((i) => i.level === "block" && ["ALLERGY", "DOSE_SINGLE", "DOSE_DAILY"].includes(i.code) || i.code === "WRONG_PATIENT")
    .forEach((i) => {
      store.addCatch({ patientId: p.id, code: i.code, message: i.message });
      if (i.code === "DOSE_SINGLE" || i.code === "DOSE_DAILY") demo("block");
      if (i.code === "ALLERGY") demo("allergy");
    }));

  const nothing = !checked.orders.length && !checked.tasks.length && !checked.observations.length && !Object.keys(checked.vitals).length && !checked.unclear.length;
  if (nothing) { setPhase("idle"); toast("Nothing clinical heard. Try again.", "amber"); return; }

  // Routine (no medicine orders, nothing unclear): save straight away as a draft.
  if (!checked.critical && checked.status !== "block") {
    saveDraft(false);
    return;
  }

  setPhase("review");
  readBack(checked);
}

async function readBack(checked) {
  const s = store.get().settings;
  const issueSpeech = checked.orders.flatMap((o) => o.issues.filter((i) => i.level === "block" && i.speech).map((i) => i.speech));
  if (checked.status === "block") {
    chime("block");
    const say = issueSpeech[0] || checked.unclear[0]?.prompt || "Blocked.";
    if (s.readback) await speak(say);
    return;
  }
  chime(checked.status === "warn" ? "warn" : "ok");
  if (!s.readback) return;
  const warnSpeech = checked.orders.flatMap((o) => o.issues.filter((i) => i.level === "warn" && i.speech).map((i) => i.speech));
  const text = [...checked.orders.map(speakOrder), ...warnSpeech, 'Say confirm, or cancel.'].join(" ");
  await speak(text);
  // Hands-free: listen once for "confirm" / "haan" / "cancel" / "nahi".
  if (ui.view === "patient" && ui.pending?.checked === checked && voiceSupport.recognition) listenForConfirm(checked);
}

async function listenForConfirm(checked) {
  setPhase("confirm-listening");
  const ptt = new PushToTalk({ lang: store.get().settings.lang, engine: "browser", onLevel: drawWave, onInterim: (t) => {
    const intent = parseConfirm(t);
    if (intent) finish(intent);
  } });
  ui.ptt = ptt;
  let done = false;
  const finish = async (intent) => {
    if (done) return;
    done = true;
    await ptt.stop().catch(() => {});
    ui.ptt = null;
    if (ui.pending?.checked !== checked) return;
    if (intent === "confirm") saveDraft(true);
    else if (intent === "cancel") discard();
    else setPhase("review");
  };
  try { await ptt.start(); } catch { setPhase("review"); return; }
  setTimeout(() => finish(null), 6000);
}

function saveDraft(confirmed) {
  const p = patientById(ui.patientId);
  const c = ui.pending.checked;
  const e = store.addEvent({
    patientId: p.id,
    transcript: ui.pending.transcript,
    note: buildNote(c),
    orders: c.orders.filter((o) => o.status !== "block").map(({ issues, ...o }) => ({ ...o, flags: issues.filter((i) => i.level === "warn").map((i) => i.code) })),
    tasks: c.tasks,
    vitals: c.vitals,
    observations: c.observations,
    confirmedCritical: confirmed,
    identifiedBy: ui.identifiedBy || "manual",
    speakingMs: Math.round(ui.pending.capture?.durationMs || 0),
  });
  if (confirmed && c.orders.some((o) => o.drug === "paracetamol")) demo("order");
  const tasks = c.tasks.length;
  const msg = confirmed ? "Confirmed. Saved as draft." : `Noted.${tasks ? ` ${tasks} task${tasks > 1 ? "s" : ""} added.` : ""}`;
  chime("ok");
  if (store.get().settings.readback) speak(msg);
  toast(msg, "green", { label: "Undo", fn: () => { store.removeEvent(e.id); toast("Removed.", ""); render(); } });
  ui.pending = null;
  ui.live = "";
  ui.phase = "idle";
  render();
}

function discard() {
  ui.pending = null;
  ui.live = "";
  stopSpeaking();
  ui.phase = "idle";
  render();
  toast("Discarded. Nothing was saved.", "");
}

function setPhase(phase) {
  ui.phase = phase;
  const btn = $("#ptt");
  if (btn) btn.className = `ptt is-${phase}`;
  const st = $("#ptt-status");
  if (st) st.innerHTML = pttStatus();
  if (phase === "review" || (phase === "idle" && ui.view === "patient")) {
    const r = $("#review");
    if (r) {
      const p = patientById(ui.patientId);
      r.innerHTML = ui.pending ? reviewPanel(ui.pending, p) : "";
      bindReview();
      if (ui.pending) r.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }
}

/* --------------------------- Waveform ring --------------------------- */

function drawWave(level, freq) {
  const c = $("#wave");
  if (!c) return;
  const ctx = c.getContext("2d");
  const W = c.width, H = c.height, cx = W / 2, cy = H / 2;
  ctx.clearRect(0, 0, W, H);
  if (!freq) return;
  const bars = 64, r0 = 78;
  const hot = ui.phase === "listening" || ui.phase === "confirm-listening";
  const accent = hot ? "#ff5a52" : getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#7c9cff";
  ctx.lineCap = "round";
  for (let i = 0; i < bars; i++) {
    const v = freq[Math.floor((i / bars) * freq.length * 0.6)] / 255;
    const len = 6 + v * 58 + level * 40;
    const a = (i / bars) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.35 + v * 0.65;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ */
/* Night log                                                            */
/* ------------------------------------------------------------------ */

function logView() {
  const s = store.get();
  const evts = s.events.slice().sort((a, b) => b.time.localeCompare(a.time));
  const drafts = evts.filter((e) => e.status === "draft").length;
  return `
    <div class="page-head">
      <div>
        <p class="eyebrow">Before handover</p>
        <h1>Night log</h1>
        <p class="lede">Every note from tonight, one line each. Fix anything, then sign once.</p>
        ${evts.length ? `<p class="muted"><b>${evts.length} note${evts.length > 1 ? "s" : ""}</b> from <b>${fmtDur(evts.reduce((n, e) => n + (e.speakingMs || 0), 0))}</b> of speaking.</p>` : ""}
      </div>
      <button class="btn primary lg" id="sign-all" ${drafts ? "" : "disabled"}>${ICON.check} Sign all ${drafts ? `(${drafts})` : ""}</button>
    </div>
    ${evts.length ? `<section class="log card">${evts.map(logRow).join("")}</section>` : emptyState("No notes yet", "Open a patient from the ward and hold to talk.")}
    ${s.catches.length ? `
      <section class="card catches">
        <h3>${ICON.alert} Safety catches tonight (${s.catches.length})</h3>
        ${s.catches.slice().reverse().map((c) => `<div class="row-item"><span class="tl-time">${timeOf(c.time)}</span> <b>Bed ${esc(patientById(c.patientId)?.bed)}</b> ${esc(c.message)}</div>`).join("")}
      </section>` : ""}
    <details class="card audit">
      <summary>Audit log (${s.audit.length} entries)</summary>
      <div class="audit-list">${s.audit.slice().reverse().map((a) => `<div class="audit-row"><span class="mono">${timeOf(a.at)}</span><span class="mono">${esc(a.by)}</span><span class="chip">${esc(a.action.replace(/_/g, " "))}</span><span>${a.patientId ? `Bed ${esc(patientById(a.patientId)?.bed)} · ` : ""}${esc(a.detail)}</span></div>`).join("")}</div>
    </details>`;
}

function logRow(e) {
  const p = patientById(e.patientId);
  return `
    <div class="log-row ${e.status}">
      <div class="tl-time">${timeOf(e.time)}</div>
      <div class="log-who"><b>Bed ${esc(p.bed)}</b><span class="muted">${esc(p.name)}</span></div>
      <div class="log-note">
        ${e.status === "draft" ? `<div class="note-edit" contenteditable="true" data-edit="${e.id}" spellcheck="false">${esc(e.note)}</div>` : `<div>${esc(e.note)}</div>`}
        <div class="tl-tags">
          <span class="chip ${e.status === "signed" ? "green" : "amber"}">${e.status}</span>
          ${e.confirmedCritical ? `<span class="chip">critical order confirmed</span>` : ""}
          ${e.private ? `<span class="chip">${ICON.lock} private</span>` : ""}
          ${e.edited ? `<span class="chip">edited</span>` : ""}
          ${e.identifiedBy && e.identifiedBy !== "manual" ? `<span class="chip green">wristband</span>` : ""}
        </div>
      </div>
      ${e.status === "draft" ? `<button class="icon-btn" data-del="${e.id}" aria-label="Delete draft">${ICON.x}</button>` : `<span></span>`}
    </div>`;
}


/* ------------------------------------------------------------------ */
/* Due-task rail + spoken reminders                                     */
/* ------------------------------------------------------------------ */

function relTime(at) {
  const diff = Math.round((at - Date.now()) / 60000);
  if (diff <= -1) return { text: `overdue ${fmtMins(-diff)}`, tone: "red" };
  if (diff < 1) return { text: "due now", tone: "red" };
  if (diff <= 15) return { text: `in ${fmtMins(diff)}`, tone: "amber" };
  return { text: `in ${fmtMins(diff)}`, tone: "" };
}
const fmtMins = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim());

function dueRail(patientId = null) {
  const tasks = openTasks().filter((t) => t.at !== null && (!patientId || t.patientId === patientId)).slice(0, patientId ? 6 : 8);
  if (!tasks.length) return patientId ? "" : `<section class="due-rail empty-rail" id="due-rail"><span class="muted small">${ICON.clock} No timed tasks yet. Say "review at 6" or "repeat BP in 1 minute" and it shows up here with a spoken reminder.</span></section>`;
  const canNotify = "Notification" in window && Notification.permission === "default";
  return `
    <section class="due-rail" id="due-rail">
      <div class="due-head">
        <h3>${ICON.bell} Due next</h3>
        ${canNotify ? `<button class="btn sm ghost" id="notify-btn">Enable phone alerts</button>` : ""}
      </div>
      <div class="due-list">
        ${tasks.map((tk) => {
          const p = patientById(tk.patientId);
          const r = relTime(tk.at);
          return `<div class="due-item tone-${r.tone || "plain"}">
            <button class="due-open" data-open="${p.id}"><span class="bed">${esc(p.bed)}</span><span><b>${esc(tk.text)}</b><span class="muted small">${esc(p.name)}</span></span></button>
            <span class="due-time ${r.tone}">${r.text}</span>
            <button class="icon-btn sm" data-done="${tk.key}" aria-label="Mark done">${ICON.check}</button>
          </div>`;
        }).join("")}
      </div>
    </section>`;
}

function refreshRail() {
  const el = $("#due-rail");
  if (!el) return;
  const fresh = document.createElement("div");
  fresh.innerHTML = dueRail(ui.view === "patient" ? ui.patientId : null);
  const next = fresh.firstElementChild;
  if (next) { el.replaceWith(next); bindRail(); } else el.remove();
}

function bindRail() {
  document.querySelectorAll("#due-rail [data-open]").forEach((b) => b.addEventListener("click", () => openPatient(b.dataset.open, "manual")));
  document.querySelectorAll("#due-rail [data-done]").forEach((b) => b.addEventListener("click", () => { store.toggleTask(b.dataset.done); toast("Task done.", "green"); refreshRail(); }));
  $("#notify-btn")?.addEventListener("click", async () => { await Notification.requestPermission(); refreshRail(); });
}

// Big, unmissable "due now" banner (a tired doctor misses a small toast)
function showAlert(p, tk) {
  document.querySelector(".due-alert")?.remove();
  const el = document.createElement("div");
  el.className = "due-alert";
  el.setAttribute("role", "alert");
  el.innerHTML = `
    <div class="due-alert-icon">${ICON.bell}</div>
    <div class="due-alert-text"><span>Due now · Bed ${esc(p.bed)} · ${esc(p.name)}</span><b>${esc(tk.text)}</b></div>
    <button class="btn sm primary" data-a="done">${ICON.check} Done</button>
    <button class="btn sm ghost" data-a="open">Open</button>
    <button class="icon-btn sm" data-a="close" aria-label="Dismiss">${ICON.x}</button>`;
  document.body.appendChild(el);
  const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 350); };
  el.querySelector('[data-a="done"]').addEventListener("click", () => { store.toggleTask(tk.key); close(); refreshRail(); toast("Task done.", "green"); });
  el.querySelector('[data-a="open"]').addEventListener("click", () => { close(); openPatient(p.id, "manual"); });
  el.querySelector('[data-a="close"]').addEventListener("click", close);
  setTimeout(close, 30000);
}

function checkReminders() {
  const s = store.get();
  for (const tk of openTasks()) {
    if (tk.at === null || tk.at > Date.now() || s.reminded[tk.key]) continue;
    // Tasks due "now" at creation are already on screen: don't nag about them.
    if (tk.due === "now" && Date.now() - new Date(tk.from).getTime() < 90000) { store.markReminded(tk.key); continue; }
    store.markReminded(tk.key);
    const p = patientById(tk.patientId);
    const say = `Reminder. Bed ${p.bed}, ${p.name}: ${tk.text} is due now.`;
    chime("warn");
    if (s.settings.readback) speak(speakable(say));
    showAlert(p, tk);
    try { if ("Notification" in window && Notification.permission === "granted") new Notification(`Bed ${p.bed}: ${tk.text}`, { body: `${p.name} — due now`, tag: tk.key }); } catch { /* ignore */ }
  }
  refreshRail();
}

/* ------------------------------------------------------------------ */
/* Ask WardVoice: the morning doctor asks by voice, WardVoice answers   */
/* ------------------------------------------------------------------ */

function findPatientInQuery(q) {
  const n = normalise(q);
  const bedM = n.match(/\b(\d{1,2})\s*([ab])?\b/);
  if (bedM) {
    const num = bedM[1], letter = (bedM[2] || "").toUpperCase();
    const hits = PATIENTS.filter((p) => p.bed === `${num}${letter}` || (!letter && p.bed.replace(/[AB]$/, "") === num));
    if (hits.length === 1) return { patient: hits[0] };
    if (hits.length > 1) return { ambiguous: hits };
  }
  let best = null;
  for (const p of PATIENTS) {
    for (const part of p.name.toLowerCase().split(" ")) {
      for (const w of n.split(" ")) {
        if (w.length < 3) continue;
        const sc = similarity(w, part);
        if (sc >= 0.75 && (!best || sc > best.sc)) best = { p, sc };
      }
    }
  }
  return best ? { patient: best.p } : {};
}

// Short version for speaking aloud (the full text stays on screen)
function spokenPatientBrief(h) {
  const p = h.patient;
  const parts = [`Bed ${p.bed}, ${p.name}. ${cap(h.severity)}.`];
  if (p.allergies.length) parts.push(`Allergic to ${p.allergies.map(allergyLabel).join(" and ")}.`);
  const evts = h.events.filter((e) => !e.private);
  if (!evts.length) parts.push("No overnight events.");
  else {
    const orders = evts.flatMap((e) => e.orders || []);
    const vit = evts.reduce((a, e) => ({ ...a, ...(e.vitals || {}) }), {});
    if (vit.temp) parts.push(vit.temp === "Afebrile" ? "Now afebrile." : `Temperature ${vit.temp.replace("°F", " Fahrenheit")}.`);
    if (vit.spo2) parts.push(`Saturation ${vit.spo2.replace("%", " percent")}.`);
    if (orders.length) parts.push(`${orders.map((o) => o.action === "stop" ? `${o.drug} stopped` : o.action === "switch" ? `${o.drug} switched to oral` : `${o.drug} ${fmtNum(o.dose)} ${o.unit === "mg" ? "milligrams" : o.unit} started`).join(", ")}.`);
  }
  if (h.catches.length) parts.push(`${h.catches.length} unsafe order${h.catches.length > 1 ? "s were" : " was"} blocked overnight.`);
  const open = h.tasks.filter((t) => !t.done);
  parts.push(open.length ? `Pending: ${open.slice(0, 3).map((t) => t.text).join(", ")}.` : "No pending tasks.");
  return parts.join(" ");
}

function spokenPatientSummary(h) {
  const p = h.patient;
  const parts = [`Bed ${p.bed}, ${p.name}, ${p.age}, ${p.diagnosis}. Severity: ${h.severity}.`];
  if (p.allergies.length) parts.push(`Allergic to ${p.allergies.map(allergyLabel).join(" and ")}.`);
  if (!h.events.length) parts.push("No overnight events.");
  h.events.forEach((e) => parts.push(`At ${timeOf(e.time)}: ${e.private ? "a confidential entry, see the record" : e.note}`));
  h.catches.forEach((c) => parts.push(`Caught overnight: ${c.message}`));
  const open = h.tasks.filter((t) => !t.done);
  parts.push(open.length ? `${open.length} open task${open.length > 1 ? "s" : ""}: ${open.map((t) => `${t.text}, ${t.dueLabel.toLowerCase()}`).join("; ")}.` : "No open tasks.");
  return parts.join(" ");
}

function answerQuery(q) {
  const n = normalise(q);
  if (/\b(pending|baaki|baki|todo|to do|tasks?|due|kya karna|remaining|left)\b/.test(n) && !/\b\d{1,2}\s*[ab]?\b/.test(n)) {
    const tasks = openTasks();
    if (!tasks.length) return "No open tasks on the ward.";
    return `${tasks.length} open task${tasks.length > 1 ? "s" : ""}. ` + tasks.slice(0, 6).map((tk) => {
      const p = patientById(tk.patientId);
      return `Bed ${p.bed}: ${tk.text}${tk.at ? `, ${relTime(tk.at).text}` : ""}.`;
    }).join(" ");
  }
  if (/\b(sab|all|everything|whole|poora|pura|ward|summary|overview)\b/.test(n) && !/\b\d{1,2}\s*[ab]?\b/.test(n)) {
    const all = PATIENTS.map(buildHandover);
    const busy = all.filter((h) => h.events.length);
    const unstable = all.filter((h) => h.severity === "unstable");
    const catches = store.get().catches.length;
    return `${busy.length} of ${PATIENTS.length} patients had overnight events. ${unstable.length ? `Unstable: ${unstable.map((h) => `bed ${h.patient.bed}`).join(", ")}.` : "No unstable patients."} ${catches} safety catch${catches === 1 ? "" : "es"} tonight. ${openTasks().length} open tasks.`;
  }
  const f = findPatientInQuery(q);
  if (f.ambiguous) return `Did you mean ${f.ambiguous.map((p) => `bed ${p.bed}, ${p.name}`).join(", or ")}? Say the bed with its letter.`;
  if (!f.patient) return `I didn't catch which patient. Say a bed number, like "bed 12 A", or a name.`;
  return spokenPatientSummary(buildHandover(f.patient));
}

// "Bed 12A" is read by most voices as "twelve-ay"; spacing it keeps it clear.
const speakable = (s) => s.replace(/\b(\d{1,2})([AB])\b/g, "$1 $2");

async function runQuery(q) {
  const out = $("#ask-out");
  const answer = answerQuery(q);
  const f = findPatientInQuery(q);
  const isPatient = f.patient && !/\b(pending|baaki|baki|todo|tasks?|due|summary|overview|ward)\b/.test(normalise(q));
  const spoken = isPatient ? spokenPatientBrief(buildHandover(f.patient)) : answer;
  if (out) out.innerHTML = `<div class="ask-answer"><div class="muted small">You asked: “${esc(q)}”</div><p>${esc(answer)}</p></div>`;
  demo("handover");
  await speak(speakable(spoken));
}

let askPtt = null;
async function askStart() {
  if (askPtt) return;
  stopSpeaking();
  const s = store.get().settings;
  askPtt = new PushToTalk({ lang: s.lang, engine: s.engine, onInterim: (t) => { const o = $("#ask-out"); if (o) o.innerHTML = `<div class="ask-answer"><p class="muted">${esc(t)}</p></div>`; } });
  $("#ask-btn")?.classList.add("is-listening");
  try { chime("start"); await askPtt.start(); } catch (e) { askPtt = null; $("#ask-btn")?.classList.remove("is-listening"); toast(e.message, "red"); }
}
async function askEnd() {
  if (!askPtt) return;
  const cap = await askPtt.stop().catch(() => null);
  askPtt = null;
  $("#ask-btn")?.classList.remove("is-listening");
  const v = assessCapture(cap);
  if (!v.ok) { toast(v.speech || "Nothing heard.", "amber"); return; }
  runQuery(cap.text);
}

function askPanel() {
  return `
    <section class="ask card">
      <div class="ask-main">
        <button class="ask-btn" id="ask-btn" aria-label="Hold to ask WardVoice">${ICON.mic}</button>
        <div>
          <h3>Ask WardVoice</h3>
          <p class="muted small">Hold and ask: “Bed 12A ka kya hua raat ko?” · “What’s pending?” · “Ward summary”</p>
          <form id="ask-form" class="type-form"><input id="ask-input" placeholder="…or type a question" autocomplete="off"/><button class="btn sm primary" type="submit">Ask</button></form>
        </div>
      </div>
      <div id="ask-out"></div>
    </section>`;
}

/* ------------------------------------------------------------------ */
/* Handover (I-PASS)                                                    */
/* ------------------------------------------------------------------ */

function handoverView() {
  const all = PATIENTS.map(buildHandover);
  const withEvents = all.filter((h) => h.events.length || h.catches.length);
  const quiet = all.filter((h) => !h.events.length && !h.catches.length);
  const unsigned = all.reduce((n, h) => n + h.unsigned, 0);
  return `
    <div class="page-head">
      <div>
        <p class="eyebrow">I-PASS format · generated ${timeOf(new Date().toISOString())}</p>
        <h1>Morning handover</h1>
        <p class="lede">For the day team. Built only from tonight's notes.</p>
      </div>
      <div class="head-actions">
        <button class="btn primary lg" id="whatsapp-btn" ${withEvents.length ? "" : "disabled"}>${ICON.share} Copy for WhatsApp</button>
        <button class="btn ghost lg" id="print-btn">${ICON.print} Print</button>
      </div>
    </div>
    ${askPanel()}
    ${unsigned ? `<div class="notice block">${ICON.alert} ${unsigned} note${unsigned > 1 ? "s are" : " is"} still unsigned. <button class="btn sm" data-nav-to="log">Review and sign</button></div>` : ""}
    ${withEvents.length ? withEvents.map(handoverCard).join("") : emptyState("Quiet night so far", "Notes you speak tonight will appear here, grouped by patient.")}
    ${quiet.length ? `<section class="card quiet"><h3>No overnight events</h3><p class="muted">${quiet.map((h) => `Bed ${esc(h.patient.bed)} ${esc(h.patient.name)}`).join(" · ")}</p></section>` : ""}`;
}

function handoverText() {
  const lines = [`*WardVoice handover — ${WARD.name}*`, `${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${timeOf(new Date().toISOString())} · from ${DOCTOR.name}`, ""];
  for (const h of PATIENTS.map(buildHandover).filter((x) => x.events.length || x.catches.length)) {
    const p = h.patient;
    lines.push(`*Bed ${p.bed} · ${p.name}, ${p.age}${p.sex}* — ${p.diagnosis} [${h.severity.toUpperCase()}]`);
    if (p.allergies.length) lines.push(`⚠️ Allergy: ${p.allergies.map(allergyLabel).join(", ")}`);
    h.events.forEach((e) => lines.push(`• ${timeOf(e.time)} ${e.private ? "Confidential entry — see record" : e.note}${e.status === "draft" ? " (unsigned)" : ""}`));
    const open = h.tasks.filter((t) => !t.done);
    if (open.length) lines.push(`☐ To do: ${open.map((t) => `${t.text} (${t.dueLabel})`).join("; ")}`);
    h.catches.forEach((c) => lines.push(`🛑 Caught overnight: ${c.message}`));
    lines.push("");
  }
  lines.push("_Please reply ✅ once read back._");
  return lines.join("\n");
}

async function copyForWhatsApp() {
  const text = handoverText();
  try {
    if (navigator.share && /Android|iPhone/i.test(navigator.userAgent)) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast("Handover copied. Paste it into the team WhatsApp group.", "green"); }
  } catch {
    openModal(`<h2>Copy handover</h2><textarea class="copy-area" readonly>${esc(text)}</textarea><div class="modal-actions"><button class="btn primary" data-close>Done</button></div>`);
  }
}

function handoverCard(h) {
  const p = h.patient;
  const v = h.vitalsLatest;
  return `
    <article class="ipass card sev-${h.severity}">
      <header class="ipass-head">
        <div><span class="bed">Bed ${esc(p.bed)}</span> <b>${esc(p.name)}</b> <span class="muted">${p.age} ${p.sex} · ${esc(p.diagnosis)}</span></div>
        ${h.acknowledged ? `<span class="chip green">${ICON.check} Received ${timeOf(h.acknowledged)}</span>` : ""}
      </header>
      <div class="ipass-grid">
        <div class="ip"><div class="ip-k">I</div><div><h4>Illness severity</h4><span class="sev sev-${h.severity}">${h.severity}</span></div></div>
        <div class="ip"><div class="ip-k">P</div><div><h4>Patient summary</h4>
          <p>${esc(p.summary)}</p>
          ${Object.keys(v).length ? `<div class="vitals">${Object.entries(v).map(([k, val]) => `<span class="vital"><span>${k.toUpperCase()}</span>${esc(val)}</span>`).join("")}</div>` : ""}
          <ul class="ev">${h.events.map((e) => `<li><span class="tl-time">${timeOf(e.time)}</span> ${esc(e.note)} ${e.status === "draft" ? '<span class="chip amber">unsigned</span>' : ""}</li>`).join("")}</ul>
        </div></div>
        <div class="ip"><div class="ip-k">A</div><div><h4>Action list</h4>
          ${h.tasks.length ? h.tasks.map((t) => `<label class="task ${t.done ? "done" : ""}"><input type="checkbox" data-task="${t.key}" ${t.done ? "checked" : ""}/> ${esc(t.text)} <span class="chip">${esc(t.dueLabel)}</span></label>`).join("") : `<p class="muted">No open tasks.</p>`}
        </div></div>
        <div class="ip"><div class="ip-k">S</div><div><h4>Situation awareness</h4>
          ${p.allergies.length ? `<p class="red-text">${ICON.alert} Allergic to ${esc(p.allergies.map(allergyLabel).join(", "))}</p>` : ""}
          ${h.catches.length ? h.catches.map((c) => `<p class="amber-text">${timeOf(c.time)} — caught: ${esc(c.message)}</p>`).join("") : ""}
          ${h.orders.filter((o) => o.flags?.length).map((o) => `<p class="amber-text">Confirmed with flags: ${esc(describeOrder(o))} (${esc(o.flags.join(", ").toLowerCase().replace(/_/g, " "))})</p>`).join("")}
          ${!p.allergies.length && !h.catches.length ? `<p class="muted">Nothing flagged overnight.</p>` : ""}
        </div></div>
        <div class="ip"><div class="ip-k">S</div><div><h4>Synthesis by receiver</h4>
          ${h.acknowledged ? `<p class="muted">Read back and accepted.</p>` : `<button class="btn sm" data-ack="${p.id}">${ICON.check} I've read this back</button>`}
        </div></div>
      </div>
    </article>`;
}

const emptyState = (title, sub) => `<div class="empty-state"><div class="empty-icon">${ICON.mic}</div><h3>${title}</h3><p class="muted">${sub}</p></div>`;

/* ------------------------------------------------------------------ */
/* Binding                                                              */
/* ------------------------------------------------------------------ */

function bindView() {
  document.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => openPatient(b.dataset.open, "manual")));
  document.querySelectorAll("[data-nav-back]").forEach((b) => b.addEventListener("click", () => go("ward")));
  document.querySelectorAll("[data-nav-to]").forEach((b) => b.addEventListener("click", () => go(b.dataset.navTo)));
  $("#scan-btn")?.addEventListener("click", scanWristband);
  $("#hide-demo")?.addEventListener("click", () => { store.setSetting("hideDemo", true); render(); });
  $("#nfc-btn")?.addEventListener("click", tapNfc);

  if (ui.view === "patient") {
    const btn = $("#ptt");
    if (btn) {
      btn.addEventListener("pointerdown", (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); startTalk(); });
      btn.addEventListener("pointerup", endTalk);
      btn.addEventListener("pointercancel", endTalk);
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    $("#type-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("#type-input").value.trim();
      if (v && !handleIntent(v)) processTranscript(v);
    });
    document.querySelectorAll("[data-demo]").forEach((b) => b.addEventListener("click", () => { $("#type-input").value = b.dataset.demo; $("#type-input").focus(); }));
    $("#private-btn")?.addEventListener("click", openPrivate);
    bindReview();
  }

  if (ui.view === "log") {
    $("#sign-all")?.addEventListener("click", confirmSignAll);
    document.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { store.removeEvent(b.dataset.del); render(); toast("Draft deleted.", ""); }));
    document.querySelectorAll("[data-edit]").forEach((el) => el.addEventListener("blur", () => {
      const txt = el.textContent.trim();
      const e = store.get().events.find((x) => x.id === el.dataset.edit);
      if (e && txt && txt !== e.note) { store.updateEventNote(e.id, txt); toast("Edit saved.", "green"); }
    }));
  }

  bindRail();
  if (ui.view === "handover") {
    demo("handover");
    const ab = $("#ask-btn");
    if (ab) {
      ab.addEventListener("pointerdown", (e) => { e.preventDefault(); askStart(); });
      ab.addEventListener("pointerup", askEnd);
      ab.addEventListener("pointercancel", askEnd);
    }
    $("#ask-form")?.addEventListener("submit", (e) => { e.preventDefault(); const q = $("#ask-input").value.trim(); if (q) runQuery(q); });
    $("#whatsapp-btn")?.addEventListener("click", copyForWhatsApp);
    $("#print-btn")?.addEventListener("click", () => window.print());
    document.querySelectorAll("[data-task]").forEach((c) => c.addEventListener("change", () => { store.toggleTask(c.dataset.task); render(); }));
    document.querySelectorAll("[data-ack]").forEach((b) => b.addEventListener("click", () => { store.acknowledge(b.dataset.ack); render(); toast("Handover received.", "green"); }));
  }
}

function bindReview() {
  $("#confirm-btn")?.addEventListener("click", () => { ui.ptt?.cancel(); saveDraft(true); });
  $("#cancel-btn")?.addEventListener("click", () => { ui.ptt?.cancel(); discard(); });
  $("#redictate-btn")?.addEventListener("click", () => { ui.pending = null; ui.live = ""; setPhase("idle"); toast("Hold the mic and say the order again.", ""); $("#ptt")?.focus(); });
  $("#edit-btn")?.addEventListener("click", () => {
    const t = prompt("Edit what was heard:", ui.pending.transcript);
    if (t && t.trim()) processTranscript(t.trim());
  });
  $("#attendant-btn")?.addEventListener("click", explainToAttendant);
  document.querySelectorAll("[data-answer]").forEach((f) => f.addEventListener("submit", (e) => {
    e.preventDefault();
    const ans = new FormData(f).get("answer")?.toString().trim();
    if (ans) processTranscript(`${ui.pending.transcript} ${ans}`);
  }));
  document.querySelectorAll("[data-answer-voice]").forEach((b) => {
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); ui.answering = true; startTalk(); });
    b.addEventListener("pointerup", endTalk);
  });
}

async function explainToAttendant() {
  demo("attendant");
  const p = patientById(ui.patientId);
  const { hindi, english } = attendantSummary(ui.pending.checked, p);
  const out = $("#attendant-out");
  out.innerHTML = `<div class="attendant"><div class="hi" lang="hi">${esc(hindi)}</div><div class="muted small">${esc(english)}</div></div>`;
  await speak(hindi, { lang: "hi-IN", rate: 0.95 });
}

/* ------------------------------------------------------------------ */
/* Patient identification: QR (BarcodeDetector) and NFC (Web NFC)      */
/* ------------------------------------------------------------------ */

function openPatient(id, via) {
  if (id === "P-1201") demo("open");
  ui.identifiedBy = via;
  ui.pending = null;
  ui.live = "";
  ui.phase = "idle";
  go("patient", id);
  const p = patientById(id);
  if (via !== "manual" && store.get().settings.readback) speak(speakable(`${p.name}, ${p.age}, bed ${p.bed}.`));
}

async function scanWristband() {
  if (!("BarcodeDetector" in window)) {
    toast("QR scanning works in Chrome on Android. On this device, tap a patient card instead.", "amber");
    return;
  }
  let stream;
  const modal = openModal(`
    <h2>Scan wristband</h2>
    <p class="muted">Point the camera at the QR code on the patient's band.</p>
    <video id="scan-video" playsinline muted></video>
    <div class="modal-actions"><button class="btn ghost" data-close>Cancel</button></div>`, () => stream?.getTracks().forEach((t) => t.stop()));
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    const video = $("#scan-video", modal);
    video.srcObject = stream;
    await video.play();
    const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
    const loop = async () => {
      if (!document.body.contains(video)) return;
      const codes = await detector.detect(video).catch(() => []);
      const hit = codes.map((c) => patientByQr(c.rawValue.trim())).find(Boolean);
      if (hit) { closeModal(); chime("ok"); openPatient(hit.id, "wristband-qr"); return; }
      requestAnimationFrame(loop);
    };
    loop();
  } catch {
    closeModal();
    toast("Camera not available. Tap a patient card instead.", "amber");
  }
}

async function tapNfc() {
  try {
    const reader = new window.NDEFReader();
    await reader.scan();
    toast("Hold the phone against the wristband…", "");
    reader.onreading = (ev) => {
      for (const rec of ev.message.records) {
        if (rec.recordType !== "text") continue;
        const text = new TextDecoder(rec.encoding || "utf-8").decode(rec.data).trim();
        const p = patientByQr(text);
        if (p) { chime("ok"); openPatient(p.id, "wristband-nfc"); return; }
      }
      toast("This tag is not a WardVoice wristband.", "amber");
    };
  } catch (e) {
    toast(`NFC unavailable: ${e.message}`, "amber");
  }
}

/* ------------------------------------------------------------------ */
/* Modals: private entry, sign-all, settings                            */
/* ------------------------------------------------------------------ */

function openPrivate() {
  const p = patientById(ui.patientId);
  const m = openModal(`
    <h2>${ICON.lock} Private entry</h2>
    <p class="muted">For details that should never be said aloud in a shared ward. Tap to add. Nothing is spoken or read back.</p>
    <div class="private-list">${SENSITIVE_OPTIONS.map((o, i) => `<button class="btn ghost block-btn" data-private="${i}">${esc(o)}</button>`).join("")}</div>
    <div class="modal-actions"><button class="btn ghost" data-close>Close</button></div>`);
  m.querySelectorAll("[data-private]").forEach((b) => b.addEventListener("click", () => {
    store.logPrivate(p.id, SENSITIVE_OPTIONS[Number(b.dataset.private)]);
    closeModal();
    toast("Added privately. Nothing was spoken.", "green");
    render();
  }));
}

function confirmSignAll() {
  const n = store.get().events.filter((e) => e.status === "draft").length;
  const m = openModal(`
    <h2>Sign ${n} note${n > 1 ? "s" : ""}?</h2>
    <p>You are signing as <b>${esc(DOCTOR.name)}</b> (${esc(DOCTOR.id)}). Every medicine order in these notes was confirmed at the bedside. Signed notes can't be edited.</p>
    <div class="modal-actions"><button class="btn ghost" data-close>Not yet</button><button class="btn primary" id="do-sign">${ICON.check} Sign all</button></div>`);
  $("#do-sign", m).addEventListener("click", () => {
    const count = store.signAll();
    demo("sign");
    closeModal();
    chime("ok");
    toast(`${count} note${count > 1 ? "s" : ""} signed. Handover is ready.`, "green", { label: "Open handover", fn: () => go("handover") });
    render();
  });
}

function openSettings() {
  const s = store.get().settings;
  const sc = ui.serverConfig;
  const m = openModal(`
    <h2>Settings</h2>
    <label class="setting"><input type="checkbox" id="set-readback" ${s.readback ? "checked" : ""}/> <span><b>Spoken read-back</b><br><span class="muted small">The app speaks orders back and listens for "confirm".</span></span></label>
    <label class="setting-col"><b>Speech engine</b>
      <select id="set-engine">
        <option value="browser" ${s.engine === "browser" ? "selected" : ""}>Browser speech recognition (no key needed)</option>
        <option value="sarvam" ${s.engine === "sarvam" ? "selected" : ""} ${sc.sarvam ? "" : "disabled"}>Sarvam AI, Indian languages ${sc.sarvam ? "" : "— key not set"}</option>
      </select>
      <span class="muted small">${sc.server ? (sc.sarvam ? "SARVAM_API_KEY is set on the server." : "Sarvam: key not set. Add SARVAM_API_KEY to .env to enable.") : "Running without the server: browser engine only."}</span>
    </label>
    <label class="setting-col"><b>Read-back voice</b>
      <select id="set-tts">
        <option value="auto" ${(s.tts || "auto") === "auto" ? "selected" : ""}>Automatic (ElevenLabs if available)</option>
        <option value="eleven" ${s.tts === "eleven" ? "selected" : ""} ${sc.elevenlabs ? "" : "disabled"}>ElevenLabs, natural voice ${sc.elevenlabs ? "" : "— key not set"}</option>
        <option value="browser" ${s.tts === "browser" ? "selected" : ""}>Browser voice (no key needed)</option>
      </select>
      <span class="muted small">${sc.server ? (sc.elevenlabs ? "ELEVENLABS_API_KEY is set on the server." : "ElevenLabs: key not set. Add ELEVENLABS_API_KEY to .env to enable.") : "Running without the server: browser voice only."}</span>
    </label>
    <label class="setting-col"><b>Recognition language</b>
      <select id="set-lang">
        <option value="en-IN" ${s.lang === "en-IN" ? "selected" : ""}>English (India), handles Hinglish drug orders best</option>
        <option value="hi-IN" ${s.lang === "hi-IN" ? "selected" : ""}>Hindi (India)</option>
      </select>
    </label>
    <div class="env">
      <div><span class="dot ${voiceSupport.recognition ? "green" : "red"}"></span> Speech recognition ${voiceSupport.recognition ? "available" : "not available in this browser"}</div>
      <div><span class="dot ${voiceSupport.tts ? "green" : "red"}"></span> Spoken read-back ${voiceSupport.tts ? "available" : "not available"}</div>
      <div><span class="dot ${"BarcodeDetector" in window ? "green" : "amber"}"></span> QR wristband scanning ${"BarcodeDetector" in window ? "available" : "not on this device"}</div>
      <div><span class="dot ${"NDEFReader" in window ? "green" : "amber"}"></span> NFC wristband ${"NDEFReader" in window ? "available" : "not on this device"}</div>
    </div>
    <div class="modal-actions">
      <button class="btn ghost danger" id="reset-demo">Reset demo data</button>
      <button class="btn primary" data-close>Done</button>
    </div>`);
  $("#set-readback", m).addEventListener("change", (e) => store.setSetting("readback", e.target.checked));
  $("#set-engine", m).addEventListener("change", (e) => store.setSetting("engine", e.target.value));
  $("#set-lang", m).addEventListener("change", (e) => store.setSetting("lang", e.target.value));
  $("#set-tts", m).addEventListener("change", (e) => { store.setSetting("tts", e.target.value); applyTts(); speak("Read-back voice updated."); });
  $("#reset-demo", m).addEventListener("click", () => { store.reset(); closeModal(); go("ward"); toast("Demo data reset.", ""); });
}

let modalCleanup = null;
function openModal(html, onClose) {
  closeModal();
  const root = $("#modal-root");
  root.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  modalCleanup = onClose || null;
  root.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeModal));
  root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target.classList.contains("modal-backdrop")) closeModal(); });
  return root.querySelector(".modal");
}
function closeModal() {
  modalCleanup?.();
  modalCleanup = null;
  const root = $("#modal-root");
  if (root) root.innerHTML = "";
}

/* ------------------------------ Toasts ------------------------------ */

function toast(msg, tone = "", action = null) {
  const wrap = $("#toasts");
  const el = document.createElement("div");
  el.className = `toast ${tone}`;
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="btn sm ghost">${esc(action.label)}</button>` : ""}`;
  if (action) el.querySelector("button").addEventListener("click", () => { action.fn(); el.remove(); });
  wrap.appendChild(el);
  while (wrap.children.length > 3) wrap.firstChild.remove();
  setTimeout(() => el.classList.add("out"), 4200);
  setTimeout(() => el.remove(), 4700);
}

/* ------------------------------------------------------------------ */
/* Keyboard push-to-talk + boot                                         */
/* ------------------------------------------------------------------ */

// Soft spotlight that follows the pointer (cheap: one CSS variable per frame)
let spotQueued = false;
window.addEventListener("pointermove", (e) => {
  if (spotQueued) return;
  spotQueued = true;
  requestAnimationFrame(() => {
    document.documentElement.style.setProperty("--mx", `${e.clientX}px`);
    document.documentElement.style.setProperty("--my", `${e.clientY}px`);
    spotQueued = false;
  });
}, { passive: true });

let spaceDown = false;
window.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || ui.view !== "patient" || spaceDown) return;
  if (["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
  e.preventDefault();
  spaceDown = true;
  startTalk();
});
window.addEventListener("keyup", (e) => {
  if (e.code !== "Space" || !spaceDown) return;
  spaceDown = false;
  endTalk();
});

function routeFromHash() {
  const h = location.hash.replace("#", "");
  if (h.startsWith("patient/") && patientById(h.split("/")[1])) {
    ui.view = "patient"; ui.patientId = h.split("/")[1]; ui.identifiedBy = ui.identifiedBy || "manual";
  } else if (["ward", "log", "handover"].includes(h)) ui.view = h;
  else ui.view = "ward";
}

async function loadServerConfig() {
  try {
    const r = await fetch("/api/config", { cache: "no-store" });
    if (r.ok) ui.serverConfig = { ...(await r.json()), server: true };
  } catch { /* static hosting: no server features */ }
  applyTts();
}

// "auto" = ElevenLabs when the server has a key, otherwise the browser voice
function applyTts() {
  const pref = store.get().settings.tts || "auto";
  const useEleven = ui.serverConfig.elevenlabs && (pref === "auto" || pref === "eleven");
  setTtsEngine(useEleven ? "eleven" : "browser");
}

function boot() {
  onTtsFallback((msg) => toast(`ElevenLabs voice unavailable (${msg}). Using the browser voice.`, "amber"));
  renderShell();
  routeFromHash();
  render();
  loadServerConfig();
  store.subscribe(() => {
    const drafts = store.get().events.filter((e) => e.status === "draft").length;
    const badge = $("#draft-badge");
    if (badge) { badge.hidden = !drafts; badge.textContent = drafts; }
  });
  setInterval(checkReminders, 5000);
  setTimeout(checkReminders, 1500);
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("/sw.js").catch(() => {});
  window.addEventListener("hashchange", () => { const before = ui.view + ui.patientId; routeFromHash(); if (before !== ui.view + ui.patientId) render(); });
}

boot();
