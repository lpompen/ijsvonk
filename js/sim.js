// Simulatie (spec 1.0 §4, §5, §13; spec 2.0 §4). Puur: vaste stappen van TIK, geen DOM, geen toeval, geen klok.
import { I, TIK } from './config.js';
import { wagenX, uitwijk, tempo, veiligeLijn } from './levels.js';

const SPRONG = Math.round(I.sprongDuur / TIK);
const SCHANS = Math.round(I.schansDuur / TIK);
const SALTO = Math.round(I.saltoDuur / TIK);
const BAL = Math.round(I.balVlucht / TIK);
const BUFFER = Math.round(0.15 / TIK); // springdruk vlak voor de landing wordt onthouden
const vloei = (u) => u * u * (3 - 2 * u);

// race (2.1): een botsing is geen einde maar kost STRAF stappen stilliggen (straf telt af), daarna VEILIG stappen onkwetsbaar.
export const STRAF = Math.round(2 / TIK), VEILIG = Math.round(1 / TIK);

export function nieuweRit(level, { race = false } = {}) {
  return {
    race, straf: 0, veilig: 0,
    level, status: 'start', stap: 0, t: 0, v: 0, z: 0, x: 0, h: 0, lijnDoel: 0, route: 0,
    schilden: level.schilden, munten: 0, lucht: null, salto: null, verwerkt: new Set(), turbo: null, einde: null,
    verjaagd: new Set(), bal: null, balKlaar: 1,
    // 2.2: null, of zodra de slee in een kloof valt { id, z, x, u }: de kloof, de plek van de val (x t.o.v. de middellijn) en
    // de voortgang u 0..1 over I.valStappen. Tijdens de val zakt h onder nul (tot -I.valDiepte); daarna is de status 'verlies'.
    val: null,
    // intern; lx = dwarspositie binnen de eigen route (x zonder de uitwijk)
    lx: 0, kracht: 0, vast: 0, weg: 0, turbosGehad: new Set(),
    wissel: null, stuurWacht: 0, sprongWacht: false, saltoWacht: false, saltoGehad: false, uit: 0,
  };
}

// Contactregel voor één object op het moment van kruisen (x binnen de eigen route, h, t op de kruising).
export function raakt(o, x, h, t) {
  if (o.soort === 'balk') return h <= I.balkHoogte;
  if (o.soort === 'blok') return h <= I.blokHoogte && o.lijnen.some((l) => Math.abs(x - l * I.lijn) <= I.blokBreedte);
  if (o.soort === 'wagen') return Math.abs(x - wagenX(o, t)) <= I.wagenBreedte;
  if (o.soort === 'dier') return h <= (I.dierHoogte[o.dier] ?? Infinity) && Math.abs(x - wagenX(o, t)) <= I.wagenBreedte;
  return false;
}

// Staat dit object (of deze turbostrook) op de route van de slee? Zonder `route` staat het op de gewone baan.
export const opRoute = (s, o) => !o.route || o.route === s.route;

// Het dier waar een sneeuwbal nu heen zou vliegen: het eerstvolgende op de eigen route, 0,25 tot 2,2 s vooruit.
export function balDoel(s) {
  const o = s.level.objecten.find((q) => q.soort === 'dier' && q.z > s.z && opRoute(s, q) && !s.verwerkt.has(q.id) && !s.verjaagd.has(q.id));
  const tijd = o ? (o.z - s.z) / s.v : -1;
  return tijd >= I.balVan && tijd <= I.balTot ? o : undefined;
}

const opLijn = (x, lijn) => Math.abs(x - lijn * I.lijn) <= I.smal;

// Kloven (2.2, spec §3). Baan 1-40 en de racebanen hebben er geen.
const klovenVan = new WeakMap();
function kloven(level) {
  let lijst = klovenVan.get(level);
  if (!lijst) klovenVan.set(level, (lijst = level.objecten.filter((o) => o.soort === 'kloof')));
  return lijst;
}
// De kloof op de eigen route waar de slee nu in of boven is (z binnen de kloof), of undefined.
const kloofBij = (s) => kloven(s.level).find((o) => s.z >= o.z && s.z <= o.z + o.lang && opRoute(s, o));
// De kloof waar de slee in ligt als hij nu op de grond staat: niet op de brug. Tijdens een lijnwissel telt de werkelijke x.
export function kloofOnder(s) {
  const o = kloofBij(s);
  return o && !(o.brug !== undefined && opLijn(s.lx, o.brug)) ? o : undefined;
}
// Eerstvolgende schans waarvan de slee op de aanloop staat (een smalle schans alleen op zijn eigen lijn).
const aanloop = (s) => s.level.objecten.find((o) => o.soort === 'schans' && !s.verwerkt.has(o.id) && opRoute(s, o)
  && s.z >= o.z - I.schansAanloop && s.z < o.z && (o.lijn === undefined || opLijn(s.lx, o.lijn)));

// x t.o.v. de middellijn. In de vlucht naar de andere route schuift de slee vloeiend van de oude kant (lucht.over) naar de nieuwe.
function zetX(s) {
  const L = s.lucht, kant = L?.over ? L.over * (1 - 2 * vloei(L.u)) : s.route;
  s.x = kant * uitwijk(s.level, s.z) + s.lx;
}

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
  if (s.sprongWacht && s.status === 'rijdt' && !kloofOnder(s)) startSprong(s, meld); // landen in een kloof is vallen, niet doorstuiteren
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

// Sneeuwbal: alleen met een geladen bal. Zonder dier in bereik gebeurt er niets en blijft de bal geladen.
function gooi(s, invoer, meld) {
  if (!invoer.gooi || s.balKlaar < 1) return;
  const doel = balDoel(s);
  if (!doel) return meld('mis');
  s.bal = { id: doel.id, u: 0, n: 0 };
  s.balKlaar = 0;
  meld('worp', doel.id);
}

function beweeg(s, meld) {
  if (s.wissel) {
    const w = s.wissel;
    w.n++;
    const u = w.n / I.stuurStappen; // vloeiend op gang en tot stilstand
    s.lx = I.lijn * (w.van + (s.lijnDoel - w.van) * vloei(u));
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
  if (s.bal) {
    s.bal.u = ++s.bal.n / BAL;
    if (s.bal.n >= BAL) { // raak: het dier is weg (was de slee er al langs, dan gold de gewone botsing)
      s.verjaagd.add(s.bal.id);
      meld('raak', s.bal.id);
      s.bal = null;
    }
  }
  if (s.balKlaar < 1) s.balKlaar = Math.min(1, s.balKlaar + TIK / (s.level.balWacht ?? 10));
  zetX(s);
}

// Factor op de snelheid: vlot erin (8 stappen), rustig eruit (30 stappen), maal het tempo van de helling.
function versnelling(s) {
  // de klap van het elastiek loopt langzaam uit
  let f = 1 + s.level.lanceer * s.kracht * Math.max(0, 1 - s.stap / I.lanceerStappen);
  if (s.turbo) {
    const n = ++s.turbo.n;
    s.turbo.u = n / I.turboStappen;
    f += I.turboExtra * Math.min(1, n / 8, (I.turboStappen - n) / 30);
    if (n >= I.turboStappen) s.turbo = null;
  }
  // In de vlucht naar de andere route loopt het tempo van de lip (f0) vloeiend over in dat van de nieuwe route.
  const L = s.lucht, hier = tempo(s.level, s.z, s.route);
  f *= L?.over ? L.f0 + (hier - L.f0) * vloei(L.u) : hier;
  s.v = s.vast * f;
  return f;
}

// Muteert state, geeft de events van deze stap. invoer = {start: null|k, links, rechts, spring, gooi} (nieuwe drukken).
export function stapTik(state, invoer = {}) {
  const s = state;
  const events = [];
  const meld = (type, id) => events.push(id === undefined ? { type, z: s.z, x: s.x } : { type, z: s.z, x: s.x, id });
  const eindig = (einde) => {
    s.einde = einde;
    s.status = 'uitglijden';
    meld(einde);
  };
  // true = dit was het laatste schild: de rit is verloren
  const schade = (id) => {
    if (s.race) { // tijdstraf: de slee ligt stil op de grond; wat hierna komt (gouden route, vlucht over het bos) geldt gewoon
      if (s.veilig) return false;
      s.straf = STRAF; s.veilig = VEILIG;
      s.v = 0; s.h = 0; s.lucht = s.salto = null; s.sprongWacht = s.saltoWacht = false;
      meld('schade', id);
      return false;
    }
    s.schilden--;
    meld('schade', id);
    if (s.schilden > 0) return false;
    eindig('verlies');
    return true;
  };
  // Valregel (2.2): op de grond in een kloof en niet op de brug = vallen. Eén leven: schild of turbo redden niet.
  const valt = () => {
    const o = s.status === 'rijdt' && !s.lucht && kloofOnder(s);
    if (!o) return false;
    s.val = { id: o.id, z: s.z, x: s.x, u: 0 };
    s.wissel = s.salto = null; s.stuurWacht = 0;
    meld('val', o.id);
    eindig('verlies');
    return true;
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
  if (s.straf) { // de klok loopt door, de slee niet
    s.straf--;
    return events;
  }
  if (s.veilig) s.veilig--;

  // 1 invoer
  land(s, meld);
  if (valt()) return events; // geland in een kloof: een springdruk op hetzelfde moment redt niet
  if (s.status === 'rijdt') {
    stuur(s, invoer, meld);
    spring(s, invoer, meld);
    gooi(s, invoer, meld);
  }

  // 2 z, x, h
  const oudZ = s.z;
  const oudX = s.lx;
  const oudH = s.h;
  if (s.status === 'rijdt') {
    s.weg += versnelling(s); // in stappen op gewone snelheid
    s.z = s.vast * s.weg * TIK;
  } else s.z += s.v * TIK * Math.max(0, 1 - s.uit / (s.val ? I.valStappen : I.uitslagStappen));
  beweeg(s, meld);

  if (s.status === 'uitglijden') {
    const V = s.val;
    if (V) { // vallen: nog een stukje vooruit, maar niet door de overkant van de kloof heen; de slee zakt weg
      const o = kloven(s.level).find((q) => q.id === V.id);
      s.z = Math.max(V.z, Math.min(s.z, o.z + o.lang - 1));
      V.u = Math.min(1, (s.uit + 1) / I.valStappen);
      s.h = -I.valDiepte * V.u * V.u;
      zetX(s);
    }
    if (++s.uit >= (V ? I.valStappen : I.uitslagStappen)) s.status = s.einde;
    return events;
  }

  for (const t of s.level.turbos) {
    if (t.z <= oudZ || t.z > s.z || s.turbosGehad.has(t.id) || !opRoute(s, t)) continue;
    s.turbosGehad.add(t.id);
    if (s.h > 0.3 || Math.abs(s.lx - t.lijn * I.lijn) > I.turboBreedte) continue;
    s.turbo = { n: 0, u: 0 };
    meld('turbo', t.id);
  }

  // 3 + 4: wagens en gekruiste objecten in z-volgorde; wat op de andere route staat, telt niet,
  // en in de vlucht naar de andere route hangt de slee boven het bos: daar raakt hij niets
  for (const o of s.level.objecten) {
    if (o.z > s.z) break;
    if (o.z <= oudZ || s.verwerkt.has(o.id) || !opRoute(s, o) || s.lucht?.over) continue;
    s.verwerkt.add(o.id);
    const f = (o.z - oudZ) / (s.z - oudZ);
    const x = oudX + (s.lx - oudX) * f, h = oudH + (s.h - oudH) * f;
    if (o.soort === 'splits') {
      // Keuzepunt: de lijn waar je heen stuurt kiest de route en is daar de middelste lijn. In het midden: tegen de bomen.
      if (!s.lijnDoel && schade(o.id)) return events;
      const kant = s.lijnDoel || s.level.splitsingen.find((q) => q.id === o.splits).goud;
      s.route = kant;
      s.lijnDoel -= kant;
      s.lx -= kant * I.lijn;
      if (s.wissel) s.wissel.van -= kant;
      zetX(s);
      meld('splits', o.id);
    } else if (o.soort === 'munt') {
      if (opLijn(x, o.lijn) && h <= I.muntHoogte) {
        s.munten++;
        meld('pluk', o.id);
      }
    } else if (o.soort === 'schans') {
      const ernaast = o.lijn !== undefined && !opLijn(x, o.lijn);
      if (ernaast && !o.over) continue; // naast een smalle schans gebeurt er niets
      if (ernaast && schade(o.id)) return events; // de doodlopende route eindigt hier; met een schild over vlieg je toch mee
      // Op de lip begint altijd de schansvlucht, ook uit een gewone sprong.
      const h0 = Math.max(s.h, I.schansLip);
      s.lucht = { soort: 'schans', u: 0, n: 0, h0 };
      s.h = h0;
      s.sprongWacht = false;
      s.saltoGehad = false;
      meld('schansvlucht', o.id);
      if (o.over) {
        Object.assign(s.lucht, { over: s.route, f0: tempo(s.level, o.z, s.route) });
        s.route = -s.route;
        meld('over', o.id);
      }
      if (s.saltoWacht) startSalto(s, meld);
      s.saltoWacht = false;
    } else if (!s.verjaagd.has(o.id) && raakt(o, x, h, s.t - TIK * (1 - f))) {
      if (schade(o.id)) return events;
    } else if (o.soort === 'balk') {
      s.munten++;
      meld('munt', o.id);
    }
  }
  if (valt()) return events;
  // Samenkomst: voorbij zE is er weer één baan; de lijn blijft dezelfde.
  if (s.route && uitwijk(s.level, s.z) === 0) s.route = 0;

  // 5 finish
  if (s.z >= s.level.lengte) eindig('winst');
  return events;
}

// Foutloze speler, voor de tests en voor ?dev: de drukken voor deze stap. Kiest bij elke splitsing de gouden route.
export function botInvoer(s, metTurbo = false, metBal = false) {
  const invoer = {};
  const open = s.level.objecten.filter((o) => o.z > s.z && !s.verwerkt.has(o.id) && opRoute(s, o) && !s.verjaagd.has(o.id));
  const stuurDoel = open.find((o) => o.s || o.lijn !== undefined || o.brug !== undefined || o.soort === 'blok' || o.soort === 'splits');
  const turbo = metTurbo && s.level.turbos.find((t) => t.z > s.z && opRoute(s, t));
  const eerstTurbo = turbo && !(open[0] && open[0].z < turbo.z);
  // Op een brug wordt niet gestuurd: eerst eraf.
  if ((stuurDoel || eerstTurbo) && !s.wissel && kloofBij(s)?.brug === undefined) {
    const lijn = eerstTurbo ? turbo.lijn
      : stuurDoel.soort === 'splits' ? s.level.splitsingen.find((q) => q.id === stuurDoel.splits).goud : veiligeLijn(stuurDoel, s.lijnDoel);
    if (lijn > s.lijnDoel) invoer.rechts = true;
    if (lijn < s.lijnDoel) invoer.links = true;
  }
  const eerst = open[0];
  if (s.lucht?.soort === 'schans') invoer.spring = !s.saltoGehad;
  else if (eerst?.soort === 'balk' && !s.lucht && (eerst.z - s.z) / s.v <= 0.5) invoer.spring = true;
  // Kloof zonder brug: afzetten in het midden van het sprongvenster, dan ligt de landing even ver achter de kloof als de afzet ervoor.
  else if (eerst?.soort === 'kloof' && eerst.brug === undefined && !s.lucht && eerst.z - s.z <= (s.v * I.sprongDuur - eerst.lang) / 2) invoer.spring = true;
  if (metBal && s.balKlaar >= 1 && balDoel(s)) invoer.gooi = true;
  return invoer;
}
