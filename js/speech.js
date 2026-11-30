// Thin wrappers around the Web Speech API (recognition + synthesis) and a WebAudio beep.
// Everything is feature-detected so the page still loads (and demo mode still runs) without them.

import { getLang, pick, LANGS } from './i18n.js';

const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const hasRecognition = !!SR;
export const hasTTS = typeof window !== 'undefined' && 'speechSynthesis' in window;

const FAST = typeof location !== 'undefined' && /[?&]fast\b/.test(location.search); // test hook
let voice = null;
let hindi = false;

/**
 * Choose a voice for the current UI language.
 * Hindi / Hinglish → a hi-IN voice (reads Devanagari), English → an en-IN voice.
 * Without a Hindi voice, Hindi modes fall back to the Hinglish text with any voice.
 */
export function initVoices() {
  if (!hasTTS) return Promise.resolve(null);
  const choose = () => {
    const vs = speechSynthesis.getVoices();
    const norm = (l) => String(l || '').replace('_', '-');
    const find = (re) => vs.find((v) => re.test(norm(v.lang)) && /google/i.test(v.name)) || vs.find((v) => re.test(norm(v.lang)));
    if (getLang() === 'en') {
      voice = find(/^en-IN/i) || find(/^en-GB/i) || find(/^en/i) || vs[0] || null;
      hindi = false;
    } else {
      const hi = find(/^hi/i);
      voice = hi || find(/^en-IN/i) || vs.find((v) => v.default) || vs[0] || null;
      hindi = !!hi;
    }
    return voice;
  };
  if (speechSynthesis.getVoices().length) return Promise.resolve(choose());
  return new Promise((resolve) => {
    const done = () => resolve(choose());
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
}
export const voiceInfo = () => ({ name: voice?.name || null, lang: voice?.lang || null, hindi });

let pending = null; // resolver of the utterance currently playing
let keep = null; // Chrome GC workaround: keep a reference to the live utterance

/**
 * Speak {hi, en}. Uses Devanagari text with a Hindi voice, Hinglish otherwise.
 * Resolves 'done' when finished, or 'interrupted' if cancelSpeech() cut it off.
 */
export function speak(msg) {
  const l = getLang();
  // Hindi + Hinglish modes speak Devanagari with a Hindi voice (Hindi voices mangle Roman text)
  const text = typeof msg === 'string' ? msg : l === 'en' ? pick(msg, 'en') : hindi ? msg.hi || msg.en : msg.en || msg.hi;
  if (!text) return Promise.resolve('done');
  // Optional hook used only by the demo-video recorder (supplies real audio for headless Chrome).
  if (typeof window !== 'undefined' && typeof window.__bolSpeakHook === 'function') {
    return new Promise((resolve) => {
      const finish = (how = 'done') => { if (pending === finish) pending = null; resolve(how); };
      pending = finish;
      Promise.resolve(window.__bolSpeakHook(msg, text)).then(() => finish(), () => finish());
    });
  }
  if (!hasTTS || FAST) {
    // no voice: show the text for a reading-length pause (still interruptible)
    return new Promise((resolve) => {
      const finish = (how = 'done') => { clearTimeout(t); if (pending === finish) pending = null; resolve(how); };
      const t = setTimeout(finish, FAST ? 30 : Math.min(4000, 400 + text.length * 55));
      pending = finish;
    });
  }
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = voice?.lang || (l === 'en' ? 'en-IN' : 'hi-IN');
    u.rate = 0.95;
    let finished = false;
    const finish = (how = 'done') => {
      if (finished) return;
      finished = true;
      clearTimeout(t);
      if (pending === finish) pending = null;
      resolve(how);
    };
    // safety net: Chrome sometimes never fires onend
    const t = setTimeout(finish, 3000 + text.length * 120);
    u.onend = () => finish();
    u.onerror = () => finish();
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
  p?.('interrupted');
}

// ---------- beep ----------
let actx = null;
export function beep(kind = 'start') {
  if (typeof window !== 'undefined' && typeof window.__bolBeepHook === 'function') window.__bolBeepHook(kind);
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
const IS_ANDROID = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

export function listen({ onInterim, lang = LANGS[getLang()].speech, maxMs = 25000, pauseMs = 2200, firstMs = 9000 } = {}) {
  if (!SR) return Promise.reject(new Error('no-recognition'));
  return new Promise((resolve, reject) => {
    const r = new SR();
    rec = r;
    r.lang = lang;
    r.interimResults = true;
    // continuous so a natural pause ("Sunita Devi… saat mahine…") doesn't end the turn;
    // we stop ourselves after `pauseMs` of silence once she has started speaking.
    r.continuous = !IS_ANDROID;
    r.maxAlternatives = 1;
    let finalText = '';
    let interim = '';
    let denied = false;
    const timer = setTimeout(() => r.stop(), maxMs);
    let quiet = setTimeout(() => r.stop(), firstMs); // nothing said at all
    r.onstart = () => beep('start');
    r.onresult = (e) => {
      finalText = '';
      interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript + ' ';
        else interim += res[0].transcript;
      }
      onInterim?.((finalText + interim).trim());
      clearTimeout(quiet);
      quiet = setTimeout(() => r.stop(), pauseMs);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') denied = true;
    };
    r.onend = () => {
      clearTimeout(timer);
      clearTimeout(quiet);
      beep('stop');
      if (rec === r) rec = null;
      if (denied) reject(new Error('mic-denied'));
      else resolve((finalText || interim).trim());
    };
    try {
      r.start();
    } catch (err) {
      clearTimeout(timer);
      clearTimeout(quiet);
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
