// Run: node tests/parser.test.mjs   (no dependencies, node:assert only)
import assert from 'node:assert/strict';
import {
  parseNumber, parseVisit, parseCorrection, parseFieldAnswer, detectIntent, extractFields, extractName,
} from '../js/parser.js';
import { validate, computeFlags } from '../js/validate.js';
import { spellDigits, buildReadback, VisitFlow, S } from '../js/flow.js';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// ---- Hindi numbers ----
test('single Hindi words', () => {
  assert.equal(parseNumber('saat'), 7);
  assert.equal(parseNumber('nau'), 9);
  assert.equal(parseNumber('das'), 10);
  assert.equal(parseNumber('gyarah'), 11);
});
test('two-digit Hindi words (romanised)', () => {
  assert.equal(parseNumber('ikkis'), 21);
  assert.equal(parseNumber('baees'), 22);
  assert.equal(parseNumber('pachpan'), 55);
  assert.equal(parseNumber('nabbe'), 90);
  assert.equal(parseNumber('assi'), 80);
  assert.equal(parseNumber('chalees'), 40);
  assert.equal(parseNumber('ninyanve'), 99);
});
test('two-digit Hindi words (Devanagari)', () => {
  assert.equal(parseNumber('पचपन'), 55);
  assert.equal(parseNumber('नब्बे'), 90);
  assert.equal(parseNumber('इक्कीस'), 21);
  assert.equal(parseNumber('अड़तालीस'), 48);
});
test('hundreds', () => {
  assert.equal(parseNumber('ek sau tees'), 130);
  assert.equal(parseNumber('एक सौ चालीस'), 140);
  assert.equal(parseNumber('do sau'), 200);
  assert.equal(parseNumber('sau'), 100);
  assert.equal(parseNumber('one hundred and thirty'), 130);
});
test('English spoken pair "one thirty"', () => {
  assert.equal(parseNumber('one thirty'), 130);
  assert.equal(parseNumber('thirty five'), 35);
});
test('fractions sava / saadhe / paune / dedh / dhai', () => {
  assert.equal(parseNumber('sava nau'), 9.25);
  assert.equal(parseNumber('saadhe nau'), 9.5);
  assert.equal(parseNumber('साढ़े दस'), 10.5);
  assert.equal(parseNumber('paune das'), 9.75);
  assert.equal(parseNumber('dedh'), 1.5);
  assert.equal(parseNumber('dhai'), 2.5);
});
test('decimal "point"', () => {
  assert.equal(parseNumber('nau point paanch'), 9.5);
  assert.equal(parseNumber('9.5'), 9.5);
  assert.equal(parseNumber('दस दशमलव दो'), 10.2);
});
test('Devanagari digits', () => {
  assert.equal(parseNumber('१३०'), 130);
});

// ---- Full visits ----
test('the reference Hinglish sentence', () => {
  const r = parseVisit('Sunita, saat mahine, BP ek sau tees by nabbe, wajan pachpan kilo, iron ki goli nahi li, sar dard');
  assert.equal(r.beneficiary_name, 'Sunita');
  assert.equal(r.visit_type, 'ANC');
  assert.equal(r.gestation_months, 7);
  assert.equal(r.bp_systolic, 130);
  assert.equal(r.bp_diastolic, 90);
  assert.equal(r.weight_kg, 55);
  assert.equal(r.ifa_taken, false);
  assert.deepEqual(r.complaints, ['sar dard']);
  assert.equal(r.hb_g_dl, null);
});
test('Devanagari sentence with digits (typical Chrome hi-IN output)', () => {
  const r = parseVisit('सुनीता सात महीने बीपी 130 बाय 90');
  assert.equal(r.beneficiary_name, 'सुनीता');
  assert.equal(r.gestation_months, 7);
  assert.equal(r.bp_systolic, 130);
  assert.equal(r.bp_diastolic, 90);
});
test('BP "one thirty by ninety"', () => {
  const f = extractFields('BP one thirty by ninety');
  assert.equal(f.bp_systolic, 130);
  assert.equal(f.bp_diastolic, 90);
});
test('BP "130/90" without keyword', () => {
  const f = extractFields('Rekha 130/90');
  assert.deepEqual([f.bp_systolic, f.bp_diastolic], [130, 90]);
});
test('BP with "bata" and "upar … neeche"', () => {
  assert.equal(extractFields('bp ek sau bees bata assi').bp_diastolic, 80);
  const f = extractFields('BP upar ek sau das neeche sattar');
  assert.deepEqual([f.bp_systolic, f.bp_diastolic], [110, 70]);
  const g = extractFields('BP neeche sattar upar ek sau das');
  assert.deepEqual([g.bp_systolic, g.bp_diastolic], [110, 70]);
});
test('blood pressure spelled out, B.P. dotted', () => {
  assert.equal(extractFields('blood pressure 120 by 80').bp_systolic, 120);
  assert.equal(extractFields('B.P. 118/76').bp_diastolic, 76);
});
test('Hb in several forms', () => {
  assert.equal(extractFields('hb saadhe nau').hb_g_dl, 9.5);
  assert.equal(extractFields('khoon nau point paanch').hb_g_dl, 9.5);
  assert.equal(extractFields('हीमोग्लोबिन 11').hb_g_dl, 11);
  assert.equal(extractFields('एचबी साढ़े दस').hb_g_dl, 10.5);
});
test('"khoon aana" is bleeding, not Hb', () => {
  const f = extractFields('khoon aana, wajan 52');
  assert.equal(f.hb_g_dl, undefined);
  assert.equal(f.weight_kg, 52);
  assert.deepEqual(f.complaints, ['khoon aana']);
});
test('weight forms', () => {
  assert.equal(extractFields('wajan 58').weight_kg, 58);
  assert.equal(extractFields('वजन पचपन किलो').weight_kg, 55);
  assert.equal(extractFields('weight sixty two').weight_kg, 62);
  assert.equal(extractFields('60 kg').weight_kg, 60);
});
test('iron taken (yes)', () => {
  assert.equal(extractFields('iron ki goli le rahi hai').ifa_taken, true);
  assert.equal(extractFields('goli kha li').ifa_taken, true);
  assert.equal(extractFields('आयरन की गोली ले रही है').ifa_taken, true);
});
test('iron not taken (no)', () => {
  assert.equal(extractFields('iron ki goli nahi li').ifa_taken, false);
  assert.equal(extractFields('dawai nahi khayi').ifa_taken, false);
  assert.equal(extractFields('IFA band hai').ifa_taken, false);
  assert.equal(extractFields('गोली नहीं ली').ifa_taken, false);
});
test('iron not mentioned → null (never guess)', () => {
  assert.equal(parseVisit('Sunita saat mahine').ifa_taken, null);
});
test('complaints, multiple + Devanagari + English', () => {
  assert.deepEqual(extractFields('pet dard aur bukhar, chakkar').complaints, ['pet dard', 'bukhar', 'chakkar']);
  assert.deepEqual(extractFields('सिर दर्द और सूजन').complaints, ['sar dard', 'sujan']);
  assert.deepEqual(extractFields('blurred vision and fits').complaints, ['dhundhla dikhna', 'daure']);
});
test('severe headache beats plain headache; negated complaint dropped', () => {
  assert.deepEqual(extractFields('bahut tez sar dard').complaints, ['tez sar dard']);
  assert.equal(extractFields('bukhar nahi hai').complaints, undefined);
});
test('name: multi-word, title-cased, stops at keyword', () => {
  assert.equal(extractName('sunita devi saat mahine'), 'Sunita Devi');
  assert.equal(extractName('Meena ji ka BP 120 by 80'), 'Meena');
  assert.equal(extractName('naam Kamla Bai, wajan 50'), 'Kamla Bai');
});
test('missing name → null', () => {
  assert.equal(parseVisit('saat mahine, BP ek sau das by sattar').beneficiary_name, null);
});
test('visit types', () => {
  assert.equal(parseVisit('Rani, delivery ke baad, bp 120 by 80').visit_type, 'PNC');
  assert.equal(parseVisit('Pooja ka bachcha, wajan 4').visit_type, 'CHILD');
  assert.equal(parseVisit('Pooja, wajan 50').visit_type, null);
});

// ---- Corrections ----
test('correction "nahi, BP ek sau chalees by nabbe" returns only BP', () => {
  assert.deepEqual(parseCorrection('nahi, BP ek sau chalees by nabbe'), { bp_systolic: 140, bp_diastolic: 90 });
});
test('correction "BP galat hai, 140 by 90"', () => {
  assert.deepEqual(parseCorrection('BP galat hai, 140 by 90'), { bp_systolic: 140, bp_diastolic: 90 });
});
test('correction "wajan 58"', () => {
  assert.deepEqual(parseCorrection('wajan 58'), { weight_kg: 58 });
});
test('correction "naam Sunita Devi"', () => {
  assert.deepEqual(parseCorrection('naam Sunita Devi'), { beneficiary_name: 'Sunita Devi' });
});
test('plain yes/no gives no correction fields', () => {
  assert.deepEqual(parseCorrection('haan sahi hai'), {});
  assert.deepEqual(parseCorrection('nahi'), {});
});
test('field answers without keywords', () => {
  assert.deepEqual(parseFieldAnswer('bp', 'ek sau bees by assi'), { bp_systolic: 120, bp_diastolic: 80 });
  assert.deepEqual(parseFieldAnswer('gestation_months', 'saat'), { gestation_months: 7 });
  assert.deepEqual(parseFieldAnswer('beneficiary_name', 'Meena Kumari'), { beneficiary_name: 'Meena Kumari' });
  assert.deepEqual(parseFieldAnswer('hb_g_dl', 'saadhe nau'), { hb_g_dl: 9.5 });
});

// ---- Intents ----
test('intents', () => {
  assert.equal(detectIntent('haan'), 'yes');
  assert.equal(detectIntent('theek hai'), 'yes');
  assert.equal(detectIntent('हाँ सही है'), 'yes');
  assert.equal(detectIntent('save karo'), 'yes');
  assert.equal(detectIntent('nahi'), 'no');
  assert.equal(detectIntent('sahi nahi hai'), 'no');
  assert.equal(detectIntent('galat'), 'no');
  assert.equal(detectIntent('chhod do'), 'skip');
  assert.equal(detectIntent('छोड़ दो'), 'skip');
  assert.equal(detectIntent('ruko'), 'stop');
  assert.equal(detectIntent('naya visit'), 'new');
  assert.equal(detectIntent('Sunita'), null);
});

// ---- Validation, flags, read-back ----
test('validation ranges', () => {
  const ok = parseVisit('Sunita saat mahine bp 120 by 80 wajan 55 hb 11');
  assert.deepEqual(validate(ok), []);
  const bad = { ...ok, bp_systolic: 80, bp_diastolic: 90, weight_kg: 300, gestation_months: 12, hb_g_dl: 2, beneficiary_name: null };
  assert.deepEqual(validate(bad).map((p) => p.field).sort(), ['beneficiary_name', 'bp', 'gestation_months', 'hb_g_dl', 'weight_kg']);
});
test('danger flags', () => {
  assert.deepEqual(computeFlags(parseVisit('Rekha aath mahine bp 140 by 90')), ['BP zyada hai']);
  assert.deepEqual(computeFlags(parseVisit('Rekha aath mahine bp 120 by 80 hb 6')), ['khoon ki bahut kami']);
  assert.deepEqual(computeFlags(parseVisit('Rekha saat mahine bp 120 by 80, khoon aana, dhundhla dikhna')),
    ['khoon aana (bleeding)', 'dhundhla dikhna (blurred vision)']);
  assert.deepEqual(computeFlags(parseVisit('Rekha saat mahine bp 120 by 80')), []);
});
test('digit-by-digit read-back', () => {
  assert.equal(spellDigits(130).en, 'ek-teen-shunya');
  assert.equal(spellDigits(9.5).en, 'nau point paanch');
  const seg = buildReadback(parseVisit('Sunita, saat mahine, BP ek sau tees by nabbe, wajan pachpan kilo, iron ki goli nahi li'));
  assert.equal(seg.map((s) => s.en).join(' '),
    'Sunita. saat mahine. BP ek-teen-shunya by nau-shunya. Wajan paanch-paanch kilo. Iron nahi li. Sahi hai?');
});

// ---- Flow (scripted, same path as demo mode) ----
async function runScript(lines) {
  const said = [];
  const q = [...lines];
  const flow = new VisitFlow({
    speak: async (m) => { said.push(m.en); },
    listen: async () => q.shift() ?? 'haan',
    save: async () => {},
  });
  const rec = await flow.run();
  return { rec, said, flow };
}
test('flow: correction changes only BP, re-reads only BP, raises flag', async () => {
  const { rec, said } = await runScript([
    'Rekha, aath mahine, BP ek sau tees by assi, wajan saath kilo, iron ki goli nahi li, sar dard',
    'nahi, BP ek sau chalees by nabbe',
    'haan',
  ]);
  assert.equal(rec.bp_systolic, 140);
  assert.equal(rec.bp_diastolic, 90);
  assert.equal(rec.weight_kg, 60);
  assert.equal(rec.gestation_months, 8);
  assert.deepEqual(rec.flags, ['BP zyada hai']);
  assert.equal(rec.confirmed_by_voice, true);
  const i = said.indexOf('BP ek-char-shunya by nau-shunya.');
  assert.ok(i > 0, 'corrected BP read back');
  assert.ok(said.includes('BP ek-teen-shunya by aath-shunya.'), 'original BP read back first');
  assert.deepEqual(said.slice(i, i + 2), ['BP ek-char-shunya by nau-shunya.', 'Sahi hai?'], 'only BP re-read');
  assert.ok(said.some((s) => s.startsWith('Dhyan dijiye: BP zyada hai')));
});
test('flow: missing name is asked for', async () => {
  const { rec, said } = await runScript(['saat mahine, BP ek sau das by sattar, wajan baavan kilo', 'Meena Kumari', 'haan']);
  assert.ok(said.includes('Mahila ka naam boliye.'));
  assert.equal(rec.beneficiary_name, 'Meena Kumari');
});
test('flow: invalid BP retried max 2 times then left blank; "chhod do" skips', async () => {
  const a = await runScript(['Asha, bp 300 by 20', 'teen sau', 'paanch sau', 'haan']);
  assert.equal(a.rec.bp_systolic, null);
  assert.ok(a.said.includes('Theek hai, ise khaali chhod rahe hain.'));
  const b = await runScript(['Asha, bp 300 by 20', 'chhod do', 'haan']);
  assert.equal(b.rec.bp_systolic, null);
});
test('flow: empty recognition asks to repeat; "ruko" stops', async () => {
  const a = await runScript(['', 'Sunita saat mahine', 'haan']);
  assert.ok(a.said[1].startsWith('Awaaz saaf nahi aayi'));
  assert.equal(a.rec.beneficiary_name, 'Sunita');
  const b = await runScript(['ruko']);
  assert.equal(b.rec, null);
  assert.equal(b.flow.state, S.IDLE);
});

// ---- Regressions from code review ----
test('review: "ruk" inside content is not a stop command', () => {
  assert.equal(detectIntent('Sunita saat mahine, bleeding ruk gayi hai, BP 120 by 80'), null);
  assert.equal(detectIntent('khoon aana ruk gaya'), null);
  assert.equal(detectIntent('ruko'), 'stop');
  assert.equal(detectIntent('ruko ruko, galat bola'), 'stop');
  assert.equal(detectIntent('रुको'), 'stop');
});
test('review: "theek hai na" is yes; "nahi pata" is skip', () => {
  assert.equal(detectIntent('ठीक है ना'), 'yes');
  assert.equal(detectIntent('ना'), 'no');
  assert.equal(detectIntent('nahi pata'), 'skip');
});
test('review: IFA polarity comes from the verb right after the keyword', () => {
  assert.equal(extractFields('रेखा 8 महीने आयरन की गोली ली कोई परेशानी नहीं है').ifa_taken, true);
  assert.equal(extractFields('आयरन ली कोई तकलीफ नहीं').ifa_taken, true);
  assert.equal(parseCorrection('nahi, iron li hai').ifa_taken, true);
  assert.equal(parseCorrection('नहीं आयरन ली थी').ifa_taken, true);
  assert.equal(extractFields('iron ki goli nahi li').ifa_taken, false);
});
test('review: "N mahine ka bachcha" / "2 mahine se" are not pregnancy months', () => {
  const c = parseVisit('Ramesh ka bachcha 6 mahine ka wajan 7 kilo');
  assert.equal(c.gestation_months, null);
  assert.equal(c.visit_type, 'CHILD');
  assert.equal(c.weight_kg, 7);
  assert.deepEqual(validate(c), []);
  assert.equal(parseVisit('Sunita 2 mahine se bukhar hai').gestation_months, null);
  assert.equal(parseVisit('Sunita saat mahine ki garbhvati').gestation_months, 7);
});
test('review: severe-headache phrasings raise the flag', () => {
  for (const t of ['सिर में तेज दर्द है', 'सिर में बहुत दर्द', 'Sunita ko sar me tez dard', 'तेज सिरदर्द', 'sar dard tez hai']) {
    assert.deepEqual(extractFields(t).complaints, ['tez sar dard'], t);
  }
});
test('review: complaint negation before the word and across "ya" lists', () => {
  assert.equal(extractFields('bukhar ya sar dard nahi hai').complaints, undefined);
  assert.equal(extractFields('na bukhar hai na sar dard').complaints, undefined);
  assert.equal(extractFields('कोई ब्लीडिंग नहीं').complaints, undefined);
  assert.deepEqual(extractFields('goli nahi li sar dard hai').complaints, ['sar dard']);
});
test('review: high BP flagged even when pregnancy not stated; not for child visits', () => {
  assert.deepEqual(computeFlags(parseVisit('Rekha BP 160 by 110')), ['BP zyada hai']);
  assert.deepEqual(computeFlags({ ...parseVisit('Rekha BP 160 by 110'), visit_type: 'CHILD' }), []);
});
test('review: BP scan stops at a comma; "ke saath" is not 60', () => {
  const f = extractFields('BP ek sau bees, saat mahine');
  assert.equal(f.bp_diastolic, null);
  assert.equal(f.gestation_months, 7);
  assert.equal(extractFields('bp normal hai pati ke saath aayi').bp_systolic, undefined);
});
test('review: name skips "main / aaj"', () => {
  assert.equal(extractName('मैं आज सुनीता के घर गई'), 'सुनीता');
});
test('flow: complaint correction adds, never wipes the bleeding flag; "X nahi hai" removes X', async () => {
  const a = await runScript(['Sunita saat mahine, khoon aana, sujan', 'sar dard bhi hai', 'haan']);
  assert.deepEqual(a.rec.complaints, ['khoon aana', 'sujan', 'sar dard']);
  assert.ok(a.rec.flags.includes('khoon aana (bleeding)'));
  const b = await runScript(['Sunita saat mahine, sujan, bukhar', 'bukhar nahi hai', 'haan']);
  assert.deepEqual(b.rec.complaints, ['sujan']);
});
test('flow: total silence returns to idle and saves nothing', async () => {
  const saved = [];
  const flow = new VisitFlow({ speak: async () => {}, listen: async () => '', save: async (r) => saved.push(r) });
  assert.equal(await flow.run(), null);
  assert.equal(saved.length, 0);
  assert.equal(flow.state, S.IDLE);
});
test('flow: a mic tap during read-back skips the rest and goes to listening', async () => {
  const said = [];
  const q = ['Sunita, saat mahine, BP 120 by 80, wajan 55, hb 11', 'haan'];
  const flow = new VisitFlow({
    speak: async (m) => { said.push(m.en); return m.en.startsWith('saat') ? 'interrupted' : 'done'; },
    listen: async () => q.shift() ?? 'haan',
    save: async () => {},
  });
  const rec = await flow.run();
  assert.equal(rec.confirmed_by_voice, true);
  assert.ok(!said.some((s) => s.startsWith('Wajan')), 'rest of read-back skipped');
});

let pass = 0;
for (const t of tests) {
  try {
    await t.fn();
    pass++;
    console.log(`  ok  ${t.name}`);
  } catch (e) {
    console.log(`FAIL  ${t.name}\n      ${e.message.split('\n').join('\n      ')}`);
  }
}
console.log(`\n${pass}/${tests.length} tests passed`);
if (pass !== tests.length) process.exit(1);
