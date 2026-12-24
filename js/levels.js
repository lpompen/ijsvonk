// De 40 banen (spec §6). Puur en deterministisch: alleen mulberry32 met een vast zaad per baan.
import { basis } from './config.js';

export const GEBIEDEN = [
  { naam: 'Blauwe gletsjer' },
  { naam: 'Avondhaven' },
  { naam: 'Watervalravijn' },
  { naam: 'Noorderlicht' },
];

// Eén zaad per baan. Een baan te zwaar of te saai: eerst hier een ander getal (controle: tests/kind.js).
const ZAAD = [
  1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010,
  1011, 1012, 1013, 1014, 1015, 1016, 1017, 1018, 1019, 1020,
  1021, 1022, 1023, 1024, 1025, 1026, 1027, 1028, 1029, 1030,
  1031, 1032, 1033, 1034, 1035, 1036, 1037, 1038, 1039, 1040,
];

export function mulberry32(zaad) {
  let a = zaad >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Plek van een rijdende ijswagen, t = seconden sinds de lancering. De lijn o.s blijft altijd vrij.
export const wagenX = (o, t) => -o.s * (1.5 + 1.5 * Math.cos((2 * Math.PI * t) / o.P));

// Veilige lijn (-1, 0, 1) voor een object, gezien vanaf de huidige lijn (voor de groene pijlen en de bot).
// Balk en schans zijn volle breedte: daar blijft de lijn gelijk.
export function veiligeLijn(o, huidig) {
  if (o.soort === 'wagen') return o.s;
  if (o.soort !== 'blok' || !o.lijnen.includes(huidig)) return huidig;
  const vrij = [-1, 0, 1].filter((l) => !o.lijnen.includes(l));
  if (o.id % 2) vrij.reverse(); // gelijke afstand: om en om links of rechts
  return vrij.sort((a, b) => Math.abs(a - huidig) - Math.abs(b - huidig))[0];
}

const drieOpRij = (rij) => rij.some((s, i) => i > 1 && s === rij[i - 1] && s === rij[i - 2]);

function maakBaan(n) {
  const g = Math.floor((n - 1) / 10);
  const r = (n - 1) % 10;
  const b = basis(g);
  const B = 3 + g;
  const S = n <= 2 ? 0 : 1 + (g >= 2) + (r >= 5);
  const W = n === 1 ? 0 : 2 + g + Math.floor(r / 4) + Math.floor(n / 7); // vanaf baan 7 steeds voller
  const wagens = n < 4 ? 0 : Math.floor(W / 2);

  const rnd = mulberry32(ZAAD[n - 1]);
  const kies = (lijst) => lijst[Math.floor(rnd() * lijst.length)];

  // Volgorde. Baan 3 begint met balk + schans; baan 1 heeft alleen balken.
  const kop = n === 3 ? ['balk', 'schans'] : [];
  const rest = [
    ...Array(B - kop.length / 2).fill('balk'),
    ...Array(S - kop.length / 2).fill('schans'),
    ...Array(W - wagens).fill('blok'),
    ...Array(wagens).fill('wagen'),
  ];
  let rij;
  do {
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    rij = [...kop, ...rest];
  } while (n > 1 && drieOpRij(rij));

  // Ritme: een eigen rij factoren per baan.
  const D = n < 6 ? 3.3 - 0.03 * r : 3 - 0.35 * g - 0.04 * r;
  const kort = n < 6 ? 1.5 : 1.4 - 0.1 * g, lang = n < 6 ? 1.9 : 1.75 - 0.1 * g; // lang: ruimte voor twee lijnwissels van 0,5 s
  let f;
  do f = rij.slice(1).map(() => kies([0.8, 1, 1.3]));
  while (n >= 4 && new Set(f).size < 2);

  let t = 3.5;
  let lijn = 0; // lijn van een foutloze speler; blokken staan meestal daarop, zodat sturen echt nodig is
  const objecten = rij.map((soort, i) => {
    const o = { id: i + 1, soort };
    if (soort === 'blok') {
      const eerste = rnd() < 0.75 ? lijn : kies([-1, 0, 1]);
      o.lijnen = [eerste];
      if (g >= 1 && rnd() < 0.4) o.lijnen.push(kies([-1, 0, 1].filter((l) => l !== eerste)));
      o.lijnen.sort((a, c) => a - c);
    } else if (soort === 'wagen') {
      o.s = kies([-1, 1]);
      o.P = 4 - 0.4 * g - 0.05 * r;
    }
    lijn = veiligeLijn(o, lijn);
    if (i > 0) {
      const vorige = rij[i - 1];
      let gat = n === 1 ? 3.6 : D * f[i - 1];
      gat = Math.max(gat, vorige === 'schans' ? 2.8 : kort);
      if (soort === 'wagen' || o.lijnen?.length === 2) gat = Math.max(gat, lang);
      if (soort === 'schans') gat = Math.max(gat, 1.6);
      t += gat;
    }
    o.z = b * t;
    return o;
  });

  const level = { n, g, r, b, schilden: n < 6 ? 3 : 2, lengte: b * (t + (rij.at(-1) === 'schans' ? 3.5 : 3)), objecten, turbos: [], munten: B + S };
  zetTurbos(level);
  return level;
}

// Versnellingsstroken op één lijn: altijd een eindsprint, vanaf baan 9 en 17 ook onderweg. Daarna schuift de rest op,
// zodat er na de versnelling minstens een seconde op gewone snelheid overblijft vóór het volgende object.
function zetTurbos(level) {
  const { n, g, b, objecten, turbos } = level, na = g ? 2.7 : 3.2, rnd = mulberry32(5000 + n * 77);
  const plekken = new Set([objecten.length]), aantal = 1 + Math.min(2, Math.floor((n - 1) / 8));
  while (plekken.size < aantal) plekken.add(1 + Math.floor(rnd() * (objecten.length - 1)));
  for (const i of [...plekken].sort((a, c) => a - c)) {
    const vorige = objecten[i - 1], z = vorige.z + b * (vorige.soort === 'schans' ? 2.5 : 1.2), eind = i === objecten.length;
    const nodig = z + b * (eind ? 2.4 : na) - (eind ? level.lengte : objecten[i].z);
    if (nodig > 0) {
      for (const o of objecten.slice(i)) o.z += nodig;
      level.lengte += nodig;
    }
    turbos.push({ id: turbos.length + 1, z, lijn: n === 1 ? 0 : Math.floor(rnd() * 3) - 1 });
  }
}

export const LEVELS = Array.from({ length: 40 }, (_, i) => maakBaan(i + 1));
export const levelVoor = (n) => LEVELS[n - 1];
