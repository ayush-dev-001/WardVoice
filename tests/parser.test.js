// Run with: node --test   (no dependencies needed)
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseUtterance, wordsToNumbers, normalise, parseConfirm, parseDue, isPureIntent } from "../public/js/parser.js";
import { checkAll } from "../public/js/safety.js";
import { PATIENTS } from "../public/js/data.js";

const ramesh = PATIENTS.find((p) => p.bed === "12A");   // penicillin allergy, on azithromycin
const sunita = PATIENTS.find((p) => p.bed === "12B");   // on ceftriaxone
const irfan = PATIENTS.find((p) => p.bed === "14");     // NSAID allergy

test("number words: English and Hindi", () => {
  assert.equal(wordsToNumbers("six fifty"), "650");
  assert.equal(wordsToNumbers("five hundred and fifty"), "550");
  assert.equal(wordsToNumbers("saadhe chhe sau"), "650");
  assert.equal(wordsToNumbers("do sau"), "200");
  assert.equal(wordsToNumbers("dedh sau"), "150");
  assert.equal(wordsToNumbers("one gram"), "1 gram");
  assert.equal(wordsToNumbers("bp 90 60"), "bp 90 60");
});

test("Hinglish frequencies are normalised", () => {
  assert.match(normalise("teen baar"), /\btds\b/);
  assert.match(normalise("do baar"), /\bbd\b/);
  assert.match(normalise("subah shaam"), /\bbd\b/);
  assert.match(normalise("band karo"), /\bstop\b/);
});

test("headline Hinglish sentence", () => {
  const now = new Date("2026-11-30T02:10:00");
  const r = parseUtterance("Fever 102 hai, PCM 650 TDS start karo, blood culture abhi, review at 6", ramesh, now);
  assert.equal(r.orders.length, 1);
  const o = r.orders[0];
  assert.equal(o.drug, "paracetamol");
  assert.equal(o.dose, 650);
  assert.equal(o.freq, "TDS");
  assert.equal(r.vitals.temp, "102°F");
  const culture = r.tasks.find((t) => t.name === "Blood culture");
  assert.ok(culture && culture.due === "now");
  const review = r.tasks.find((t) => t.type === "review");
  assert.equal(review.due, "time:06:00");
  assert.equal(r.unclear.length, 0);
});

test("spoken dose words: paracetamol six fifty three times a day", () => {
  const r = parseUtterance("start paracetamol six fifty milligrams three times a day", ramesh);
  assert.equal(r.orders[0].dose, 650);
  assert.equal(r.orders[0].freq, "TDS");
  assert.equal(checkAll(r, ramesh).status, "ok"); // route assumed oral is shown as info, not a warning
});

test("dangerous dose is blocked", () => {
  const c = checkAll(parseUtterance("paracetamol 6500 mg TDS", ramesh), ramesh);
  assert.equal(c.status, "block");
  assert.ok(c.orders[0].issues.some((i) => i.code === "DOSE_SINGLE"));
});

test("daily maximum is blocked, but the exact limit is allowed", () => {
  const atLimit = checkAll(parseUtterance("paracetamol 1 gram 6 hourly oral", ramesh), ramesh);
  assert.equal(atLimit.orders[0].dose, 1000);
  assert.equal(atLimit.orders[0].freq, "QID");
  assert.ok(atLimit.orders[0].issues.every((i) => i.code !== "DOSE_DAILY"));
  const over = checkAll(parseUtterance("ondansetron 8 mg IV QID", ramesh), ramesh);
  assert.ok(over.orders[0].issues.some((i) => i.code === "DOSE_DAILY"));
});

test("allergy blocks amoxicillin for penicillin-allergic patient", () => {
  const c = checkAll(parseUtterance("start amoxicillin 500 TDS", ramesh), ramesh);
  assert.equal(c.status, "block");
  assert.ok(c.orders[0].issues.some((i) => i.code === "ALLERGY"));
});

test("NSAID allergy blocks brufen by brand name", () => {
  const c = checkAll(parseUtterance("give brufen 400 sos", irfan), irfan);
  assert.equal(c.orders[0].drug, "ibuprofen");
  assert.ok(c.orders[0].issues.some((i) => i.code === "ALLERGY"));
});

test("stopping a drug the patient is not on warns about wrong patient", () => {
  const c = checkAll(parseUtterance("stop ceftriaxone", ramesh), ramesh);
  assert.ok(c.orders[0].issues.some((i) => i.code === "WRONG_PATIENT"));
  const ok = checkAll(parseUtterance("ceftriaxone band karo", sunita), sunita);
  assert.equal(ok.orders[0].issues.length, 0);
});

test("stop IV antibiotic, switch to oral resolves to the patient's antibiotic", () => {
  const r = parseUtterance("Fever down, stop IV antibiotic, switch to oral, recheck CBC tomorrow", ramesh);
  assert.equal(r.orders.length, 1);
  assert.equal(r.orders[0].action, "switch");
  assert.equal(r.orders[0].drug, "azithromycin");
  assert.equal(r.orders[0].route, "PO");
  assert.equal(r.vitals.temp, "Afebrile");
  const cbc = r.tasks.find((t) => t.name === "CBC");
  assert.equal(cbc.due, "morning");
  assert.match(cbc.text, /Repeat/);
});

test("missing dose asks for only that piece", () => {
  const r = parseUtterance("start paracetamol TDS", ramesh);
  assert.equal(r.unclear.length, 1);
  assert.equal(r.unclear[0].field, "dose");
  assert.match(r.unclear[0].prompt, /not the dose/);
});

test("misheard drug name: close match is corrected and flagged, far match asks", () => {
  const close = parseUtterance("start pantoprazol 40 OD IV", ramesh);
  assert.equal(close.orders[0].drug, "pantoprazole");
  assert.equal(close.orders[0].fuzzy, true);
  const far = parseUtterance("start pantazone 40 OD", ramesh);
  assert.equal(far.orders.length, 0);
  assert.equal(far.unclear[0].field, "drug");
});

test("fluid bolus defaults to IV and STAT", () => {
  const r = parseUtterance("BP low hai, NS bolus 500 ml start karo", irfan);
  assert.equal(r.orders[0].drug, "normal saline");
  assert.equal(r.orders[0].route, "IV");
  assert.equal(r.orders[0].freq, "STAT");
  assert.equal(r.vitals.bp, "Low");
});

test("confirmation words in Hindi and English", () => {
  assert.equal(parseConfirm("haan"), "confirm");
  assert.equal(parseConfirm("theek hai"), "confirm");
  assert.equal(parseConfirm("confirm"), "confirm");
  assert.equal(parseConfirm("nahi"), "cancel");
  assert.equal(parseConfirm("cancel that"), "cancel");
  assert.equal(parseConfirm("hmm"), null);
});

test("night-shift time parsing", () => {
  const now = new Date("2026-11-30T01:00:00");
  assert.equal(parseDue("review at 6", now).due, "time:06:00");
  assert.equal(parseDue("6 baje", now).due, "time:06:00");
  assert.equal(parseDue("at 10", now).due, "time:22:00");
  assert.equal(parseDue("2 ghante baad", now).label.startsWith("In 2 h"), true);
});

test("Hindi dose and frequency together", () => {
  const r = parseUtterance("Paracetamol saadhe chhe sau teen baar", ramesh);
  assert.equal(r.orders[0].dose, 650);
  assert.equal(r.orders[0].freq, "TDS");
});

test("repeat BP becomes a timed task; bolus on maintenance fluid is not a duplicate", () => {
  const c = checkAll(parseUtterance("BP low hai, NS bolus 500 ml start karo, repeat BP in 1 hour", irfan), irfan);
  assert.equal(c.status, "ok");
  assert.ok(c.tasks.some((t) => /repeat bp/i.test(t.text) && t.dueLabel.startsWith("In 1 h")));
});

test("minute-level due times for reminders", () => {
  const now = new Date("2026-11-30T01:00:00");
  assert.ok(parseDue("repeat bp in 2 minutes", now).label.startsWith("In 2 min"));
  assert.ok(parseDue("5 minute baad", now).label.startsWith("In 5 min"));
});

test("reminder phrasing as Chrome may transcribe it", () => {
  const now = new Date("2026-11-30T01:00:00");
  for (const s of ["SpO2 92, repeat BP in 1 minute", "spo2 92 repeat b.p. in 1 minute", "SpO2 92. Repeat B P in 1 minute.", "SPO2 92 repeat BP in a minute", "saturation 92 BP dobara 1 minute baad"]) {
    const r = parseUtterance(s, ramesh, now);
    assert.equal(r.tasks.length, 1, s);
    assert.equal(r.tasks[0].text, "Repeat BP", s);
    assert.ok(r.tasks[0].dueLabel.startsWith("In 1 min"), s);
    assert.equal(r.vitals.spo2, "92%", s);
  }
});

test("unpunctuated speech, exactly as Chrome returned it in the demo", () => {
  const now = new Date("2026-11-30T02:10:00");
  const r = parseUtterance("fever 102 hai PCM TDS start karo 650 mg blood culture abhi review at 6", ramesh, now);
  assert.equal(r.orders.length, 1);
  assert.equal(r.orders[0].dose, 650);
  assert.equal(r.orders[0].freq, "TDS");
  assert.ok(r.tasks.find((t) => t.name === "Blood culture" && t.due === "now"));
  assert.ok(r.tasks.find((t) => t.type === "review" && t.due === "time:06:00"));
  assert.equal(r.vitals.temp, "102°F");
  assert.equal(r.observations.length, 0);
});

test("stop with an unrecognised drug asks instead of saving a note", () => {
  const r = parseUtterance("Stop everyone", ramesh);
  assert.equal(r.orders.length, 0);
  assert.equal(r.observations.length, 0);
  assert.match(r.unclear[0].prompt, /Which medicine should I stop/);
});

test("only pure confirm/cancel replies count as replies", () => {
  for (const s of ["confirm", "Confirm.", "haan confirm", "theek hai", "cancel", "nahi", "no cancel it"]) assert.equal(isPureIntent(s), true, s);
  for (const s of ["Stop Lasix", "stop", "confirm paracetamol 650", "fever 102", "repeat BP"]) assert.equal(isPureIntent(s), false, s);
});
