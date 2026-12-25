// Samen racen (2.1), puur deel: geen browser en geen PeerJS, dus met node te testen. Plekken in de wachtkamer,
// berichten, de stand van alle spelers, de uitslag en vloeiende plekken tussen twee ontvangen standen.
//
// Berichten (JSON):
//   gast -> gastheer   { t: 'hallo' } · { t: 'stand', s: [z, x, h, route, toestand] } · { t: 'klaar', stappen }
//   gastheer -> gast   { t: 'lobby', jij, spelers, gebied, toon } · { t: 'vol' } · { t: 'start', jij, spelers, gebied }
//                      { t: 'S', s: { <plek>: [z, x, h, route, toestand, stappen] } }   (iedereen, ~10x per seconde)
// plek 0 = gastheer, 1..3 = gasten. stappen = eigen racetijd in simulatiestappen (null zolang iemand nog rijdt).
export const MAX_SPELERS = 4;
export const KLEUREN = ['#ff7a1a', '#2f8bff', '#37d27a', '#ff4f86']; // per plek: slee en jas van die speler
export const naamVan = (plek) => `Speler ${plek + 1}`;
const TOESTANDEN = ['start', 'rijdt', 'straf', 'klaar'];

// Gastheer: wie zit op welke plek. sleutel = de verbinding van die gast. Een vijfde speler krijgt plek 0 = geweigerd.
export function maakKamer() {
  const plek = new Map();
  return {
    erbij(sleutel) {
      if (plek.has(sleutel)) return plek.get(sleutel);
      const bezet = [...plek.values()], vrij = [1, 2, 3].find((i) => !bezet.includes(i)) ?? 0;
      if (vrij) plek.set(sleutel, vrij);
      return vrij;
    },
    weg(sleutel) { const i = plek.get(sleutel) ?? 0; plek.delete(sleutel); return i; },
    plekVan: (sleutel) => plek.get(sleutel) ?? 0,
    spelers: () => [0, ...plek.values()].sort((a, b) => a - b),
    leeg() { plek.clear(); },
  };
}

const rond = (v) => Math.round(v * 100) / 100;
// De eigen stand uit de simulatie, klaar om te versturen.
export const standVan = (s) => [rond(s.z), rond(s.x), rond(s.h), s.route,
  s.status === 'start' ? 'start' : s.einde === 'winst' || s.status === 'winst' ? 'klaar' : s.straf ? 'straf' : 'rijdt'];
// Wat van een ander toestel komt, eerst keuren.
export const geldigeStand = (a) => Array.isArray(a) && a.length >= 5 && a.slice(0, 3).every(Number.isFinite)
  && [-1, 0, 1].includes(a[3]) && TOESTANDEN.includes(a[4]);
export const geldigeTijd = (n) => Number.isInteger(n) && n > 0 && n < 1e6;
export const tijdTekst = (stappen) => `${(stappen / 60).toFixed(1).replace('.', ',')} s`;

// De race zoals één toestel hem ziet. ik = eigen plek, spelers = plekken die meedoen. Tijden `nu` en `begin` in ms
// (voor het beeld en om te merken dat iemand niets meer laat horen).
export function maakRace(ik, spelers, begin = 0) {
  const stand = new Map(); // plek -> { z, x, h, route, toestand, stappen, van: {z, x, h}, t0, t1, weg }
  for (const p of spelers) stand.set(p, { z: 0, x: 0, h: 0, route: 0, toestand: 'start', stappen: null, van: null, t0: 0, t1: 0, weg: false });

  function zet(plek, a, nu = 0) {
    const q = stand.get(plek);
    if (!q || !geldigeStand(a)) return;
    q.van = { z: q.z, x: q.x, h: q.h }; q.t0 = q.t1; q.t1 = nu;
    [q.z, q.x, q.h, q.route, q.toestand] = a;
    if (geldigeTijd(a[5])) q.stappen ??= a[5];
  }
  function klaar(plek, stappen) {
    const q = stand.get(plek);
    if (q && geldigeTijd(stappen)) { q.stappen ??= stappen; q.toestand = 'klaar'; }
  }
  // Weggevallen: wie al binnen was houdt zijn plaats in de uitslag, de rest verdwijnt uit de race.
  function weg(plek) {
    const q = stand.get(plek);
    if (!q || plek === ik) return;
    if (q.stappen === null) stand.delete(plek); else q.weg = true;
  }
  const rij = () => [...stand].map(([plek, q]) => ({ plek, ...q }));

  return {
    ik, zet, klaar, weg,
    // Gastheer weg: de eigen race rijd je uit, de anderen zie je niet meer.
    alleen() { for (const p of [...stand.keys()]) weg(p); },
    // Gastheer: de stand van iedereen, om door te sturen.
    pakket: () => ({ t: 'S', s: Object.fromEntries(rij().map((q) => [q.plek, [q.z, q.x, q.h, q.route, q.toestand, q.stappen]])) }),
    // Gast: pakket van de gastheer. Wie er niet meer in staat, is weggevallen. De eigen stand komt uit de eigen simulatie.
    ontvang(msg, nu = 0) {
      if (!msg || msg.t !== 'S' || !msg.s || typeof msg.s !== 'object') return;
      for (const p of [...stand.keys()]) if (p !== ik && !Object.hasOwn(msg.s, p)) weg(p);
      // Dezelfde stand nog eens (de gastheer zond net voordat de nieuwe binnenkwam) overslaan: anders staat die slee 0,1 s stil.
      for (const [p, a] of Object.entries(msg.s)) if (+p !== ik && !(a?.[4] === 'rijdt' && a[0] === stand.get(+p)?.z)) zet(+p, a, nu);
    },
    // Uitslag: wie binnen is op eigen racetijd (eerlijk bij vertraging), daarna wie nog rijdt op afstand.
    uitslag() {
      const r = rij().sort((a, b) => (a.stappen === null) - (b.stappen === null) || (a.stappen ?? 0) - (b.stappen ?? 0) || b.z - a.z || a.plek - b.plek);
      return r.map((q, i) => ({ plaats: i + 1, plek: q.plek, naam: naamVan(q.plek), stappen: q.stappen, ik: q.plek === ik }));
    },
    // Tijdens de rit: { plaats, van } op afstand; wie al binnen is, ligt voor.
    plaats() {
      const mij = stand.get(ik), r = rij();
      const voor = r.filter((q) => q.plek !== ik && (mij.stappen === null ? q.stappen !== null || q.z > mij.z : q.stappen !== null && q.stappen < mij.stappen));
      return { plaats: voor.length + 1, van: r.length };
    },
    allenKlaar: () => rij().every((q) => q.stappen !== null),
    // Gastheer: wie nog rijdt maar al `ms` niets liet horen. Een dichtgeklapt tabblad of slapend toestel sluit de
    // verbinding niet netjes af; zonder dit wacht de uitslag eeuwig op hem.
    stil: (nu, ms) => rij().filter((q) => q.plek !== ik && q.stappen === null && nu - Math.max(q.t1, begin) > ms).map((q) => q.plek),
    // De anderen voor het beeld: vloeiend van de vorige ontvangen stand naar de laatste, hooguit een halve stap vooruit geschat.
    beeld(nu) {
      return rij().filter((q) => q.plek !== ik && !q.weg).map((q) => {
        const f = q.van && q.t1 > q.t0 ? Math.min(1.5, (nu - q.t1) / Math.max(50, q.t1 - q.t0)) : 1;
        const mix = (a, b) => (q.van ? a + (b - a) * f : b);
        // Iedereen vertrekt in de simulatie vanaf dezelfde plek; in beeld staan de anderen de eerste 40 m naast je, niet in je.
        const z = mix(q.van?.z, q.z), naast = (q.plek - ik) * 1.3 * Math.max(0, 1 - z / 40);
        return { plek: q.plek, z, x: mix(q.van?.x, q.x) + naast, h: Math.max(0, mix(q.van?.h, q.h)), route: q.route, toestand: q.toestand };
      });
    },
  };
}
