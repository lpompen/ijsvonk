// De 40 banen (spec 1.0 §6, spec 2.0 §1-§3). Puur en deterministisch: alleen mulberry32 met een vast zaad per baan.
import { I, basis } from './config.js';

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
  1021, 1022, 1023, 1024, 1025, 4026, 1027, 1028, 1029, 1030,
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

// Winterdieren lopen heen en weer zoals een wagen: lijn o.s blijft vrij. Tempo (s per ronde) per soort; elk gebied brengt er een bij.
const DIEREN = [['pinguin', 3.4], ['zeehond', 2.8], ['rendier', 2.3], ['ijsbeer', 3.8]];

const vloei = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };
// Deel van de weg van zA naar zB waar de uitwijk precies één lijn is: daar ligt het keuzepunt zK.
let KEUZE = 0.5;
for (let laag = 0, hoog = 1, i = 0; i < 60; i++) {
  KEUZE = (laag + hoog) / 2;
  if (I.routeUit * vloei(KEUZE) < I.lijn) laag = KEUZE; else hoog = KEUZE;
}

// Zover ligt het midden van elke route naast de middellijn (m); route -1 links, +1 rechts. 0 buiten een splitsing.
export function uitwijk(level, z) {
  for (const sp of level.splitsingen ?? []) {
    if (z <= sp.zA || z >= sp.zE) continue;
    return I.routeUit * (z < sp.zB ? vloei((z - sp.zA) / (sp.zB - sp.zA)) : vloei((sp.zE - z) / (sp.zE - sp.zC)));
  }
  return 0;
}

// Factor op de snelheid door de helling: 0,8 op een vlak stuk, 1,3 op een steil stuk, anders 1.
// route 0 = de gewone baan, -1/+1 = alleen die route.
export function tempo(level, z, route = 0) {
  for (const h of level.hellingen ?? []) {
    if (h.route !== route || z <= h.z0 || z >= h.z1) continue;
    return 1 + (h.f - 1) * vloei((z - h.z0) / I.tempoRand) * vloei((h.z1 - z) / I.tempoRand);
  }
  return 1;
}

// Veilige lijn (-1, 0, 1) voor een object, gezien vanaf de huidige lijn (voor de groene pijlen en de bot).
// Lijnen tellen binnen de eigen route. Balk en brede schans zijn volle breedte: daar blijft de lijn gelijk.
export function veiligeLijn(o, huidig) {
  if (o.s) return o.s;
  if (o.lijn !== undefined) return o.lijn; // losse munt en smalle schans: daar moet je heen
  if (o.soort !== 'blok' || !o.lijnen.includes(huidig)) return huidig;
  const vrij = [-1, 0, 1].filter((l) => !o.lijnen.includes(l));
  if (Math.floor(o.z) % 2) vrij.reverse(); // gelijke afstand: om en om links of rechts
  return vrij.sort((a, b) => Math.abs(a - huidig) - Math.abs(b - huidig))[0];
}

const drieOpRij = (rij) => rij.some((s, i) => i > 1 && s === rij[i - 1] && s === rij[i - 2]);
const turboFout = (rij) => rij[0] === 'turbo' || rij.some((s, i) => s === 'turbo' && rij[i + 1] === undefined || (s === 'turbo' && rij[i + 1] === 'turbo'));

// Stuurobjecten (blok, wagen, dier) op de hoofdlijn, de combinatie na een slagboom meegeteld. Hiermee stel je de zwaarte bij.
const stuurAantal = (n, g, r) => (n === 1 ? 1 : 2 + g + Math.floor(r / 4) + (n > 5));

// Racebanen (2.1): één lange baan per gebied uit dezelfde bouwer. [zaad, keer zoveel van alles als baan 6 van dat gebied].
// Vast zaad: elk toestel bouwt exact dezelfde baan. Duur bijstellen (110-130 s voor de bot): het tweede getal.
const RACE = [[7101, 5], [7102, 3.7], [7103, 2.7], [7104, 2.6]];

function maakBaan(n, race) {
  const [zaad, keer] = race ?? [ZAAD[n - 1], 1], maal = (a) => Math.round(a * keer);
  const g = Math.floor((n - 1) / 10);
  const r = (n - 1) % 10;
  const b = basis(g);
  const munten = 3 + g + 1 + (g >= 2) + (r >= 5); // M(n) ligt vast: opgeslagen records hangen eraan
  const balken0 = g < 2 ? 1 : 2, balken = maal(balken0);
  const K = maal(n === 1 ? 0 : g === 0 ? 1 : g === 1 ? 2 : 2 + (r >= 5)); // splitsingen
  const dood = n >= 6 && (g >= 2 || n % 2 === 0); // één ervan loopt dood
  const schansen0 = Math.max(1, 1 + (g >= 2) + (r >= 5) - dood), schansen = maal(schansen0); // gewone schansen; de doodlopende route heeft zijn eigen schans
  const los = maal(munten - balken0 - schansen0 - dood); // losse munten
  const stuur = maal(stuurAantal(n, g, r)) - (n < 4 ? 0 : balken); // vanaf baan 4 brengt elke slagboom zijn eigen blok mee
  const dieren = Math.ceil(stuur / 2), wagens = n < 4 ? 0 : Math.floor((stuur - dieren) / 2);
  const onderweg = maal(Math.min(2, Math.floor((n - 1) / 8))); // turbostroken vóór de eindsprint
  const na = g ? 2.7 : 3.2; // s gewone vaart tussen een turbostrook en het volgende object

  const rnd = mulberry32(zaad);
  const kies = (lijst) => lijst[Math.floor(rnd() * lijst.length)];
  const level = { n, g, r, b, schilden: 1, lanceer: I.lanceer, lengte: 0, objecten: [], turbos: [], munten, splitsingen: [], hellingen: [], balWacht: 0 };

  // Volgorde op de hoofdlijn. Baan 1 laat meteen alles zien: springen, een dier en de schans.
  const kop = n === 1 ? ['balk', 'dier', 'schans'] : n === 3 ? ['balk', 'schans'] : [];
  const over = (soort, aantal) => Array(Math.max(0, aantal - kop.filter((s) => s === soort).length)).fill(soort);
  const rest = [
    ...over(n < 4 ? 'balk' : 'combo', balken),
    ...over('schans', schansen),
    ...over('munt', los - K), // elke splitsing houdt één munt apart voor de gouden route
    ...over('blok', stuur - dieren - wagens),
    ...over('wagen', wagens),
    ...over('dier', dieren),
    ...Array(onderweg).fill('turbo'),
  ];
  let rij;
  do {
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    rij = [...kop, ...rest];
  } while (n > 1 && ((!race && drieOpRij(rij)) || turboFout(rij))); // een lange racerij heeft bijna altijd wel drie dezelfde achter elkaar

  // Ritme: een eigen rij factoren per baan.
  const D = 2.7 - 0.3 * g - 0.03 * r;
  const kort = 1.45 - 0.1 * g, lang = 1.8 - 0.1 * g; // lang: ruimte voor twee lijnwissels van 0,5 s
  let f;
  do f = rij.map(() => kies([0.8, 1, 1.3]));
  while (n >= 4 && new Set(f.slice(1)).size < 2);

  // z na `sec` echte seconden op gewone snelheid bij volle kracht, met het tempo van de hellingen die er al liggen.
  const rijd = (z, sec, route = 0) => {
    for (let nog = sec; nog > 1e-9; nog -= 1 / 60) {
      const dt = Math.min(1 / 60, nog);
      z += b * tempo(level, z + (b * tempo(level, z, route) * dt) / 2, route) * dt;
    }
    return z;
  };

  let eersteDier = true, einde0 = 0; // einde0: tot hier ligt er een helling op de gewone baan
  const dierVan = () => {
    const [dier, P] = eersteDier && n > 1 ? DIEREN[Math.min(3, g + (r > 2))] : n === 1 ? DIEREN[0] : kies(DIEREN.slice(0, g + 2));
    eersteDier = false;
    return { dier, P: P * (1 - 0.04 * g) };
  };
  // Een lijn = de gewone baan of één route. z = laatste object (of het begin), lijn = die van een foutloze speler;
  // blokken staan meestal daarop, zodat sturen echt nodig is. zeker = die lijn is afgedwongen (na een turbostrook niet).
  const lijnVan = (z, route = 0) => ({ z, route, vorige: null, turbo: null, lijn: 0, zeker: true });
  const erbij = (L, o) => {
    if (L.route) o.route = L.route;
    level.objecten.push(o);
    L.lijn = veiligeLijn(o, L.lijn);
    if (o.s || o.lijn !== undefined) L.zeker = true;
    L.z = o.z; L.vorige = o.soort; L.turbo = null;
    return o;
  };

  // Zet het volgende ding op lijn L. Past het niet vóór `eind` (met `rust` seconden erachter), dan gebeurt er niets.
  function plaats(L, soort, fi, eind = Infinity, rust = 0) {
    const { route } = L;
    const zBij = (breed) => {
      let gat = soort === 'turbo' ? (L.vorige === 'schans' ? 2.5 : 1.2) : Math.max(D * fi, L.vorige === 'schans' ? 2.8 : kort);
      if (breed) gat = Math.max(gat, lang);
      if (soort === 'schans') gat = Math.max(gat, 1.6);
      return Math.max(L.vorige === null ? L.z : rijd(L.z, gat, route), L.turbo === null ? 0 : rijd(L.turbo, na, route));
    };
    const staart = soort === 'combo' ? 1.1 : soort === 'schans' ? 1.6 : 0; // hoort er nog bij: het blok na de boom, de vlucht
    if (eind < Infinity && rijd(zBij(soort === 'wagen' || soort === 'dier' || (soort === 'blok' && g >= 1)), staart + rust, route) > eind) return false;

    if (soort === 'turbo') {
      L.turbo = zBij(false);
      level.turbos.push({ id: 0, z: L.turbo, lijn: n === 1 ? 0 : Math.floor(rnd() * 3) - 1, ...(route && { route }) });
      L.zeker = false; // wie de strook pakt, zit daarna op een andere lijn
      return true;
    }
    const o = { id: 0, soort: soort === 'combo' ? 'balk' : soort, z: 0 };
    if (soort === 'blok') {
      const eerste = rnd() < 0.75 ? L.lijn : kies([-1, 0, 1]);
      o.lijnen = [eerste];
      if (g >= 1 && rnd() < 0.4) o.lijnen.push(kies([-1, 0, 1].filter((l) => l !== eerste)));
      o.lijnen.sort((a, c) => a - c);
    } else if (soort === 'wagen') {
      o.s = kies([-1, 1]);
      o.P = 4 - 0.4 * g - 0.05 * r;
    } else if (soort === 'dier') Object.assign(o, dierVan(), { s: kies([-1, 1]) });
    else if (soort === 'munt') o.lijn = kies([-1, 0, 1].filter((l) => l !== L.lijn)); // op een lijn waar je voor moet sturen
    else if (soort === 'schans' && !route) {
      // Steil stuk: anderhalve seconde aanloop en de hele vlucht, nooit over iets heen dat er al ligt. Het eind volgt uit de landing.
      level.hellingen.push({ z0: Math.max(L.z, L.turbo ?? 0, einde0, zBij(false) - 1.5 * b), z1: Infinity, route: 0, f: 1.3 });
    }
    o.z = zBij(!!o.s || o.lijnen?.length === 2);
    if (soort === 'schans' && !route) einde0 = level.hellingen.at(-1).z1 = rijd(o.z, I.schansDuur) + I.tempoRand;
    erbij(L, o);
    if (soort === 'combo') {
      // Springen en meteen sturen: kort na de boom een blok op jouw lijn. Geen dier: waar dat loopt hangt af van
      // de tijd sinds de start (trekkracht, turbo), dus zou stilzitten vaak goed gaan.
      erbij(L, { id: 0, soort: 'blok', z: rijd(o.z, 0.9 + 0.2 * rnd(), route), lijnen: [L.lijn] });
    }
    return true;
  }

  // Splitsing k, met de gouden route gevuld vanaf token i van de hoofdlijn. Geeft het eerste token dat niet meer paste.
  function splits(k, i, H) {
    const goud = rnd() < 0.5 ? -1 : 1, loopDood = k === doodBij, inloop = 2.0 * b; // van zA tot zB
    let zK = H.vorige === null ? H.z + KEUZE * inloop : rijd(H.z, H.vorige === 'schans' ? 2.8 : 1.8);
    if (H.turbo !== null) zK = Math.max(zK, rijd(H.turbo, na));
    zK = Math.max(zK, einde0 + KEUZE * inloop); // geen helling van de gewone baan in een splitsing
    const zA = zK - KEUZE * inloop, zB = zA + inloop;
    // Doodlopend: tot de schans op zD, dan 2 s voor de vlucht naar de andere route.
    const zD = zB + b * (3.4 + 0.8 * rnd()), zC = loopDood ? zD + 2.0 * b : zB + b * (4.4 + 1.4 * rnd()), zE = zC + 1.8 * b;
    const sp = { id: k + 1, zA, zK, zB, zC, zE, dood: loopDood ? goud : 0, goud };
    if (loopDood) sp.zD = zD;
    level.splitsingen.push(sp);
    level.objecten.push({ id: 0, soort: 'splits', z: zK, splits: sp.id });

    // Hellingen: de ene route eerst vlak en dan steil (doodlopend: steil tot over de schans), de andere gelijkmatig of andersom.
    const helling = (route, van, tot, eerst) => {
      const midden = (van + tot) / 2;
      level.hellingen.push({ z0: van, z1: midden, route, f: eerst }, { z0: midden, z1: tot, route, f: eerst < 1 ? 1.3 : 0.8 });
    };
    const vlakEerst = loopDood || rnd() < 0.5 ? goud : -goud;
    if (loopDood) {
      // Op de lip is het tempo nog vol: het steile stuk loopt 8 m door achter de schans.
      const midden = (zB + zD) / 2;
      level.hellingen.push({ z0: zB, z1: midden, route: goud, f: 0.8 }, { z0: midden, z1: zD + I.tempoRand, route: goud, f: 1.3 });
    } else {
      helling(vlakEerst, zB, zC, 0.8);
      if (rnd() < 0.5) helling(-vlakEerst, zB, zC, 1.3);
    }

    // Gouden route: eerst de munt die apart gehouden is, dan wat er van de hoofdlijn past.
    const G = lijnVan(rijd(zK, 1.4 + 0.3 * rnd(), goud), goud);
    const [eind, rust] = loopDood ? [zD, 1.6] : [zC, 0.3];
    plaats(G, 'munt', 1, eind, rust);
    while (i < rij.length && !(loopDood && (rij[i] === 'turbo' || rij[i] === 'schans')) && plaats(G, rij[i], f[i], eind, rust)) i++;
    if (loopDood) erbij(G, { id: 0, soort: 'schans', z: zD, lijn: kies([-1, 0, 1].filter((l) => l !== G.lijn)), over: true });

    // Andere route: alleen hindernissen. Bij een doodlopende splitsing blijft de landingsplek vrij.
    const A = lijnVan(rijd(zK, 1.4 + 0.4 * rnd(), -goud), -goud);
    const soorten = n < 4 ? ['dier', 'blok'] : ['dier', 'blok', 'wagen'];
    for (let m = 0, vorig = ''; m < 2 + (g >= 2); m++) {
      const soort = kies(soorten.filter((s) => s !== vorig));
      if (!plaats(A, soort, kies([0.8, 1, 1.3]), loopDood ? zD + b : zC, loopDood ? 0 : 0.3)) break;
      vorig = soort;
    }

    Object.assign(H, { z: rijd(zE, 1.0), vorige: null, turbo: G.turbo, lijn: G.lijn, zeker: G.zeker });
    return i;
  }

  const doodBij = dood ? Math.floor(rnd() * K) : -1;
  const H = lijnVan(rijd(0, 3.6)); // de lancering haalt hier 0,9 s van af
  let i = 0, vlak = false;
  for (let k = 0; k <= K; k++) {
    const tot = k < K ? Math.max(n === 3 ? 2 : 1, i, Math.round(((k + 1) * rij.length) / (K + 1))) : rij.length;
    for (; i < tot; i++) {
      // Eén vlak stuk van 3 s op de gewone baan: na de eerste splitsing (baan 1: bij het dier), niet vlak voor een schans.
      if (!vlak && k === Math.min(1, K) && (K || i) && !['schans', 'turbo'].includes(rij[i]) && rij[i + 1] !== 'schans') {
        const z0 = Math.max(H.z, H.turbo ?? 0, einde0);
        level.hellingen.push({ z0, z1: (einde0 = z0 + 0.8 * b * 3), route: 0, f: 0.8 });
        vlak = true;
      }
      plaats(H, rij[i], f[i]);
    }
    if (k < K) i = splits(k, i, H);
  }

  // Eindsprint en finish.
  let zt = H.vorige === null ? H.z : rijd(H.z, H.vorige === 'schans' ? 2.5 : 1.2);
  if (H.turbo !== null) zt = Math.max(zt, rijd(H.turbo, na));
  level.turbos.push({ id: 0, z: zt, lijn: n === 1 ? 0 : Math.floor(rnd() * 3) - 1 });
  level.lengte = Math.max(rijd(zt, 2.4), H.vorige === null ? 0 : rijd(H.z, H.vorige === 'schans' ? 3.5 : 3), einde0);
  level.balWacht = Math.max(6, Math.min(14, level.lengte / b / 3)); // 2 tot 3 worpen per baan

  for (const lijst of [level.objecten, level.turbos, level.hellingen]) lijst.sort((a, c) => (a.z ?? a.z0) - (c.z ?? c.z0));
  level.objecten.forEach((o, nr) => { o.id = nr + 1; });
  level.turbos.forEach((t, nr) => { t.id = nr + 1; });
  if (race) Object.assign(level, { n: 41 + g, race: true }); // eigen nummer: geen hints, geen feest, geen record
  return level;
}

export const LEVELS = Array.from({ length: 40 }, (_, i) => maakBaan(i + 1));
export const levelVoor = (n) => LEVELS[n - 1];

// De racebaan van gebied g (0..3); pas gebouwd als iemand gaat racen, daarna steeds hetzelfde object.
const RACEBANEN = [];
export const raceLevel = (g) => (RACEBANEN[g] ??= maakBaan(g * 10 + 6, RACE[g]));
