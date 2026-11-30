// Conversation state machine. DOM-free: all I/O goes through the injected `io` object,
// so the live mic path and the scripted demo run through exactly the same logic.
import { parseVisit, parseCorrection, parseFieldAnswer, detectIntent, negatedComplaints, EMPTY_RECORD } from './parser.js';
import { validate, computeFlags, FLAG_TEXT, FLAG_EN } from './validate.js';

export const S = Object.freeze({
  IDLE: 'IDLE',
  LISTENING_VISIT: 'LISTENING_VISIT',
  PARSING: 'PARSING',
  ASK_FIELD: 'ASK_FIELD',
  READBACK: 'READBACK',
  AWAIT_CONFIRM: 'AWAIT_CONFIRM',
  CORRECTION: 'CORRECTION',
  FLAGS: 'FLAGS',
  SAVED: 'SAVED',
});

// Every prompt has a Devanagari form (for a hi-IN voice) and a Hinglish form (screen + fallback voice).
export const P = {
  askVisit: { en: 'Boliye, kiske ghar aaye hain?', hi: 'बोलिए, किसके घर आए हैं?', eng: 'Tell me, whose home did you visit?' },
  unclear: { en: 'Awaaz saaf nahi aayi, phone thoda paas laakar dobara boliye.', hi: 'आवाज़ साफ़ नहीं आई, फ़ोन थोड़ा पास लाकर दोबारा बोलिए।', eng: 'I couldn’t hear clearly. Please bring the phone closer and say it again.' },
  whichWrong: { en: 'Kaunsi jaankari galat hai? Jaise boliye: BP ek sau bees by assi.', hi: 'कौन सी जानकारी गलत है? जैसे बोलिए: बीपी एक सौ बीस बाय अस्सी।', eng: 'Which detail is wrong? For example: BP one twenty by eighty.' },
  notUnderstood: { en: 'Samajh nahi aaya. Main phir se padhti hoon.', hi: 'समझ नहीं आया। मैं फिर से पढ़ती हूँ।', eng: 'I didn’t understand. I’ll read it again.' },
  yesNo: { en: 'Haan ya nahi boliye. Sahi hai?', hi: 'हाँ या नहीं बोलिए। सही है?', eng: 'Please say yes or no. Is this correct?' },
  saved: { en: 'Visit save ho gaya.', hi: 'विज़िट सेव हो गया।', eng: 'Visit saved.' },
  stopped: { en: 'Theek hai, ruk gaye.', hi: 'ठीक है, रुक गए।', eng: 'Okay, stopped.' },
  noVoice: { en: 'Koi awaaz nahi aayi. Mic dabakar dobara shuru kijiye.', hi: 'कोई आवाज़ नहीं आई। माइक दबाकर दोबारा शुरू कीजिए।', eng: 'No voice heard. Tap the mic to start again.' },
  leftBlank: { en: 'Theek hai, ise khaali chhod rahe hain.', hi: 'ठीक है, इसे खाली छोड़ रहे हैं।', eng: 'Okay, leaving this blank.' },
  sahiHai: { en: 'Sahi hai?', hi: 'सही है?', eng: 'Is this correct?' },
};

export const ASK = {
  beneficiary_name: {
    missing: { en: 'Mahila ka naam boliye.', hi: 'महिला का नाम बोलिए।', eng: 'Please say the woman’s name.' },
    retry: { en: 'Naam dobara boliye.', hi: 'नाम दोबारा बोलिए।', eng: 'Please say the name again.' },
  },
  bp: { retry: { en: 'BP dobara boliye. Jaise: ek sau bees by assi.', hi: 'बीपी दोबारा बोलिए। जैसे: एक सौ बीस बाय अस्सी।', eng: 'Please say the BP again. For example: one twenty by eighty.' } },
  gestation_months: { retry: { en: 'Kitne mahine? Dobara boliye.', hi: 'कितने महीने? दोबारा बोलिए।', eng: 'How many months? Please say it again.' } },
  weight_kg: { retry: { en: 'Wajan dobara boliye.', hi: 'वजन दोबारा बोलिए।', eng: 'Please say the weight again.' } },
  hb_g_dl: { retry: { en: 'Hb dobara boliye.', hi: 'एचबी दोबारा बोलिए।', eng: 'Please say the Hb again.' } },
};

// ---------- read-back text ----------

const DIG_EN = ['shunya', 'ek', 'do', 'teen', 'char', 'paanch', 'chhe', 'saat', 'aath', 'nau'];
const DIG_HI = ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पांच', 'छह', 'सात', 'आठ', 'नौ'];
const DIG_ENG = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

/** 130 → {en:'ek-teen-shunya', hi:'एक, तीन, शून्य'}; 9.5 → 'nau point paanch'. */
export function spellDigits(n) {
  const s = String(n);
  const en = [];
  const hi = [];
  const eng = [];
  for (const ch of s) {
    if (ch === '.') { en.push('point'); hi.push('दशमलव'); eng.push('point'); }
    else if (/\d/.test(ch)) { en.push(DIG_EN[+ch]); hi.push(DIG_HI[+ch]); eng.push(DIG_ENG[+ch]); }
  }
  const dash = (a) => a.join('-').replace(/-point-/g, ' point ');
  return { en: dash(en), hi: hi.join(', '), eng: dash(eng) };
}

export const COMPLAINT_EN = {
  'sar dard': 'headache', 'tez sar dard': 'severe headache', 'pet dard': 'stomach pain', 'khoon aana': 'bleeding',
  sujan: 'swelling', bukhar: 'fever', chakkar: 'dizziness', daure: 'fits', 'dhundhla dikhna': 'blurred vision',
};
export const COMPLAINT_HI = {
  'sar dard': 'सिर दर्द', 'tez sar dard': 'तेज़ सिर दर्द', 'pet dard': 'पेट दर्द', 'khoon aana': 'खून आना',
  sujan: 'सूजन', bukhar: 'बुखार', chakkar: 'चक्कर', daure: 'दौरे', 'dhundhla dikhna': 'धुंधला दिखना',
};

/**
 * Build read-back segments. `fields` = null for everything, or a list of display fields
 * (beneficiary_name | visit_type | gestation_months | bp | weight_kg | hb_g_dl | ifa_taken | complaints).
 */
export function buildReadback(r, fields = null) {
  const want = (f) => !fields || fields.includes(f);
  const seg = [];
  if (want('beneficiary_name') && r.beneficiary_name) seg.push({ field: 'beneficiary_name', en: `${r.beneficiary_name}.`, hi: `${r.beneficiary_name}।`, eng: `${r.beneficiary_name}.` });
  if (want('visit_type') && r.visit_type && r.visit_type !== 'ANC') {
    seg.push(r.visit_type === 'PNC'
      ? { field: 'visit_type', en: 'Prasav ke baad visit.', hi: 'प्रसव के बाद विज़िट।', eng: 'Visit after delivery.' }
      : { field: 'visit_type', en: 'Bachche ka visit.', hi: 'बच्चे का विज़िट।', eng: 'Child visit.' });
  }
  if (want('gestation_months') && r.gestation_months != null) {
    const m = r.gestation_months;
    const en = Number.isInteger(m) && m < 10 ? DIG_EN[m] : spellDigits(m).en;
    const hi = Number.isInteger(m) && m < 10 ? DIG_HI[m] : spellDigits(m).hi;
    const eng = Number.isInteger(m) && m < 10 ? DIG_ENG[m] : spellDigits(m).eng;
    seg.push({ field: 'gestation_months', en: `${en} mahine.`, hi: `${hi} महीने।`, eng: `${eng[0].toUpperCase()}${eng.slice(1)} months.` });
  }
  if (want('bp') && r.bp_systolic != null) {
    const a = spellDigits(r.bp_systolic);
    const b = r.bp_diastolic != null ? spellDigits(r.bp_diastolic) : { en: '?', hi: '?', eng: '?' };
    seg.push({ field: 'bp', en: `BP ${a.en} by ${b.en}.`, hi: `बीपी ${a.hi}, बाय, ${b.hi}।`, eng: `BP ${a.eng} by ${b.eng}.` });
  }
  if (want('weight_kg') && r.weight_kg != null) {
    const w = spellDigits(r.weight_kg);
    seg.push({ field: 'weight_kg', en: `Wajan ${w.en} kilo.`, hi: `वजन ${w.hi} किलो।`, eng: `Weight ${w.eng} kilos.` });
  }
  if (want('hb_g_dl') && r.hb_g_dl != null) {
    const h = spellDigits(r.hb_g_dl);
    seg.push({ field: 'hb_g_dl', en: `Hb ${h.en}.`, hi: `एचबी ${h.hi}।`, eng: `Hb ${h.eng}.` });
  }
  if (want('ifa_taken') && r.ifa_taken != null) {
    seg.push(r.ifa_taken
      ? { field: 'ifa_taken', en: 'Iron li.', hi: 'आयरन की गोली ली।', eng: 'Iron tablets taken.' }
      : { field: 'ifa_taken', en: 'Iron nahi li.', hi: 'आयरन की गोली नहीं ली।', eng: 'Iron tablets not taken.' });
  }
  if (want('complaints') && r.complaints?.length) {
    seg.push({
      field: 'complaints',
      en: `Shikayat: ${r.complaints.join(', ')}.`,
      hi: `शिकायत: ${r.complaints.map((c) => COMPLAINT_HI[c] || c).join(', ')}।`,
      eng: `Complaints: ${r.complaints.map((c) => COMPLAINT_EN[c] || c).join(', ')}.`,
    });
  }
  seg.push({ field: null, ...P.sahiHai });
  return seg;
}

export function flagMessage(flags) {
  return {
    en: `Dhyan dijiye: ${flags.join(', ')}. ANM ko suchit kiya gaya hai.`,
    hi: `ध्यान दीजिए: ${flags.map((f) => FLAG_TEXT[f] || f).join(', ')}। एएनएम को सूचित किया गया है।`,
    eng: `Attention: ${flags.map((f) => FLAG_EN[f] || f).join(', ')}. The ANM has been notified.`,
  };
}

// record keys → display field
const DISPLAY = { bp_systolic: 'bp', bp_diastolic: 'bp' };
const toDisplay = (keys) => [...new Set(keys.map((k) => DISPLAY[k] || k))];
const CLEAR = {
  beneficiary_name: ['beneficiary_name'],
  gestation_months: ['gestation_months'],
  bp: ['bp_systolic', 'bp_diastolic'],
  weight_kg: ['weight_kg'],
  hb_g_dl: ['hb_g_dl'],
};

class Abort extends Error {}

export function newRecord(partial = {}) {
  return {
    id: `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    ...EMPTY_RECORD,
    complaints: [],
    flags: [],
    ...partial,
  };
}

/**
 * io = {
 *   speak(msg:{en,hi}) → Promise, listen() → Promise<string>,
 *   onState?(state, detail), onRecord?(rec), onHighlight?(field|null), onPrompt?(msg),
 *   onTranscript?(text), onAsk?(field|null), save(rec) → Promise, enhance?(rec, text) → Promise<rec>
 * }
 */
export class VisitFlow {
  constructor(io) {
    this.io = io;
    this.state = S.IDLE;
    this.aborted = false;
    this.record = null;
  }

  setState(s, detail) {
    this.state = s;
    this.io.onState?.(s, detail);
  }

  abort() {
    this.aborted = true;
  }

  /** Speak; returns 'interrupted' if the worker tapped the mic to cut it off. */
  async say(msg) {
    if (this.aborted) throw new Abort();
    this.io.onPrompt?.(msg);
    const r = await this.io.speak(msg);
    if (this.aborted) throw new Abort();
    return r;
  }

  async hear() {
    if (this.aborted) throw new Abort();
    const t = String((await this.io.listen()) ?? '').trim();
    if (this.aborted) throw new Abort();
    this.io.onTranscript?.(t);
    if (t && detectIntent(t) === 'stop') throw new Abort('stop');
    return t;
  }

  /** Listen; on empty/error, ask to repeat (up to 3 tries). */
  async hearClear() {
    for (let i = 0; i < 3; i++) {
      const t = await this.hear();
      if (t) return t;
      await this.say(P.unclear);
    }
    return '';
  }

  emit() {
    this.io.onRecord?.({ ...this.record });
  }

  async run() {
    this.aborted = false;
    try {
      return await this.#run();
    } catch (e) {
      if (!(e instanceof Abort)) throw e;
      this.io.onHighlight?.(null);
      this.io.onAsk?.(null);
      if (e.message === 'stop') {
        this.aborted = false;
        await this.io.speak(P.stopped).catch(() => {});
      }
      this.setState(S.IDLE);
      return null;
    }
  }

  async #run() {
    this.record = newRecord();
    this.emit();
    this.setState(S.LISTENING_VISIT);
    await this.say(P.askVisit);
    let text = await this.hearClear();
    if (!text) {
      await this.say(P.noVoice);
      this.setState(S.IDLE);
      return null;
    }
    text = text.replace(/^\s*(naya visit|नया विज़िट|नया विजिट)[\s,]*/i, '');

    this.setState(S.PARSING);
    const parsed = parseVisit(text);
    Object.assign(this.record, parsed, { transcript: text });
    if (this.io.enhance) this.record = await this.io.enhance(this.record, text);
    this.emit();

    await this.fixProblems();

    let only = null; // null = read back everything
    let confirmed = false;
    for (let round = 0; round < 6 && !confirmed; round++) {
      this.setState(S.READBACK);
      await this.readback(only);
      this.setState(S.AWAIT_CONFIRM);
      const ans = await this.hearClear();
      if (!ans) break; // silence: save what we have, unconfirmed
      let corr = this.correctionFrom(ans);
      if (!Object.keys(corr).length) {
        const intent = detectIntent(ans);
        if (intent === 'yes') { confirmed = true; break; }
        if (intent === 'skip') break;
        if (intent === 'no') {
          await this.say(P.whichWrong);
          corr = this.correctionFrom(await this.hearClear());
          if (!Object.keys(corr).length) { await this.say(P.notUnderstood); only = null; continue; }
        } else {
          only = []; // just ask "Sahi hai?" again
          await this.say({ en: 'Haan ya nahi boliye.', hi: 'हाँ या नहीं बोलिए।', eng: 'Please say yes or no.' });
          continue;
        }
      }
      // CORRECTION: change only the named fields, then read back only those
      this.setState(S.CORRECTION, Object.keys(corr));
      Object.assign(this.record, corr);
      this.emit();
      only = toDisplay(Object.keys(corr));
      await this.fixProblems(only);
    }
    this.record.confirmed_by_voice = confirmed;

    const r = this.record;
    const hasData = r.beneficiary_name || ['gestation_months', 'bp_systolic', 'weight_kg', 'hb_g_dl', 'ifa_taken'].some((k) => r[k] != null) || r.complaints.length;
    if (!hasData) {
      await this.say(P.noVoice);
      this.setState(S.IDLE);
      return null;
    }

    this.setState(S.FLAGS);
    this.record.flags = computeFlags(this.record);
    this.emit();
    if (this.record.flags.length) {
      this.io.onHighlight?.('flags');
      await this.say(flagMessage(this.record.flags));
      this.io.onHighlight?.(null);
    }

    this.setState(S.SAVED);
    await this.io.save({ ...this.record });
    await this.say(P.saved);
    this.setState(S.IDLE);
    return { ...this.record };
  }

  /** Correction from an answer. Complaints are merged (added), and "X nahi hai" removes X. */
  correctionFrom(ans) {
    const corr = parseCorrection(ans);
    const before = this.record.complaints || [];
    const removed = negatedComplaints(ans).filter((c) => before.includes(c));
    if (corr.complaints || removed.length) {
      const merged = [...new Set([...before, ...(corr.complaints || [])])].filter((c) => !removed.includes(c));
      corr.complaints = merged;
    }
    return corr;
  }

  async readback(fields) {
    for (const seg of buildReadback(this.record, fields)) {
      this.io.onHighlight?.(seg.field);
      // a mic tap cuts off the whole read-back and goes straight to listening
      if ((await this.say(seg)) === 'interrupted') break;
    }
    this.io.onHighlight?.(null);
  }

  /** ASK_FIELD loop: ask only for invalid / missing-required fields. 2 retries, "chhod do" skips. */
  async fixProblems(onlyFields = null) {
    const problems = validate(this.record).filter((p) => !onlyFields || onlyFields.includes(p.field));
    for (const p of problems) {
      this.setState(S.ASK_FIELD, p.field);
      this.io.onAsk?.(p.field);
      let ok = false;
      for (let attempt = 0; attempt < 3 && !ok; attempt++) {
        const ask = ASK[p.field];
        await this.say(attempt === 0 && ask.missing && p.reason === 'missing' ? ask.missing : ask.retry);
        const ans = await this.hearClear();
        if (detectIntent(ans) === 'skip') break;
        const vals = parseFieldAnswer(p.field, ans);
        if (!Object.keys(vals).length) continue;
        const trial = { ...this.record, ...vals };
        if (!validate(trial).some((q) => q.field === p.field)) {
          Object.assign(this.record, vals);
          ok = true;
        }
      }
      if (!ok) {
        for (const k of CLEAR[p.field]) this.record[k] = null;
        await this.say(P.leftBlank);
      }
      this.io.onAsk?.(null);
      this.emit();
    }
  }
}
