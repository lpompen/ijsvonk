// Alle effecten als kant-en-klare samples, puur berekend (geen WebAudio). Klanken: hout, sneeuw en belletjes; nooit kale ruis.
export const SAMPLE_RATE = 48000;
export const MAX_STEMMEN = 4;                 // glijlaag + 3 effecten
export const MIX_PIEK = 10 ** (-1 / 20);
const TAU = 2 * Math.PI, NAAD = 0.5;          // s overvloeien in de glijlus

const klem = (v, a, b) => Math.max(a, Math.min(b, v));
function ruisbron(zaad) {
  let a = zaad >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
}
// Zacht op en af: begint en eindigt precies op nul.
const boog = (u) => Math.sin(Math.PI * klem(u, 0, 1)) ** 2;

// Ruis door twee laagdoorlaatfilters en één hoogdoorlaat; hz(t) mag bewegen.
function zucht(uit, { van = 0, duur, hz, laag = 120, sterk, vorm = boog, zaad = 7 }) {
  const r = ruisbron(zaad), begin = Math.round(van * SAMPLE_RATE), n = Math.round(duur * SAMPLE_RATE);
  let a = 0, b = 0, c = 0;
  const kc = 1 - Math.exp(-TAU * laag / SAMPLE_RATE);
  for (let i = 0; i < n && begin + i < uit.length; i++) {
    const t = i / SAMPLE_RATE, k = 1 - Math.exp(-TAU * hz(t / duur) / SAMPLE_RATE);
    a += k * (r() - a); b += k * (a - b); c += kc * (b - c);
    uit[begin + i] += (b - c) * sterk * vorm(t / duur);
  }
}
// Aangeslagen toon met boventonen: hout (kort) of bel (lang).
function tik(uit, { van = 0, hz, naar = hz, val = 0.12, sterk = 1, tonen = [[1, 1]] }) {
  const begin = Math.round(van * SAMPLE_RATE);
  let fase = 0;
  for (let i = begin; i < uit.length; i++) {
    const t = (i - begin) / SAMPLE_RATE;
    fase += TAU * (naar + (hz - naar) * Math.exp(-t / 0.05)) / SAMPLE_RATE;
    let s = 0;
    for (const [veelvoud, deel] of tonen) s += deel * Math.sin(fase * veelvoud) * Math.exp(-t * veelvoud / val);
    uit[i] += s * sterk * Math.min(1, t / 0.004);
  }
}
const BEL = [[1, 1], [2, 0.35], [3.01, 0.12]], HOUT = [[1, 1], [2.7, 0.25]];

const MAAK = {
  // Elastiek dat strakker komt te staan: twee zachte tonen omhoog.
  span(u) { tik(u, { hz: 150, naar: 210, val: 0.09, tonen: HOUT }); tik(u, { van: 0.07, hz: 200, naar: 280, val: 0.08, sterk: 0.7, tonen: HOUT }); },
  // Losschieten: verende plok plus een windvlaag.
  vertrek(u) {
    tik(u, { hz: 420, naar: 130, val: 0.16, tonen: HOUT });
    zucht(u, { van: 0.02, duur: 0.55, hz: (x) => 350 + 900 * boog(x), sterk: 5, zaad: 11 });
  },
  afzet(u) { tik(u, { hz: 210, naar: 390, val: 0.1, sterk: 0.8 }); zucht(u, { duur: 0.22, hz: (x) => 400 + 600 * x, sterk: 2.5, zaad: 12 }); },
  // Zachte plof in de sneeuw.
  landing(u) { tik(u, { hz: 150, naar: 62, val: 0.09 }); zucht(u, { van: 0.005, duur: 0.3, hz: (x) => 900 - 600 * x, sterk: 3, vorm: (x) => boog(Math.sqrt(x)), zaad: 13 }); },
  munt(u) { tik(u, { hz: 988, val: 0.1, sterk: 0.7, tonen: BEL }); tik(u, { van: 0.075, hz: 1319, val: 0.2, tonen: BEL }); },
  // Zwiep die omhoog draait.
  salto(u) {
    zucht(u, { duur: 0.6, hz: (x) => 300 + 1000 * x, sterk: 4, vorm: (x) => boog(x) * (0.65 + 0.35 * Math.sin(TAU * 3 * x)), zaad: 14 });
    for (const [i, hz] of [392, 494, 587].entries()) tik(u, { van: i * 0.11, hz, val: 0.12, sterk: 0.45, tonen: BEL });
  },
  // Turbo: volle windvlaag met een oplopende toon.
  turbo(u) {
    zucht(u, { duur: 0.95, hz: (x) => 260 + 1100 * Math.sqrt(x), sterk: 4.5, vorm: (x) => boog(Math.sqrt(x)), zaad: 15 });
    tik(u, { hz: 180, naar: 540, val: 0.3, sterk: 0.6, tonen: BEL }); tik(u, { van: 0.1, hz: 784, val: 0.2, sterk: 0.3, tonen: BEL });
  },
  // Houten bonk met wat ijssplinters.
  schade(u) {
    tik(u, { hz: 260, naar: 120, val: 0.11, tonen: HOUT });
    for (const [i, hz] of [1830, 2210, 1560].entries()) tik(u, { van: 0.03 + i * 0.045, hz, val: 0.05, sterk: 0.14 });
  },
  verlies(u) { for (const [i, hz] of [392, 330, 262].entries()) tik(u, { van: i * 0.17, hz, naar: hz * 0.985, val: 0.24, tonen: HOUT }); },
  finish(u) { for (const [i, hz] of [523, 659, 784, 1047].entries()) tik(u, { van: i * 0.12, hz, val: i === 3 ? 0.4 : 0.22, sterk: 0.8, tonen: BEL }); },
  koop(u) { tik(u, { hz: 784, val: 0.09, tonen: BEL }); tik(u, { van: 0.08, hz: 1175, val: 0.18, tonen: BEL }); },
  // Slee door sneeuw: donkere, langzaam ademende schuiflaag met zacht gekraak.
  glijden(u) {
    const extra = Math.round(NAAD * SAMPLE_RATE), lang = new Float32Array(u.length + extra), rond = u.length / SAMPLE_RATE;
    zucht(lang, { duur: lang.length / SAMPLE_RATE, hz: () => 420, laag: 90, sterk: 1, vorm: () => 1, zaad: 21 });
    const r = ruisbron(22);
    let korrel = 0, k1 = 0, k2 = 0;
    for (let i = 0; i < lang.length; i++) {
      const t = i / SAMPLE_RATE;
      if (r() > 0.9988) korrel = 0.5 + 0.5 * Math.abs(r());
      korrel *= 0.9965;
      k1 += 0.13 * (r() * korrel - k1); k2 += 0.13 * (k1 - k2);
      lang[i] = lang[i] * (1 + 0.14 * Math.sin(TAU * 2 * t / rond) + 0.09 * Math.sin(TAU * 5 * t / rond + 1)) + k2 * 0.16;
    }
    // Gelijke energie in de naad, zodat de lus niet hoorbaar opnieuw begint.
    for (let i = 0; i < u.length; i++) {
      const x = i / extra;
      u[i] = x < 1 ? lang[i] * Math.sqrt(x) + lang[u.length + i] * Math.sqrt(1 - x) : lang[i];
    }
  },
};
// Naam -> duur (s) en piek (dBFS).
export const EFFECTEN = Object.freeze(Object.fromEntries([
  ['span', 0.32, -17], ['vertrek', 0.65, -12], ['glijden', 6, -21], ['afzet', 0.3, -15], ['landing', 0.4, -13], ['munt', 0.7, -15],
  ['salto', 0.8, -14], ['turbo', 1, -13], ['schade', 0.4, -12], ['verlies', 1.1, -14], ['finish', 1.6, -12], ['koop', 0.6, -15],
].map(([naam, duur, db]) => [naam, Object.freeze({ duur, db })])));

export function renderEffect(naam) {
  if (!Object.hasOwn(EFFECTEN, naam)) throw new RangeError(`Onbekend effect: ${naam}`);
  const { duur, db } = EFFECTEN[naam], uit = new Float32Array(Math.round(duur * SAMPLE_RATE));
  MAAK[naam](uit);
  const staart = Math.round(0.06 * SAMPLE_RATE);
  if (naam !== 'glijden') for (let i = 0; i < staart; i++) uit[uit.length - 1 - i] *= i / staart;
  let piek = 0;
  for (const s of uit) piek = Math.max(piek, Math.abs(s));
  const maat = 10 ** (db / 20) / piek;
  for (let i = 0; i < uit.length; i++) uit[i] *= maat;
  return uit;
}
