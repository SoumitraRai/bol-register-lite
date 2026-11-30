// UI language: 'hi' (Devanagari Hindi), 'hl' (Hinglish, Roman script), 'en' (English).
// Spoken prompts carry {hi, en (Hinglish), eng (English)}; see flow.js.

export const LANGS = {
  hi: { label: 'हिन्दी', sub: 'Hindi', sample: 'बोलिए, किसके घर आए हैं?', htmlLang: 'hi', speech: 'hi-IN' },
  hl: { label: 'Hinglish', sub: 'Hindi in English letters', sample: 'Boliye, kiske ghar aaye hain?', htmlLang: 'hi-Latn', speech: 'hi-IN' },
  en: { label: 'English', sub: 'Indian English', sample: 'Whose home did you visit?', htmlLang: 'en', speech: 'en-IN' },
};

const KEY = 'bolregister.lang';
let lang = null;
try { lang = localStorage.getItem(KEY); } catch { /* storage blocked */ }
if (!LANGS[lang]) lang = null;

export const getLang = () => lang || 'hi';
export const hasChosenLang = () => !!lang;
export function setLang(l) {
  lang = LANGS[l] ? l : 'hi';
  try { localStorage.setItem(KEY, lang); } catch { /* ignore */ }
}

/** Pick the right text from a prompt {hi, en, eng}. */
export function pick(msg, l = getLang()) {
  if (!msg) return '';
  if (typeof msg === 'string') return msg;
  if (l === 'en') return msg.eng || msg.en || msg.hi;
  if (l === 'hl') return msg.en || msg.hi;
  return msg.hi || msg.en;
}

// [hi, hl, en]
const T = {
  appName: ['बोल-रजिस्टर', 'Bol-Register', 'Bol-Register'],
  tagline: ['बोलिए, लिखने की ज़रूरत नहीं', 'Boliye, likhne ki zaroorat nahi', 'Speak the visit, don’t type it'],
  tabVisit: ['विज़िट', 'Visit', 'Visit'],
  tabSup: ['एएनएम', 'ANM', 'Supervisor'],
  demo: ['डेमो देखें', 'Demo dekhein', 'Watch demo'],
  demoSub: ['3 विज़िट, बिना माइक', '3 visits, bina mic', '3 visits, no mic needed'],
  stop: ['रोकें', 'Rokein', 'Stop'],
  record: ['विज़िट रिकॉर्ड', 'Visit record', 'Visit record'],
  f_beneficiary_name: ['नाम', 'Naam', 'Name'],
  f_visit_type: ['प्रकार', 'Prakaar', 'Visit type'],
  f_gestation_months: ['महीने', 'Mahine', 'Months'],
  f_bp: ['बीपी', 'BP', 'Blood pressure'],
  f_weight_kg: ['वजन', 'Wajan', 'Weight'],
  f_hb_g_dl: ['एचबी', 'Hb', 'Haemoglobin'],
  f_ifa_taken: ['आयरन गोली', 'Iron goli', 'IFA tablets'],
  f_complaints: ['शिकायत', 'Shikayat', 'Complaints'],
  saved: ['सेव हो गया', 'Save ho gaya', 'Saved'],
  settings: ['सेटिंग्स', 'Settings', 'Settings'],
  typeTry: ['बोलने की जगह लिखकर आज़माएँ (वही फ़्लो):', 'Bolne ki jagah likh kar try karein (same flow):', 'Try typing instead of speaking (same flow):'],
  typePh: ['जैसे: सुनीता, सात महीने, बीपी 130 बाय 90', 'e.g. Sunita, saat mahine, BP 130 by 90', 'e.g. Sunita, seven months, BP 130 by 90'],
  send: ['भेजें', 'Bhejein', 'Send'],
  csv: ['CSV डाउनलोड', 'CSV download', 'Export CSV'],
  clear: ['डेमो डेटा मिटाएँ', 'Demo data mitayein', 'Clear demo data'],
  clearConfirm: ['सारा सेव डेटा मिटाएँ?', 'Saara save data mitayein?', 'Clear all saved visits on this device?'],
  total: ['कुल विज़िट', 'Kul visit', 'Total visits'],
  highRisk: ['खतरे वाले', 'High-risk', 'High-risk'],
  empty: ['अभी कोई विज़िट नहीं। डेमो चलाएँ या माइक दबाएँ।', 'Abhi koi visit nahi. Demo chalayein ya mic dabayein.', 'No visits yet. Run the demo or record one.'],
  noName: ['नाम नहीं', 'Naam nahi', 'No name'],
  normal: ['सामान्य', 'Normal', 'Normal'],
  who_app: ['ऐप', 'App', 'App'],
  who_you: ['आप', 'Aap', 'You'],
  listening: ['सुन रही हूँ… बोलिए', 'Sun rahi hoon… boliye', 'Listening… speak now'],
  listeningSub: ['बोल लिया? माइक दबाएँ', 'Bol liya? Mic dabayein', 'Done? Tap the mic'],
  speaking: ['बोल रही हूँ…', 'Bol rahi hoon…', 'Speaking…'],
  speakingSub: ['रोकने के लिए माइक दबाएँ', 'Rokne ke liye mic dabayein', 'Tap the mic to skip'],
  typing: ['नीचे लिखिए', 'Neeche likhiye', 'Type your reply below'],
  next: ['अगला? “नया विज़िट” बोलिए', 'Agla? “Naya visit” boliye', 'Next? Say “new visit”'],
  demoDone: ['डेमो पूरा — एएनएम टैब देखें', 'Demo poora — ANM tab dekhein', 'Demo done — see the Supervisor tab'],
  chooseLang: ['अपनी भाषा चुनें', 'Apni bhasha chunein', 'Choose your language'],
  chooseLangSub: ['बाद में ऊपर 🌐 से बदल सकते हैं', 'Baad mein upar 🌐 se badal sakte hain', 'You can change it later with 🌐 at the top'],
  noRec: ['इस ब्राउज़र में आवाज़ पहचान नहीं है। Chrome या Edge खोलें — डेमो फिर भी चलेगा।', 'Is browser mein awaaz pehchaan nahi hai. Chrome ya Edge kholein — demo phir bhi chalega.', 'Speech recognition isn’t available in this browser. Use Chrome or Edge — the demo still works.'],
  micDenied: ['माइक की अनुमति नहीं मिली। ब्राउज़र में माइक “Allow” करें।', 'Mic ki permission nahi mili. Browser mein mic “Allow” karein.', 'Microphone permission was denied. Allow the mic in your browser.'],
  saveFail: ['सेव नहीं हुआ — फ़ोन की स्टोरेज भरी है या प्राइवेट मोड है।', 'Save nahi hua — storage bhari hai ya private mode hai.', 'Could not save — storage is full or you are in private browsing.'],
  footer: ['कोई API key नहीं चाहिए · डेटा इसी फ़ोन में रहता है', 'Koi API key nahi chahiye · data isi phone mein rehta hai', 'No API keys needed · data stays on this device'],
  gemLabel: ['Gemini API key (वैकल्पिक)', 'Gemini API key (optional)', 'Gemini API key (optional)'],
  gemHelp: ['सिर्फ़ इसी ब्राउज़र में रहती है और सिर्फ़ Google Gemini को भेजी जाती है, जब नियम-आधारित पार्सर लगभग कुछ नहीं समझ पाता।', 'Sirf isi browser mein rehti hai, sirf Google Gemini ko bheji jaati hai jab rule parser kuch nahi samajh paata.', 'Stored only in this browser and sent only to Google’s Gemini API, only when the rule parser finds almost nothing.'],
  save: ['सेव', 'Save', 'Save'],
  removeKey: ['Key हटाएँ', 'Key hatayein', 'Remove key'],
  voiceNone: ['आवाज़ (TTS) नहीं मिली — बातें सिर्फ़ स्क्रीन पर दिखेंगी।', 'TTS voice nahi mili — baatein sirf screen par dikhengi.', 'No speech voice found — prompts are shown on screen only.'],
  voiceNoHindi: ['हिन्दी आवाज़ नहीं मिली, Hinglish में पढ़ेगा', 'Hindi voice nahi mili, Hinglish mein padhega', 'no Hindi voice found'],
};

export function t(key, l = getLang()) {
  const row = T[key];
  if (!row) return key;
  return row[{ hi: 0, hl: 1, en: 2 }[l] ?? 0];
}
/** English subtitle shown under Hindi/Hinglish labels (null in English mode or when identical). */
export function sub(key, l = getLang()) {
  if (l === 'en') return null;
  const en = t(key, 'en');
  return en === t(key, l) ? null : en;
}

// Flow state → status line
const STATE = {
  IDLE: [['माइक दबाएँ', 'Mic dabayein', 'Tap the mic'], ['और विज़िट बोलिए', 'aur visit boliye', 'and speak the visit']],
  LISTENING_VISIT: [['विज़िट बोलिए', 'Visit boliye', 'Say the visit'], ['', '', '']],
  PARSING: [['समझ रही हूँ…', 'Samajh rahi hoon…', 'Understanding…'], ['', '', '']],
  ASK_FIELD: [['एक जानकारी चाहिए', 'Ek jaankari chahiye', 'One detail needed'], ['', '', '']],
  READBACK: [['पढ़कर सुना रही हूँ', 'Padh kar suna rahi hoon', 'Reading back'], ['', '', '']],
  AWAIT_CONFIRM: [['सही है?', 'Sahi hai?', 'Is it correct?'], ['हाँ / नहीं, या सुधार बोलिए', 'haan / nahi, ya sudhaar boliye', 'say yes / no, or a correction']],
  CORRECTION: [['सुधार हो रहा है', 'Sudhaar ho raha hai', 'Correcting'], ['', '', '']],
  FLAGS: [['खतरे के लक्षण', 'Khatre ke lakshan', 'Danger signs'], ['', '', '']],
  SAVED: [['सेव हो गया', 'Save ho gaya', 'Saved'], ['', '', '']],
};
export function stateText(s, l = getLang()) {
  const i = { hi: 0, hl: 1, en: 2 }[l] ?? 0;
  const [main, small] = STATE[s] || STATE.IDLE;
  return [main[i], small[i]];
}

const VT = {
  ANC: ['गर्भावस्था (ANC)', 'Garbhavastha (ANC)', 'Pregnancy (ANC)'],
  PNC: ['प्रसव के बाद (PNC)', 'Prasav ke baad (PNC)', 'After delivery (PNC)'],
  CHILD: ['बच्चा', 'Bachcha', 'Child'],
};
export const visitTypeText = (v, l = getLang()) => (VT[v] ? VT[v][{ hi: 0, hl: 1, en: 2 }[l] ?? 0] : v);
