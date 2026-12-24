// Volgcamera (spec §8). Puur: geeft positie, kijkpunt (wereld) en verticale beeldhoek (graden).
import { middellijn, naarWereld } from './baan.js';

const ACHTER = 7;
const BOVEN = 3.4;
const VOORUIT = 14;
const HOEK = 60;
const SCHUDDUUR = 0.25;

const grond = {};

export function nieuweCamera() {
  return {
    positie: { x: 0, y: BOVEN, z: ACHTER }, kijkpunt: { x: 0, y: 0, z: -VOORUIT }, beeldhoek: HOEK,
    x: 0, h: 0, terug: 0, extra: 0, schud: 0, schilden: null, weg: false,
  };
}

// Werkt cam bij en geeft hem terug. opties.rustig: geen schudden, geen extra beeldhoek, trager volgen.
export function stapCamera(cam, state, dt, { rustig = false } = {}) {
  const deel = (tau) => 1 - Math.exp(-dt / tau);
  const volg = deel(rustig ? 0.3 : 0.15);
  cam.x += (state.x - cam.x) * volg;
  cam.h += (state.h - cam.h) * volg;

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
  naarWereld(state.level, state.z - ACHTER - cam.terug, cam.x, 0, cam.positie);
  cam.positie.x += tril * Math.sin(cam.schud * 90);
  cam.positie.y = middellijn(state.level, state.z, grond).y + BOVEN + 0.45 * cam.h + tril * Math.cos(cam.schud * 70);
  // Op een steil stuk ligt de piste achter de slee hoger: blijf daar ruim boven.
  cam.positie.y = Math.max(cam.positie.y, middellijn(state.level, state.z - ACHTER - cam.terug, grond).y + 2.3);
  naarWereld(state.level, state.z + VOORUIT, cam.x, 0.45 * cam.h, cam.kijkpunt);
  cam.beeldhoek = HOEK + cam.extra;
  return cam;
}
