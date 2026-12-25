// Volgcamera (spec §8). Puur: geeft positie, kijkpunt (wereld) en verticale beeldhoek (graden).
import { naarWereld } from './baan.js';
import { uitwijk } from './levels.js';
import { I } from './config.js';

const ACHTER = 7;
const BOVEN = 3.4;
const VOORUIT = 14;
const HOEK = 60;
const SCHUDDUUR = 0.25;
const OVER = 2; // m: zoveel hoger hangt de camera in de vlucht naar de andere route: boven de wand en met de landingsplek in beeld

const grond = {};

export function nieuweCamera() {
  return {
    positie: { x: 0, y: BOVEN, z: ACHTER }, kijkpunt: { x: 0, y: 0, z: -VOORUIT }, beeldhoek: HOEK,
    x: 0, h: 0, terug: 0, extra: 0, schud: 0, schilden: null, weg: false, kijk: 0, staart: 0, over: 0,
  };
}

// Werkt cam bij en geeft hem terug. opties.rustig: geen schudden, geen extra beeldhoek, trager volgen.
export function stapCamera(cam, state, dt, { rustig = false } = {}) {
  const deel = (tau) => 1 - Math.exp(-dt / tau);
  const volg = deel(rustig ? 0.3 : 0.15);
  cam.x += (state.x - cam.x) * volg;
  cam.h += (Math.max(0, state.h) - cam.h) * volg;   // valt de slee in een kloof (h < 0), dan blijft de camera boven de grond
  // Op een route loopt de piste schuin weg van de middellijn: sta en kijk waar de eigen route daar ligt.
  // In de vlucht naar de andere route draait de camera mee naar de landingsplek.
  const { level, lucht: L } = state, hier = uitwijk(level, state.z);
  let kijk = 0, staart = 0;
  if (L?.over) {
    const glad = L.u * L.u * (3 - 2 * L.u), eigen = state.x - L.over * (1 - 2 * glad) * hier;
    kijk = 0.4 * (eigen - L.over * uitwijk(level, state.z + (1 - L.u) * I.schansDuur * state.v) - state.x);
  } else if (state.route) {
    kijk = state.route * (uitwijk(level, state.z + VOORUIT) - hier);
    staart = state.route * (uitwijk(level, state.z - ACHTER) - hier);
  }
  cam.kijk += (kijk - cam.kijk) * deel(0.25);
  cam.staart += (staart - cam.staart) * deel(0.25);
  cam.over += ((L?.over ? 1 : 0) - cam.over) * deel(L?.over ? 0.18 : 0.35);

  const vlucht = state.lucht !== null;
  // Harder dan de gewone vaart (lancering, turbo): de slee schiet van de camera weg en het beeld wordt wijder.
  const vaart = state.status === 'rijdt' ? Math.max(0, state.v / state.vast - 1) : 0;
  cam.terug += ((vlucht ? 1.5 : 0) + 3 * Math.min(1, vaart) - cam.terug) * deel(vaart > 0.5 ? 0.12 : 0.3);
  const extra = Math.max(Math.min(18, 20 * vaart), vlucht ? 4 : 0);
  cam.extra = rustig ? 0 : cam.extra + (extra - cam.extra) * deel(vaart > 0.5 ? 0.1 : 0.3);

  cam.schud = Math.max(0, cam.schud - dt);
  if (cam.schilden !== null && state.schilden < cam.schilden) cam.schud = SCHUDDUUR;
  if (!cam.weg && state.status === 'rijdt') cam.schud = SCHUDDUUR * state.kracht;
  cam.weg = state.status !== 'start';
  if (rustig) cam.schud = 0;
  cam.schilden = state.schilden;
  const tril = (0.15 * cam.schud) / SCHUDDUUR;

  // Hoogte telt vanaf het grondpunt van de slee, niet vanaf de piste onder de camera.
  // De hoogte is die van de eigen route (naarWereld telt de routehoogte op x mee).
  naarWereld(level, state.z - ACHTER - cam.terug, cam.x + cam.staart, 0, cam.positie);
  const achter = cam.positie.y;
  cam.positie.x += tril * Math.sin(cam.schud * 90);
  cam.positie.y = naarWereld(level, state.z, cam.x, 0, grond).y + BOVEN + OVER * cam.over + 0.45 * cam.h + tril * Math.cos(cam.schud * 70);
  // Op een steil stuk ligt de piste achter de slee hoger: blijf daar ruim boven. In de vlucht naar de andere route
  // ligt er land onder de camera (tot ruim 3 m boven de piste, zie maakHoogte in decor.js): daar nog hoger.
  cam.positie.y = Math.max(cam.positie.y, achter + 2.3 + 2.2 * cam.over);
  naarWereld(level, state.z + VOORUIT, cam.x + cam.kijk, 0.45 * cam.h, cam.kijkpunt);
  cam.beeldhoek = HOEK + cam.extra;
  return cam;
}
