// Hoofdlus en koppeling: vaste simulatiestap, invoer, beeld, schermen, opslag en geluid.
import { I, TIK } from './config.js';
import { LEVELS, levelVoor, veiligeLijn } from './levels.js';
import { nieuweRit, stapTik, botInvoer, balDoel, opRoute } from './sim.js';
import { kiekje, tussenstand, rustigeTijd } from './tussen.js';
import { maakInvoer } from './invoer.js';
import { maakView } from './view3d.js';
import { maakUi } from './ui.js';
import { laad, bewaar, hoogsteOpen, verwerkWinst } from './opslag.js';
import { SLEEEN, koop, kies } from './winkel.js';
import * as audio from './audio.js';

const DEV = new URLSearchParams(location.search).has('dev');
const GELUID = { vertrek: 'vertrek', sprong: 'afzet', schansvlucht: 'afzet', landing: 'landing', munt: 'munt', saltostart: 'salto', salto: 'munt', pluk: 'munt', worp: 'afzet', raak: 'landing', turbo: 'turbo', schade: 'schade', verlies: 'verlies', winst: 'finish' };
const minderBeweging = matchMedia('(prefers-reduced-motion: reduce)');

let data = laad();
let fase = 'kaart';                 // kaart, winkel, instellingen, rit, pauze
let state = null, vorig = null, acc = 0, laatst = performance.now(), verdiend = 0;
let gebied = 0, sleeNr = 0, akkoord = false, nietBewaard = false, spanning = 0, staand = false;
let view = null, wachtendeWorker = null, wilVerversen = false;
let handmatig = false, botAan = false;   // alleen via ?dev

function slaOp() {
  nietBewaard = !bewaar(data);
  if (nietBewaard) ui.melding('Niet bewaard');
  return !nietBewaard;
}
function menu(naam) {
  fase = naam; acc = 0;
  invoer.wis(); audio.stopAlles(); audio.hervat();
  ui.toon(naam);
}
const toonWinkel = () => ui.winkel(data, SLEEEN[sleeNr], akkoord);
const toonKaart = () => ui.kaart(data, gebied);

// Welk scherm hoort bij de stand van de rit.
function toonRit() {
  const naam = { start: 'start', rijdt: 'rit', uitglijden: 'uit', verlies: 'verlies' }[state.status] ?? (state.level.n === LEVELS.length ? 'feest' : 'winst');
  ui.toon(naam);
}
function begin(n) {
  state = nieuweRit(levelVoor(n)); vorig = null;
  fase = 'rit'; acc = 0; spanning = 0;
  invoer.wis(); audio.stopAlles(); audio.hervat();
  ui.zetUitleg(true); ui.rit(state, false); toonRit();
}
function pauze() {
  if (fase !== 'rit' || !['rijdt', 'uitglijden'].includes(state.status)) return;
  fase = 'pauze'; acc = 0;
  invoer.wis(); audio.pauzeer();
  ui.toon('pauze');
}

const ui = maakUi({
  kaart() { gebied = Math.floor((hoogsteOpen(data) - 1) / 10); menu('kaart'); toonKaart(); },
  gebied(stap) { gebied = Math.max(0, Math.min(3, gebied + stap)); toonKaart(); },
  kies(n) { if (n <= hoogsteOpen(data)) begin(n); },
  speel() { begin(hoogsteOpen(data)); },
  volgende() { begin(Math.min(LEVELS.length, state.level.n + 1)); },
  opnieuw() { begin(state.level.n); },
  pauze,
  verder() { if (fase !== 'pauze') return; fase = 'rit'; acc = 0; invoer.wis(); audio.hervat(); toonRit(); },
  winkel() {
    if (nietBewaard && !slaOp()) return;      // winkel blijft dicht tot opslaan lukt
    sleeNr = SLEEEN.findIndex(s => s.id === data.actief); akkoord = false;
    menu('winkel'); toonWinkel();
  },
  slee(stap) { sleeNr = (sleeNr + stap + SLEEEN.length) % SLEEEN.length; akkoord = false; toonWinkel(); },
  kassa() {
    const { id } = SLEEEN[sleeNr], oud = data;
    if (data.actief === id) return;
    if (data.bezit.includes(id)) data = kies(data, id);
    else {
      const r = koop(data, id);
      if (r.melding !== 'ok') return;
      if (!akkoord) { akkoord = true; toonWinkel(); return; }
      data = r.data;
    }
    akkoord = false;
    if (slaOp()) audio.speel('koop'); else data = oud;   // een koop die niet bewaard is, gaat niet door
    toonWinkel();
  },
  instellingen() { menu('instellingen'); ui.instellingen(data); },
  wissel(naam) { data = { ...data, [naam]: !data[naam] }; pasInstellingenToe(); ui.instellingen(data); slaOp(); },
  nieuweVersie() { if (wachtendeWorker) { wilVerversen = true; wachtendeWorker.postMessage({ type: 'skipWaiting' }); } },
});
const invoer = maakInvoer({
  canvas: ui.canvas, knoppen: ui.knoppen,
  magStart: () => fase === 'rit' && state.status === 'start' && !staand,
  magRijden: () => fase === 'rit' && state.status === 'rijdt' && !staand,
  opPak: () => ui.zetUitleg(false),
});
function pasInstellingenToe() {
  const rustig = data.rustig || minderBeweging.matches;
  audio.zetAan(data.geluid); view?.zetRustig(rustig); ui.zetRustig(rustig);
}

// ── Rit ──
// Eerstvolgende object op de eigen route.
const volgend = s => s.level.objecten.find(o => o.z > s.z && !s.verwerkt.has(o.id) && opRoute(s, o) && !s.verjaagd.has(o.id));
// Een tik op Spring is nu een salto: op de aanloop of in de schansvlucht, één keer per schans.
function saltoKan(s) {
  if (s.status !== 'rijdt') return false;
  if (s.lucht?.soort === 'schans') return !s.saltoGehad;
  const o = volgend(s);
  return o?.soort === 'schans' && o.z - s.z <= I.schansAanloop && !s.saltoWacht && (o.lijn === undefined || o.lijn === s.lijnDoel);
}
function toonHint(s) {
  const o = volgend(s), tijd = o ? (o.z - s.z) / s.v : 9, { n } = s.level;
  if (s.status !== 'rijdt') return;
  const kant = o ? Math.sign(veiligeLijn(o, s.lijnDoel) - s.lijnDoel) : 0;
  if (n === 1 && s.munten === 0 && !s.lucht && o?.soort === 'balk' && tijd <= 0.8 && tijd >= 0.2) ui.hint('Spring!', 'spring');
  else if (n === 1 && s.balKlaar >= 1 && balDoel(s)) ui.hint('Gooi een sneeuwbal!', 'gooi');
  else if (n === 2 && o?.soort === 'splits' && tijd <= 2.6 && !s.lijnDoel) ui.hint('Kies links of rechts!', 'links rechts');
  else if (n === 6 && o?.over && tijd <= 2.6) ui.hint('Pak de schans!', kant > 0 ? 'rechts' : kant < 0 ? 'links' : '');
  else if (n <= 2 && kant && tijd <= 2) ui.hint('Stuur!', kant > 0 ? 'rechts' : 'links');
  else if (n <= 3 && saltoKan(s)) ui.hint('Tik voor een salto!', 'spring');
  else ui.hint('');
}
// Foutloze speler voor ?dev: pakt de turbostroken en gooit sneeuwballen.
const bot = s => ({ ...botInvoer(s, true, true), start: s.status === 'start' ? 1 : null });
function stap() {
  const oud = state.status;
  const druk = invoer.neem();
  vorig = kiekje(state);
  for (const e of stapTik(state, botAan ? bot(state) : druk)) {
    if (GELUID[e.type]) audio.speel(GELUID[e.type]);
    if (e.type === 'vertrek' && state.kracht > 0.6) audio.speel('turbo');
    view?.event(e);
    ui.event(e, state);
    if (e.type === 'winst') {
      const r = verwerkWinst(data, state.level.n, state.munten);
      data = r.data; verdiend = r.verdiend;
      slaOp(); ui.winst(state, verdiend);
    } else if (e.type === 'verlies') ui.verlies(state);
  }
  if (state.status !== oud) { invoer.wis(); toonRit(); }
}
function teken(dt) {
  const slee = data.actief;
  if (fase === 'winkel') view?.teken(state, dt, { modus: 'winkel', slee: SLEEEN[sleeNr].id });
  else if (fase === 'kaart' || fase === 'instellingen') view?.teken(state, dt, { modus: 'kaart', gebied, slee });
  else {
    const trek = invoer.trek(), opStart = state.status === 'start';
    if (opStart) {
      ui.trek(trek);
      const trap = trek >= 1 ? 2 : trek >= I.trekMin / I.trekVol ? 1 : 0;
      if (trap > spanning) audio.speel('span');
      spanning = trap;
    }
    ui.rit(state, saltoKan(state)); toonHint(state);
    view?.teken(handmatig ? state : tussenstand(vorig, state, Math.max(0, acc) / TIK), dt, { modus: opStart ? 'start' : 'rit', trek, slee });
    if (fase === 'rit' && state.status === 'winst' && state.level.n === LEVELS.length) ui.vuurwerk(dt);
  }
}
function beeld(nu) {
  requestAnimationFrame(beeld);
  const dt = rustigeTijd(Math.max(0, (nu - laatst) / 1000));
  laatst = nu;
  if (staand) return;
  if (fase === 'rit' && !handmatig) {
    acc += dt;
    for (let i = 0; i < I.maxStappen && acc >= TIK - 1e-6; i++) { stap(); acc -= TIK; }
    if (acc >= TIK) acc = 0;         // achterstand vervalt
    audio.glij(state.status === 'rijdt' && !state.lucht ? state.v / 28 : 0);
  }
  teken(fase === 'pauze' || (handmatig && fase === 'rit') ? 0 : Math.min(dt, 0.1));
}

// ── Achtergrond, liggende stand, toetsen ──
document.addEventListener('visibilitychange', () => { if (document.hidden) { pauze(); invoer.wis(); } });
window.addEventListener('pagehide', pauze);
window.addEventListener('blur', () => invoer.wis());
function controleerStand() {
  staand = window.innerHeight > window.innerWidth;
  if (staand) { pauze(); invoer.wis(); }
  ui.zetStaand(staand);
}
window.addEventListener('resize', controleerStand);
window.addEventListener('keydown', e => { if (e.key === 'Escape') pauze(); });
// iOS geeft geluid pas vrij na een bewuste tik.
for (const soort of ['pointerup', 'click', 'keydown']) document.addEventListener(soort, () => audio.ontgrendel(), { capture: true });
for (const soort of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(soort, e => e.preventDefault());
minderBeweging.addEventListener('change', pasInstellingenToe);

// ── Start ──
try { view = maakView(ui.canvas); } catch (fout) { console.error(fout); ui.melding('3D werkt niet op dit apparaat'); }
pasInstellingenToe();
gebied = Math.floor((hoogsteOpen(data) - 1) / 10);
ui.toon('kaart'); toonKaart(); controleerStand();
requestAnimationFrame(beeld);

// Een nieuwe versie wordt pas geladen als de speler dat kiest (Instellingen).
if (!DEV && 'serviceWorker' in navigator) {
  const klaar = w => { if (w && navigator.serviceWorker.controller) { wachtendeWorker = w; ui.zetNieuweVersie(); } };
  navigator.serviceWorker.register('sw.js').then(reg => {
    klaar(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed') klaar(w); });
    });
  }).catch(() => { /* offline is een extra */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (wilVerversen) location.reload(); });
}

if (DEV) window.__ijsvonk = {
  kies(n) { handmatig = false; begin(n); },
  staat: () => ({ ...state, verwerkt: [...(state?.verwerkt ?? [])], verjaagd: [...(state?.verjaagd ?? [])], level: state?.level.n, fase, data, info: view?.info() }),
  // Zet de klok stil en loopt precies n stappen, elk met beeld; kies(n) zet de klok weer aan.
  stap(n = 1) { handmatig = true; for (let i = 0; i < n && fase === 'rit'; i++) { stap(); teken(TIK); } },
  start(k = 1) { invoer.lanceer(k); },
  // knop: 'links' | 'rechts' | 'spring' | 'gooi'
  druk(knop) { invoer.druk(`dev-${knop}`, knop); invoer.knopLos(`dev-${knop}`); },
  bot(aan) { botAan = !!aan; },
};
