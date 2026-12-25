import { SLEEEN } from './winkel.js';
import { levelVoor, LEVELS } from './levels.js';

const SLEUTEL = 'ijsvonk.v1', VORIGE = `${SLEUTEL}.vorige`;
const BANEN = LEVELS.length, OUD = 40; // tot en met 2.1 waren er 40 banen en dus 40 records
export function standaard() {
  return { versie: 1, records: Array(BANEN).fill(0), gehaald: 0, bezit: ['start'], actief: 'start', geluid: true, rustig: false };
}
export function saldo(data) {
  return data.records.reduce((a, b) => a + b, 0) - SLEEEN.filter(s => data.bezit.includes(s.id)).reduce((a, s) => a + s.prijs, 0);
}
export const hoogsteOpen = data => Math.min(BANEN, data.gehaald + 1);
function geldig(d) {
  return !!d && typeof d === 'object' && d.versie === 1 &&
    Number.isInteger(d.gehaald) && d.gehaald >= 0 && d.gehaald <= BANEN &&
    Array.isArray(d.records) && d.records.length === BANEN &&
    Array.from(d.records).every((v, i) => Number.isInteger(v) && v >= 0 && v <= levelVoor(i + 1).munten && (v === 0 || i < d.gehaald)) &&
    Array.isArray(d.bezit) && d.bezit.includes('start') && new Set(d.bezit).size === d.bezit.length &&
    Array.from(d.bezit).every(id => SLEEEN.some(s => s.id === id)) && d.bezit.includes(d.actief) &&
    typeof d.geluid === 'boolean' && typeof d.rustig === 'boolean' && saldo(d) >= 0;
}
function lees(storage, sleutel) {
  try {
    const d = JSON.parse(storage.getItem(sleutel));
    // Spaarstand van vóór 2.2 (40 records): aanvullen met nullen voor baan 41-100; al het andere blijft exact gelijk.
    if (Array.isArray(d?.records) && d.records.length === OUD) d.records = [...d.records, ...Array(BANEN - OUD).fill(0)];
    return geldig(d) ? d : null;
  } catch { return null; }
}
export function laad(storage) {
  try { storage ??= globalThis.localStorage; } catch { return standaard(); }
  return lees(storage, SLEUTEL) ?? lees(storage, VORIGE) ?? standaard();
}
export function bewaar(data, storage) {
  try {
    if (!geldig(data)) return false;
    storage ??= globalThis.localStorage;
    const tekst = JSON.stringify(data), oud = lees(storage, SLEUTEL);
    if (oud) storage.setItem(VORIGE, JSON.stringify(oud));
    storage.setItem(SLEUTEL, tekst);
    return true;
  } catch { return false; }
}
export function verwerkWinst(data, n, munten) {
  if (!Number.isInteger(n) || n < 1 || n > hoogsteOpen(data) || n > BANEN ||
      !Number.isInteger(munten) || munten < 0 || munten > levelVoor(n).munten) return { data, verdiend: 0 };
  const verdiend = Math.max(0, munten - data.records[n - 1]);
  const records = [...data.records]; records[n - 1] = Math.max(records[n - 1], munten);
  return { data: { ...data, records, gehaald: Math.max(data.gehaald, n) }, verdiend };
}
