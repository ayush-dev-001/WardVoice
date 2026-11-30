# WardVoice

**Speak it at the bedside. Hand it over by morning.**

WardVoice is a voice-first app for resident doctors on night duty in Indian government hospitals. The doctor identifies a patient from the wristband, holds a button and speaks the way they already do on rounds, in Indian English mixed with Hindi:

> "Fever 102 hai, PCM 650 TDS start karo, blood culture abhi, review at 6."

WardVoice turns that into a medicine order, two tasks and a vital sign. It checks the order against safe dose limits, allergies and current medicines, then reads it back so the doctor can say "confirm" or "haan". By morning, every overnight event is in a structured I-PASS handover for the day team.

Built for **Build for Bharat (Scaler × Wispr Flow), Healthcare theme.**

- **Demo video:** https://youtu.be/sJOTOcQLJec
- **Live app:** https://wardvoice-ten.vercel.app (open in Chrome or Edge, allow the microphone)
- **Run locally:** `docker compose up --build` → http://localhost:3000 (no keys needed)

---

## All features

**1. Right patient, every time**
- Identify the patient by **scanning the wristband QR** (camera, BarcodeDetector) or **tapping an NFC wristband** (Web NFC, Android Chrome).
- Manual selection as a fallback, marked "manual" in the audit trail.
- Recording stays disabled until a patient is open; name, age, bed and allergies are shown (allergies in red) and the name is spoken.
- Two patients in one bed (12A / 12B) handled by wristband identity, not bed number.

**2. Voice capture (push-to-talk)**
- Hold the mic button (or **Space**) to talk, release to finish. Never an always-on mic.
- Live waveform ring and live transcript while speaking.
- Browser noise suppression, echo cancellation and auto-gain; checks for too short, too quiet, too noisy and clipped audio.
- Speech engines: browser Web Speech (`en-IN`, default, free) or **Sarvam AI** (Indian languages, code-mixed speech; optional key).
- "No mic? Type what you would say" runs the same pipeline.

**3. Understands how Indian doctors talk**
- Hinglish: `teen baar` → TDS, `do baar` → BD, `band karo` → stop, `start karo` → start, `abhi` → now, `raat ko` → HS, `khaane ke baad` → after food.
- Spoken numbers in English and Hindi ("six fifty", "saadhe chhe sau" → 650; "1 gram" → 1000 mg).
- Brand names: PCM / Crocin / Dolo → paracetamol, Pan → pantoprazole, Monocef → ceftriaxone, Lasix → furosemide and more.
- One long sentence is split into **medicine orders, investigations, vitals, timed tasks and notes**.
- Fuzzy drug matching (85%+ corrected and flagged; lower is never guessed: it asks).
- Asks only for the missing piece ("I got amoxicillin, but not the dose. Say the dose.").

**4. Read-back and hands-free confirm**
- Every medicine order is read back aloud before saving.
- Confirm or cancel **by voice** ("confirm", "haan", "theek hai" / "cancel", "nahi") or by tap.
- Natural voice through **ElevenLabs** (optional key) with a server-side cache; falls back to the browser voice.

**5. Safety engine (deterministic code, unit-tested)**
- **Dose block**: single-dose and daily maximum (e.g. paracetamol 6500 mg → red screen, cannot be saved).
- **Allergy block**: drug class vs. recorded allergy (amoxicillin for a penicillin-allergic patient).
- **Wrong-patient warning**: "stop" for a medicine the patient isn't on ("Stop Lasix").
- **Duplicate warning**, missing dose / frequency block, assumed-route notice.
- Every catch is logged as a **safety catch** and carried into the handover.

**6. It remembers so the doctor doesn't**
- "Review at 6", "repeat BP in 1 minute", "dobara 30 minute baad" become timed tasks.
- **Due next** rail with countdowns; at the due time a **red alert banner**, a **spoken reminder** and an optional phone notification.
- Mark tasks done with one tap.

**7. Family and privacy**
- **Explain to attendant (Hindi)**: a plain-Hindi summary spoken for the family.
- **Private** button: tap-only options for sensitive details (HIV status, psychiatric, pregnancy, medico-legal), never spoken or read back.

**8. Morning handover**
- **Night log**: every note of the night; edit or discard drafts; **Sign all** in one tap.
- **I-PASS handover** per patient: Illness severity, Patient summary, Action list, Situation awareness (incl. safety catches), Synthesis by receiver with "I've read this back".
- **Copy for WhatsApp**: handover as formatted text for the team group. Printable.
- **Ask WardVoice**: the day doctor holds and asks "Bed 12A ka kya hua raat ko?", "What's pending?" or "Ward summary"; it answers out loud and on screen.

**9. Trust and reliability**
- **Audit log** of every draft, edit, confirmation, safety catch and signature.
- **Guided 60-second demo** for first-time users.
- Installable **PWA**; app shell works offline (typed notes and handover).
- Zero npm dependencies; runs from one `docker compose up`, with no keys and no `.env`.

---

## Run it (one command)

```bash
docker compose up --build
```

Open **http://localhost:3000** in **Chrome or Edge** and allow the microphone.

- No API keys, no `.env` file and no `npm install` are needed. The app has **zero npm dependencies**.
- Without Docker: `node server.js` (Node 20+), then open http://localhost:3000.
- Run the tests: `npm test` (uses Node's built-in test runner).

> The microphone works on `http://localhost` and on any `https://` site. Browsers block it on plain `http://` LAN addresses.

## Try it in 60 seconds

1. On the **Ward** screen, tap **Bed 12A, Ramesh Kumar** (or scan a wristband QR on an Android phone).
2. **Hold the mic button** (or hold **Space**) and say:
   *"Fever 102 hai, PCM 650 TDS start karo, blood culture abhi, review at 6."*
   Release. The app reads the order back. Say **"confirm"** (or tap Confirm).
3. Hold and say *"Paracetamol 6500 mg TDS"*. The screen turns **red**: blocked, above the safe maximum.
4. Say *"Start amoxicillin 500 TDS"*. **Blocked**: Ramesh is allergic to penicillin.
5. Say *"Stop Lasix"*. **Wrong-patient warning**: Ramesh isn't on furosemide (Lasix).
6. Tap **Explain to attendant (Hindi)**. A plain Hindi summary is spoken for the family.
7. Open **Night log**, then **Sign all**. Open **Handover**: one I-PASS card per patient.

No mic? Open **"No mic? Type what you would say"** on the patient screen. It runs exactly the same pipeline.

## What makes it different

- **Two-way voice.** The night doctor speaks notes; the morning doctor *asks*: hold **Ask WardVoice** on the Handover screen and say "Bed 12A ka kya hua raat ko?", "What's pending?" or "Ward summary". WardVoice answers out loud.
- **It remembers so the doctor doesn't.** "Review at 6" or "repeat BP in 30 minutes" becomes a timed task. The **Due next** rail counts down, and WardVoice speaks a reminder (plus an optional phone notification) the moment it's due.
- **Safety in code, not AI.** Dose limits, allergies, duplicates and wrong-patient checks are deterministic rules with tests.
- **Built for Indian wards.** Hinglish and Hindi numbers, brand names (PCM, Dolo, Pan), two patients in one bed, WhatsApp handover, Hindi explanation for the family.
- **Works when the Wi-Fi doesn't.** Installable on a phone; the app shell keeps working offline (typed notes and handover; live speech needs a connection).

## The voice flow

| Step | Doctor says / does | WardVoice says / shows |
|---|---|---|
| 1. Identify | Scans the wristband QR, or taps NFC (Android Chrome) | Shows name, age, bed and allergies in red; speaks "Ramesh Kumar, 54, bed 1 2 A". Recording is disabled until a patient is open. |
| 2. Speak | Holds the button: "PCM 650 TDS start karo…" | Live waveform ring and live transcript |
| 3. Understand | — | Splits the speech into orders, tasks, vitals and notes (rule-based parser, no AI guessing) |
| 4. Check | — | Dose limits (single and daily), allergy class, duplicates, "stop" for a drug the patient isn't on |
| 5. Read back | Says "confirm" / "haan" / "theek hai", or "cancel" / "nahi" | Routine note: chime + "Noted. 1 task added." Medicine order: "paracetamol, 650 milligrams, three times a day, by mouth. Say confirm, or cancel." |
| 6. Sign | Taps **Sign all** once before handover | Audit log entry for every draft, edit, confirmation and signature |
| 7. Handover | — | I-PASS cards: Illness severity, Patient summary, Action list, Situation awareness, Synthesis by receiver. Printable. |

## When things go wrong

| Situation | What WardVoice does |
|---|---|
| Background noise | Push-to-talk only, never an always-on mic. Browser noise suppression, echo cancellation and auto-gain are on. If nothing usable was heard: *"Too noisy. Hold the phone closer and repeat."* Nothing is saved. |
| Too short / too quiet | Under 0.5 s: *"Hold the button while you speak."* Very low level: *"I couldn't hear you."* |
| Clipped audio | Saved for review with a visible warning to check the transcript. |
| Indian accents | `en-IN` recognition by default. An optional Sarvam AI engine for Indian languages and code-mixed speech (needs a key). |
| Hinglish | `teen baar` → TDS, `do baar` / `subah shaam` → BD, `band karo` → stop, `start karo` / `chalu karo` → start, `abhi` → now, `raat ko` → HS, `khaane ke baad` → after food |
| Spoken numbers | "six fifty", "saadhe chhe sau" and "650" all become 650. "1 gram" becomes 1000 mg. |
| Brand names | PCM / Crocin / Dolo → paracetamol, Pan → pantoprazole, Monocef → ceftriaxone, Brufen → ibuprofen, and more |
| Misheard drug name | Fuzzy match against the drug table: at 85%+ similarity it is corrected and flagged ("Heard pantoprazol, matched to pantoprazole"). Lower than that, it is never guessed: *"Did you mean …? Say the medicine name again."* |
| Missing piece | Asks only for that piece: *"I got paracetamol, but not the dose. Say the dose."* You can answer by voice or by typing. |
| Dangerous dose | Red screen, no confirm button, spoken *"Stop. … above the safe maximum. Repeat the dose."* Logged as a safety catch. |
| Allergy | *"Ramesh is allergic to penicillin. Amoxicillin blocked."* |
| Possible wrong patient | *"This patient is not on furosemide. Check the patient."* ("Stop Lasix" for Bed 12A) |
| Sensitive details | **Private** button: tap-only options (HIV status, psychiatric, pregnancy, medico-legal). Never spoken aloud or read back. |
| Two patients in one bed | Identity comes from the wristband, not the bed number. The demo ward has beds 12A and 12B sharing one bed. |

## Architecture

```
public/
  index.html          app shell
  css/styles.css      design system (dark night-ward theme)
  js/app.js           UI: ward, patient + push-to-talk, review, night log, handover
  js/voice.js         push-to-talk capture, mic level meter, capture quality checks, spoken read-back
  js/parser.js        Hinglish speech parser: numbers, frequencies, routes, drugs, tasks, vitals
  js/safety.js        deterministic safety engine (dose, allergy, duplicate, wrong patient)
  js/attendant.js     plain-Hindi explanation for the patient's family
  js/store.js         night-shift state, audit log, due times, I-PASS handover builder
  sw.js               offline support (network-first, cached fallback)
  js/data.js          demo ward (8 fictional patients) and drug table
server.js             zero-dependency Node server + optional /api/transcribe (Sarvam) and /api/speak (ElevenLabs)
scripts/make-voiceover.mjs   generates the demo-video narration with ElevenLabs
video/                narration text and the recording guide
tests/                22 unit tests for the parser and safety engine
```

**Why rule-based, not an LLM, for orders?** Medicine orders must be predictable. The same sentence must always give the same order, and every safety rule must be testable. AI is used only where it is strong (speech-to-text). Safety checks run in plain code.

## Environment variables

All optional. See `.env.example`.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Server port |
| `SARVAM_API_KEY` | *(empty)* | Enables the Sarvam speech engine. Without it, Settings shows "key not set" and the browser engine is used. |
| `SARVAM_STT_MODEL` | *(empty)* | Optional model override; empty uses Sarvam's current default |
| `SARVAM_STT_MODE` | *(empty)* | Optional: `transcribe`, `translit` (Hindi in Latin letters), `codemix`, `verbatim` |
| `ELEVENLABS_API_KEY` | *(empty)* | Natural voice for read-backs, reminders, Ask WardVoice answers and the Hindi explanation. Without it, the browser voice is used. |
| `ELEVENLABS_VOICE_ID` | `JBFqnCBsd6RMkjVDRZzb` | Optional voice |
| `ELEVENLABS_MODEL` | `eleven_multilingual_v2` | Optional model (multilingual, includes Hindi) |

## Dependencies and what happens if they fail

| Dependency | Used for | If it gets costly or stops working |
|---|---|---|
| Browser Web Speech API (Chrome/Edge) | Default speech-to-text, free | Switch to the Sarvam engine, or type. Note: Chrome sends audio to Google's servers for recognition. |
| ElevenLabs (optional) | Natural spoken read-backs and Hindi explanation | Falls back to the browser voice after one failed call; repeated phrases are cached on the server to save credits. |
| Browser speech synthesis | Default spoken read-backs | Read-back is shown on screen anyway; it can be turned off in Settings. |
| Sarvam AI (optional) | Indian-language and code-mixed speech-to-text | Falls back to the browser engine. Behind one server route, so the provider can be swapped. |
| BarcodeDetector / Web NFC | Wristband identification | Tap the patient card (marked "manual" in the audit trail). |

## Deploy (optional live link)

The whole app runs in the browser, so it can be hosted as static files:

- **Vercel**: import the GitHub repo, framework "Other", no build command, output directory `public` (already set in `vercel.json`).
- The optional Sarvam route needs the Node server (Docker, Render, Railway).

## Limits (honest)

- **This is a prototype. It is not for clinical use.** Dose limits are simplified adult limits for demonstration only.
- Patients are fictional. Data stays in the browser's local storage.
- Browser speech recognition quality varies by device and network.

## Team

Ayush Tripathi (lead) · Sai Sathwik
