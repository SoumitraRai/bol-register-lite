// Field validation + danger-sign flags. Pure functions.

export const RANGES = {
  gestation_months: [1, 9],
  bp_systolic: [70, 220],
  bp_diastolic: [40, 140],
  weight_kg: [30, 150],
  hb_g_dl: [4, 18],
  child_weight_kg: [1, 40], // not in the spec: child visits need their own range
};

const inRange = (v, [lo, hi]) => typeof v === 'number' && v >= lo && v <= hi;

/**
 * Returns a list of problems: [{field, reason: 'missing'|'invalid'}].
 * field is one of beneficiary_name | gestation_months | bp | weight_kg | hb_g_dl.
 * Optional fields that were simply not said (null) are NOT problems.
 */
export function validate(r) {
  const p = [];
  if (!r.beneficiary_name || !String(r.beneficiary_name).trim()) p.push({ field: 'beneficiary_name', reason: 'missing' });
  if (r.gestation_months != null && !inRange(r.gestation_months, RANGES.gestation_months)) p.push({ field: 'gestation_months', reason: 'invalid' });
  if (r.bp_systolic != null || r.bp_diastolic != null) {
    const ok =
      inRange(r.bp_systolic, RANGES.bp_systolic) &&
      inRange(r.bp_diastolic, RANGES.bp_diastolic) &&
      r.bp_diastolic < r.bp_systolic;
    if (!ok) p.push({ field: 'bp', reason: 'invalid' });
  }
  if (r.weight_kg != null && !inRange(r.weight_kg, r.visit_type === 'CHILD' ? RANGES.child_weight_kg : RANGES.weight_kg)) p.push({ field: 'weight_kg', reason: 'invalid' });
  if (r.hb_g_dl != null && !inRange(r.hb_g_dl, RANGES.hb_g_dl)) p.push({ field: 'hb_g_dl', reason: 'invalid' });
  return p;
}

// Flag labels (stored in English/Hinglish, spoken in Hindi when a Hindi voice exists)
export const FLAG_TEXT = {
  'BP zyada hai': 'बीपी ज़्यादा है',
  'khoon ki bahut kami': 'खून की बहुत कमी',
  'khoon aana (bleeding)': 'खून आना',
  'daure (fits)': 'दौरे पड़ना',
  'dhundhla dikhna (blurred vision)': 'धुंधला दिखना',
  'tez sar dard (severe headache)': 'तेज़ सिर दर्द',
};

export const FLAG_EN = {
  'BP zyada hai': 'High BP',
  'khoon ki bahut kami': 'Severe anaemia',
  'khoon aana (bleeding)': 'Bleeding',
  'daure (fits)': 'Fits',
  'dhundhla dikhna (blurred vision)': 'Blurred vision',
  'tez sar dard (severe headache)': 'Severe headache',
};

const COMPLAINT_FLAGS = {
  'khoon aana': 'khoon aana (bleeding)',
  daure: 'daure (fits)',
  'dhundhla dikhna': 'dhundhla dikhna (blurred vision)',
  'tez sar dard': 'tez sar dard (severe headache)',
};

/**
 * Danger signs. BP ≥ 140 systolic OR ≥ 90 diastolic (standard ANC rule). Applied to every adult visit,
 * not only stated pregnancies: high BP after delivery (PNC) or with an unstated visit type is still dangerous.
 */
export function computeFlags(r) {
  const flags = [];
  if (r.visit_type !== 'CHILD' && ((r.bp_systolic ?? 0) >= 140 || (r.bp_diastolic ?? 0) >= 90)) flags.push('BP zyada hai');
  if (r.hb_g_dl != null && r.hb_g_dl < 7) flags.push('khoon ki bahut kami');
  for (const c of r.complaints || []) if (COMPLAINT_FLAGS[c]) flags.push(COMPLAINT_FLAGS[c]);
  return [...new Set(flags)];
}
