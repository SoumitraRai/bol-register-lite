// UI wiring: tabs, mic button, demo mode, supervisor list, CSV, optional Gemini fallback.
import { VisitFlow, S } from './flow.js';
import { detectIntent, extractFields } from './parser.js';
import * as speech from './speech.js';
import { loadVisits, saveVisit, clearVisits, sortForSupervisor, toCSV } from './storage.js';

const $ = (s) => document.querySelector(s);
const FAST = /[?&]fast\b/.test(location.search);
const wait = (ms) => new Promise((r) => setTimeout(r, FAST ? Math.min(ms, 20) : ms));

const el = {
  mic: $('#mic'), status: $('#status'), chip: $('#stateChip'), banner: $('#banner'),
  promptBox: $('#promptBox'), promptHi: $('#promptHi'), promptEn: $('#promptEn'),
  transcriptBox: $('#transcriptBox'), transcript: $('#transcript'),
  flags: $('#flags'), saved: $('#savedMark'), demoBtn: $('#demoBtn'), stopBtn: $('#stopBtn'), demoTitle: $('#demoTitle'),
};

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
const STATE_TEXT = {
  IDLE: ['माइक दबाएँ या “नया विज़िट” बोलिए', 'Tap the mic to start a visit'],
  LISTENING_VISIT: ['विज़िट बोलिए', 'Say the visit'],
  PARSING: ['समझ रही हूँ…', 'Understanding…'],
  ASK_FIELD: ['एक जानकारी चाहिए', 'One field needed'],
  READBACK: ['पढ़कर सुना रही हूँ', 'Reading back'],
  AWAIT_CONFIRM: ['सही है? हाँ / नहीं बोलिए', 'Confirm: say haan / nahi, or correct a field'],
  CORRECTION: ['सुधार हो रहा है', 'Correcting'],
  FLAGS: ['खतरे के लक्षण', 'Danger signs'],
  SAVED: ['सेव हो गया', 'Saved'],
};
let flowState = S.IDLE;
function setStatus(hi, en) {
  el.status.innerHTML = `${hi}<small>${en}</small>`;
}
function setMicMode(mode) {
  el.mic.classList.toggle('listening', mode === 'listening');
  el.mic.classList.toggle('speaking', mode === 'speaking');
  if (mode === 'listening') setStatus('🎙️ बोलिए… सुन रही हूँ', 'Listening — speak now (tap to finish)');
  else if (mode === 'speaking') setStatus('🔊 बोल रही हूँ…', 'Speaking — tap mic to interrupt');
  else setStatus(...(STATE_TEXT[flowState] || STATE_TEXT.IDLE));
}

// ---------------- record card ----------------
const VT = { ANC: 'गर्भावस्था (ANC)', PNC: 'प्रसव के बाद (PNC)', CHILD: 'बच्चा (Child)' };
function fieldText(r, f) {
  switch (f) {
    case 'beneficiary_name': return r.beneficiary_name;
    case 'visit_type': return r.visit_type && VT[r.visit_type];
    case 'gestation_months': return r.gestation_months != null ? `${r.gestation_months} महीने` : null;
    case 'bp': return r.bp_systolic != null ? `${r.bp_systolic}/${r.bp_diastolic ?? '?'}` : null;
    case 'weight_kg': return r.weight_kg != null ? `${r.weight_kg} kg` : null;
    case 'hb_g_dl': return r.hb_g_dl != null ? `${r.hb_g_dl} g/dL` : null;
    case 'ifa_taken': return r.ifa_taken == null ? null : r.ifa_taken ? '✅ ली (Yes)' : '❌ नहीं ली (No)';
    case 'complaints': return r.complaints?.length ? r.complaints.join(', ') : null;
    default: return null;
  }
}
let lastShown = {};
function renderRecord(r) {
  document.querySelectorAll('.fields .row').forEach((row) => {
    const f = row.dataset.field;
    const v = fieldText(r, f);
    const dd = row.querySelector('dd');
    const txt = v ?? '—';
    row.classList.toggle('changed', lastShown[f] !== undefined && lastShown[f] !== '—' && lastShown[f] !== txt);
    dd.textContent = txt;
    lastShown[f] = txt;
    row.classList.toggle('filled', v != null);
  });
  el.flags.innerHTML = (r.flags || []).map((f) => `<span class="badge">⚠️ ${esc(f)}</span>`).join('');
}
function resetCard() {
  lastShown = {};
  renderRecord({ complaints: [], flags: [] });
  el.saved.hidden = true;
  el.promptBox.hidden = true;
  el.transcriptBox.hidden = true;
}
function highlight(field) {
  document.querySelectorAll('.reading').forEach((n) => n.classList.remove('reading'));
  if (!field) return;
  const node = document.querySelector(`[data-field="${field}"]`);
  node?.classList.add('reading');
  node?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function markAsking(field) {
  document.querySelectorAll('.asking').forEach((n) => n.classList.remove('asking'));
  if (field) document.querySelector(`.row[data-field="${field}"]`)?.classList.add('asking');
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------------- listening sources ----------------
let demoRunning = false;
let demoQueue = [];
let typingMode = false;
let typedResolver = null;
let injected = null;

async function demoListen() {
  const t = demoQueue.length ? demoQueue.shift() : 'haan';
  setMicMode('listening');
  speech.beep('start');
  el.transcriptBox.hidden = false;
  el.transcript.textContent = '';
  await wait(350);
  const step = Math.max(1, Math.ceil(t.length / 45));
  for (let i = 0; i <= t.length; i += step) {
    if (!demoRunning) break;
    el.transcript.textContent = t.slice(0, i);
    await wait(28);
  }
  el.transcript.textContent = t;
  await wait(250);
  speech.beep('stop');
  setMicMode(null);
  return t;
}

async function liveListen() {
  setMicMode('listening');
  el.transcriptBox.hidden = false;
  el.transcript.textContent = '…';
  try {
    const t = await speech.listen({ onInterim: (x) => { el.transcript.textContent = x; } });
    if (injected != null) { const x = injected; injected = null; return x; }
    return t;
  } catch (e) {
    if (e.message === 'mic-denied') {
      showBanner('🎙️ माइक की अनुमति नहीं मिली। ब्राउज़र में माइक “Allow” करें।', 'Microphone permission was denied. Allow the mic in the browser, or use Demo mode.');
      flow.abort();
    }
    return '';
  } finally {
    setMicMode(null);
  }
}

let pendingTyped = null;
function typedListen() {
  if (pendingTyped != null) { const t = pendingTyped; pendingTyped = null; return Promise.resolve(t); }
  setMicMode('listening');
  setStatus('⌨️ नीचे लिखिए', 'Type the reply in Settings → “Try typing”');
  return new Promise((res) => {
    typedResolver = (t) => { typedResolver = null; setMicMode(null); res(t); };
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
  const prompt = `Extract an Indian ASHA home-visit record from this Hindi/Hinglish speech. Return ONLY JSON with keys beneficiary_name (string|null), visit_type ("ANC"|"PNC"|"CHILD"|null), gestation_months, bp_systolic, bp_diastolic, weight_kg, hb_g_dl (numbers|null), ifa_taken (true|false|null), complaints (array of short Hinglish strings). Only fill what was said; never guess; unknown = null.\nSpeech: ${JSON.stringify(text)}`;
  try {
    setStatus('🤖 Gemini से मदद…', 'Asking optional Gemini fallback');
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
    el.promptBox.hidden = false;
    el.promptHi.textContent = msg.hi || msg.en;
    el.promptEn.textContent = msg.hi ? msg.en : '';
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
  onTranscript: (t) => { el.transcriptBox.hidden = false; el.transcript.textContent = t || '(…)'; },
  onAsk: markAsking,
  async save(rec) {
    try {
      saveVisit(rec);
    } catch (e) {
      showBanner('⚠️ सेव नहीं हुआ — फ़ोन की स्टोरेज भरी है या प्राइवेट मोड है।', `Could not save on this device (${e.name}). Free up storage or leave private browsing.`);
      throw e;
    }
    updateCount();
  },
  enhance: geminiEnhance,
};
const flow = new VisitFlow(io);
let running = false;

async function runOne() {
  resetCard();
  return flow.run();
}

async function startLive() {
  if (running) return;
  running = true;
  el.stopBtn.hidden = false;
  el.demoBtn.disabled = true;
  try {
    // after each saved visit, listen once for "naya visit" to chain the next one hands-free
    for (;;) {
      const rec = await runOne();
      if (!rec || typingMode || !speech.hasRecognition) break;
      setStatus('अगला? “नया विज़िट” बोलिए', 'Say “naya visit” for the next one');
      const t = await liveListen();
      if (detectIntent(t) !== 'new') break;
    }
  } finally {
    running = false;
    typingMode = false;
    el.stopBtn.hidden = true;
    el.demoBtn.disabled = false;
    flowState = S.IDLE;
    setMicMode(null);
  }
}

// ---------------- demo ----------------
const DEMO = [
  {
    title: '1/3 · सामान्य विज़िट · Normal visit (Devanagari speech)',
    lines: ['सुनीता देवी, सात महीने, बीपी 120 बाय 80, वजन 55 किलो, एचबी साढ़े दस, आयरन की गोली ले रही है', 'हाँ, सही है'],
  },
  {
    title: '2/3 · BP गलत सुना → आवाज़ से सुधार → खतरा · BP misheard, corrected by voice, danger flag',
    lines: ['Rekha, aath mahine, BP ek sau tees by assi, wajan saath kilo, iron ki goli nahi li, sar dard aur sujan', 'nahi, BP ek sau chalees by nabbe', 'haan sahi hai'],
  },
  {
    title: '3/3 · नाम छूट गया → ऐप पूछता है · Name missing, app asks for it',
    lines: ['saat mahine, BP ek sau das by sattar, wajan baavan kilo, hb gyarah, iron ki goli kha li', 'Meena Kumari', 'theek hai, save karo'],
  },
];

async function runDemo() {
  if (running) return;
  running = true;
  demoRunning = true;
  el.demoBtn.hidden = true;
  el.stopBtn.hidden = false;
  el.demoTitle.hidden = false;
  try {
    for (const v of DEMO) {
      if (!demoRunning) break;
      el.demoTitle.textContent = `🎬 डेमो ${v.title}`;
      demoQueue = [...v.lines];
      await runOne();
      if (!demoRunning) break;
      await wait(1500);
    }
    if (demoRunning) {
      el.demoTitle.textContent = '🎬 डेमो पूरा · Demo done — see the Supervisor tab';
      await wait(1200);
      showTab('sup');
    }
  } finally {
    running = false;
    demoRunning = false;
    el.demoBtn.hidden = false;
    el.stopBtn.hidden = true;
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
    showBanner('इस ब्राउज़र में आवाज़ पहचान नहीं है — ऊपर “डेमो” दबाएँ, या सेटिंग्स में लिखकर आज़माएँ।', 'No speech recognition here — tap Demo, or type in Settings. Use Chrome / Edge for the mic.');
    return;
  }
  startLive();
};

// typed input (same flow, handy for judges without a mic)
$('#typeForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('#typeInput').value.trim();
  if (!v) return;
  $('#typeInput').value = '';
  if (typedResolver) return typedResolver(v);
  if (speech.isListening()) { injected = v; return speech.stopListening(); }
  if (running) { pendingTyped = v; speech.cancelSpeech(); return; }
  typingMode = true;
  const first = v;
  // first typed line answers the opening question
  const orig = io.listen;
  let used = false;
  io.listen = () => (used ? orig() : ((used = true), Promise.resolve(first)));
  startLive().finally(() => { io.listen = orig; });
};

// ---------------- supervisor ----------------
function updateCount() {
  $('#count').textContent = loadVisits().length;
}
function renderSupervisor() {
  const list = sortForSupervisor(loadVisits());
  const flagged = list.filter((v) => v.flags?.length).length;
  $('#supStats').innerHTML = `कुल ${list.length} विज़िट · <span style="color:var(--danger)">⚠️ ${flagged} high-risk</span><small>Total visits · red-flagged first</small>`;
  const ul = $('#visitList');
  if (!list.length) {
    ul.innerHTML = '<li class="empty">अभी कोई विज़िट नहीं · No visits yet. Run the demo or record one.</li>';
    return;
  }
  ul.innerHTML = list.map((v) => {
    const d = new Date(v.createdAt);
    const meta = [
      v.visit_type && `🏷️ ${v.visit_type}`,
      v.gestation_months != null && `🤰 ${v.gestation_months} mo`,
      `🩺 BP ${v.bp_systolic != null ? `${v.bp_systolic}/${v.bp_diastolic ?? '?'}` : '—'}`,
      v.weight_kg != null && `⚖️ ${v.weight_kg} kg`,
      v.hb_g_dl != null && `🩸 Hb ${v.hb_g_dl}`,
      v.ifa_taken != null && `💊 IFA ${v.ifa_taken ? 'yes' : 'no'}`,
    ].filter(Boolean).map((m) => `<span>${esc(m)}</span>`).join('');
    const flags = (v.flags || []).map((f) => `<span class="badge">⚠️ ${esc(f)}</span>`).join('') ||
      '<span class="badge ok">✓ सामान्य · normal</span>';
    return `<li class="visit ${v.flags?.length ? 'flagged' : ''}">
      <div class="v-top"><span class="v-name">${esc(v.beneficiary_name || '— नाम नहीं · no name —')}</span>
      <span class="v-date">${d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}${v.confirmed_by_voice ? ' · 🗣️✓' : ''}</span></div>
      <div class="v-meta">${meta}</div>
      ${v.complaints?.length ? `<div class="muted">🤒 ${esc(v.complaints.join(', '))}</div>` : ''}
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
  if (!confirm('सारा डेमो डेटा मिटाएँ? Clear all saved visits on this device?')) return;
  clearVisits();
  updateCount();
  renderSupervisor();
};

// ---------------- settings / banner / init ----------------
function showBanner(hi, en) {
  el.banner.hidden = false;
  el.banner.innerHTML = `${hi}<small>${en}</small>`;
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

if (!speech.hasRecognition) {
  showBanner(
    'इस ब्राउज़र में आवाज़ पहचान (Speech Recognition) उपलब्ध नहीं है। Chrome या Edge में खोलें — डेमो मोड फिर भी चलेगा।',
    'Speech recognition is not available in this browser. Open in Chrome or Edge (desktop or Android). Demo mode still works.',
  );
}
speech.initVoices().then(() => {
  const v = speech.voiceInfo();
  $('#voiceInfo').textContent = v.name
    ? `आवाज़ · Voice: ${v.name} (${v.lang})${v.hindi ? '' : ' — no Hindi voice found, reading in Hinglish'}`
    : 'No speech-synthesis voice found — prompts are shown on screen only.';
});
updateCount();
resetCard();
window.__bol = { flow, runDemo, loadVisits }; // handy for debugging / automated checks
