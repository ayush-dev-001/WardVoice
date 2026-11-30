// Night-shift state: drafts, signed notes, safety catches and the audit log.
// Kept in localStorage so a refresh never loses the night's work.

import { PATIENTS, DOCTOR } from "./data.js";

const KEY = "wardvoice.v1";

const blank = () => ({
  events: [],        // spoken notes (draft -> signed)
  catches: [],       // safety blocks / wrong-patient warnings caught tonight
  audit: [],         // append-only log of who did what, when
  doneTasks: {},     // taskKey -> true
  acks: {},          // patientId -> handover acknowledged at
  settings: { readback: true, engine: "browser", lang: "en-IN" },
  demo: {},          // guided-demo progress
  reminded: {},      // taskKey -> reminded at
});

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      const b = blank();
      // Older saved data may lack newer keys: fill every one in.
      return { ...b, ...saved, demo: saved.demo || {}, reminded: saved.reminded || {}, doneTasks: saved.doneTasks || {}, acks: saved.acks || {}, settings: { ...b.settings, ...(saved.settings || {}) } };
    }
  } catch { /* storage unavailable: run in memory */ }
  return blank();
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  listeners.forEach((fn) => fn(state));
}

export const store = {
  get: () => state,
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  addEvent(evt) {
    const e = { id: uid(), time: new Date().toISOString(), status: "draft", ...evt };
    state.events.push(e);
    audit("draft_created", e.patientId, summarize(e));
    if (e.confirmedCritical) audit("critical_confirmed", e.patientId, e.orders.map((o) => `${o.action} ${o.drug}`).join(", "));
    persist();
    return e;
  },

  removeEvent(id) {
    const e = state.events.find((x) => x.id === id);
    if (!e || e.status === "signed") return;
    state.events = state.events.filter((x) => x.id !== id);
    audit("draft_deleted", e.patientId, summarize(e));
    persist();
  },

  updateEventNote(id, note) {
    const e = state.events.find((x) => x.id === id);
    if (!e || e.status === "signed") return;
    e.note = note;
    e.edited = true;
    audit("draft_edited", e.patientId, note.slice(0, 80));
    persist();
  },

  signAll() {
    const now = new Date().toISOString();
    let n = 0;
    for (const e of state.events) if (e.status === "draft") { e.status = "signed"; e.signedAt = now; e.signedBy = DOCTOR.id; n++; }
    if (n) audit("signed_all", null, `${n} note${n > 1 ? "s" : ""} signed by ${DOCTOR.name}`);
    persist();
    return n;
  },

  addCatch(c) {
    state.catches.push({ id: uid(), time: new Date().toISOString(), ...c });
    audit("safety_catch", c.patientId, c.message);
    persist();
  },

  toggleTask(key) {
    state.doneTasks[key] = !state.doneTasks[key];
    persist();
  },

  acknowledge(patientId) {
    state.acks[patientId] = new Date().toISOString();
    audit("handover_ack", patientId, "Receiving doctor read back the handover");
    persist();
  },

  setSetting(k, v) { state.settings[k] = v; persist(); },

  markReminded(key) { state.reminded[key] = new Date().toISOString(); persist(); },

  markDemo(step) {
    if (state.demo[step]) return false;
    state.demo[step] = new Date().toISOString();
    persist();
    return true;
  },

  reset() { state = blank(); persist(); },

  logPrivate(patientId, text) {
    const e = store.addEvent({ patientId, transcript: "(tapped privately — not spoken)", note: text, orders: [], tasks: [], vitals: {}, observations: [text], private: true });
    return e;
  },
};

function audit(action, patientId, detail) {
  state.audit.push({ at: new Date().toISOString(), by: DOCTOR.id, action, patientId, detail });
}

function summarize(e) { return (e.note || "").slice(0, 100); }

export function uid() {
  return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

export const patientById = (id) => PATIENTS.find((p) => p.id === id);
export const patientByQr = (qr) => PATIENTS.find((p) => p.qr === qr || p.id === qr || `WV:${p.id}` === qr);

export function eventsFor(patientId) {
  return state.events.filter((e) => e.patientId === patientId).sort((a, b) => a.time.localeCompare(b.time));
}

export function taskKey(eventId, idx) { return `${eventId}:${idx}`; }

// Build the I-PASS handover for one patient from tonight's events.
export function buildHandover(patient) {
  const events = eventsFor(patient.id);
  const catches = state.catches.filter((c) => c.patientId === patient.id);
  const tasks = [];
  events.forEach((e) => e.tasks.forEach((t, i) => tasks.push({ ...t, key: taskKey(e.id, i), from: e.time, done: !!state.doneTasks[taskKey(e.id, i)] })));
  const orders = events.flatMap((e) => e.orders.map((o) => ({ ...o, time: e.time, status: e.status })));
  const vitalsLatest = events.reduce((acc, e) => ({ ...acc, ...(e.vitals || {}) }), {});
  let severity = patient.severity;
  const anyHot = Object.values(vitalsLatest).some((v) => /^(10[2-9]|11\d)°F|Low/.test(v));
  if (anyHot && severity === "stable") severity = "watcher";
  return {
    patient, events, catches, tasks, orders, vitalsLatest, severity,
    unsigned: events.filter((e) => e.status === "draft").length,
    acknowledged: state.acks[patient.id] || null,
  };
}

// When is a task due? Returns epoch ms, or null for routine tasks.
export function dueAt(task, eventIso) {
  const base = new Date(eventIso);
  if (!task || !task.due || task.due === "routine") return null;
  if (task.due === "now") return base.getTime();
  if (task.due === "morning") {
    const d = new Date(base);
    if (d.getHours() >= 8) d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
    return d.getTime();
  }
  if (task.due.startsWith("time:")) {
    const [h, m] = task.due.slice(5).split(":").map(Number);
    const d = new Date(base);
    d.setHours(h, m, 0, 0);
    if (d.getTime() < base.getTime() - 60000) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  const iso = Date.parse(task.due);
  return Number.isNaN(iso) ? null : iso;
}

// Every open task on the ward, soonest first.
export function openTasks() {
  const out = [];
  for (const e of state.events) {
    e.tasks.forEach((t, i) => {
      const key = taskKey(e.id, i);
      if (state.doneTasks[key]) return;
      out.push({ ...t, key, patientId: e.patientId, at: dueAt(t, e.time), from: e.time });
    });
  }
  return out.sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));
}
