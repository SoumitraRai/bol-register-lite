# 🎙️ Bol-Register Lite — बोल-रजिस्टर

**A voice-first visit register for India's ASHA and anganwadi workers.**
After a home visit, the worker *speaks* the visit in Hindi or Hinglish. The app turns it into a structured record, reads it back aloud in Hindi with numbers spelled digit by digit, lets her correct any field by voice, warns about danger signs, and saves it.

**▶ Live demo: https://soumitrarai.github.io/bol-register-lite/** (open in Chrome, allow the mic)

> Scaler × Wispr Flow — *India Runs on Voice*, Round 2 · Healthcare access track

**No API keys needed.** No backend, no build step, no npm install. It's a static folder.

---

## The problem

India has about 10 lakh ASHAs and 14 lakh anganwadi workers. They do the home visits behind antenatal care, immunisation and nutrition, and then record each visit by typing into **7+ different government apps and paper registers** (RCH, Poshan Tracker, ANMOL, NCD and others). Filling one record takes **20–30 minutes** on a cheap phone with small English-first forms. That time comes out of patient care, and records end up late, incomplete or copied in later from memory. Danger signs such as high BP in pregnancy can sit unnoticed in a register.

Most of these workers are fluent speakers who find typing slow. **Bol-Register lets her say the visit in about 20 seconds and confirm it by ear.**

## How to run (30 seconds)

```bash
git clone https://github.com/SoumitraRai/bol-register-lite.git
cd bol-register-lite
python3 -m http.server 8000
```

Open **http://localhost:8000** in **Chrome or Edge** and allow the microphone.

**Or with Docker (one command):**

```bash
docker compose up
```

Then open **http://localhost:8080** in Chrome. The image is plain `nginx:alpine` serving the static files, with no build step and no secrets.
Or just open the live app: **https://soumitrarai.github.io/bol-register-lite/**

- Press **▶ डेमो चलाएँ / Run demo** to watch 3 scripted visits play out with spoken read-back. No microphone is needed.
- Press the **big mic** to record a real visit in Hindi or Hinglish.

> The page must be served over `http://localhost` or `https://`. Browsers block the microphone on `file://`.

Run the tests (Node 18+, zero dependencies):

```bash
node tests/parser.test.mjs
```

## Languages

On first launch the app asks you to pick a language, and you can switch any time with the **🌐 button at the top**. The choice is remembered on the device.

| Choice | Screen | Spoken prompts / read-back | Speech recognition |
|---|---|---|---|
| **हिन्दी** | Devanagari, with small English hints | Hindi (Devanagari text, `hi-IN` voice) | `hi-IN` (handles Hindi + Hinglish) |
| **Hinglish** | Hindi in Roman letters | Hindi voice | `hi-IN` |
| **English** | English | English (`en-IN` voice): "BP one-three-zero by nine-zero" | `en-IN` |

The demo script follows the language too: Devanagari speech in Hindi mode, romanised in Hinglish, English in English. The same parser handles all three.

## The voice flow

```
IDLE → LISTENING_VISIT → PARSING → (ASK_FIELD loop) → READBACK → AWAIT_CONFIRM
                                                         ↑            │
                                                         └ CORRECTION ┘
      → FLAGS → SAVED → IDLE
```

1. Tap the mic. The app asks: *"Boliye, kiske ghar aaye hain?"* (beep = listening).
2. Say the whole visit in one go:
   - `Sunita, saat mahine, BP ek sau tees by nabbe, wajan pachpan kilo, iron ki goli nahi li, sar dard`
   - `सुनीता देवी, सात महीने, बीपी 120 बाय 80, वजन 55 किलो, एचबी साढ़े दस`
   - `Rekha, aath mahine, BP one forty by ninety, Hb nau point paanch, goli le rahi hai`
3. If the name is missing or a value is impossible (for example BP 300/20), it asks for **only that field**: *"BP dobara boliye"*. You get 2 retries; say **"chhod do"** to leave it blank.
4. It reads the record back with digits spelled out, highlighting each field as it goes:
   *"Sunita. Saat mahine. BP ek-teen-shunya by nau-shunya. Wajan paanch-paanch kilo. Iron nahi li. Sahi hai?"*
5. Reply with one of these:
   - **"haan" / "sahi hai" / "theek hai" / "save"**: saves the record.
   - **"nahi, BP ek sau chalees by nabbe"**, **"wajan 58"**, **"naam Sunita Devi"**: changes only that field, then reads back only that field.
   - **"nahi"** on its own: the app asks which field is wrong.
   - **"ruko"**: stops the visit. Tapping the mic while the app is talking cuts it off.
6. Danger signs are spoken and shown as red badges: *"Dhyan dijiye: BP zyada hai. ANM ko suchit kiya gaya hai."*
7. After saving, say **"naya visit"** to start the next visit hands-free.

**Supervisor (ANM) tab:** shows all saved visits with red-flagged ones on top, **Export CSV** (fixed RCH / Poshan-style column order, with a UTF-8 BOM so Excel displays Devanagari) and **Clear demo data**.

### What the parser understands

| Field | Examples |
|---|---|
| Numbers | `ek … ninyanve`, `ek sau tees`=130, `do sau`, Devanagari `पचपन`, digits `१३०`, English `one thirty` |
| Fractions | `sava nau`=9.25, `saadhe nau`=9.5, `paune das`=9.75, `dedh`=1.5, `dhai`=2.5, `nau point paanch`=9.5 |
| Months | `saat mahine`, `सात महीने`, `7 month` |
| BP | `BP 130 by 90`, `बीपी 130 बाय 90`, `130/90`, `bp ek sau bees bata assi`, `BP upar 110 neeche 70`, `blood pressure` |
| Weight | `wajan pachpan kilo`, `वजन 55`, `weight sixty two`, `60 kg` |
| Hb | `hb saadhe nau`, `khoon nau point paanch`, `एचबी 11`, `hemoglobin` (`khoon aana` counts as bleeding, not Hb) |
| IFA | `goli le rahi / kha li` = yes; `nahi li / nahi khayi / band` = no; not mentioned = null |
| Complaints | sar dard, tez sar dard, pet dard, khoon aana / bleeding, sujan, bukhar, chakkar, daure / fits, dhundhla dikhna / blurred vision. A negated complaint (`bukhar nahi`) is dropped. |
| Visit type | months mentioned → ANC; `delivery ke baad` → PNC; `bachcha` → CHILD |

The rule is: **only fill what was said. Never guess. Unknown = null.**

### Danger flags

- Any adult visit (ANC, PNC or type not stated; not CHILD) with BP ≥ 140 systolic **or** ≥ 90 diastolic → **BP zyada hai**
- Hb < 7 → **khoon ki bahut kami**
- Bleeding, fits, blurred vision or severe headache → named flag

## Browser support

| Browser | Mic (speech-to-text) | Read-back (text-to-speech) | Demo |
|---|---|---|---|
| Chrome desktop / Android Chrome | ✅ (`hi-IN`, needs internet: Chrome sends audio to Google's speech service) | ✅ Google हिन्दी voice | ✅ |
| Edge desktop | ✅ | ✅ | ✅ |
| Safari / Firefox | ⚠️ partial / ❌ (banner shown) | ✅ | ✅ |

When speech recognition is missing, the app shows a Hindi + English banner. Demo mode and the typed input under **Settings → Try typing** still go through the same flow.
When no Hindi voice is installed, the read-back uses the Hinglish text with the default voice.

## Architecture (5 bullets)

- **`js/parser.js`**: a pure, deterministic Hindi / Hinglish / English parser covering normalisation (nukta, chandrabindu, Devanagari digits), number words from 0 to 200 with fractions, field extraction, corrections and intents. No LLM.
- **`js/flow.js`**: a DOM-free conversation state machine. All I/O goes through an injected `io` object, so the live mic, the typed input, the demo and the Node tests all run **the same code**. It also builds the digit-by-digit read-back.
- **`js/validate.js`**: range checks (months 1–9, systolic 70–220, diastolic 40–140 and below systolic, weight 30–150, Hb 4–18) and danger flags.
- **`js/speech.js`**: feature-detected wrappers for `SpeechRecognition` (`hi-IN`, interim results), `speechSynthesis` (prefers a `hi-IN` voice and speaks Devanagari text) and a WebAudio beep.
- **`js/storage.js` + `js/i18n.js` + `js/app.js`**: UI strings for Hindi / Hinglish / English, localStorage persistence, CSV export and UI wiring. An **optional** Gemini fallback runs only if you paste your own key in Settings. The key is stored only in your browser and never committed, and the fallback only fills fields the rule parser left empty.

## Choices I made (and why)

- **The high-BP rule uses OR (≥140 *or* ≥90).** This is the clinical gestational-hypertension threshold. Because of it, the "misheard" BP in demo visit 2 is `ek sau tees by assi` (130/80, normal). The voice correction to `ek sau chalees by nabbe` (140/90) then raises the flag. A misheard 130/90 would already have been flagged.
- **Read-back is spoken in Devanagari when a Hindi voice exists** (`बीपी एक, तीन, शून्य …`), because Hindi voices mispronounce romanised text. The screen shows the Hinglish line underneath.
- **"Ruko" works whenever the app is listening**, as a command (said alone or at the start). "Bleeding ruk gayi" is treated as content, not as stop. The app doesn't listen while it is talking, to avoid hearing its own voice. To cut off speech, tap the mic: this skips the rest of the read-back and goes straight to "Sahi hai?" listening.
- **High BP is flagged for every adult visit, not only stated pregnancies.** 160/110 after delivery, or with no visit type said, is still dangerous. Child visits are excluded.
- **Child visits** (`bachcha`, `shishu`) don't treat "6 mahine ka" as pregnancy months, and use a 1–40 kg weight range instead of 30–150.
- **Complaint corrections add, they don't replace.** "Sar dard bhi hai" adds a complaint. "Bukhar nahi hai" removes one. A danger flag like bleeding can't be wiped out by a correction about something else.
- **Listening waits through pauses.** On desktop, Chrome listens continuously and stops after about 2 seconds of silence, so "Sunita Devi… saat mahine…" isn't cut off. Android Chrome keeps single-utterance mode because its continuous mode duplicates text.
- **Silence never saves an empty record.** If nothing is heard after 3 tries, the app goes back to idle.
- **"Naya visit" by voice** works right after a save: the app listens once for it. From idle, tap the mic.
- **Simple name rule:** the name is the first words before a comma, field keyword or number, title-cased, up to 3 words. A surname that is also a number word (for example "Das") gets cut off.
- After 2 failed retries a field is saved as missing, with a spoken note, instead of looping forever.
- `?fast` in the URL skips speech and delays. It is used only for automated browser checks.

## Known limits

- **Speech recognition is Chrome/Edge-only** and needs the network.
- **Hindi/Hinglish first.** Other Indian languages aren't handled yet; the parser tables are where they would go.
- **The parser is rule-based.** Unusual phrasing gets missed. Missed fields come back as null and the read-back shows the gap; nothing is invented.
- **No government-system integration yet:** there are no RCH, Poshan Tracker or ANMOL APIs. CSV export is the bridge for now.
- Data stays in this browser's localStorage. There is no sync, no login and no encryption, so it is demo-grade only.

## Deploy to GitHub Pages

Repo **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save.** After about a minute the app is live at `https://<user>.github.io/<repo>/`. HTTPS is required for the mic, and Pages provides it.

## Files

```
index.html  css/style.css  Dockerfile  docker-compose.yml
js/app.js  js/parser.js  js/validate.js  js/flow.js  js/speech.js  js/storage.js  js/i18n.js
tests/parser.test.mjs   (51 cases, node:assert only)
```

## License

MIT, see [LICENSE](LICENSE).
