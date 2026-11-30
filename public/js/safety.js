// Deterministic safety engine. Runs in plain code, never in an AI model,
// so the same input always gives the same verdict and every rule is testable.
//
// Levels:  block -> cannot be confirmed, doctor must re-dictate
//          warn  -> can be confirmed, but only after the doctor sees why
//          ok    -> routine

import { DRUGS, FREQUENCIES } from "./data.js";
import { fmtNum } from "./parser.js";

const byName = (n) => DRUGS.find((d) => d.name === n);

const ALLERGY_CLASS = {
  penicillin: ["penicillin"],
  nsaid: ["nsaid"],
  sulfa: ["sulfa"],
  cephalosporin: ["cephalosporin"],
};

export function checkOrder(order, patient) {
  const issues = [];
  const drug = byName(order.drug);
  const current = patient ? patient.meds.find((m) => m.drug === order.drug) : null;
  const patientName = patient ? patient.name.split(" ")[0] : "This patient";

  if (order.action === "stop") {
    if (!current) {
      issues.push({
        level: "warn", code: "WRONG_PATIENT",
        message: `${patient ? patient.name : "This patient"} is not on ${order.drug}. Check you have the right patient.`,
        speech: `This patient is not on ${order.drug}. Check the patient.`,
      });
    }
    return finalize(order, issues);
  }

  // Allergy: the drug's class matches a recorded allergy
  if (drug && patient) {
    for (const allergy of patient.allergies) {
      const classes = ALLERGY_CLASS[allergy] || [allergy];
      if (classes.includes(drug.cls)) {
        issues.push({
          level: "block", code: "ALLERGY",
          message: `${patient.name} is allergic to ${allergy === "nsaid" ? "NSAIDs" : allergy}. ${cap(order.drug)} is a ${drug.cls === "nsaid" ? "NSAID" : drug.cls} — blocked.`,
          speech: `Stop. ${patientName} is allergic to ${allergy === "nsaid" ? "N-SAIDs" : allergy}. ${order.drug} blocked.`,
        });
      }
    }
  }

  // Dose limits
  if (drug && order.dose !== null && order.dose !== undefined) {
    if (order.unit === drug.unit && order.dose > drug.maxSingle) {
      issues.push({
        level: "block", code: "DOSE_SINGLE",
        message: `${fmtNum(order.dose)} ${order.unit} of ${order.drug} is above the safe single-dose maximum of ${fmtNum(drug.maxSingle)} ${drug.unit}.`,
        speech: `Stop. ${order.drug} ${fmtNum(order.dose)} ${order.unit === "mg" ? "milligrams" : order.unit} is above the safe maximum. Repeat the dose.`,
      });
    } else if (order.unit === drug.unit && order.freq && FREQUENCIES[order.freq]) {
      const daily = order.dose * FREQUENCIES[order.freq].perDay;
      if (daily > drug.maxDaily) {
        issues.push({
          level: "block", code: "DOSE_DAILY",
          message: `${fmtNum(order.dose)} ${order.unit} ${order.freq} is ${fmtNum(daily)} ${order.unit} a day — above the daily maximum of ${fmtNum(drug.maxDaily)} ${drug.unit}.`,
          speech: `Stop. That is ${fmtNum(daily)} ${order.unit === "mg" ? "milligrams" : order.unit} a day, above the daily maximum. Repeat the order.`,
        });
      }
    }
    if (order.dose <= 0) {
      issues.push({ level: "block", code: "DOSE_ZERO", message: "The dose must be more than zero.", speech: "The dose was zero. Repeat the dose." });
    }
  }

  // Missing pieces
  if (order.dose === null || order.dose === undefined) {
    issues.push({ level: "block", code: "NO_DOSE", message: "Dose not heard.", speech: `I got ${order.drug}, but not the dose. Say the dose.` });
  }
  if (!order.freq) {
    issues.push({ level: "block", code: "NO_FREQ", message: "Frequency not heard.", speech: `How often should ${order.drug} be given?` });
  }

  // Duplicate: already on the same drug (and this is not a switch)
  if (current && order.action === "start" && !(drug?.cls === "fluid" && order.freq === "STAT")) {
    issues.push({
      level: "warn", code: "DUPLICATE",
      message: `Already on ${order.drug} ${fmtNum(current.dose)} ${current.unit} ${current.route} ${current.freq}. Confirm only if you are changing the dose.`,
      speech: `${patientName} is already on ${order.drug}. Confirm only if you are changing it.`,
    });
  }

  // Assumptions the doctor should see
  if (order.routeAssumed) {
    issues.push({ level: "info", code: "ROUTE_ASSUMED", message: "Route not said — assumed oral.", speech: "" });
  }
  if (order.fuzzy) {
    issues.push({ level: "warn", code: "FUZZY", message: `Heard "${order.heard}" — matched to ${order.drug}. Check the name.`, speech: `I heard ${order.heard}, matched to ${order.drug}.` });
  }

  return finalize(order, issues);
}

function finalize(order, issues) {
  const status = issues.some((i) => i.level === "block") ? "block" : issues.some((i) => i.level === "warn") ? "warn" : "ok";
  return { ...order, status, issues };
}

export function checkAll(parsed, patient) {
  const orders = parsed.orders.map((o) => checkOrder(o, patient));
  const status = orders.some((o) => o.status === "block") || parsed.unclear.length
    ? "block"
    : orders.some((o) => o.status === "warn") ? "warn" : "ok";
  const critical = orders.length > 0; // any medicine order needs an explicit confirm
  return { ...parsed, orders, status, critical };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
