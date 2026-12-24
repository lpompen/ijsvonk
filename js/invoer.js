// Invoer (spec 1.0 §4, 2.0 §5). maakKern is de pure logica (ontwerp-pt, testbaar in node); maakInvoer koppelt die aan de DOM.
// De regels voor sturen tijdens een wissel en voor springen in de lucht staan in sim.js; hier alleen: welke nieuwe druk is er.
import { I } from './config.js';

export const VLAK = Object.freeze({ b: 1080, h: 810 });          // ontwerpvlak
export const PAK = Object.freeze({ b: 260, h: 200 });            // pakvlak rond de slee
export const SLEE = Object.freeze({ x: 0.5, y: 0.73 });          // plek van de slee in beeld bij de start (deel van het scherm)

export const schaalVan = (breed, hoog) => Math.min(breed / VLAK.b, hoog / VLAK.h) || 1;
export const kracht = afstand => Math.min(1, Math.max(0, afstand) / I.trekVol);
export const opSlee = (dx, dy) => Math.abs(dx) <= PAK.b / 2 && Math.abs(dy) <= PAK.h / 2;

const TOETS = { ArrowLeft: 'links', ArrowRight: 'rechts', ArrowUp: 'spring', ' ': 'spring', ArrowDown: 'gooi', b: 'gooi', B: 'gooi' };

export function maakKern() {
  let trekVinger = null, beginY = 0, afstand = 0, start = null;
  const druk = { links: false, rechts: false, spring: false, gooi: false };
  const leeg = () => { druk.links = druk.rechts = druk.spring = druk.gooi = false; };
  const vingers = new Set();       // vingers die al een knop gaven: pas na loslaten opnieuw
  const laatKoordLos = () => { trekVinger = null; afstand = 0; };
  return {
    // dx, dy: afstand tot de slee; y: hoogte op het scherm. Alles in ontwerp-pt.
    pak(vinger, dx, dy, y) {
      if (trekVinger !== null || !opSlee(dx, dy)) return false;
      trekVinger = vinger; beginY = y; afstand = 0;
      return true;
    },
    beweeg(vinger, y) { if (vinger === trekVinger) afstand = y - beginY; },
    laatLos(vinger) {
      if (vinger !== trekVinger) return;
      if (afstand >= I.trekMin) start = kracht(afstand);
      laatKoordLos();
    },
    annuleer(vinger) { if (vinger === trekVinger) laatKoordLos(); },
    druk(vinger, knop) {
      if (vingers.has(vinger)) return false;
      vingers.add(vinger); druk[knop] = true;
      return true;
    },
    knopLos(vinger) { vingers.delete(vinger); },
    // Toetsenbord: spatie op de start = volle kracht. true als het een speltoets is.
    toets(naam, herhaling, opStart) {
      const knop = TOETS[naam];
      if (!knop) return false;
      if (herhaling) return true;
      if (!opStart) druk[knop] = true;
      else if (naam === ' ') { laatKoordLos(); start = 1; }
      return true;
    },
    lanceer(k) { laatKoordLos(); start = k; },
    trek: () => kracht(afstand),
    // Geeft de nieuwe drukken voor precies één simulatiestap en wist ze.
    neem() {
      const uit = { start, ...druk };
      start = null; leeg();
      return uit;
    },
    wis() { laatKoordLos(); start = null; vingers.clear(); leeg(); },
  };
}

// knoppen: {links, rechts, spring, gooi}; magStart/magRijden: () => boolean; opPak: () => void.
export function maakInvoer({ canvas, knoppen, magStart, magRijden, opPak }) {
  const kern = maakKern();
  const schaal = () => schaalVan(window.innerWidth, window.innerHeight);
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!magStart()) return;
    const s = schaal();
    const dx = (e.clientX - window.innerWidth * SLEE.x) / s, dy = (e.clientY - window.innerHeight * SLEE.y) / s;
    if (!kern.pak(e.pointerId, dx, dy, e.clientY / s)) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* zonder capture werkt het ook */ }
    opPak();
  });
  canvas.addEventListener('pointermove', e => kern.beweeg(e.pointerId, e.clientY / schaal()));
  canvas.addEventListener('pointerup', e => { kern.beweeg(e.pointerId, e.clientY / schaal()); kern.laatLos(e.pointerId); });
  for (const soort of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(soort, e => kern.annuleer(e.pointerId));

  for (const [naam, el] of Object.entries(knoppen)) el.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (magRijden() && kern.druk(e.pointerId, naam)) el.classList.add('in');
  });
  // Op het venster: een knop kan verdwijnen terwijl de vinger er nog op staat.
  for (const soort of ['pointerup', 'pointercancel']) window.addEventListener(soort, e => {
    kern.knopLos(e.pointerId);
    for (const el of Object.values(knoppen)) if (el.contains(e.target)) el.classList.remove('in');
  });
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !(magStart() || magRijden())) return;
    if (kern.toets(e.key, e.repeat, magStart())) e.preventDefault();
  });
  return {
    ...kern,
    wis() { kern.wis(); for (const el of Object.values(knoppen)) el.classList.remove('in'); },
  };
}
