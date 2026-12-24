// Alleen niet-muzikale geluidseffecten; frequenties zijn continue glijcurven.
export const SAMPLE_RATE = 48000;
export const MAX_STEMMEN = 4;
export const MIX_PIEK = 10 ** (-1 / 20);
export const EFFECTEN = Object.freeze(Object.fromEntries([
  ['span', .180, -15, 'ruis', 160, 370],
  ['vertrek', .240, -10, 'ruis', 900, 160],
  ['glijden', 2, -24, 'ruis', 650, 650],
  ['afzet', .120, -14, 'ruis', 300, 1000],
  ['landing', .200, -12, 'ruis', 160, 65],
  ['munt', .160, -13, 'sinus', 2200, 1700],
  ['salto', .500, -12, 'ruis', 280, 1900],
  ['schade', .180, -11, 'ruis', 180, 90],
  ['verlies', .420, -11, 'ruis', 500, 60],
  ['finish', .600, -10, 'ruis', 1100, 400],
  ['koop', .100, -15, 'ruis', 1300, 700],
].map(([naam, duur, db, golf, van, naar]) => [naam, Object.freeze({ duur, db, golf, frequenties: Object.freeze([van, naar]) })])));
export const DUREN = Object.freeze(Object.fromEntries(Object.entries(EFFECTEN).map(([naam, p]) => [naam, p.duur])));
export function parameters(naam) {
  if (!Object.hasOwn(EFFECTEN, naam)) throw new RangeError(`Onbekend effect: ${naam}`);
  return EFFECTEN[naam];
}
export function frequentie(naam, tijd) {
  const p = parameters(naam), u = Math.max(0, Math.min(1, tijd / p.duur));
  return p.frequenties[0] + (p.frequenties[1] - p.frequenties[0]) * u;
}
// Pure parameters voor WebAudio, zonder samples of bestanden te genereren.
export function omhulling(naam, tijd) {
  const p = parameters(naam);
  if (tijd < 0 || tijd >= p.duur) return 0;
  return 10 ** (p.db / 20) * Math.max(0, Math.min(1, tijd / .005, (p.duur - tijd) / .030));
}
