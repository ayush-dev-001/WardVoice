# WardVoice demo video (≤ 3:00)

**Rule:** every time the *doctor* speaks to the app, it is **your real voice, recorded live** with the real mic. The ElevenLabs voice is only the narrator. Judges must see that voice input really works.

## Before recording
1. `docker compose up --build`, open http://localhost:3000 in Chrome, Settings → **Reset demo data**.
2. Settings → read-back voice **ElevenLabs** (if your key is in `.env`), speech engine whichever heard you best.
3. Settings → hide the guided demo (or leave it: it shows the flow).
4. Generate the narration: `node scripts/make-voiceover.mjs` → MP3s in `video/voiceover/`.
5. Record the screen with **OBS** (or Xbox Game Bar: Win + Alt + R), 1080p, **system audio on** so the app's voice is heard.
6. Edit in **Clipchamp** (built into Windows): screen clips + narration MP3s + optional AI B-roll.

## Ready-made title cards (in `video/titles/`, 1080p MP4, silent)
| File | Length | Use |
|---|---|---|
| `intro.mp4` | 22.5 s | Opening: 3 AM → 61.8% → ~80% → "lost by morning" → WardVoice logo |
| `voice.mp4` | 2.8 s | Before the first live voice demo |
| `safety.mp4` | 2.8 s | Before the safety blocks |
| `remind.mp4` | 2.8 s | Before the reminder |
| `morning.mp4` | 2.8 s | Before the handover and Ask WardVoice |
| `outro.mp4` | 7 s | Closing card with `docker compose up` |

The cards replace the AI B-roll, so Higgsfield clips are optional. Put background music under the intro if you like (Clipchamp has free tracks); keep it quiet under your voice.

## Shot list

| Time | Picture | Audio |
|---|---|---|
| 0:00–0:22 | `titles/intro.mp4` | Narration `01-hook` (or just music: the cards carry the story) |
| 0:22–0:28 | `titles/voice.mp4` → App: Ward screen, open Bed 12A | `02-intro` |
| 0:20–0:45 | **Hold mic, YOU SAY:** "Fever 102 hai, PCM 650 TDS start karo, blood culture abhi, review at 6" → read-back plays → **YOU SAY:** "confirm" | Your voice + app voice, then `03-structured` |
| 0:45–1:15 | `titles/safety.mp4` → **YOU SAY:** "Paracetamol 6500 mg TDS" (red) · "Start amoxicillin 500 TDS" (blocked) · "Stop Lasix" (warning) | App's spoken warnings, then `04-safety` |
| 1:15–1:35 | **YOU SAY:** "Paracetamol saadhe chhe sau teen baar" → tap *Explain to attendant (Hindi)* | `05-hindi` + app's Hindi voice |
| 1:35–2:00 | `titles/remind.mp4` → **YOU SAY:** "SpO2 92, repeat BP in 1 minute" → cut → reminder fires ("Reminder… due now"), Due next rail turns red | `06-remind` + app reminder voice |
| 2:00–2:40 | `titles/morning.mp4` → Night log → Sign all → Handover → Copy for WhatsApp (paste in WhatsApp Web) → **Ask WardVoice, YOU SAY:** "Bed 12A ka kya hua raat ko?" → answer is spoken | `07-handover` + app answer |
| 2:40–2:55 | Terminal `docker compose up` → app opens → `titles/outro.mp4` | `08-close` |

Keep it under 2:55. Upload to YouTube as **Unlisted** (not Private).

## AI B-roll (Higgsfield), max ~15 seconds in total
Use only for mood. Never show a fake app UI in AI footage; the real app must come from screen recording.

1. **Night ward (6 s):** "Cinematic, dim Indian government hospital ward at 3 AM, rows of metal beds, a tired young Indian resident doctor in a white coat and stethoscope walking between beds, phone in hand, fluorescent light, handheld camera, realistic, 16:9."
2. **Bedside (4 s):** "Close-up of a young Indian female resident doctor at a patient's bedside at night, holding a phone near her mouth and speaking softly, a nurse in the background, warm low light, realistic, shallow depth of field."
3. **Morning handover (5 s):** "Morning light in a hospital corridor, two Indian doctors in white coats, one hands over to the other while glancing at a phone, calm and relieved, realistic, cinematic."
