// WardVoice seed data: one medicine ward on night duty, plus the drug table
// used by the deterministic safety engine. All patients are fictional.

export const WARD = {
  name: "Ward 5 · Medicine",
  hospital: "Government Medical College (demo)",
  shift: "Night duty · 8 PM – 8 AM",
};

export const DOCTOR = { name: "Dr. On-call Resident", id: "JR-2-0417" };

// severity: "stable" | "watcher" | "unstable"  (I-PASS illness severity)
export const PATIENTS = [
  {
    id: "P-1201", qr: "WV:P-1201", bed: "12A", name: "Ramesh Kumar", age: 54, sex: "M",
    diagnosis: "Community-acquired pneumonia", severity: "watcher",
    allergies: ["penicillin"],
    meds: [
      { drug: "azithromycin", dose: 500, unit: "mg", route: "IV", freq: "OD" },
      { drug: "pantoprazole", dose: 40, unit: "mg", route: "IV", freq: "OD" },
    ],
    summary: "Day 2 of admission. On IV azithromycin. Spiking fevers in the evening.",
  },
  {
    id: "P-1202", qr: "WV:P-1202", bed: "12B", name: "Sunita Devi", age: 61, sex: "F",
    diagnosis: "Acute pyelonephritis", severity: "stable",
    allergies: [],
    meds: [
      { drug: "ceftriaxone", dose: 1000, unit: "mg", route: "IV", freq: "BD" },
      { drug: "paracetamol", dose: 650, unit: "mg", route: "PO", freq: "SOS" },
    ],
    summary: "Shares bed 12 with Ramesh Kumar. Urine culture sent yesterday.",
  },
  {
    id: "P-1401", qr: "WV:P-1401", bed: "14", name: "Mohammed Irfan", age: 38, sex: "M",
    diagnosis: "Dengue with thrombocytopenia", severity: "watcher",
    allergies: ["nsaid"],
    meds: [
      { drug: "normal saline", dose: 1000, unit: "ml", route: "IV", freq: "OD" },
      { drug: "paracetamol", dose: 500, unit: "mg", route: "PO", freq: "TDS" },
    ],
    summary: "Platelets 48,000 this morning. Avoid NSAIDs. Watch for bleeding.",
  },
  {
    id: "P-1502", qr: "WV:P-1502", bed: "15", name: "Lakshmi Iyer", age: 67, sex: "F",
    diagnosis: "Decompensated heart failure", severity: "unstable",
    allergies: [],
    meds: [
      { drug: "furosemide", dose: 40, unit: "mg", route: "IV", freq: "BD" },
      { drug: "amlodipine", dose: 5, unit: "mg", route: "PO", freq: "OD" },
    ],
    summary: "Breathless at rest on admission. Strict input/output charting.",
  },
  {
    id: "P-1603", qr: "WV:P-1603", bed: "16", name: "Gurpreet Singh", age: 45, sex: "M",
    diagnosis: "Acute gastroenteritis with dehydration", severity: "stable",
    allergies: [],
    meds: [
      { drug: "ringer lactate", dose: 500, unit: "ml", route: "IV", freq: "TDS" },
      { drug: "ondansetron", dose: 4, unit: "mg", route: "IV", freq: "TDS" },
    ],
    summary: "Vomiting settled by evening. Tolerating sips.",
  },
  {
    id: "P-1704", qr: "WV:P-1704", bed: "17", name: "Anjali Das", age: 29, sex: "F",
    diagnosis: "Acute asthma exacerbation", severity: "watcher",
    allergies: ["sulfa"],
    meds: [
      { drug: "salbutamol", dose: 5, unit: "mg", route: "NEB", freq: "QID" },
      { drug: "hydrocortisone", dose: 100, unit: "mg", route: "IV", freq: "TDS" },
    ],
    summary: "SpO2 94% on room air at 8 PM. Nebulised four times a day.",
  },
  {
    id: "P-1805", qr: "WV:P-1805", bed: "18", name: "Babulal Yadav", age: 72, sex: "M",
    diagnosis: "Type 2 diabetes with foot infection", severity: "stable",
    allergies: ["penicillin"],
    meds: [
      { drug: "metformin", dose: 500, unit: "mg", route: "PO", freq: "BD" },
      { drug: "clindamycin", dose: 600, unit: "mg", route: "IV", freq: "TDS" },
    ],
    summary: "Penicillin allergy (rash). Sugar charting before meals.",
  },
  {
    id: "P-1906", qr: "WV:P-1906", bed: "19", name: "Fatima Shaikh", age: 34, sex: "F",
    diagnosis: "Upper GI bleed, under observation", severity: "unstable",
    allergies: [],
    meds: [
      { drug: "pantoprazole", dose: 80, unit: "mg", route: "IV", freq: "STAT" },
    ],
    summary: "Haemoglobin 8.1. Two units of blood cross-matched.",
  },
];

// Drug table. Doses in mg (or ml for fluids). `cls` drives allergy checks.
// Max doses are conservative adult limits for this prototype ONLY — not clinical advice.
export const DRUGS = [
  { name: "paracetamol", aliases: ["pcm", "crocin", "dolo", "calpol", "acetaminophen", "paracetmol", "paracetamole"], cls: "analgesic", unit: "mg", maxSingle: 1000, maxDaily: 4000, hindi: "बुखार और दर्द की दवा" },
  { name: "ibuprofen", aliases: ["brufen"], cls: "nsaid", unit: "mg", maxSingle: 800, maxDaily: 2400, hindi: "दर्द की दवा" },
  { name: "diclofenac", aliases: ["voveran", "diclo"], cls: "nsaid", unit: "mg", maxSingle: 75, maxDaily: 150, hindi: "दर्द की दवा" },
  { name: "tramadol", aliases: ["ultracet"], cls: "opioid", unit: "mg", maxSingle: 100, maxDaily: 400, hindi: "तेज़ दर्द की दवा" },
  { name: "amoxicillin", aliases: ["amox", "mox", "amoxycillin"], cls: "penicillin", unit: "mg", maxSingle: 1000, maxDaily: 3000, hindi: "इन्फेक्शन की दवा" },
  { name: "amoxicillin-clavulanate", aliases: ["augmentin", "amoxiclav", "co-amoxiclav"], cls: "penicillin", unit: "mg", maxSingle: 1200, maxDaily: 3600, hindi: "इन्फेक्शन की दवा" },
  { name: "piperacillin-tazobactam", aliases: ["piptaz", "pip taz", "tazact"], cls: "penicillin", unit: "mg", maxSingle: 4500, maxDaily: 18000, hindi: "इन्फेक्शन की दवा" },
  { name: "ceftriaxone", aliases: ["monocef", "ceftriaxon", "ceftriaxzone"], cls: "cephalosporin", unit: "mg", maxSingle: 2000, maxDaily: 4000, hindi: "इन्फेक्शन की दवा" },
  { name: "azithromycin", aliases: ["azee", "azithral", "azithro"], cls: "macrolide", unit: "mg", maxSingle: 500, maxDaily: 500, hindi: "इन्फेक्शन की दवा" },
  { name: "clindamycin", aliases: ["dalacin"], cls: "lincosamide", unit: "mg", maxSingle: 900, maxDaily: 2700, hindi: "इन्फेक्शन की दवा" },
  { name: "pantoprazole", aliases: ["pan", "pantop", "pantocid", "panto"], cls: "ppi", unit: "mg", maxSingle: 80, maxDaily: 160, hindi: "पेट और एसिडिटी की दवा" },
  { name: "ondansetron", aliases: ["ondem", "emeset", "zofran"], cls: "antiemetic", unit: "mg", maxSingle: 8, maxDaily: 24, hindi: "उल्टी रोकने की दवा" },
  { name: "furosemide", aliases: ["lasix", "frusemide"], cls: "diuretic", unit: "mg", maxSingle: 80, maxDaily: 240, hindi: "सूजन कम करने और पेशाब बढ़ाने की दवा" },
  { name: "amlodipine", aliases: ["amlong", "amlo"], cls: "antihypertensive", unit: "mg", maxSingle: 10, maxDaily: 10, hindi: "बीपी की दवा" },
  { name: "metformin", aliases: ["glycomet"], cls: "antidiabetic", unit: "mg", maxSingle: 1000, maxDaily: 2550, hindi: "शुगर की दवा" },
  { name: "hydrocortisone", aliases: ["hydrocort", "efcorlin"], cls: "steroid", unit: "mg", maxSingle: 200, maxDaily: 600, hindi: "सूजन और सांस की तकलीफ़ की दवा" },
  { name: "salbutamol", aliases: ["asthalin", "albuterol"], cls: "bronchodilator", unit: "mg", maxSingle: 5, maxDaily: 40, hindi: "सांस खोलने की दवा" },
  { name: "sulfamethoxazole-trimethoprim", aliases: ["septran", "cotrimoxazole", "bactrim"], cls: "sulfa", unit: "mg", maxSingle: 960, maxDaily: 1920, hindi: "इन्फेक्शन की दवा" },
  { name: "normal saline", aliases: ["ns", "saline", "0.9 saline"], cls: "fluid", unit: "ml", maxSingle: 2000, maxDaily: 6000, hindi: "ड्रिप (पानी की बोतल)" },
  { name: "ringer lactate", aliases: ["rl", "ringer", "ringers lactate", "ringer's lactate"], cls: "fluid", unit: "ml", maxSingle: 2000, maxDaily: 6000, hindi: "ड्रिप (पानी की बोतल)" },
];

export const INVESTIGATIONS = [
  { name: "Blood culture", aliases: ["blood culture", "blood c/s", "culture"], hindi: "खून की कल्चर जांच" },
  { name: "Urine culture", aliases: ["urine culture", "urine c/s"], hindi: "पेशाब की कल्चर जांच" },
  { name: "CBC", aliases: ["cbc", "complete blood count", "hemogram", "haemogram"], hindi: "खून की जांच (CBC)" },
  { name: "Platelet count", aliases: ["platelet count", "platelets", "platelet"], hindi: "प्लेटलेट की जांच" },
  { name: "LFT", aliases: ["lft", "liver function"], hindi: "लिवर की जांच" },
  { name: "KFT", aliases: ["kft", "rft", "renal function", "kidney function"], hindi: "किडनी की जांच" },
  { name: "Serum electrolytes", aliases: ["electrolytes", "serum electrolytes", "sodium potassium"], hindi: "नमक की जांच (इलेक्ट्रोलाइट)" },
  { name: "ABG", aliases: ["abg", "arterial blood gas"], hindi: "खून में ऑक्सीजन की जांच" },
  { name: "ECG", aliases: ["ecg", "ekg"], hindi: "दिल की जांच (ईसीजी)" },
  { name: "Chest X-ray", aliases: ["chest x-ray", "chest xray", "cxr", "x-ray chest", "x ray"], hindi: "छाती का एक्स-रे" },
  { name: "Blood sugar (GRBS)", aliases: ["grbs", "rbs", "blood sugar", "sugar"], hindi: "शुगर की जांच" },
  { name: "Hb", aliases: ["hb", "haemoglobin", "hemoglobin"], hindi: "खून की कमी की जांच (Hb)" },
];

export const FREQUENCIES = {
  OD:   { label: "once a day", perDay: 1, hindi: "दिन में एक बार" },
  BD:   { label: "twice a day", perDay: 2, hindi: "दिन में दो बार" },
  TDS:  { label: "three times a day", perDay: 3, hindi: "दिन में तीन बार" },
  QID:  { label: "four times a day", perDay: 4, hindi: "दिन में चार बार" },
  HS:   { label: "at night", perDay: 1, hindi: "रात को सोते समय" },
  SOS:  { label: "only if needed", perDay: 4, hindi: "ज़रूरत पड़ने पर" },
  STAT: { label: "once, right now", perDay: 1, hindi: "अभी तुरंत, एक बार" },
};

export const ROUTES = {
  PO: { label: "by mouth", hindi: "मुंह से" },
  IV: { label: "intravenous", hindi: "नस में (ड्रिप/इंजेक्शन)" },
  IM: { label: "intramuscular", hindi: "इंजेक्शन से" },
  SC: { label: "under the skin", hindi: "त्वचा के नीचे इंजेक्शन" },
  NEB: { label: "nebulised", hindi: "भाप (नेबुलाइज़र) से" },
};

export const SENSITIVE_OPTIONS = [
  "HIV status discussed — see confidential register",
  "Psychiatric assessment requested",
  "Pregnancy test result noted (confidential)",
  "Medico-legal case — police intimation pending",
  "Patient requested confidentiality from family",
];
