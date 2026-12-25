// Baanvorm (spec §7), alleen voor het beeld. De simulatie rekent met de rechte (z, x, h).
// Wereldassen zoals three.js: x = rechts, y = omhoog, vooruit = -z.
// hoek = koers (rad, + is naar rechts; een object dat naar -z kijkt krijgt rotation.y = -hoek).
// kromming = koersverandering per meter (+ = bocht naar rechts). helling = rad, negatief is bergaf.
import { mulberry32, uitwijk, tempo, landVan, vormNr } from './levels.js';
import { I } from './config.js';

const STAP = 0.5; // m tussen de punten van de tabel
const RECHT = 15; // eerste en laatste meters recht
const VERDER = 340; // zoveel meter bestaat er na de finish
const HALF = 4.6; // halve pistebreedte
const NEUS = 1.6; // halve breedte van de punt van het bos op het keuzepunt
const EIND = 6; // zoveel meter achter de schans houdt een doodlopende piste op
const HOOGST = 3.2; // m: zoveel ligt een route hooguit boven of onder de middellijn
// Per landschap (landVan(g)): grootste koers (rad), krapste bochtstraal (m), daling, glooiing en extra steilte bij een turbo.
const VORM = [
  { koers: 0.5, straal: 60, daling: 0.17, golf: 0.035, steil: 0.1 },
  { koers: 0.55, straal: 64, daling: 0.14, golf: 0.025, steil: 0.06 }, // haven: gebouwen staan niet op een steile helling
  { koers: 0.6, straal: 68, daling: 0.2, golf: 0.06, steil: 0.13 },
  { koers: 0.62, straal: 72, daling: 0.22, golf: 0.07, steil: 0.13 },
];
const klem = (v, a, b) => Math.max(a, Math.min(b, v));
const vloei = (u) => { const t = klem(u, 0, 1); return t * t * (3 - 2 * t); };
// Zoveel keer de gewone daling bij tempo f (spec 2.0 §2): 1,3 is zichtbaar steiler, 0,8 zichtbaar vlakker.
const steilte = (f) => 1 + (f > 1 ? 1.7 : 2.2) * (f - 1);
// Zo lang is de baan recht na een schans: de vlucht op een steil stuk (tempo 1,3) plus uitloop.
const vlucht = (level) => I.schansDuur * level.b * 1.3;

// Bochten {van, lengte, draai}: om en om links en rechts, nooit op een schans of tijdens de schansvlucht.
// 2.2: ook een kloof ligt recht (8 m ervoor tot 8 m erna): een brug is een rechte plank en een sprong vraagt een recht stuk.
export function bochten(level) {
  const nr = vormNr(level), { koers, straal } = VORM[landVan(level.g)], rnd = mulberry32(9000 + nr * 131), uit = [];
  const recht = level.objecten.filter((o) => o.soort === 'schans' || o.soort === 'kloof')
    .map((o) => (o.soort === 'schans' ? [o.z - 2 * I.schansAanloop, o.z + vlucht(level) + 5] : [o.z - 8, o.z + o.lang + 8]))
    .sort((p, q) => p[0] - q[0]);
  const vakken = [];
  let van = RECHT;
  for (const [a, b] of recht) { vakken.push([van, a]); van = Math.max(van, b); }
  vakken.push([van, level.lengte - RECHT]);
  let hoek = 0, kant = nr % 2 ? 1 : -1;
  for (const [begin, eind] of vakken) {
    let z = begin;
    while (eind - z > 22) {
      const doel = kant * koers * (0.7 + 0.3 * rnd()), ruim = straal * (1 + 0.35 * rnd());
      const lengte = Math.min(eind - z, Math.max(24, 1.5 * ruim * Math.abs(doel - hoek)));
      const draai = Math.sign(doel - hoek) * Math.min(Math.abs(doel - hoek), lengte / (1.5 * ruim));
      uit.push({ van: z, lengte, draai });
      hoek += draai; z += lengte + 4 + 14 * rnd(); kant = -kant;
    }
  }
  return uit;
}

function maakTabel(level) {
  const v = VORM[landVan(level.g)], b = bochten(level), n = Math.ceil((level.lengte + VERDER) / STAP) + 2, nr = vormNr(level);
  const vlak = level.objecten.filter((o) => o.soort === 'schans').map((o) => [o.z - 8, o.z + vlucht(level) + 2]);
  const T = { n, x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n), hoek: new Float64Array(n), krom: new Float64Array(n), daal: new Float64Array(n), links: new Float64Array(n), rechts: new Float64Array(n) };
  const trap = (z, a, e, rand) => vloei((z - a) / rand) * vloei((e - z) / rand);
  for (let i = 0; i < n; i++) {
    const z = i * STAP;
    let hoek = 0, krom = 0;
    for (const { van, lengte, draai } of b) {
      const u = klem((z - van) / lengte, 0, 1);
      hoek += draai * vloei(u); krom += (draai * 6 * u * (1 - u)) / lengte;
    }
    let steil = 0, rustig = 0;
    for (const t of level.turbos ?? []) steil = Math.max(steil, trap(z, t.z + 2, t.z + 2.1 * level.b, 9));
    for (const [a, e] of vlak) rustig = Math.max(rustig, trap(z, a - 10, e + 10, 10));
    T.hoek[i] = hoek; T.krom[i] = krom;
    const f = tempo(level, z, 0), eigen = Math.abs(f - 1) / 0.3; // op een helling geen glooiing: de helling zelf moet te zien zijn
    T.daal[i] = -klem(v.daling * steilte(f) + v.steil * steil + v.golf * vloei((z - RECHT) / 30) * (1 - steil) * (1 - rustig) * (1 - klem(eigen, 0, 1)) * Math.sin(z / 15 + nr), 0.06, 0.37);
    if (i) {
      const m = (hoek + T.hoek[i - 1]) / 2;
      T.x[i] = T.x[i - 1] + STAP * Math.sin(m); T.z[i] = T.z[i - 1] + STAP * Math.cos(m);
      T.y[i] = T.y[i - 1] + (STAP * (T.daal[i] + T.daal[i - 1])) / 2;
    }
  }
  // Eigen hoogteverloop per route tussen zB en zC: het verschil in daling opgeteld, het restverschil lineair weggewerkt,
  // zodat de routes op gelijke hoogte uit elkaar gaan en weer samenkomen.
  for (const sp of level.splitsingen ?? []) for (const [route, h] of [[-1, T.links], [1, T.rechts]]) {
    const a = Math.ceil(sp.zB / STAP), e = Math.min(n - 1, Math.floor(sp.zC / STAP));
    let som = 0, top = 0;
    for (let i = a; i <= e; i++) { som += STAP * T.daal[i] * (steilte(tempo(level, i * STAP, route)) - 1); h[i] = som; }
    for (let i = a; i <= e; i++) { h[i] -= (som * (i - a)) / (e - a); top = Math.max(top, Math.abs(h[i])); }
    if (top > HOOGST) for (let i = a; i <= e; i++) h[i] *= HOOGST / top;
  }
  return T;
}
const tabellen = new WeakMap();
function tabel(level) {
  let t = tabellen.get(level);
  if (!t) tabellen.set(level, (t = maakTabel(level)));
  return t;
}

// {x, y, vooruit, hoek, helling, kromming} van het midden van de baan op afstand z.
export function middellijn(level, z, uit = {}) {
  const T = tabel(level), s = klem(z / STAP, 0, T.n - 1.001), i = Math.floor(s), f = s - i, rest = Math.min(0, z);
  const m = (a) => a[i] + (a[i + 1] - a[i]) * f, daal = m(T.daal);
  uit.x = m(T.x); uit.y = m(T.y) + rest * daal; uit.vooruit = m(T.z) + rest;
  uit.hoek = m(T.hoek); uit.kromming = m(T.krom); uit.helling = Math.atan(daal);
  return uit;
}

// Deel (0..1) van de rechter route in de hoogte op dwarspositie x: over het bos tussen de routes vloeit links over in rechts.
export const mengRoute = (x) => vloei(0.5 + x / (2 * (I.routeUit - HALF)));
// Dwarspositie ten opzichte van de dichtstbijzijnde route (u = uitwijk): daarmee ligt elke route los in de schuine bocht.
export const lokaal = (x, u) => x - u * klem(x / Math.max(u - 5, 1), -1, 1);

// Extra hoogte van de piste op (z, x) ten opzichte van de middellijn: elke route heeft zijn eigen verloop (spec 2.0 §6).
export function routeHoogte(level, z, x = 0) {
  const T = tabel(level), s = klem(z / STAP, 0, T.n - 1.001), i = Math.floor(s), f = s - i;
  const l = T.links[i] + (T.links[i + 1] - T.links[i]) * f, r = T.rechts[i] + (T.rechts[i + 1] - T.rechts[i]) * f;
  return l === r ? l : l + (r - l) * mengRoute(x);
}

// Afstand (m) van (z, x) tot de rand van de dichtstbijzijnde piste; <= 0 is op de piste (spec 2.0 §6).
// In een splitsing liggen er twee pistes met bos ertussen; een doodlopende route houdt EIND m achter zijn schans op.
export function buiten(level, z, x) {
  const ax = Math.abs(x);
  for (const sp of level.splitsingen ?? []) {
    if (z <= sp.zA || z >= sp.zE) continue;
    const u = uitwijk(level, z), eind = sp.zD + EIND;
    if (sp.dood && z > eind) {
      const ander = Math.abs(x + sp.dood * u) - HALF; // de route die doorloopt
      return ander <= 0 ? ander : Math.min(ander, Math.hypot(Math.max(0, Math.abs(x - sp.dood * u) - HALF), z - eind));
    }
    // Het bos begint als een punt waar de slee op de binnenste lijn (I.lijn naast het routemidden) er nog net langs kan.
    const bos = Math.max(u - HALF, Math.min(NEUS, u - I.lijn - 0.7));
    return Math.max(ax - u - HALF, bos - ax);
  }
  return ax - HALF;
}

// Kloven (2.2, spec §3 en §4), voor het beeld; de valregel zelf staat in sim.js. x = dwars t.o.v. de middellijn, zoals overal hier.
// kloofBij(level, z, x = 0, uit = {}) -> null als (z, x) niet bij een kloof ligt, anders uit = { o, diep, brug, opBrug }:
//   o       het kloof-object { id, z, lang, brug?, route? }: de kloof loopt van o.z tot o.z + o.lang
//   diep    1 = hier is de piste weg (volle diepte); naast de piste loopt het over KLOOF_UITLOOP m af naar 0 (de kloof loopt
//           het land in). Een kloof op één route (o.route) bestaat alleen aan die kant van het bos: aan de andere kant null.
//   brug    x van het midden van de brug (met de uitwijk van de route erin), of null als de kloof geen brug heeft
//   opBrug  true als x op de brug ligt; de brug is één lijn breed (I.lijn) en het gat loopt eronder door (diep blijft 1)
export const KLOOF_UITLOOP = 14;
const klovenVan = new WeakMap();
export function kloofBij(level, z, x = 0, uit = {}) {
  let lijst = klovenVan.get(level);
  if (!lijst) klovenVan.set(level, (lijst = level.objecten.filter((o) => o.soort === 'kloof')));
  const o = lijst.find((q) => z >= q.z && z <= q.z + q.lang && (!q.route || x * q.route > 0));
  if (!o) return null;
  const midden = (o.route ?? 0) * uitwijk(level, z), dwars = x - midden;
  const naarBos = !!o.route && dwars * o.route < 0; // tussen de routes is maar een paar meter bos: daar houdt de kloof snel op
  uit.o = o; uit.diep = 1 - vloei((Math.abs(dwars) - HALF) / (naarBos ? 3 : KLOOF_UITLOOP));
  uit.brug = o.brug === undefined ? null : midden + o.brug * I.lijn;
  uit.opBrug = uit.brug !== null && Math.abs(x - uit.brug) <= I.lijn / 2;
  return uit;
}

const lijnpunt = {};
export function naarWereld(level, z, x = 0, h = 0, uit = {}) {
  const m = middellijn(level, z, lijnpunt);
  uit.x = m.x + x * Math.cos(m.hoek); uit.y = m.y + h + routeHoogte(level, z, x); uit.z = -(m.vooruit - x * Math.sin(m.hoek));
  uit.hoek = m.hoek; uit.helling = m.helling; uit.kromming = m.kromming;
  return uit;
}

// Aan de binnenkant van een bocht schuift ver decor naar elkaar toe, anders vouwt het terrein over zichzelf heen.
export function zijwaarts(kromming, x) {
  const u = x * kromming;
  return u <= 0.35 ? x : (0.35 + 0.45 * (1 - Math.exp((0.35 - u) / 0.45))) / kromming;
}
// Schuine bocht: de buitenkant ligt hoger, uitlopend tot vlak op 18 m van het midden.
export function kanteling(kromming, x) {
  return -5 * kromming * klem(x, -5, 5) * (1 - vloei((Math.abs(x) - 5) / 13));
}
