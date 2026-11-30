// WardVoice clinical speech parser.
// Turns what a doctor says (Indian English, often mixed with Hindi) into
// structured orders, tasks and observations. Deliberately rule-based:
// predictable, testable, works offline and never "invents" a value.

import { DRUGS, INVESTIGATIONS, FREQUENCIES } from "./data.js";

/* ------------------------------------------------------------------ */
/* 1. Number words (English + Hindi) -> digits                         */
/* ------------------------------------------------------------------ */

const EN_UNITS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const EN_TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const HI_NUMS = {
  ek: 1, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, chheh: 6, saat: 7,
  aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, baarah: 12, pandrah: 15, bees: 20,
  pachees: 25, pachchis: 25, tees: 30, chalis: 40, chaalis: 40, pachaas: 50, pachas: 50,
  sattar: 70, assi: 80, nabbe: 90,
  dedh: 1.5, dhai: 2.5, dhaai: 2.5,
};
const SCALES = { hundred: 100, sau: 100, thousand: 1000, hazaar: 1000, hazar: 1000 };
const HALF_PREFIX = new Set(["saadhe", "sadhe", "saade", "sade"]);
// "do" is Hindi for two, but also an English verb: only treat it as a number
// when the next word makes that unambiguous.
const DO_NEXT = /^(sau|hazaar|hazar|baar|bar|ghante|ghanta|din|mg|gram|ml|tablet|goli)$/;

function wordValue(tok, next) {
  if (tok in EN_UNITS) return EN_UNITS[tok];
  if (tok in EN_TENS) return EN_TENS[tok];
  if (tok in HI_NUMS) return HI_NUMS[tok];
  if (tok === "do" && next && DO_NEXT.test(next)) return 2;
  return null;
}

function evalRun(run) {
  // run: array of {kind: "num"|"scale"|"half", v}
  const nums = run.filter((r) => r.kind === "num");
  const hasScale = run.some((r) => r.kind === "scale");
  // "six fifty" -> 650, "one twenty" -> 120 (how doses are often said aloud)
  if (!hasScale && run.length === 2 && nums.length === 2 && nums[0].v < 10 && nums[1].v >= 10 && nums[1].v < 100) {
    return nums[0].v * 100 + nums[1].v;
  }
  let total = 0, current = 0, half = false;
  for (const r of run) {
    if (r.kind === "half") { half = true; continue; }
    if (r.kind === "num") {
      current += half ? r.v + 0.5 : r.v;
      half = false;
    } else if (r.kind === "scale") {
      if (r.v === 100) current = (current || 1) * 100;
      else { total += (current || 1) * r.v; current = 0; }
    }
  }
  return total + current;
}

export function wordsToNumbers(text) {
  const tokens = text.split(/\s+/).filter(Boolean);
  const out = [];
  let run = [];
  const flush = () => {
    if (!run.length) return;
    if (run.length === 1 && run[0].kind === "half") out.push(run[0].raw);
    else out.push(String(Number(evalRun(run).toFixed(2))));
    run = [];
  };
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1];
    const isDigit = /^\d+(\.\d+)?$/.test(tok);
    if (HALF_PREFIX.has(tok) && next && (wordValue(next, tokens[i + 2]) !== null || /^\d/.test(next))) {
      flush();
      run.push({ kind: "half", raw: tok });
      continue;
    }
    if (tok in SCALES && run.length) { run.push({ kind: "scale", v: SCALES[tok] }); continue; }
    if (tok === "and" && run.length && next && (wordValue(next, tokens[i + 2]) !== null)) continue;
    const wv = wordValue(tok, next);
    // "saadhe chhe sau teen baar": the "teen" belongs to "baar", not to 650
    if (wv !== null && run.length && next && /^(baar|bar|times|time|ghante|ghanta|hours?|baje|din|days?)$/.test(next)) flush();
    if (wv !== null) {
      // a number word right after a digit run starts a new number
      if (run.length && run[run.length - 1].digit) flush();
      run.push({ kind: "num", v: wv });
      continue;
    }
    if (isDigit) {
      const last = run[run.length - 1];
      if (last && last.kind === "half") { run.push({ kind: "num", v: Number(tok), digit: true }); continue; }
      flush();
      run.push({ kind: "num", v: Number(tok), digit: true });
      // digits only combine with a following scale word ("5 hundred")
      if (!(next in SCALES)) flush();
      continue;
    }
    flush();
    out.push(tok);
  }
  flush();
  return out.join(" ");
}

/* ------------------------------------------------------------------ */
/* 2. Normalisation: Hinglish phrases -> clinical shorthand             */
/* ------------------------------------------------------------------ */

// Applied after number conversion. Order matters: longer phrases first.
const PHRASES = [
  [/\bsubah (aur |or |and )?shaam\b/g, " bd "],
  [/\bmorning (and|&) (evening|night)\b/g, " bd "],
  [/\bdin (mein|me|main) 1 (baar|bar)\b/g, " od "],
  [/\bdin (mein|me|main) 2 (baar|bar)\b/g, " bd "],
  [/\bdin (mein|me|main) 3 (baar|bar)\b/g, " tds "],
  [/\bdin (mein|me|main) 4 (baar|bar)\b/g, " qid "],
  [/\b1 (baar|bar)\b/g, " od "],
  [/\b2 (baar|bar)\b/g, " bd "],
  [/\b3 (baar|bar)\b/g, " tds "],
  [/\b4 (baar|bar)\b/g, " qid "],
  [/\bkhaane ke baad\b|\bkhane ke baad\b/g, " after food "],
  [/\bkhaane se pehle\b|\bkhane se pehle\b/g, " before food "],
  [/\braat (ko|mein|me)\b/g, " hs "],
  [/\b(zarurat|zaroorat|jarurat)( padne)? (pe|par)\b/g, " sos "],
  [/\b(band kar do|band karo|band kardo|band kar dijiye|rok do|rok dijiye|bandh karo)\b/g, " stop "],
  [/\b(start kar do|start karo|start kardo|chaalu karo|chalu karo|chalu kar do|shuru karo|shuru kar do|de do|dedo|dena hai|lagao|laga do|chadhao|chadha do)\b/g, " start "],
  [/\b(bhej do|bhejo|karwao|karwa do|karao|kara do|bhijwao)\b/g, " send "],
  [/\b(sodium (and|aur|&) potassium)\b/g, " electrolytes "],
  [/\b(muh se|munh se|mooh se)\b/g, " po "],
  [/\b(nas mein|nas me)\b/g, " iv "],
  [/\bi\.?v\.?\b/g, " iv "],
  [/\bp\.?o\.?\b/g, " po "],
  [/\bx[- ]?ray\b/g, " xray "],
  [/\bsp ?o ?2\b|\bspo2\b|\bsaturation\b|\bsats\b/g, " spo2 "],
  [/\bb\.\s?p\.?(?=\s|$|,)|\bb p\b|\bblood pressure\b/g, " bp "],
  [/\b(in|after) (a|one) minute\b/g, " $1 1 minute "],
  [/\b(in|after) half an hour\b/g, " $1 30 minutes "],
  [/\b(in|after) (an|one) hour\b/g, " $1 1 hour "],
  [/\b(dobara|phir se)\b/g, " repeat "],
  [/\bmilligrams?\b|\bmgs\b/g, " mg "],
  [/\bmillilit(er|re)s?\b|\bcc\b/g, " ml "],
  [/\bgrams?\b|\bgm\b/g, " g "],
  [/\bmicrograms?\b/g, " mcg "],
];

export function normalise(raw) {
  let t = ` ${String(raw || "").toLowerCase()} `;
  t = t.replace(/[“”"']/g, "").replace(/(\d)\s*(mg|ml|g|mcg)\b/g, "$1 $2");
  t = t.replace(/[!?]/g, ".").replace(/\s+/g, " ");
  t = wordsToNumbers(t);
  for (const [re, rep] of PHRASES) t = t.replace(re, rep);
  return t.replace(/\s+/g, " ").trim();
}

/* ------------------------------------------------------------------ */
/* 3. Lexicon helpers                                                   */
/* ------------------------------------------------------------------ */

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const DRUG_TERMS = DRUGS.flatMap((d) => [d.name, d.name.replace("-", " "), ...d.aliases].map((term) => ({ term, drug: d })))
  .sort((a, b) => b.term.length - a.term.length);

const INV_TERMS = INVESTIGATIONS.flatMap((inv) => inv.aliases.map((term) => ({ term: term.replace("x-ray", "xray").replace("x ray", "xray"), inv })))
  .sort((a, b) => b.term.length - a.term.length);

const ANTIBIOTIC_CLASSES = new Set(["penicillin", "cephalosporin", "macrolide", "lincosamide", "sulfa"]);

export function findDrug(name) {
  const n = String(name || "").toLowerCase();
  return DRUGS.find((d) => d.name === n || d.aliases.includes(n)) || null;
}

// Levenshtein-based similarity in [0, 1]
export function similarity(a, b) {
  a = a.toLowerCase(); b = b.toLowerCase();
  if (a === b) return 1;
  const m = a.length, n = b.length;
  if (!m || !n) return 0;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

const NOT_DRUGS = new Set([
  "start", "stop", "give", "send", "fever", "review", "patient", "repeat", "check", "tablet", "injection",
  "times", "daily", "night", "morning", "after", "before", "food", "bolus", "every", "hours", "hourly",
  "orally", "today", "tomorrow", "please", "continue", "monitor", "charting", "blood", "culture", "urine",
  "pressure", "oxygen", "spo2", "pulse", "temperature", "saline", "drip", "dose", "change", "switch",
  "oral", "intravenous", "nebulise", "nebulize", "nebulisation", "abhi", "baje", "ghante", "hai", "karo",
  "haan", "nahi", "theek", "bukhar", "antibiotic", "antibiotics", "low", "high", "down", "settled",
]);

const DRUG_CANDIDATES = DRUGS.flatMap((d) => [d.name, ...d.aliases].filter((t) => t.length >= 4 && !t.includes(" ")).map((t) => ({ t, d })));

export function fuzzyDrug(word) {
  let best = null;
  for (const { t, d } of DRUG_CANDIDATES) {
    const s = similarity(word, t);
    if (!best || s > best.score) best = { drug: d, score: s, term: t };
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* 4. Field extractors                                                  */
/* ------------------------------------------------------------------ */

const FREQ_PATTERNS = [
  ["STAT", /\b(stat|right now|immediately|turant|abhi|now)\b/],
  ["QID", /\b(qid|qds|four times( a day| daily)?|4 times( a day| daily)?|6 hourly|every 6 hours|q6h)\b/],
  ["TDS", /\b(tds|tid|thrice( a day| daily)?|three times( a day| daily)?|3 times( a day| daily)?|8 hourly|every 8 hours|q8h)\b/],
  ["BD", /\b(bd|bid|twice( a day| daily)?|2 times( a day| daily)?|12 hourly|every 12 hours|q12h)\b/],
  ["HS", /\b(hs|at night|bedtime|at bed time)\b/],
  ["SOS", /\b(sos|prn|as needed|if needed|when required|if required)\b/],
  ["OD", /\b(od|once daily|once a day|once|daily|qd|24 hourly|every 24 hours)\b/],
];

const ROUTE_PATTERNS = [
  ["IV", /\b(iv|intravenous|drip|infusion|bolus)\b/],
  ["IM", /\b(im|intramuscular)\b/],
  ["SC", /\b(sc|subcut|subcutaneous|sub cut)\b/],
  ["NEB", /\b(neb|nebuli[sz]ation|nebuli[sz]e|nebuli[sz]er)\b/],
  ["PO", /\b(po|oral|orally|by mouth|tablet|tab|tabs|syrup|capsule|cap)\b/],
];

const STOP_RE = /\b(stop|stopped|discontinue|discontinued|hold|withhold|band|cancel the|omit)\b/;
const SWITCH_RE = /\b(switch|change|convert|shift)\b/;
const START_RE = /\b(start|give|begin|add|commence|inject|administer|put on|load)\b/;

function extractFreq(clause) {
  for (const [code, re] of FREQ_PATTERNS) if (re.test(clause)) return code;
  return null;
}
function extractRoute(clause) {
  for (const [code, re] of ROUTE_PATTERNS) if (re.test(clause)) return code;
  return null;
}

// Pick the dose number: a number with a dose unit wins; otherwise the first
// bare number that is not a time ("at 6", "6 baje", "2 hours") or frequency.
function extractDose(clause, drug) {
  const withUnit = clause.match(/(\d+(?:\.\d+)?)\s*(mg|g|mcg|ml|units?)\b/);
  if (withUnit) {
    let value = Number(withUnit[1]);
    let unit = withUnit[2];
    if (unit === "g") { value *= 1000; unit = "mg"; }
    if (unit === "mcg") { value /= 1000; unit = "mg"; }
    if (unit.startsWith("unit")) unit = "units";
    return { value, unit };
  }
  const re = /(\d+(?:\.\d+)?)/g;
  let m;
  while ((m = re.exec(clause))) {
    const before = clause.slice(Math.max(0, m.index - 8), m.index);
    const after = clause.slice(m.index + m[0].length, m.index + m[0].length + 10);
    if (/\b(at|every|q|by|till|until|before|after)\s*$/.test(before)) continue;
    if (/^\s*(baje|o'?clock|am|pm|hours?|hrs?|hourly|ghante|ghanta|minutes?|mins?|days?|din|times|baar|bar|percent|%)/.test(after)) continue;
    const value = Number(m[1]);
    return { value, unit: drug ? drug.unit : "mg" };
  }
  return null;
}

export function parseDue(clause, now = new Date()) {
  if (/\b(now|abhi|stat|turant|immediately|right away)\b/.test(clause)) return { due: "now", label: "Now" };
  let mm = clause.match(/\b(?:in|after)\s+(\d+)\s*(minutes?|mins?|minute)\b/) || clause.match(/\b(\d+)\s*(minute|minutes|mins?|min)\s*(baad|later|mein|me)\b/);
  if (mm) {
    const t = new Date(now.getTime() + Number(mm[1]) * 60 * 1000);
    return { due: t.toISOString(), label: `In ${mm[1]} min (${fmtTime(t)})` };
  }
  let m = clause.match(/\b(?:in|after)\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|ghante)\b/) || clause.match(/\b(\d+(?:\.\d+)?)\s*(ghante|hours?|hrs?)\s*(baad|later|mein|me)\b/);
  if (m) {
    const t = new Date(now.getTime() + Number(m[1]) * 3600 * 1000);
    return { due: t.toISOString(), label: `In ${m[1]} h (${fmtTime(t)})` };
  }
  m = clause.match(/\b(?:at|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/) || clause.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*baje\b/);
  if (m) {
    let h = Number(m[1]);
    const min = m[2] ? Number(m[2]) : 0;
    const ap = m[3];
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    // On a night shift, a bare "6" means 6 AM; "10" means 10 PM.
    if (!ap && h >= 8 && h <= 11) h += 12;
    if (h <= 23 && min <= 59) {
      const label = `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
      return { due: `time:${label}`, label: `At ${label}` };
    }
  }
  if (/\b(tomorrow|kal|morning|subah|next day)\b/.test(clause)) return { due: "morning", label: "Morning" };
  return { due: "routine", label: "Routine" };
}

function fmtTime(d) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const HINGLISH_WORDS = [
  [/\bsaans (phool|ful|phul) (rahi|raha|gayi|gaya)\b/g, "breathless"], [/\bneend (aa rahi|aayi)\b/g, "sleeping"],
  [/\bbukhar\b/g, "fever"], [/\bsaans\b/g, "breathing"], [/\bdard\b/g, "pain"], [/\bulti\b/g, "vomiting"],
  [/\bpet\b/g, "abdomen"], [/\bchakkar\b/g, "dizziness"], [/\bbehosh\b/g, "unresponsive"], [/\bkhoon\b/g, "blood"],
  [/\bpeshab\b/g, "urine output"], [/\bsujan\b/g, "swelling"], [/\bkam ho gaya\b|\bkam hua\b|\butar gaya\b/g, "settled"],
  [/\bkam\b/g, "low"], [/\bzyada\b|\bjyada\b/g, "high"], [/\btheek\b/g, "stable"], [/\bnahi\b|\bnahin\b/g, "no"],
  [/\b(hai|hain|tha|thi|ho raha|ho rahi|ho gaya|ho gayi|raha|rahi|abhi|bhi|ka|ki|ke|ko)\b/g, ""],
];

function cleanObservation(clause) {
  let t = ` ${clause} `;
  for (const [re, rep] of HINGLISH_WORDS) t = t.replace(re, rep);
  t = t.replace(/\b(bed \d+[ab]?|patient)\b/g, "").replace(/\s+/g, " ").trim().replace(/^(is|are|was|has)\s+/, "");
  if (!t) return "";
  t = t.replace(/\bbp\b/g, "BP").replace(/\bspo2\b/g, "SpO2").replace(/\bhr\b/g, "HR").replace(/\brr\b/g, "RR");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function extractVitals(clause, vitals) {
  let m = clause.match(/\b(?:fever|temp(?:erature)?|t)\s*(?:of|is|was|=)?\s*(\d{2,3}(?:\.\d)?)/);
  if (m) {
    const v = Number(m[1]);
    if (v >= 90 && v <= 110) vitals.temp = `${v}°F`;
    else if (v >= 34 && v <= 43) vitals.temp = `${v}°C`;
  }
  if (/\b(fever (is )?(down|settled|subsided|better|reduced)|afebrile|no fever|fever settled|fever low)\b/.test(clause)) vitals.temp = vitals.temp || "Afebrile";
  m = clause.match(/\bbp\s*(?:is|was|=)?\s*(\d{2,3})\s*(?:\/|by|over|upon)\s*(\d{2,3})/);
  if (m) vitals.bp = `${m[1]}/${m[2]} mmHg`;
  else if (/\bbp (is )?(low|down)\b/.test(clause)) vitals.bp = "Low";
  else if (/\bbp (is )?(high|raised)\b/.test(clause)) vitals.bp = "Raised";
  m = clause.match(/\bspo2\s*(?:is|was|=)?\s*(\d{2,3})/);
  if (m) vitals.spo2 = `${m[1]}%`;
  m = clause.match(/\b(?:pulse|hr|heart rate)\s*(?:is|was|=)?\s*(\d{2,3})/);
  if (m) vitals.pulse = `${m[1]}/min`;
  m = clause.match(/\b(?:rr|resp(?:iratory)? rate)\s*(?:is|was|=)?\s*(\d{1,2})/);
  if (m) vitals.rr = `${m[1]}/min`;
}

/* ------------------------------------------------------------------ */
/* 5. Clause splitting + parse                                          */
/* ------------------------------------------------------------------ */

// Browser speech recognition usually returns NO punctuation:
// "fever 102 hai pcm 650 tds start blood culture abhi review at 6".
// So we also break before words that always begin a new instruction
// (a drug, a test, a vital sign with a value, review/repeat), then glue
// any orphan verb ("start", "stop", "repeat") onto the instruction after it.
const ORPHAN_RE = /^(?:(?:start|stop|give|send|repeat|recheck|check|switch|change|please|and|then|also)\s*)+$/;
let BOUNDARY_RE = null;
function boundaryRe() {
  if (BOUNDARY_RE) return BOUNDARY_RE;
  const terms = [...new Set([...DRUG_TERMS.map((d) => d.term), ...INV_TERMS.map((i) => i.term)])]
    .filter((s) => s.length >= 2)
    .map((s) => s.replace(/ /g, GLUE))
    .sort((a, b) => b.length - a.length)
    .map(esc);
  const vitals = "(?:fever|temp|temperature|bp|spo2|pulse|hr|rr)(?=\\s+(?:is\\s+|hai\\s+|was\\s+)?(?:\\d|low|high|down|settled|normal|stable))";
  const verbs = "(?:review|reassess|re-assess|repeat|recheck|re-check|monitor|call me|inform)";
  BOUNDARY_RE = new RegExp(`(?<=\\S)\\s+(?=(?:${terms.join("|")}|${vitals}|${verbs})(?![a-z]))`, "g");
  return BOUNDARY_RE;
}

const GLUE = "\u0001";
let MULTI = null;
const VITAL_OR_TEST_TAIL = /\s((?:bp|spo2|temp|temperature|pulse|vitals|sugar|hb|cbc|lft|kft|abg|ecg|grbs|rbs|platelets?)(?:\s|$)?)$/;

export function splitClauses(text) {
  // Keep multi-word names ("blood culture", "normal saline") in one piece.
  MULTI = MULTI || [...new Set([...DRUG_TERMS.map((d) => d.term), ...INV_TERMS.map((i) => i.term)])].filter((s) => s.includes(" ")).sort((a, b) => b.length - a.length);
  for (const m of MULTI) text = text.replace(new RegExp(`(?<![a-z])${esc(m)}(?![a-z])`, "g"), m.replace(/ /g, GLUE));
  const rough = text
    .split(/(?<!\d)\.(?!\d)|[,;]|\s(?:and|aur|then|phir|also|plus|uske baad|after that)\s/)
    .map((c) => c.trim())
    .filter((c) => c.length > 1);
  const out = [];
  for (const r of rough) {
    const parts = r.replace(boundaryRe(), " | ").split(" | ").map((s) => s.trim()).filter(Boolean);
    // "bp | repeat 1 minute baad" or "hb | repeat karo": the test name belongs with "repeat"
    for (let i = 0; i + 1 < parts.length; i++) {
      if (!/^(repeat|recheck|re-check|check)\b/.test(parts[i + 1])) continue;
      const lone = /^(?:bp|spo2|temp|temperature|pulse|vitals|sugar|hb|cbc|lft|kft|abg|ecg|grbs|rbs|platelets?)$/.test(parts[i]);
      const tail = parts[i].match(VITAL_OR_TEST_TAIL);
      if (lone) { parts[i + 1] = `${parts[i + 1].replace(/^(\S+)/, `$1 ${parts[i]}`)}`; parts.splice(i, 1); i--; }
      else if (tail) { parts[i] = parts[i].slice(0, -tail[0].length); parts[i + 1] = parts[i + 1].replace(/^(\S+)/, `$1 ${tail[1].trim()}`); }
    }
    for (let i = 0; i < parts.length; i++) {
      // a lone verb belongs to the instruction that follows it
      if (ORPHAN_RE.test(parts[i]) && i + 1 < parts.length) { parts[i + 1] = `${parts[i]} ${parts[i + 1]}`; continue; }
      out.push(parts[i]);
    }
  }
  // "...repeat" at the very end with nothing after: attach to previous
  for (let i = out.length - 1; i > 0; i--) if (ORPHAN_RE.test(out[i])) { out[i - 1] += ` ${out[i]}`; out.splice(i, 1); }
  return out.map((s) => s.split(GLUE).join(" "));
}

function matchDrug(clause, patient) {
  for (const { term, drug } of DRUG_TERMS) {
    const re = new RegExp(`(?:^|[^a-z])${esc(term)}(?:$|[^a-z])`);
    if (re.test(clause)) return { drug, heard: term, fuzzy: false };
  }
  // "stop the IV antibiotic" -> resolve against what this patient is actually on
  if (patient && /\bantibiotics?\b/.test(clause)) {
    const abx = patient.meds.map((m) => findDrug(m.drug)).filter((d) => d && ANTIBIOTIC_CLASSES.has(d.cls));
    if (abx.length === 1) return { drug: abx[0], heard: "antibiotic", fuzzy: false, resolvedFrom: "antibiotic" };
    if (abx.length === 0) return { drug: null, heard: "antibiotic", unknownGeneric: true };
  }
  return null;
}

function fuzzyInClause(clause) {
  const words = clause.match(/[a-z][a-z-]{3,}/g) || [];
  let best = null;
  for (const w of words) {
    if (NOT_DRUGS.has(w)) continue;
    const f = fuzzyDrug(w);
    if (f && (!best || f.score > best.score)) best = { ...f, heard: w };
  }
  return best;
}

const INTENT_RE = new RegExp(`${START_RE.source}|${STOP_RE.source}|${SWITCH_RE.source}|\\d+\\s*(mg|g|ml|mcg)\\b`);
const REVIEW_RE = /\b(review|reassess|re-assess|re evaluate|re-evaluate|see again|check again|dekhna|dekh lena|call me|inform)\b/;
const MONITOR_RE = /\b(monitor|monitoring|charting|chart|watch|observe|hourly vitals|input output|i\/o)\b|\b(repeat|recheck|re-check|check)\s+(bp|spo2|temp|temperature|pulse|vitals)\b|\b(bp|spo2|temp|temperature|pulse|vitals)\s+(repeat|recheck|check|again)\b/;

export function parseUtterance(raw, patient = null, now = new Date()) {
  const normalised = normalise(raw);
  const result = { transcript: raw, normalised, orders: [], tasks: [], observations: [], vitals: {}, unclear: [] };
  if (!normalised) return result;

  let lastDm = null;
  for (let clause of splitClauses(normalised)) {
    let dm = matchDrug(clause, patient);
    const hasIntent = INTENT_RE.test(clause);
    // "stop IV antibiotic, switch to oral" -> the switch refers to the drug just named
    if (!dm && lastDm && SWITCH_RE.test(clause)) dm = lastDm;

    if (dm && dm.unknownGeneric) {
      result.unclear.push({ field: "drug", heard: "antibiotic", prompt: "This patient is not on an antibiotic. Which medicine do you mean?" });
      continue;
    }

    if (!dm && hasIntent) {
      const f = fuzzyInClause(clause);
      if (f && f.score >= 0.85) dm = { drug: f.drug, heard: f.heard, fuzzy: true };
      else if (f && f.score >= 0.6) {
        result.unclear.push({ field: "drug", heard: f.heard, suggestion: f.drug.name, prompt: `I heard "${f.heard}". Did you mean ${f.drug.name}? Say the medicine name again.` });
        continue;
      } else if ((START_RE.test(clause) || STOP_RE.test(clause)) && !findInvestigation(clause)) {
        result.unclear.push({ field: "drug", prompt: STOP_RE.test(clause) ? "Which medicine should I stop? Say its name again." : "I didn't catch the medicine name. Say it again." });
        continue;
      }
    }

    if (dm) {
      lastDm = dm;
      const order = buildOrder(clause, dm, patient, result);
      // a switch replaces an immediately preceding stop of the same drug
      const prev = result.orders[result.orders.length - 1];
      if (order.action === "switch" && prev && prev.drug === order.drug && prev.action === "stop") {
        order.fromRoute = order.fromRoute || prev.route;
        result.orders.pop();
      }
      result.orders.push(order);
      extractVitals(clause, result.vitals);
      continue;
    }

    const inv = findInvestigation(clause);
    if (inv) {
      const due = parseDue(clause, now);
      const repeat = /\b(repeat|recheck|re-check|again|dobara|phir se)\b/.test(clause);
      result.tasks.push({ type: "investigation", text: `${repeat ? "Repeat " : "Send "}${inv.name}`, name: inv.name, due: due.due, dueLabel: due.label });
      continue;
    }

    if (REVIEW_RE.test(clause)) {
      const due = parseDue(clause, now);
      result.tasks.push({ type: "review", text: "Review patient", due: due.due, dueLabel: due.label });
      continue;
    }

    if (MONITOR_RE.test(clause)) {
      const due = parseDue(clause, now);
      extractVitals(clause, result.vitals);
      const vitalFirst = clause.match(/\b(bp|spo2|temp|temperature|pulse|vitals)\s+(repeat|recheck|check|again)\b/);
      const fromVerb = clause.match(/\b(repeat|recheck|re-check|check|monitor|monitoring|watch|observe|chart|charting|hourly vitals|input output)\b.*$/);
      if (vitalFirst) clause = `repeat ${vitalFirst[1]}`;
      else if (fromVerb) clause = fromVerb[0];
      const text = cleanObservation(clause.replace(/\b(in|after)\s+\d+(\.\d+)?\s*(minutes?|mins?|hours?|hrs?|ghante)\b|\b\d+\s*(minute|minutes|mins?|ghante|ghanta|hours?)\s*(baad|later|mein|me)\b|\b(at|by)\s+\d{1,2}(:\d{2})?\s*(am|pm)?\b|\b\d{1,2}\s*baje\b/g, " "));
      result.tasks.push({ type: "monitor", text, due: due.due, dueLabel: due.label });
      continue;
    }

    const before = JSON.stringify(result.vitals);
    extractVitals(clause, result.vitals);
    const obs = cleanObservation(clause);
    const onlyVitals = before !== JSON.stringify(result.vitals) && obs.split(" ").length <= 3;
    if (obs && obs.length > 2 && !onlyVitals) result.observations.push(obs);
  }
  return result;
}

function findInvestigation(clause) {
  for (const { term, inv } of INV_TERMS) {
    const re = new RegExp(`(?:^|[^a-z])${esc(term)}(?:$|[^a-z])`);
    if (re.test(clause)) return inv;
  }
  return null;
}

function buildOrder(clause, dm, patient, result) {
  const drug = dm.drug;
  let action = "start";
  if (SWITCH_RE.test(clause)) action = "switch";
  else if (STOP_RE.test(clause)) action = "stop";

  const order = {
    action, drug: drug.name, cls: drug.cls, heard: dm.heard, fuzzy: !!dm.fuzzy,
    resolvedFrom: dm.resolvedFrom || null,
    dose: null, unit: drug.unit, route: extractRoute(clause), freq: extractFreq(clause),
  };

  const current = patient ? patient.meds.find((m) => m.drug === drug.name) : null;

  if (action === "stop") {
    if (current) Object.assign(order, { dose: current.dose, unit: current.unit, route: order.route || current.route, freq: current.freq });
    return order;
  }

  if (action === "switch") {
    // "switch ceftriaxone to oral" -> new route, keep dose unless a new one is said
    const toPart = clause.match(/\b(?:to|into|par|pe)\s+(.*)$/);
    if (toPart) order.route = extractRoute(toPart[1]) || order.route;
    const dose = extractDose(clause, drug);
    order.dose = dose ? dose.value : current ? current.dose : null;
    order.unit = dose ? dose.unit : current ? current.unit : drug.unit;
    order.fromRoute = current ? current.route : null;
    order.freq = order.freq || (current ? current.freq : null);
    if (!order.route) result.unclear.push({ field: "route", drug: drug.name, prompt: `Switch ${drug.name} to which route? Say oral or IV.` });
  } else {
    const dose = extractDose(clause, drug);
    if (dose) { order.dose = dose.value; order.unit = dose.unit; }
  }

  if (!order.route) {
    if (drug.cls === "fluid") order.route = "IV";
    else if (drug.name === "salbutamol") order.route = "NEB";
    else { order.route = "PO"; order.routeAssumed = true; }
  }
  if (!order.freq && /\bbolus\b/.test(clause)) order.freq = "STAT";

  if (order.dose === null) {
    result.unclear.push({ field: "dose", drug: drug.name, prompt: `I got ${drug.name}, but not the dose. Say the dose.` });
  }
  if (!order.freq) {
    result.unclear.push({ field: "frequency", drug: drug.name, prompt: `How often should ${drug.name} be given? Say once, twice or three times a day.` });
  }
  return order;
}

/* ------------------------------------------------------------------ */
/* 6. Confirmation intent + human-readable output                      */
/* ------------------------------------------------------------------ */

export function parseConfirm(text) {
  const t = ` ${String(text || "").toLowerCase()} `;
  if (/\b(cancel|nahi|nahin|no|don't|do not|galat|wrong|ruko)\b/.test(t)) return "cancel";
  if (/\b(confirm|confirmed|haan|han|haa|yes|yeah|theek hai|thik hai|okay|ok|correct|sahi|done|save)\b/.test(t)) return "confirm";
  return null;
}

// True only when EVERY word is a confirm/cancel word ("haan confirm", "no cancel it"),
// so "stop lasix" or "confirm paracetamol 650" are never mistaken for a reply.
const INTENT_WORDS = new Set(["confirm", "confirmed", "haan", "han", "haa", "yes", "yeah", "theek", "thik", "hai", "okay", "ok", "correct", "sahi", "done", "save", "cancel", "nahi", "nahin", "no", "galat", "wrong", "ruko", "it", "that", "please", "ji", "do", "not", "don't", "karo", "kar", "the", "order"]);
export function isPureIntent(text) {
  const words = String(text || "").toLowerCase().replace(/[^a-z' ]/g, " ").split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= 4 && words.every((w) => INTENT_WORDS.has(w)) && parseConfirm(text) !== null;
}

const ACTION_VERB = { start: "Start", stop: "Stop", switch: "Switch" };

export function describeOrder(o) {
  const name = o.drug.charAt(0).toUpperCase() + o.drug.slice(1);
  const freq = o.freq ? FREQUENCIES[o.freq]?.label : "frequency not given";
  const dose = o.dose !== null && o.dose !== undefined ? `${fmtNum(o.dose)} ${o.unit}` : "dose not given";
  if (o.action === "stop") return `Stop ${name}`;
  if (o.action === "switch") return `Switch ${name} ${o.fromRoute ? `from ${o.fromRoute} ` : ""}to ${o.route}: ${dose}, ${freq}`;
  return `${ACTION_VERB[o.action]} ${name} ${dose} ${o.route}, ${freq}`;
}

export function speakOrder(o) {
  const name = o.drug;
  const unitWord = o.unit === "mg" ? "milligrams" : o.unit === "ml" ? "millilitres" : o.unit;
  const route = { PO: "by mouth", IV: "intravenous", IM: "intramuscular", SC: "under the skin", NEB: "nebulised" }[o.route] || o.route;
  const freq = o.freq ? FREQUENCIES[o.freq].label : "";
  if (o.action === "stop") return `Stop ${name}.`;
  if (o.action === "switch") return `Switch ${name} to ${route}, ${fmtNum(o.dose)} ${unitWord}, ${freq}.`;
  return `${name}, ${fmtNum(o.dose)} ${unitWord}, ${freq}, ${route}.`;
}

export function fmtNum(n) {
  if (n === null || n === undefined) return "?";
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

export function buildNote(result) {
  const parts = [];
  const v = result.vitals;
  const vit = [v.temp && (v.temp === "Afebrile" ? "Afebrile" : `Temp ${v.temp}`), v.bp && `BP ${v.bp}`, v.spo2 && `SpO2 ${v.spo2}`, v.pulse && `Pulse ${v.pulse}`, v.rr && `RR ${v.rr}`].filter(Boolean);
  if (vit.length) parts.push(vit.join(", ") + ".");
  for (const o of result.observations) parts.push(o.endsWith(".") ? o : `${o}.`);
  for (const o of result.orders) parts.push(`${describeOrder(o)}.`);
  for (const t of result.tasks) parts.push(`${t.text}${t.dueLabel && t.dueLabel !== "Routine" ? ` — ${t.dueLabel.toLowerCase()}` : ""}.`);
  return parts.join(" ");
}
