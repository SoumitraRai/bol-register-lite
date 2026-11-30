// Bol-Register Lite — deterministic Hindi / Hinglish / English visit parser.
// Pure functions only (no DOM), so it runs in the browser and in Node tests.

// ---------- normalisation ----------

/** Lowercase, strip nukta, unify chandrabindu → anusvara, Devanagari digits → ASCII. */
export function norm(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/़/g, '') // nukta (ज़ → ज, ड़ → ड)
    .replace(/ँ/g, 'ं') // ँ → ं
    .normalize('NFC')
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));
}

const PHRASES = [
  [/blood\s*pressure/g, ' bp '],
  [/ब्लड\s*प्रेशर/g, ' bp '],
  [/बी\s*\.?\s*पी/g, ' bp '],
  [/\bb\s*\.\s*p\b\.?/g, ' bp '],
  [/\bb\s+p\b/g, ' bp '],
  [/एच\s*\.?\s*बी/g, ' hb '],
  [/\bh\s*\.\s*b\b\.?/g, ' hb '],
  [/हीमोग्लोबिन|हिमोग्लोबिन|\bha?emoglobin\b|\bhimoglobin\b/g, ' hb '],
  [/आई\s*एफ\s*ए/g, ' ifa '],
  [/(\d)\s*(kg|kgs)\b/g, '$1 kg'],
];

/** Split text into normalised tokens. Commas / sentence breaks become ',' tokens. */
export function tokenize(text) {
  let s = norm(text);
  for (const [re, rep] of PHRASES) s = s.replace(re, rep);
  s = s.replace(/(\d)\s*\/\s*(\d)/g, '$1 / $2');
  s = s.replace(/(\d)\.(\d)/g, '$1§$2'); // protect decimals
  s = s.replace(/[,।॥|;:!?\n.]+/g, ' , ');
  s = s.replace(/§/g, '.');
  s = s.replace(/[-–—_]/g, ' ');
  s = s.replace(/[^\p{L}\p{M}\p{N}\s,/.]/gu, ' ');
  return s.split(/\s+/).filter(Boolean);
}

// ---------- numbers ----------

// [value, romanised variants..., Devanagari variants...]
const NUM_TABLE = [
  [0, 'shunya', 'shuny', 'sunya', 'zero', 'शून्य', 'जीरो'],
  [1, 'ek', 'one', 'एक'],
  [2, 'do', 'two', 'दो'],
  [3, 'teen', 'tin', 'three', 'तीन'],
  [4, 'char', 'chaar', 'four', 'चार'],
  [5, 'paanch', 'panch', 'paach', 'five', 'पांच', 'पाच'],
  [6, 'chhe', 'chhah', 'chah', 'che', 'chhai', 'six', 'छह', 'छः', 'छे', 'छै'],
  [7, 'saat', 'sat', 'seven', 'सात'],
  [8, 'aath', 'ath', 'eight', 'आठ'],
  [9, 'nau', 'nine', 'नौ'],
  [10, 'das', 'dus', 'ten', 'दस'],
  [11, 'gyarah', 'gyara', 'gyaarah', 'eleven', 'ग्यारह'],
  [12, 'barah', 'bara', 'baarah', 'twelve', 'बारह'],
  [13, 'terah', 'tera', 'thirteen', 'तेरह'],
  [14, 'chaudah', 'chauda', 'chodah', 'fourteen', 'चौदह'],
  [15, 'pandrah', 'pandra', 'fifteen', 'पंद्रह', 'पन्द्रह'],
  [16, 'solah', 'sola', 'sixteen', 'सोलह'],
  [17, 'satrah', 'satra', 'seventeen', 'सत्रह'],
  [18, 'atharah', 'athara', 'athaarah', 'eighteen', 'अठारह'],
  [19, 'unnis', 'unees', 'unnees', 'nineteen', 'उन्नीस'],
  [20, 'bees', 'twenty', 'बीस'],
  [21, 'ikkis', 'ikkees', 'इक्कीस'],
  [22, 'baees', 'bais', 'baais', 'baaees', 'बाईस'],
  [23, 'teis', 'teyis', 'तेईस'],
  [24, 'chaubis', 'chaubees', 'चौबीस'],
  [25, 'pachchis', 'pachis', 'pachees', 'pachchees', 'पच्चीस'],
  [26, 'chhabbis', 'chhabees', 'chabbis', 'छब्बीस'],
  [27, 'sattais', 'sattaees', 'sataees', 'सत्ताईस'],
  [28, 'atthais', 'athais', 'atthaees', 'अट्ठाईस', 'अठाईस'],
  [29, 'untees', 'untis', 'unatis', 'उनतीस'],
  [30, 'tees', 'tis', 'thirty', 'तीस'],
  [31, 'ikattis', 'iktees', 'ikatees', 'इकतीस', 'इकत्तीस'],
  [32, 'battis', 'battees', 'बत्तीस'],
  [33, 'taintis', 'tetis', 'tentees', 'तैंतीस'],
  [34, 'chautis', 'chontees', 'chauntees', 'चौंतीस'],
  [35, 'paintis', 'paintees', 'पैंतीस'],
  [36, 'chhattis', 'chattis', 'chhattees', 'छत्तीस'],
  [37, 'saintis', 'saintees', 'सैंतीस'],
  [38, 'artis', 'adtees', 'artees', 'adtis', 'अड़तीस', 'अडतीस'],
  [39, 'untalis', 'untalees', 'उनतालीस'],
  [40, 'chalis', 'chalees', 'chaalis', 'forty', 'चालीस'],
  [41, 'iktalis', 'iktalees', 'इकतालीस'],
  [42, 'bayalis', 'byalis', 'bayalees', 'बयालीस'],
  [43, 'taintalis', 'tentalees', 'तैंतालीस'],
  [44, 'chavalis', 'chauvalis', 'chawalees', 'चवालीस', 'चौवालीस'],
  [45, 'paintalis', 'paintalees', 'पैंतालीस'],
  [46, 'chhiyalis', 'chhiyalees', 'छियालीस'],
  [47, 'saintalis', 'saintalees', 'सैंतालीस'],
  [48, 'artalis', 'adtalis', 'adtalees', 'अड़तालीस', 'अडतालीस'],
  [49, 'unchas', 'unchaas', 'उनचास'],
  [50, 'pachas', 'pachaas', 'fifty', 'पचास'],
  [51, 'ikyavan', 'ikyawan', 'इक्यावन'],
  [52, 'bavan', 'baavan', 'bawan', 'बावन'],
  [53, 'tirepan', 'tirpan', 'तिरेपन', 'तिरपन'],
  [54, 'chauvan', 'chauwan', 'चौवन'],
  [55, 'pachpan', 'pachapan', 'पचपन'],
  [56, 'chhappan', 'chappan', 'छप्पन'],
  [57, 'sattavan', 'sattawan', 'सत्तावन'],
  [58, 'atthavan', 'athawan', 'atthawan', 'अट्ठावन', 'अठावन'],
  [59, 'unsath', 'unsadh', 'उनसठ'],
  [60, 'saath', 'sixty', 'साठ'],
  [61, 'iksath', 'इकसठ'],
  [62, 'basath', 'baasath', 'बासठ'],
  [63, 'tirsath', 'तिरसठ'],
  [64, 'chausath', 'chaunsath', 'चौंसठ'],
  [65, 'painsath', 'पैंसठ'],
  [66, 'chhiyasath', 'छियासठ'],
  [67, 'sadsath', 'sarsath', 'सड़सठ', 'सडसठ'],
  [68, 'adsath', 'arsath', 'अड़सठ', 'अडसठ'],
  [69, 'unhattar', 'उनहत्तर'],
  [70, 'sattar', 'seventy', 'सत्तर'],
  [71, 'ikhattar', 'इकहत्तर'],
  [72, 'bahattar', 'बहत्तर'],
  [73, 'tihattar', 'तिहत्तर'],
  [74, 'chauhattar', 'चौहत्तर'],
  [75, 'pachhattar', 'pachattar', 'पचहत्तर'],
  [76, 'chhihattar', 'छिहत्तर'],
  [77, 'satattar', 'sathattar', 'सतहत्तर'],
  [78, 'athattar', 'अठहत्तर'],
  [79, 'unasi', 'unyasi', 'उन्यासी', 'उनासी'],
  [80, 'assi', 'eighty', 'अस्सी'],
  [81, 'ikyasi', 'इक्यासी'],
  [82, 'bayasi', 'बयासी'],
  [83, 'tirasi', 'तिरासी'],
  [84, 'chaurasi', 'चौरासी'],
  [85, 'pachasi', 'पचासी'],
  [86, 'chhiyasi', 'छियासी'],
  [87, 'sattasi', 'सतासी', 'सत्तासी'],
  [88, 'athasi', 'atthasi', 'अट्ठासी'],
  [89, 'navasi', 'nawasi', 'नवासी'],
  [90, 'nabbe', 'nabbey', 'nabe', 'ninety', 'नब्बे'],
  [91, 'ikyanve', 'ikyanave', 'इक्यानवे'],
  [92, 'banve', 'baanve', 'बानवे'],
  [93, 'tiranve', 'तिरानवे'],
  [94, 'chauranve', 'चौरानवे'],
  [95, 'pachanve', 'पचानवे'],
  [96, 'chhiyanve', 'छियानवे'],
  [97, 'sattanve', 'सत्तानवे'],
  [98, 'atthanve', 'अट्ठानवे'],
  [99, 'ninyanve', 'निन्यानवे'],
  [1.5, 'dedh', 'derh', 'डेढ'],
  [2.5, 'dhai', 'dhaai', 'ढाई'],
];
const NUM = new Map();
for (const [v, ...words] of NUM_TABLE) for (const w of words) NUM.set(norm(w), v);
const EN_TENS = new Set(['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']);
const EN_UNITS = new Set(['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']);
const HUNDRED = new Set(['sau', 'hundred', 'सौ'].map(norm));
const POINT = new Set(['point', 'dashamlav', 'dot', 'पॉइंट', 'पोइंट', 'प्वाइंट', 'पाइंट', 'दशमलव'].map(norm));
const MODS = new Map([
  ['sava', 0.25], ['sawa', 0.25], ['सवा', 0.25],
  ['saadhe', 0.5], ['sadhe', 0.5], ['saade', 0.5], ['sade', 0.5], ['saare', 0.5], ['साढे', 0.5],
  ['paune', -0.25], ['pone', -0.25], ['paun', -0.25], ['पौने', -0.25],
].map(([k, v]) => [norm(k), v]));

const isDigits = (t) => /^\d+(\.\d+)?$/.test(t ?? '');
function numVal(t) {
  if (t == null) return null;
  if (isDigits(t)) return parseFloat(t);
  return NUM.has(t) ? NUM.get(t) : null;
}
const isInt = Number.isInteger;

// Reads a value < 100 at tk[j], including English "thirty five".
function readBelow100(tk, j) {
  const v = numVal(tk[j]);
  if (v === null || v >= 100) return null;
  if (EN_TENS.has(tk[j]) && EN_UNITS.has(tk[j + 1])) return { v: v + numVal(tk[j + 1]), end: j + 2 };
  return { v, end: j + 1 };
}

/** Try to read one number phrase starting at tk[i]. Returns {value, end} or null. */
export function readNumber(tk, i) {
  let j = i;
  let mod = 0;
  if (MODS.has(tk[j]) && (numVal(tk[j + 1]) !== null || HUNDRED.has(tk[j + 1]))) {
    mod = MODS.get(tk[j]);
    j++;
  }
  let value;
  if (HUNDRED.has(tk[j])) {
    value = 1 + mod; // "sau", "sava sau" = 125
  } else {
    const r = readBelow100(tk, j);
    if (!r) {
      const d = numVal(tk[j]); // plain digits >= 100
      if (d === null) return null;
      return { value: d, end: j + 1 };
    }
    value = r.v + mod;
    j = r.end;
  }
  // hundreds: "ek sau tees", "do sau", "one hundred and thirty"
  if (HUNDRED.has(tk[j]) && value < 10 && !isDigits(tk[i])) {
    value = value * 100;
    j++;
    let k = j;
    if (tk[k] === 'and') k++;
    const rest = readBelow100(tk, k);
    if (rest && isInt(rest.v)) {
      value += rest.v;
      j = rest.end;
    }
    return { value, end: j };
  }
  // decimal: "nau point paanch" = 9.5
  if (POINT.has(tk[j]) && isInt(value)) {
    let k = j + 1;
    let digits = '';
    while (k < tk.length) {
      const d = numVal(tk[k]);
      if (d !== null && isInt(d) && d >= 0 && d <= 9 && !tk[k].includes('.')) {
        digits += d;
        k++;
      } else break;
    }
    if (digits) return { value: parseFloat(`${value}.${digits}`), end: k };
    return { value, end: j };
  }
  // spoken-pair style: "one thirty" = 130, "ek tees" = 130
  if (!mod && isInt(value) && value >= 1 && value <= 9 && !isDigits(tk[i])) {
    const nxt = readBelow100(tk, j);
    if (nxt && isInt(nxt.v) && nxt.v >= 10 && !isDigits(tk[j])) return { value: value * 100 + nxt.v, end: nxt.end };
  }
  return { value, end: j };
}

/** Parse a standalone number phrase ("ek sau tees", "saadhe nau", "9.5"). */
export function parseNumber(text) {
  const tk = tokenize(text).filter((t) => t !== ',');
  const r = readNumber(tk, 0);
  return r ? r.value : null;
}

/** Turn tokens into items: {t:'num', v} | {t:'sep'} | {t:'w', w}. */
function groupNumbers(tk) {
  const out = [];
  let i = 0;
  while (i < tk.length) {
    if (tk[i] === ',') { out.push({ t: 'sep', w: ',' }); i++; continue; }
    if ((tk[i] === 'saath' || tk[i] === 'sath') && (tk[i - 1] === 'ke' || tk[i - 1] === 'के')) { out.push({ t: 'w', w: tk[i] }); i++; continue; }
    const r = readNumber(tk, i);
    if (r && r.end > i) { out.push({ t: 'num', v: r.value }); i = r.end; continue; }
    out.push({ t: 'w', w: tk[i] });
    i++;
  }
  return out;
}

// ---------- keywords ----------

const set = (...ws) => new Set(ws.map(norm));
const K = {
  months: set('mahine', 'mahina', 'mahinay', 'maheene', 'mahene', 'mahino', 'mahinon', 'month', 'months', 'maah', 'महीने', 'महीना', 'महीनों', 'माह', 'मंथ'),
  bp: set('bp', 'बीपी'),
  bpSep: set('by', 'bye', 'bai', 'bay', 'bata', 'baata', 'batta', 'over', '/', 'upar', 'uper', 'oopar', 'neeche', 'niche', 'nichay', 'बाय', 'बाई', 'बटा', 'बाटा', 'ओवर', 'ऊपर', 'उपर', 'नीचे', 'निचे'),
  up: set('upar', 'uper', 'oopar', 'ऊपर', 'उपर'),
  down: set('neeche', 'niche', 'nichay', 'नीचे', 'निचे'),
  weight: set('wajan', 'vajan', 'wazan', 'vazan', 'wajn', 'weight', 'वजन', 'वेट'),
  kilo: set('kilo', 'kilos', 'kgs', 'kg', 'kilogram', 'kilograms', 'किलो', 'केजी', 'किलोग्राम'),
  hb: set('hb', 'khoon', 'khun', 'खून'),
  bleedNext: set('aana', 'aa', 'aaya', 'aya', 'ana', 'beh', 'bah', 'bahna', 'aata', 'jana', 'आना', 'आ', 'आया', 'बह', 'बहना', 'आता', 'जाना'),
  ifa: set('iron', 'ifa', 'goli', 'goliyan', 'goliya', 'dawai', 'dawa', 'dava', 'davai', 'tablet', 'tablets', 'आयरन', 'गोली', 'गोलियां', 'दवाई', 'दवा', 'टेबलेट', 'टैबलेट'),
  neg: set('nahi', 'nahin', 'nai', 'nhi', 'na', 'no', 'not', 'band', 'nahee', 'नहीं', 'नही', 'ना', 'बंद', 'never'),
  pos: set('li', 'le', 'liya', 'lee', 'leti', 'kha', 'khayi', 'khaayi', 'khai', 'khaa', 'khati', 'rahi', 'raha', 'haan', 'ha', 'yes', 'taken', 'takes', 'taking', 'took', 'regularly', 'daily', 'ली', 'ले', 'लिया', 'लेती', 'खा', 'खाई', 'खायी', 'खाती', 'रही', 'हां'),
  name: set('naam', 'name', 'नाम'),
  enNeg: set('not', 'no', 'never', 'stopped', 'isnt', 'didnt', 'doesnt'),
  enPos: set('taking', 'took', 'takes', 'taken', 'having', 'eats', 'ate'),
  duration: set('ka', 'ki', 'ke', 'se', 'sey', 'pehle', 'pahle', 'का', 'की', 'के', 'से', 'पहले'),
  ifaStop: set('koi', 'aur', 'lekin', 'par', 'but', 'and', 'कोई', 'और', 'लेकिन', 'पर'),
  child: set('bachcha', 'baccha', 'bacha', 'bachche', 'bacche', 'bachchi', 'shishu', 'child', 'baby', 'newborn', 'navjaat', 'बच्चा', 'बच्चे', 'बच्ची', 'शिशु', 'नवजात'),
  anc: set('anc', 'garbhvati', 'garbhavati', 'pregnant', 'pregnancy', 'गर्भवती'),
};
const PNC_PHRASES = ['pnc', 'prasav ke baad', 'delivery ke baad', 'delivery ho gayi', 'delivery ho gai', 'प्रसव के बाद', 'डिलीवरी के बाद', 'डिलीवरी हो गई'];

// canonical complaint → spoken variants (most specific first)
const COMPLAINTS = [
  ['tez sar dard', ['tez sar dard', 'tej sar dard', 'tez sir dard', 'tej sir dard', 'bahut sar dard', 'bahut tez sar dard', 'bahut sir dard', 'severe headache', 'तेज सिर दर्द', 'तेज सर दर्द', 'बहुत सिर दर्द', 'बहुत सर दर्द', 'बहुत तेज सिर दर्द',
    'sar me tez dard', 'sar mein tez dard', 'sir me tez dard', 'sir mein tez dard', 'sar me bahut dard', 'sir me bahut dard', 'sar mein bahut dard',
    'sar dard tez', 'sir dard tez', 'sar dard bahut', 'sir dard bahut', 'tez sirdard', 'tez sardard', 'bahut sirdard',
    'सिर में तेज दर्द', 'सिर में बहुत दर्द', 'सर में तेज दर्द', 'सर में बहुत दर्द', 'तेज सिरदर्द', 'बहुत सिरदर्द', 'सिर दर्द तेज', 'सिर दर्द बहुत', 'सिरदर्द तेज']],
  ['sar dard', ['sar dard', 'sir dard', 'sardard', 'sirdard', 'sar me dard', 'sar mein dard', 'headache', 'सिर दर्द', 'सर दर्द', 'सिरदर्द', 'सिर में दर्द']],
  ['pet dard', ['pet dard', 'pet me dard', 'pet mein dard', 'pet main dard', 'stomach pain', 'abdominal pain', 'पेट दर्द', 'पेट में दर्द']],
  ['khoon aana', ['khoon aana', 'khoon aa', 'khoon aaya', 'khoon aa raha', 'khun aana', 'khoon beh', 'khoon bah', 'bleeding', 'खून आना', 'खून आ', 'खून आया', 'खून बह', 'रक्तस्राव', 'ब्लीडिंग']],
  ['sujan', ['sujan', 'soojan', 'sujaan', 'suujan', 'swelling', 'सूजन', 'सुजन']],
  ['bukhar', ['bukhar', 'bukhaar', 'fever', 'बुखार']],
  ['chakkar', ['chakkar', 'chakar', 'dizziness', 'dizzy', 'चक्कर']],
  ['daure', ['daure', 'daura', 'dore', 'jhatke', 'fits', 'seizure', 'seizures', 'convulsion', 'convulsions', 'दौरे', 'दौरा', 'झटके']],
  ['dhundhla dikhna', ['dhundhla dikhna', 'dhundhla', 'dhundla', 'dhundhala', 'blurred vision', 'blurred', 'blurry', 'धुंधला दिखना', 'धुंधला']],
].map(([c, vs]) => [c, vs.map((v) => tokenize(v))]);
const COMPLAINT_STARTS = new Set(COMPLAINTS.flatMap(([, vs]) => vs.map((v) => v[0])));

const FIELD_WORDS = [K.months, K.bp, K.weight, K.kilo, K.hb, K.ifa, K.name, K.child, K.anc];
const isFieldWord = (w) => FIELD_WORDS.some((s) => s.has(w)) || COMPLAINT_STARTS.has(w);

// ---------- field extraction ----------

function matchAt(tk, i, phrase) {
  for (let k = 0; k < phrase.length; k++) if (tk[i + k] !== phrase[k]) return false;
  return true;
}
function containsPhrase(tk, phrase) {
  for (let i = 0; i < tk.length; i++) if (matchAt(tk, i, phrase)) return true;
  return false;
}

const LIST_JOIN = set('ya', 'aur', 'or', 'and', 'या', 'और', 'na', 'ना');

/** Returns { found: canon[], negated: canon[] } in spoken order. */
function scanComplaints(tk) {
  const hits = [];
  for (let i = 0; i < tk.length; i++) {
    let hit = null;
    for (const [canon, variants] of COMPLAINTS) {
      const v = variants.find((p) => matchAt(tk, i, p));
      if (v) { hit = { canon, i, end: i + v.length }; break; }
    }
    if (!hit) continue;
    const after = tk.slice(hit.end, hit.end + 2);
    hit.neg = after.some((w) => K.neg.has(w)) || K.neg.has(tk[i - 1]); // "bukhar nahi", "na bukhar"
    hits.push(hit);
    i = hit.end - 1;
  }
  // "bukhar ya sar dard nahi hai" → both negated
  for (let h = hits.length - 2; h >= 0; h--) {
    const a = hits[h];
    const b = hits[h + 1];
    if (b.neg && b.i === a.end + 1 && LIST_JOIN.has(tk[a.end])) a.neg = true;
  }
  const found = [];
  const negated = [];
  for (const h of hits) {
    const list = h.neg ? negated : found;
    if (!list.includes(h.canon)) list.push(h.canon);
  }
  return { found: found.filter((c) => !negated.includes(c)), negated };
}
const extractComplaints = (tk) => scanComplaints(tk).found;

/** Complaints explicitly denied ("khoon aana nahi hai") — used to remove them in corrections. */
export function negatedComplaints(text) {
  return scanComplaints(tokenize(text)).negated;
}

/** Window after index i: items until a separator-free stop (another field keyword). */
function nextNum(items, i, maxLook, { skipSep = true } = {}) {
  for (let k = i + 1; k < items.length && k <= i + maxLook; k++) {
    const it = items[k];
    if (it.t === 'num') return { v: it.v, k };
    if (it.t === 'sep' && !skipSep) return null;
    if (it.t === 'w' && isFieldWord(it.w)) return null;
  }
  return null;
}

/**
 * Extract only the fields that were actually said. Returns a partial record.
 * Never guesses: anything not heard is simply absent from the result.
 */
export function extractFields(text) {
  const tk = tokenize(text);
  const items = groupNumbers(tk);
  const out = {};
  const claimed = new Set();

  // BP
  for (let i = 0; i < items.length && out.bp_systolic === undefined; i++) {
    const it = items[i];
    if (it.t !== 'w' || !K.bp.has(it.w)) continue;
    const nums = [];
    let label = null;
    for (let k = i + 1; k < items.length && k <= i + 9 && nums.length < 2; k++) {
      const x = items[k];
      if (x.t === 'num') { nums.push({ v: x.v, label, k }); label = null; }
      else if (x.t === 'sep' && nums.length) break;
      else if (x.t === 'w') {
        if (K.up.has(x.w)) label = 'up';
        else if (K.down.has(x.w)) label = 'down';
        else if (isFieldWord(x.w) && !K.bp.has(x.w)) break;
      }
    }
    if (!nums.length) continue;
    let [a, b] = nums;
    if (a && b && a.label === 'down' && b.label === 'up') [a, b] = [b, a];
    out.bp_systolic = a.v;
    out.bp_diastolic = b ? b.v : null;
    nums.forEach((n) => claimed.add(n.k));
  }
  // bare "130/90" or "130 by 90"
  if (out.bp_systolic === undefined) {
    for (let i = 0; i + 2 < items.length; i++) {
      const [a, s, b] = [items[i], items[i + 1], items[i + 2]];
      if (a.t === 'num' && b.t === 'num' && s.t === 'w' && K.bpSep.has(s.w) && a.v >= 60 && a.v <= 260) {
        out.bp_systolic = a.v;
        out.bp_diastolic = b.v;
        claimed.add(i).add(i + 2);
        break;
      }
    }
  }

  // months: "<num> mahine" (or "mahine <num>") — but "6 mahine ka bachcha", "2 mahine se bukhar" are durations
  const childVisit = tk.some((w) => K.child.has(w)) && !tk.some((w) => K.anc.has(w));
  for (let i = 0; i < items.length && !childVisit; i++) {
    const it = items[i];
    if (it.t !== 'w' || !K.months.has(it.w)) continue;
    const follow = items[i + 1];
    const after2 = items[i + 2];
    const pregnancyNext = after2 && after2.t === 'w' && K.anc.has(after2.w); // "saat mahine ki garbhvati"
    if (follow && follow.t === 'w' && K.duration.has(follow.w) && !pregnancyNext) continue;
    const prev = items[i - 1];
    const next = items[i + 1];
    if (prev && prev.t === 'num' && !claimed.has(i - 1)) { out.gestation_months = prev.v; claimed.add(i - 1); break; }
    if (next && next.t === 'num' && !claimed.has(i + 1)) { out.gestation_months = next.v; claimed.add(i + 1); break; }
  }

  // weight: keyword then number, else "<num> kilo"
  for (let i = 0; i < items.length && out.weight_kg === undefined; i++) {
    const it = items[i];
    if (it.t === 'w' && K.weight.has(it.w)) {
      const n = nextNum(items, i, 4);
      if (n && !claimed.has(n.k)) { out.weight_kg = n.v; claimed.add(n.k); }
    }
  }
  if (out.weight_kg === undefined) {
    for (let i = 1; i < items.length; i++) {
      if (items[i].t === 'w' && K.kilo.has(items[i].w) && items[i - 1].t === 'num' && !claimed.has(i - 1)) {
        out.weight_kg = items[i - 1].v;
        claimed.add(i - 1);
        break;
      }
    }
  }

  // Hb: "hb 9.5", "khoon saadhe nau" (but not "khoon aana" = bleeding)
  for (let i = 0; i < items.length && out.hb_g_dl === undefined; i++) {
    const it = items[i];
    if (it.t !== 'w' || !K.hb.has(it.w)) continue;
    const nx = items[i + 1];
    if (it.w !== 'hb' && nx && nx.t === 'w' && K.bleedNext.has(nx.w)) continue;
    const n = nextNum(items, i, 4);
    if (n && !claimed.has(n.k)) { out.hb_g_dl = n.v; claimed.add(n.k); }
  }

  // IFA tablets
  for (let i = 0; i < items.length && out.ifa_taken === undefined; i++) {
    const it = items[i];
    if (it.t !== 'w' || !K.ifa.has(it.w)) continue;
    // polarity = first yes/no word of the verb phrase after the keyword ("goli li, koi pareshani nahi" → true)
    for (let k = i + 1; k < items.length && k <= i + 6; k++) {
      const x = items[k];
      if (x.t === 'sep') break;
      if (x.t !== 'w') continue;
      if ((isFieldWord(x.w) && !K.ifa.has(x.w)) || K.ifaStop.has(x.w)) break;
      if (K.neg.has(x.w)) { out.ifa_taken = false; break; }
      if (K.pos.has(x.w)) { out.ifa_taken = true; break; }
    }
    // English word order: "not taking iron tablets", "she takes IFA"
    if (out.ifa_taken === undefined) {
      const back = [items[i - 1], items[i - 2]].filter((x) => x && x.t === 'w').map((x) => x.w);
      if (back.some((w) => K.enNeg.has(w))) out.ifa_taken = false;
      else if (back.some((w) => K.enPos.has(w))) out.ifa_taken = true;
    }
  }

  const complaints = extractComplaints(tk);
  if (complaints.length) out.complaints = complaints;

  // visit type (explicit words only)
  if (PNC_PHRASES.some((p) => containsPhrase(tk, tokenize(p)))) out.visit_type = 'PNC';
  else if (tk.some((w) => K.anc.has(w))) out.visit_type = 'ANC';
  else if (tk.some((w) => K.child.has(w)) && out.gestation_months === undefined) out.visit_type = 'CHILD';

  return out;
}

// ---------- names ----------

const NAME_LEAD = set('naam', 'name', 'नाम', 'naya', 'visit', 'नया', 'विजिट', 'patient', 'beneficiary', 'mahila', 'महिला', 'unka', 'inka', 'उनका', 'इनका', 'ka', 'hai', 'का', 'है', 'galat', 'गलत', 'nahi', 'नहीं', 'sahi', 'सही', 'aaj', 'आज', 'main', 'mai', 'maine', 'मैं', 'मैंने', 'मै', 'पेशेंट', 'मरीज', 'marij', 'mareez');
const NAME_STOP = set('ji', 'जी', 'ke', 'ki', 'ka', 'ko', 'ne', 'hai', 'ghar', 'se', 'aur', 'ka', 'के', 'की', 'का', 'को', 'ने', 'है', 'घर', 'से', 'और', 'thi', 'hain', 'हैं');

const titleCase = (w) => (/^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w);
const isNumberish = (w) => numVal(w) !== null || MODS.has(w) || HUNDRED.has(w);

function collectName(tk, start) {
  const words = [];
  for (let i = start; i < tk.length && words.length < 3; i++) {
    const w = tk[i];
    if (w === ',' || NAME_STOP.has(w) || isFieldWord(w) || isNumberish(w) || K.neg.has(w)) break;
    if (!/\p{L}/u.test(w)) break;
    words.push(titleCase(w));
  }
  return words.length ? words.join(' ') : null;
}

/** Name = first words before the first comma / field keyword / number. */
export function extractName(text) {
  const tk = tokenize(text);
  let i = 0;
  while (i < tk.length && (tk[i] === ',' || NAME_LEAD.has(tk[i]))) i++;
  return collectName(tk, i);
}

/** Name after an explicit "naam" keyword: "naam Sunita Devi", "naam galat hai, Sunita". */
export function nameAfterKeyword(text) {
  const tk = tokenize(text);
  const idx = tk.findIndex((w) => K.name.has(w));
  if (idx < 0) return null;
  let i = idx + 1;
  while (i < tk.length && (tk[i] === ',' || NAME_LEAD.has(tk[i]))) i++;
  return collectName(tk, i);
}

// ---------- public API ----------

export const EMPTY_RECORD = Object.freeze({
  beneficiary_name: null,
  visit_type: null,
  gestation_months: null,
  bp_systolic: null,
  bp_diastolic: null,
  weight_kg: null,
  hb_g_dl: null,
  ifa_taken: null,
  complaints: [],
  flags: [],
  confirmed_by_voice: false,
  transcript: '',
});

/** Parse a full visit utterance into a record (unknown = null). */
export function parseVisit(text) {
  const fields = extractFields(text);
  const rec = { ...EMPTY_RECORD, complaints: [], flags: [], ...fields, transcript: String(text ?? '') };
  rec.beneficiary_name = nameAfterKeyword(text) || extractName(text);
  if (!rec.visit_type && rec.gestation_months != null) rec.visit_type = 'ANC';
  return rec;
}

/** Parse a correction: returns ONLY the fields that were changed. */
export function parseCorrection(text) {
  const out = extractFields(text);
  const name = nameAfterKeyword(text);
  if (name) out.beneficiary_name = name;
  return out;
}

const FIELD_HINT = { bp: 'bp', weight_kg: 'wajan', hb_g_dl: 'hb' };
const FIELD_KEYS = {
  beneficiary_name: ['beneficiary_name'],
  gestation_months: ['gestation_months'],
  bp: ['bp_systolic', 'bp_diastolic'],
  weight_kg: ['weight_kg'],
  hb_g_dl: ['hb_g_dl'],
};

/** Parse the answer to a single-field question ("BP dobara boliye" → "ek sau bees by assi"). */
export function parseFieldAnswer(field, text) {
  if (field === 'beneficiary_name') {
    const n = nameAfterKeyword(text) || extractName(text);
    return n ? { beneficiary_name: n } : {};
  }
  const keys = FIELD_KEYS[field] || [field];
  const pick = (f) => {
    const o = {};
    for (const k of keys) if (f[k] !== undefined) o[k] = f[k];
    return Object.keys(o).length ? o : null;
  };
  const direct = pick(extractFields(text));
  if (direct) return direct;
  const hinted = field === 'gestation_months' ? `${text} mahine` : `${FIELD_HINT[field] || ''} ${text}`;
  return pick(extractFields(hinted)) || {};
}

const STOP_START = ['ruko', 'rukiye', 'ruk jao', 'stop', 'रुको', 'रुकिए', 'रुक जाओ'];

/** yes | no | skip | stop | new | null */
export function detectIntent(text) {
  const tk = tokenize(text).filter((t) => t !== ',');
  const has = (list) => list.some((p) => containsPhrase(tk, tokenize(p)));
  if (has(['naya visit', 'new visit', 'नया विजिट', 'नया विज़िट', 'agla visit', 'naya'])) return 'new';
  // "ruko" only as a command (short, or at the start) — "bleeding ruk gayi" is content, not a command
  const startsStop = STOP_START.some((p) => matchAt(tk, 0, tokenize(p)));
  if (startsStop || (tk.length <= 3 && has(STOP_START))) return 'stop';
  if (has(['chhod do', 'chod do', 'chhodo', 'chodo', 'skip', 'छोड़ दो', 'छोड़ो', 'pata nahi', 'पता नहीं', 'nahi pata', 'नहीं पता', 'malum nahi', 'मालूम नहीं', 'aage badho'])) return 'skip';
  const yes = has(['haan', 'ha', 'han', 'haa', 'haanji', 'sahi', 'theek', 'thik', 'thick', 'correct', 'yes', 'save', 'ok', 'okay', 'bilkul', 'हां', 'हा', 'सही', 'ठीक', 'जी', 'बिल्कुल', 'सेव', 'ओके', 'करेक्ट']);
  if (has(['nahi', 'nahin', 'nai', 'nhi', 'no', 'galat', 'wrong', 'नहीं', 'नही', 'गलत'])) return 'no';
  // "ना" alone is no; as a tag ("theek hai na") it is not
  if (!yes && has(['na', 'ना'])) return 'no';
  if (yes) return 'yes';
  return null;
}
