// UI wiring: language picker, tabs, mic, demo, supervisor list, CSV, optional Gemini fallback.
import { VisitFlow, S, COMPLAINT_HI, COMPLAINT_EN } from './flow.js';
import { detectIntent, extractFields } from './parser.js';
import { FLAG_TEXT, FLAG_EN } from './validate.js';
import * as speech from './speech.js';
import { loadVisits, saveVisit, clearVisits, sortForSupervisor, toCSV } from './storage.js';
import { LANGS, getLang, setLang, hasChosenLang, pick, t, sub, stateText, visitTypeText } from './i18n.js';

const $ = (s) => document.querySelector(s);
const FAST = /[?&]fast\b/.test(location.search);
const wait = (ms) => new Promise((r) => setTimeout(r, FAST ? Math.min(ms, 20) : ms));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const el = {
  mic: $('#mic'), status: $('#status'), chip: $('#stateChip'), banner: $('#banner'),
  promptBox: $('#promptBox'), promptMain: $('#promptMain'), promptSub: $('#promptSub'),
  transcriptBox: $('#transcriptBox'), transcript: $('#transcript'),
  flags: $('#flags'), saved: $('#savedMark'), demoBtn: $('#demoBtn'), stopBtn: $('#stopBtn'), demoTitle: $('#demoTitle'),
};

// ---------------- language ----------------
function applyTexts() {
  const l = getLang();
  document.documentElement.lang = LANGS[l].htmlLang;
  document.querySelectorAll('[data-t]').forEach((n) => {
    const key = n.dataset.t;
    const s = n.hasAttribute('data-sub') ? sub(key) : null;
    n.innerHTML = esc(t(key)) + (s ? ` <small>${esc(s)}</small>` : '');
  });
  $('#langName').textContent = LANGS[l].label;
  $('#typeInput').placeholder = t('typePh');
  setMicMode(null);
  renderRecord(currentRecord);
  updateCount();
  if (!$('#panel-sup').hidden) renderSupervisor();
  if (lastPrompt) showPrompt(lastPrompt);
  if (!speech.hasRecognition) showBanner(t('noRec'), getLang() === 'en' ? '' : t('noRec', 'en'));
  speech.initVoices().then(showVoiceInfo);
}

function openLangPicker() {
  const cur = hasChosenLang() ? getLang() : null;
  $('#lpOptions').innerHTML = Object.entries(LANGS).map(([k, v]) => `
    <button class="lp-opt ${k === cur ? 'current' : ''}" data-lang="${k}">
      <span class="lp-badge">${k === 'hi' ? 'अ' : k === 'hl' ? 'Aa' : 'A'}</span>
      <span><b>${esc(v.label)}</b><em>${esc(v.sub)} · “${esc(v.sample)}”</em></span>
      ${k === cur ? '<span class="check">✓</span>' : ''}
    </button>`).join('');
  $('#lpHint').textContent = cur ? t('chooseLangSub') : 'बाद में ऊपर 🌐 से बदल सकते हैं · You can change it later with 🌐 at the top';
  $('#langPicker').hidden = false;
  $('#lpOptions button')?.focus();
}
$('#lpOptions').onclick = (e) => {
  const b = e.target.closest('[data-lang]');
  if (!b) return;
  if (running) stopAll();
  setLang(b.dataset.lang);
  $('#langPicker').hidden = true;
  applyTexts();
};
$('#langPicker').onclick = (e) => { if (e.target.id === 'langPicker' && hasChosenLang()) $('#langPicker').hidden = true; };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && hasChosenLang()) $('#langPicker').hidden = true; });
$('#langBtn').onclick = openLangPicker;

// ---------------- tabs ----------------
function showTab(which) {
  const visit = which === 'visit';
  $('#tab-visit').classList.toggle('active', visit);
  $('#tab-sup').classList.toggle('active', !visit);
  $('#tab-visit').setAttribute('aria-selected', visit);
  $('#tab-sup').setAttribute('aria-selected', !visit);
  $('#panel-visit').hidden = !visit;
  $('#panel-sup').hidden = visit;
  if (!visit) renderSupervisor();
  window.scrollTo(0, 0);
}
$('#tab-visit').onclick = () => showTab('visit');
$('#tab-sup').onclick = () => showTab('sup');

// ---------------- status ----------------
let flowState = S.IDLE;
function setStatus(main, small) {
  el.status.innerHTML = esc(main) + (small ? `<small>${esc(small)}</small>` : '');
}
function setMicMode(mode) {
  el.mic.classList.toggle('listening', mode === 'listening');
  el.mic.classList.toggle('speaking', mode === 'speaking');
  if (mode === 'listening') setStatus(t('listening'), t('listeningSub'));
  else if (mode === 'speaking') setStatus(t('speaking'), t('speakingSub'));
  else setStatus(...stateText(flowState));
}
function showPrompt(msg) {
  lastPrompt = msg;
  el.promptBox.hidden = false;
  el.promptMain.textContent = pick(msg);
  el.promptSub.textContent = getLang() === 'hi' && msg.en ? msg.en : '';
}

// ---------------- record card ----------------
const complaintText = (c) => ({ hi: COMPLAINT_HI, en: COMPLAINT_EN }[getLang()]?.[c] || c);
const flagText = (f) => ({ hi: FLAG_TEXT, en: FLAG_EN }[getLang()]?.[f] || f);
function fieldText(r, f) {
  const l = getLang();
  switch (f) {
    case 'beneficiary_name': return r.beneficiary_name;
    case 'visit_type': return r.visit_type && visitTypeText(r.visit_type);
    case 'gestation_months': return r.gestation_months != null ? `${r.gestation_months} ${{ hi: 'महीने', hl: 'mahine', en: 'months' }[l]}` : null;
    case 'bp': return r.bp_systolic != null ? `${r.bp_systolic}/${r.bp_diastolic ?? '?'}` : null;
    case 'weight_kg': return r.weight_kg != null ? `${r.weight_kg} kg` : null;
    case 'hb_g_dl': return r.hb_g_dl != null ? `${r.hb_g_dl} g/dL` : null;
    case 'ifa_taken':
      if (r.ifa_taken == null) return null;
      return r.ifa_taken ? `✓ ${{ hi: 'ली', hl: 'Li', en: 'Taken' }[l]}` : `✗ ${{ hi: 'नहीं ली', hl: 'Nahi li', en: 'Not taken' }[l]}`;
    case 'complaints': return r.complaints?.length ? r.complaints.map(complaintText).join(', ') : null;
    default: return null;
  }
}
const EMPTY = { complaints: [], flags: [] };
let currentRecord = EMPTY;
let lastPrompt = null;
let lastShown = {};
function renderRecord(r) {
  currentRecord = r;
  document.querySelectorAll('.tile').forEach((tile) => {
    const f = tile.dataset.field;
    const v = fieldText(r, f);
    const txt = v ?? '—';
    // green = changed by a correction (same language, value differs)
    tile.classList.toggle('changed', lastShown[f] !== undefined && lastShown[f].lang === getLang() && lastShown[f].txt !== '—' && lastShown[f].txt !== txt);
    tile.querySelector('.tv').textContent = txt;
    lastShown[f] = { txt, lang: getLang() };
    tile.classList.toggle('filled', v != null);
  });
  el.flags.innerHTML = (r.flags || []).map((f) => `<span class="badge">⚠ ${esc(flagText(f))}</span>`).join('');
}
function resetCard() {
  lastShown = {};
  lastPrompt = null;
  renderRecord(EMPTY);
  el.saved.hidden = true;
  el.promptBox.hidden = true;
  el.transcriptBox.hidden = true;
}
function highlight(field) {
  document.querySelectorAll('.reading').forEach((n) => n.classList.remove('reading'));
  if (!field) return;
  const node = document.querySelector(`[data-field="${field}"]`);
  node?.classList.add('reading');
  if (window.innerWidth < 900) node?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function markAsking(field) {
  document.querySelectorAll('.asking').forEach((n) => n.classList.remove('asking'));
  if (field) document.querySelector(`.tile[data-field="${field}"]`)?.classList.add('asking');
}

// ---------------- listening sources ----------------
let demoRunning = false;
let demoQueue = [];
let typingMode = false;
let typedResolver = null;
let injected = null;
let pendingTyped = null;

async function demoListen() {
  const text = demoQueue.length ? demoQueue.shift() : pick({ hi: 'हाँ', en: 'haan', eng: 'yes' });
  setMicMode('listening');
  speech.beep('start');
  el.transcriptBox.hidden = false;
  el.transcript.textContent = '';
  await wait(350);
  const step = Math.max(1, Math.ceil(text.length / 45));
  for (let i = 0; i <= text.length; i += step) {
    if (!demoRunning) break;
    el.transcript.textContent = text.slice(0, i);
    await wait(28);
  }
  el.transcript.textContent = text;
  await wait(250);
  speech.beep('stop');
  setMicMode(null);
  return text;
}

async function liveListen() {
  setMicMode('listening');
  el.transcriptBox.hidden = false;
  el.transcript.textContent = '…';
  try {
    const text = await speech.listen({ onInterim: (x) => { el.transcript.textContent = x; } });
    if (injected != null) { const x = injected; injected = null; return x; }
    return text;
  } catch (e) {
    if (e.message === 'mic-denied') {
      showBanner(t('micDenied'), getLang() === 'en' ? '' : t('micDenied', 'en'));
      flow.abort();
    }
    return '';
  } finally {
    setMicMode(null);
  }
}

function typedListen() {
  if (pendingTyped != null) { const x = pendingTyped; pendingTyped = null; return Promise.resolve(x); }
  setMicMode('listening');
  setStatus(t('typing'), '');
  $('#typeInput').focus();
  return new Promise((res) => {
    typedResolver = (x) => { typedResolver = null; setMicMode(null); res(x); };
  });
}

function ioListen() {
  if (demoRunning) return demoListen();
  if (pendingTyped != null) return typedListen();
  if (typingMode || !speech.hasRecognition) return typedListen();
  return liveListen();
}

// ---------------- optional Gemini fallback ----------------
const GEM_KEY = 'bolregister.geminiKey';
const GEM_MODEL = 'bolregister.geminiModel';
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

async function geminiEnhance(rec, text) {
  const key = lsGet(GEM_KEY);
  if (!key || demoRunning) return rec;
  const known = ['gestation_months', 'bp_systolic', 'weight_kg', 'hb_g_dl', 'ifa_taken'].filter((k) => rec[k] != null).length + (rec.complaints.length ? 1 : 0);
  if (known >= 2 || text.length < 8) return rec; // rule parser was good enough
  const model = lsGet(GEM_MODEL) || 'gemini-2.5-flash';
  const prompt = `Extract an Indian ASHA home-visit record from this Hindi/Hinglish/English speech. Return ONLY JSON with keys beneficiary_name (string|null), visit_type ("ANC"|"PNC"|"CHILD"|null), gestation_months, bp_systolic, bp_diastolic, weight_kg, hb_g_dl (numbers|null), ifa_taken (true|false|null), complaints (array of short Hinglish strings like "sar dard", "bukhar"). Only fill what was said; never guess; unknown = null.\nSpeech: ${JSON.stringify(text)}`;
  try {
    setStatus('Gemini…', '');
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
    });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    const j = JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
    const out = { ...rec };
    for (const k of ['gestation_months', 'bp_systolic', 'bp_diastolic', 'weight_kg', 'hb_g_dl']) {
      if (out[k] == null && typeof j[k] === 'number') out[k] = j[k];
    }
    if (out.beneficiary_name == null && typeof j.beneficiary_name === 'string' && j.beneficiary_name.trim()) out.beneficiary_name = j.beneficiary_name.trim();
    if (out.visit_type == null && ['ANC', 'PNC', 'CHILD'].includes(j.visit_type)) out.visit_type = j.visit_type;
    if (out.ifa_taken == null && typeof j.ifa_taken === 'boolean') out.ifa_taken = j.ifa_taken;
    if (!out.complaints.length && Array.isArray(j.complaints)) {
      // canonicalise through the rule parser so danger flags still fire
      out.complaints = extractFields(j.complaints.filter((c) => typeof c === 'string').join(', ')).complaints || [];
    }
    return out;
  } catch (e) {
    console.warn('Gemini fallback failed, using rule parser only', e);
    return rec;
  }
}

// ---------------- flow ----------------
const io = {
  async speak(msg) {
    showPrompt(msg);
    setMicMode('speaking');
    try { return await speech.speak(msg); } finally { setMicMode(null); }
  },
  listen: ioListen,
  onState(s, detail) {
    flowState = s;
    el.chip.textContent = detail && typeof detail === 'string' ? `${s} · ${detail}` : s;
    if (s === S.SAVED) el.saved.hidden = false;
    setMicMode(null);
  },
  onRecord: renderRecord,
  onHighlight: (f) => { highlight(f); el.flags.classList.toggle('reading', f === 'flags'); },
  onTranscript: (x) => { el.transcriptBox.hidden = false; el.transcript.textContent = x || '(…)'; },
  onAsk: markAsking,
  async save(rec) {
    try {
      saveVisit(rec);
    } catch (e) {
      showBanner(t('saveFail'), `${e.name}`);
      throw e;
    }
    updateCount();
  },
  enhance: geminiEnhance,
};
const flow = new VisitFlow(io);
let running = false;

function setRunning(on) {
  running = on;
  el.stopBtn.hidden = !on;
  el.demoBtn.hidden = on;
}

async function startLive() {
  if (running) return;
  setRunning(true);
  try {
    // after each saved visit, listen once for "naya visit" / "new visit" to chain the next one hands-free
    for (;;) {
      resetCard();
      const rec = await flow.run();
      if (!rec || typingMode || !speech.hasRecognition) break;
      setStatus(t('next'), '');
      const x = await liveListen();
      if (detectIntent(x) !== 'new') break;
    }
  } catch (e) {
    console.error(e);
  } finally {
    setRunning(false);
    typingMode = false;
    flowState = S.IDLE;
    setMicMode(null);
  }
}

// ---------------- demo (scripted, same parser + flow, real speech output) ----------------
const DEMO_TITLES = [
  ['सामान्य विज़िट', 'Normal visit', 'Normal visit'],
  ['BP गलत सुना → आवाज़ से सुधार → खतरे की चेतावनी', 'BP galat suna → awaaz se sudhaar → khatre ki chetavni', 'BP misheard → corrected by voice → danger alert'],
  ['नाम छूट गया → ऐप नाम पूछता है', 'Naam chhoot gaya → app naam poochhta hai', 'Name missing → the app asks for it'],
];
const DEMO = {
  hi: [
    ['सुनीता देवी, सात महीने, बीपी 120 बाय 80, वजन 55 किलो, एचबी साढ़े दस, आयरन की गोली ले रही है', 'हाँ, सही है'],
    ['रेखा, आठ महीने, बीपी एक सौ तीस बाय अस्सी, वजन साठ किलो, आयरन की गोली नहीं ली, सिर दर्द और सूजन', 'नहीं, बीपी एक सौ चालीस बाय नब्बे', 'हाँ सही है'],
    ['सात महीने, बीपी एक सौ दस बाय सत्तर, वजन बावन किलो, एचबी ग्यारह, आयरन की गोली खा ली', 'मीना कुमारी', 'ठीक है, सेव करो'],
  ],
  hl: [
    ['Sunita Devi, saat mahine, BP 120 by 80, wajan pachpan kilo, Hb saadhe das, iron ki goli le rahi hai', 'haan, sahi hai'],
    ['Rekha, aath mahine, BP ek sau tees by assi, wajan saath kilo, iron ki goli nahi li, sar dard aur sujan', 'nahi, BP ek sau chalees by nabbe', 'haan sahi hai'],
    ['saat mahine, BP ek sau das by sattar, wajan baavan kilo, hb gyarah, iron ki goli kha li', 'Meena Kumari', 'theek hai, save karo'],
  ],
  en: [
    ['Sunita Devi, seven months, BP 120 by 80, weight fifty five kilos, Hb ten point five, iron tablets taken', 'yes, correct'],
    ['Rekha, eight months, BP one thirty by eighty, weight sixty kilos, iron tablets not taken, headache and swelling', 'no, BP one forty by ninety', 'yes, that is correct'],
    ['seven months, BP one ten by seventy, weight fifty two kilos, Hb eleven, iron tablets taken', 'Meena Kumari', 'yes, save it'],
  ],
};

async function runDemo() {
  if (running) return;
  setRunning(true);
  demoRunning = true;
  el.demoTitle.hidden = false;
  const li = { hi: 0, hl: 1, en: 2 }[getLang()];
  try {
    for (const [n, lines] of DEMO[getLang()].entries()) {
      if (!demoRunning) break;
      el.demoTitle.textContent = `Demo ${n + 1}/3 · ${DEMO_TITLES[n][li]}`;
      demoQueue = [...lines];
      resetCard();
      await flow.run();
      if (!demoRunning) break;
      await wait(1500);
    }
    if (demoRunning) {
      el.demoTitle.textContent = t('demoDone');
      await wait(1200);
      showTab('sup');
    }
  } catch (e) {
    console.error(e);
  } finally {
    demoRunning = false;
    setRunning(false);
    flowState = S.IDLE;
    setMicMode(null);
  }
}

function stopAll() {
  demoRunning = false;
  flow.abort();
  speech.cancelSpeech();
  speech.stopListening();
  typedResolver?.('');
  el.demoTitle.hidden = true;
}

el.demoBtn.onclick = runDemo;
el.stopBtn.onclick = stopAll;
el.mic.onclick = () => {
  if (speech.isSpeaking()) return speech.cancelSpeech(); // interrupt read-back
  if (speech.isListening()) return speech.stopListening(); // finish speaking early
  if (running) return;
  if (!speech.hasRecognition) {
    showBanner(t('noRec'), getLang() === 'en' ? '' : t('noRec', 'en'));
    $('details.settings').open = true;
    return;
  }
  startLive();
};

// typed input (same flow, handy without a mic)
$('#typeForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('#typeInput').value.trim();
  if (!v) return;
  $('#typeInput').value = '';
  if (typedResolver) return typedResolver(v);
  if (speech.isListening()) { injected = v; return speech.stopListening(); }
  if (running) { pendingTyped = v; speech.cancelSpeech(); return; }
  typingMode = true;
  pendingTyped = v; // answers the opening question
  startLive();
};

// ---------------- supervisor ----------------
function updateCount() {
  $('#count').textContent = loadVisits().length;
}
function renderSupervisor() {
  const list = sortForSupervisor(loadVisits());
  const flagged = list.filter((v) => v.flags?.length).length;
  $('#supStats').innerHTML = `<div class="stat"><b>${list.length}</b><span>${esc(t('total'))}</span></div>
    <div class="stat risk"><b>${flagged}</b><span>⚠ ${esc(t('highRisk'))}</span></div>`;
  const ul = $('#visitList');
  if (!list.length) {
    ul.innerHTML = `<li class="empty">${esc(t('empty'))}</li>`;
    return;
  }
  const loc = getLang() === 'en' ? 'en-IN' : 'hi-IN';
  ul.innerHTML = list.map((v) => {
    const d = new Date(v.createdAt);
    const meta = [
      v.visit_type && `🏷️ ${visitTypeText(v.visit_type)}`,
      v.gestation_months != null && `🤰 ${fieldText(v, 'gestation_months')}`,
      `🩺 BP ${v.bp_systolic != null ? `${v.bp_systolic}/${v.bp_diastolic ?? '?'}` : '—'}`,
      v.weight_kg != null && `⚖️ ${v.weight_kg} kg`,
      v.hb_g_dl != null && `🩸 Hb ${v.hb_g_dl}`,
      v.ifa_taken != null && `💊 ${fieldText(v, 'ifa_taken')}`,
    ].filter(Boolean).map((m) => `<span>${esc(m)}</span>`).join('');
    const flags = (v.flags || []).map((f) => `<span class="badge">⚠ ${esc(flagText(f))}</span>`).join('') ||
      `<span class="badge ok">✓ ${esc(t('normal'))}</span>`;
    return `<li class="visit ${v.flags?.length ? 'flagged' : ''}">
      <div class="v-top"><span class="v-name">${esc(v.beneficiary_name || `— ${t('noName')} —`)}</span>
      <span class="v-date">${esc(d.toLocaleString(loc, { dateStyle: 'medium', timeStyle: 'short' }))}${v.confirmed_by_voice ? ' · 🗣️✓' : ''}</span></div>
      <div class="v-meta">${meta}</div>
      ${v.complaints?.length ? `<div class="muted">🤒 ${esc(v.complaints.map(complaintText).join(', '))}</div>` : ''}
      <div class="flags">${flags}</div></li>`;
  }).join('');
}
$('#csvBtn').onclick = () => {
  const blob = new Blob([toCSV(sortForSupervisor(loadVisits()))], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `bol-register-visits-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#clearBtn').onclick = () => {
  if (!confirm(t('clearConfirm'))) return;
  clearVisits();
  updateCount();
  renderSupervisor();
};

// ---------------- settings / banner / init ----------------
function showBanner(main, small) {
  el.banner.hidden = false;
  el.banner.innerHTML = esc(main) + (small ? `<small>${esc(small)}</small>` : '');
}
function showVoiceInfo() {
  const v = speech.voiceInfo();
  $('#voiceInfo').textContent = v.name
    ? `🔊 ${v.name} (${v.lang})${getLang() !== 'en' && !v.hindi ? ` — ${t('voiceNoHindi')}` : ''}`
    : t('voiceNone');
}
$('#gemKey').value = lsGet(GEM_KEY) ? '••••••••' : '';
$('#gemModel').value = lsGet(GEM_MODEL) || 'gemini-2.5-flash';
$('#gemSave').onclick = () => {
  const k = $('#gemKey').value.trim();
  try {
    if (k && !k.startsWith('••')) localStorage.setItem(GEM_KEY, k);
    localStorage.setItem(GEM_MODEL, $('#gemModel').value.trim() || 'gemini-2.5-flash');
    $('#gemKey').value = lsGet(GEM_KEY) ? '••••••••' : '';
  } catch { /* storage blocked */ }
};
$('#gemClear').onclick = () => {
  try { localStorage.removeItem(GEM_KEY); } catch { /* ignore */ }
  $('#gemKey').value = '';
};

applyTexts();
resetCard();
if (!hasChosenLang()) openLangPicker();
window.__bol = { flow, runDemo, loadVisits, setLang: (l) => { setLang(l); applyTexts(); } }; // debugging / automated checks
