// Thin wrappers around the Web Speech API (recognition + synthesis) and a WebAudio beep.
// Everything is feature-detected so the page still loads (and demo mode still runs) without them.

const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const hasRecognition = !!SR;
export const hasTTS = typeof window !== 'undefined' && 'speechSynthesis' in window;

const FAST = typeof location !== 'undefined' && /[?&]fast\b/.test(location.search); // test hook
let voice = null;
let hindi = false;

/** Pick a hi-IN voice if the device has one; otherwise any voice (Hinglish text is used then). */
export function initVoices() {
  if (!hasTTS) return Promise.resolve(null);
  const pick = () => {
    const vs = speechSynthesis.getVoices();
    const hi = vs.find((v) => v.lang === 'hi-IN' && /google/i.test(v.name)) || vs.find((v) => v.lang === 'hi-IN') || vs.find((v) => /^hi/i.test(v.lang));
    voice = hi || vs.find((v) => v.lang === 'en-IN') || vs.find((v) => v.default) || vs[0] || null;
    hindi = !!hi;
    return voice;
  };
  if (speechSynthesis.getVoices().length) return Promise.resolve(pick());
  return new Promise((resolve) => {
    const done = () => resolve(pick());
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
}
export const voiceInfo = () => ({ name: voice?.name || null, lang: voice?.lang || null, hindi });

let pending = null; // resolver of the utterance currently playing
let keep = null; // Chrome GC workaround: keep a reference to the live utterance
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Speak {hi, en}. Uses Devanagari text with a Hindi voice, Hinglish otherwise. Resolves when done or cancelled. */
export function speak(msg) {
  const text = typeof msg === 'string' ? msg : (hindi && msg.hi) || msg.en || msg.hi;
  if (!text) return Promise.resolve();
  if (!hasTTS || FAST) return wait(FAST ? 30 : Math.min(4000, 400 + text.length * 55));
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = voice?.lang || 'hi-IN';
    u.rate = 0.95;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(t);
      if (pending === finish) pending = null;
      resolve();
    };
    // safety net: Chrome sometimes never fires onend
    const t = setTimeout(finish, 3000 + text.length * 120);
    u.onend = finish;
    u.onerror = finish;
    pending = finish;
    keep = u;
    speechSynthesis.speak(u);
  });
}

export function isSpeaking() {
  return !!pending;
}

/** Interrupt speech immediately ("ruko" / mic tap). */
export function cancelSpeech() {
  if (hasTTS) speechSynthesis.cancel();
  const p = pending;
  pending = null;
  p?.();
}

// ---------- beep ----------
let actx = null;
export function beep(kind = 'start') {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = 'sine';
    o.frequency.value = kind === 'start' ? 880 : 520;
    g.gain.setValueAtTime(0.0001, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, actx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.15);
    o.connect(g).connect(actx.destination);
    o.start();
    o.stop(actx.currentTime + 0.16);
  } catch {
    /* audio not available — ignore */
  }
}

// ---------- recognition ----------
let rec = null;

/**
 * Listen once in hi-IN. Resolves with the final transcript ('' on silence / no-speech / network hiccup).
 * Rejects with Error('mic-denied') if the microphone permission is refused.
 */
export function listen({ onInterim, lang = 'hi-IN', maxMs = 12000 } = {}) {
  if (!SR) return Promise.reject(new Error('no-recognition'));
  return new Promise((resolve, reject) => {
    const r = new SR();
    rec = r;
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    let finalText = '';
    let interim = '';
    let denied = false;
    const timer = setTimeout(() => r.stop(), maxMs);
    r.onstart = () => beep('start');
    r.onresult = (e) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript + ' ';
        else interim += res[0].transcript;
      }
      onInterim?.((finalText + interim).trim());
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') denied = true;
    };
    r.onend = () => {
      clearTimeout(timer);
      beep('stop');
      if (rec === r) rec = null;
      if (denied) reject(new Error('mic-denied'));
      else resolve((finalText || interim).trim());
    };
    try {
      r.start();
    } catch (err) {
      clearTimeout(timer);
      reject(err);
    }
  });
}

export function isListening() {
  return !!rec;
}

/** Stop listening now; whatever was heard so far is returned by listen(). */
export function stopListening() {
  try {
    rec?.stop();
  } catch {
    /* already stopped */
  }
}
