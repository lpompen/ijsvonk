// Simulatie (spec §4, §5, §13). Puur: vaste stappen van TIK, geen DOM, geen toeval, geen klok.
import { I, TIK } from './config.js';
import { wagenX } from './levels.js';

const SPRONG = Math.round(I.sprongDuur / TIK);
const SCHANS = Math.round(I.schansDuur / TIK);
const SALTO = Math.round(I.saltoDuur / TIK);
const BUFFER = Math.round(0.15 / TIK); // springdruk vlak voor de landing wordt onthouden

export function nieuweRit(level) {
  return {
    level, status: 'start', stap: 0, t: 0, v: 0, z: 0, x: 0, h: 0, lijnDoel: 0,
    schilden: level.schilden, munten: 0, lucht: null, salto: null, verwerkt: new Set(), turbo: null, einde: null,
    // intern
    kracht: 0, vast: 0, weg: 0, turbosGehad: new Set(),
    wissel: null, stuurWacht: 0, sprongWacht: false, saltoWacht: false, saltoGehad: false, uit: 0,
  };
}

// Contactregel voor één object op het moment van kruisen (x, h, t op de kruising).
export function raakt(o, x, h, t) {
  if (o.soort === 'balk') return h <= I.balkHoogte;
  if (o.soort === 'blok') return h <= I.blokHoogte && o.lijnen.some((l) => Math.abs(x - l * I.lijn) <= I.blokBreedte);
  if (o.soort === 'wagen') return Math.abs(x - wagenX(o, t)) <= I.wagenBreedte;
  if (o.soort === 'dier') return h <= (I.dierHoogte[o.dier] ?? Infinity) && Math.abs(x - wagenX(o, t)) <= I.wagenBreedte;
  return false;
}

// Eerstvolgende schans waarvan de slee op de aanloop staat.
const aanloop = (s) => s.level.objecten.find((o) => o.soort === 'schans' && !s.verwerkt.has(o.id)
  && s.z >= o.z - I.schansAanloop && s.z < o.z);

function wissel(s, richting, meld) {
  const doel = s.lijnDoel + richting;
  if (Math.abs(doel) > 1) return;
  s.wissel = { van: s.lijnDoel, n: 0 };
  s.lijnDoel = doel;
  meld('stuur');
}

function startSprong(s, meld) {
  s.lucht = { soort: 'sprong', u: 0, n: 0 };
  meld('sprong');
}

function startSalto(s, meld) {
  s.salto = { u: 0, n: 0 };
  s.saltoGehad = true;
  meld('saltostart');
}

function land(s, meld) {
  const L = s.lucht;
  if (!L || L.n < (L.soort === 'sprong' ? SPRONG : SCHANS)) return;
  s.lucht = null;
  s.h = 0;
  meld('landing');
  if (s.salto) {
    s.salto = null;
    meld('wiebel');
  }
  if (s.sprongWacht && s.status === 'rijdt') startSprong(s, meld);
  s.sprongWacht = false;
}

function stuur(s, invoer, meld) {
  if (!s.wissel && s.stuurWacht) {
    wissel(s, s.stuurWacht, meld);
    s.stuurWacht = 0;
  }
  const richting = (invoer.rechts ? 1 : 0) - (invoer.links ? 1 : 0);
  if (!richting) return;
  if (s.wissel) s.stuurWacht = richting; // precies één onthouden: de laatste
  else wissel(s, richting, meld);
}

function spring(s, invoer, meld) {
  if (!invoer.spring) return;
  if (s.lucht?.soort === 'schans') {
    if (!s.saltoGehad) startSalto(s, meld);
  } else if (aanloop(s)) s.saltoWacht = true;
  else if (!s.lucht) startSprong(s, meld);
  else if (s.lucht.n >= SPRONG - BUFFER) s.sprongWacht = true;
}

function beweeg(s, meld) {
  if (s.wissel) {
    const w = s.wissel;
    w.n++;
    const u = w.n / I.stuurStappen; // vloeiend op gang en tot stilstand
    s.x = I.lijn * (w.van + (s.lijnDoel - w.van) * u * u * (3 - 2 * u));
    if (w.n >= I.stuurStappen) s.wissel = null;
  }
  const L = s.lucht;
  if (L) {
    const duur = L.soort === 'sprong' ? SPRONG : SCHANS;
    L.n = Math.min(duur, L.n + 1);
    const u = (L.u = L.n / duur);
    s.h = L.soort === 'sprong' ? 4 * I.sprongTop * u * (1 - u) : L.h0 * (1 - u) + 4 * I.schansTop * u * (1 - u);
  } else {
    const o = aanloop(s);
    s.h = o ? (I.schansLip * (s.z - (o.z - I.schansAanloop))) / I.schansAanloop : 0;
  }
  if (s.salto) {
    s.salto.n++;
    s.salto.u = s.salto.n / SALTO;
    if (s.salto.n >= SALTO) {
      s.salto = null;
      s.munten++;
      meld('salto');
    }
  }
}

// Factor op de snelheid: vlot erin (8 stappen), rustig eruit (30 stappen).
function versnelling(s) {
  // de klap van het elastiek loopt langzaam uit
  let f = 1 + s.level.lanceer * s.kracht * Math.max(0, 1 - s.stap / I.lanceerStappen);
  if (s.turbo) {
    const n = ++s.turbo.n;
    s.turbo.u = n / I.turboStappen;
    f += I.turboExtra * Math.min(1, n / 8, (I.turboStappen - n) / 30);
    if (n >= I.turboStappen) s.turbo = null;
  }
  s.v = s.vast * f;
  return f;
}

// Muteert state, geeft de events van deze stap. invoer = {start: null|k, links, rechts, spring} (nieuwe drukken).
export function stapTik(state, invoer = {}) {
  const s = state;
  const events = [];
  const meld = (type, id) => events.push(id === undefined ? { type, z: s.z, x: s.x } : { type, z: s.z, x: s.x, id });
  const eindig = (einde) => {
    s.einde = einde;
    s.status = 'uitglijden';
    meld(einde);
  };

  if (s.status === 'start') {
    if (invoer.start == null) return events;
    const k = Math.min(1, Math.max(I.trekMin / I.trekVol, invoer.start));
    s.v = s.vast = s.level.b * (0.8 + 0.2 * k);
    s.kracht = k;
    s.v *= 1 + s.level.lanceer * k;
    s.status = 'rijdt';
    meld('vertrek');
    return events;
  }
  if (s.status === 'winst' || s.status === 'verlies') return events;

  s.stap++;
  s.t = s.stap * TIK;

  // 1 invoer
  land(s, meld);
  if (s.status === 'rijdt') {
    stuur(s, invoer, meld);
    spring(s, invoer, meld);
  }

  // 2 z, x, h
  const oudZ = s.z;
  const oudX = s.x;
  const oudH = s.h;
  if (s.status === 'rijdt') {
    s.weg += versnelling(s); // in stappen op gewone snelheid
    s.z = s.vast * s.weg * TIK;
  } else s.z += s.v * TIK * (1 - s.uit / I.uitslagStappen);
  beweeg(s, meld);

  if (s.status === 'uitglijden') {
    if (++s.uit >= I.uitslagStappen) s.status = s.einde;
    return events;
  }

  for (const t of s.level.turbos) {
    if (t.z <= oudZ || t.z > s.z || s.turbosGehad.has(t.id)) continue;
    s.turbosGehad.add(t.id);
    if (s.h > 0.3 || Math.abs(s.x - t.lijn * I.lijn) > I.turboBreedte) continue;
    s.turbo = { n: 0, u: 0 };
    meld('turbo', t.id);
  }

  // 3 + 4: wagens en gekruiste objecten in z-volgorde
  for (const o of s.level.objecten) {
    if (o.z > s.z) break;
    if (o.z <= oudZ || s.verwerkt.has(o.id)) continue;
    s.verwerkt.add(o.id);
    const f = (o.z - oudZ) / (s.z - oudZ);
    if (o.soort === 'schans') {
      // Op de lip begint altijd de schansvlucht, ook uit een gewone sprong.
      const h0 = Math.max(s.h, I.schansLip);
      s.lucht = { soort: 'schans', u: 0, n: 0, h0 };
      s.h = h0;
      s.sprongWacht = false;
      s.saltoGehad = false;
      meld('schansvlucht', o.id);
      if (s.saltoWacht) startSalto(s, meld);
      s.saltoWacht = false;
    } else if (raakt(o, oudX + (s.x - oudX) * f, oudH + (s.h - oudH) * f, s.t - TIK * (1 - f))) {
      s.schilden--;
      meld('schade', o.id);
      if (s.schilden <= 0) {
        eindig('verlies');
        return events;
      }
    } else if (o.soort === 'balk') {
      s.munten++;
      meld('munt', o.id);
    }
  }

  // 5 finish
  if (s.z >= s.level.lengte) eindig('winst');
  return events;
}
