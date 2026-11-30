// "Explain to attendant": a short, plain-Hindi summary for the patient's
// family, spoken aloud. Built from fixed templates (no AI), so it never
// says anything the doctor did not order.

import { DRUGS, INVESTIGATIONS, FREQUENCIES } from "./data.js";

const drugHindi = (name) => DRUGS.find((d) => d.name === name)?.hindi || "दवा";

export function attendantSummary(checked, patient) {
  const lines = [];
  const en = [];
  for (const o of checked.orders) {
    if (o.status === "block") continue;
    const what = drugHindi(o.drug);
    if (o.action === "stop") {
      lines.push(`${what} अब बंद कर दी गई है।`);
      en.push(`The ${o.drug} has been stopped.`);
    } else if (o.action === "switch") {
      lines.push(`${what} अब ${o.route === "PO" ? "गोली के रूप में मुंह से" : "नस में"} दी जाएगी।`);
      en.push(`${o.drug} will now be given ${o.route === "PO" ? "as a tablet by mouth" : "through the vein"}.`);
    } else {
      const f = FREQUENCIES[o.freq]?.hindi || "";
      lines.push(`${what} शुरू की गई है, ${f}।`);
      en.push(`${o.drug.charAt(0).toUpperCase() + o.drug.slice(1)} has been started, ${FREQUENCIES[o.freq]?.label || ""}.`);
    }
  }
  for (const t of checked.tasks) {
    if (t.type === "investigation") {
      const inv = INVESTIGATIONS.find((i) => i.name === t.name);
      lines.push(`${inv ? inv.hindi : "एक जांच"} ${t.due === "now" ? "अभी" : "जल्द"} की जाएगी।`);
      en.push(`A test (${t.name}) will be done ${t.due === "now" ? "now" : "soon"}.`);
    } else if (t.type === "review") {
      lines.push("डॉक्टर फिर से आकर देखेंगे।");
      en.push("The doctor will come back to check.");
    }
  }
  if (!lines.length) {
    lines.push("डॉक्टर ने मरीज़ को देख लिया है। अभी कोई नई दवा नहीं दी गई है।");
    en.push("The doctor has seen the patient. No new medicine for now.");
  }
  lines.push("कोई भी परेशानी हो तो नर्स को तुरंत बताइए।");
  en.push("If anything worries you, tell the nurse right away.");
  const greeting = patient ? `${patient.name} जी के परिवार के लिए:` : "";
  return { hindi: [greeting, ...lines].filter(Boolean).join(" "), english: en.join(" ") };
}
