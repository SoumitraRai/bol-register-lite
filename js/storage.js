// localStorage persistence + CSV export. No backend.
const KEY = 'bolregister.visits.v1';

export function loadVisits() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
}

export function saveVisit(rec) {
  const all = loadVisits().filter((v) => v.id !== rec.id);
  all.push(rec);
  localStorage.setItem(KEY, JSON.stringify(all));
  return all;
}

export function clearVisits() {
  localStorage.removeItem(KEY);
}

/** Red-flagged first, then newest first. */
export function sortForSupervisor(list) {
  return [...list].sort((a, b) => (b.flags?.length ? 1 : 0) - (a.flags?.length ? 1 : 0) || String(b.createdAt).localeCompare(String(a.createdAt)));
}

const pad = (n) => String(n).padStart(2, '0');
function local(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: '', time: '' };
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

// Fixed column order, modelled on the RCH / Poshan Tracker ANC register fields.
export const CSV_COLUMNS = [
  ['Visit ID', (r) => r.id],
  ['Visit Date', (r) => local(r.createdAt).date],
  ['Visit Time', (r) => local(r.createdAt).time],
  ['Beneficiary Name', (r) => r.beneficiary_name],
  ['Visit Type (ANC/PNC/CHILD)', (r) => r.visit_type],
  ['Gestation (months)', (r) => r.gestation_months],
  ['BP Systolic (mmHg)', (r) => r.bp_systolic],
  ['BP Diastolic (mmHg)', (r) => r.bp_diastolic],
  ['Weight (kg)', (r) => r.weight_kg],
  ['Hb (g/dL)', (r) => r.hb_g_dl],
  ['IFA Taken', (r) => (r.ifa_taken == null ? '' : r.ifa_taken ? 'Yes' : 'No')],
  ['Complaints', (r) => (r.complaints || []).join('; ')],
  ['Danger Signs', (r) => (r.flags || []).join('; ')],
  ['High Risk', (r) => (r.flags?.length ? 'Yes' : 'No')],
  ['Confirmed By Voice', (r) => (r.confirmed_by_voice ? 'Yes' : 'No')],
  ['Transcript', (r) => r.transcript],
];

const cell = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // block spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCSV(list) {
  const rows = [CSV_COLUMNS.map(([h]) => h).join(',')];
  for (const r of list) rows.push(CSV_COLUMNS.map(([, f]) => cell(f(r))).join(','));
  return '﻿' + rows.join('\r\n'); // BOM so Excel shows Devanagari correctly
}
