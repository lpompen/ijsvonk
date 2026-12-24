// Baanvorm (spec §7), alleen voor het beeld. De simulatie rekent met de rechte (z, x, h).
// Wereldassen zoals three.js: x = rechts, y = omhoog, vooruit = -z.
// hoek = koers (rad, + is naar rechts; een object dat naar -z kijkt krijgt rotation.y = -hoek).
// helling = rad, negatief is bergaf.
// shortcut: z is de vooruit-as in plaats van echte booglengte (hooguit ~10% verschil in de scherpste bocht);
// booglengte tabelleren als het beeld in bochten zichtbaar versnelt.

const RECHT = 15; // eerste meters recht
const INLOOP = 70; // daarna vloeiend de bochten in

export function middellijn(level, z, uit = {}) {
  const s = Math.max(0, z - RECHT);
  const u = Math.min(1, s / INLOOP);
  const w = u * u * (3 - 2 * u);
  const dw = (6 * u * (1 - u)) / INLOOP;

  const uitslag = (3 + (6 * (level.n - 1)) / 39) * (level.n % 2 ? 1 : -1);
  const L1 = 55 + ((level.n * 7) % 5) * 5; // golflengte in m per radiaal, nooit onder 45
  const L2 = 45;
  const bocht = 0.7 * Math.sin(s / L1) + 0.3 * Math.sin(s / L2);
  const dbocht = (0.7 / L1) * Math.cos(s / L1) + (0.3 / L2) * Math.cos(s / L2);

  const golf = 0.5 * Math.sin(s / 20);
  const dgolf = 0.025 * Math.cos(s / 20);

  uit.x = uitslag * w * bocht;
  uit.y = -0.12 * z + w * golf;
  uit.hoek = Math.atan(uitslag * (dw * bocht + w * dbocht));
  uit.helling = Math.atan(-0.12 + dw * golf + w * dgolf);
  return uit;
}

const lijnpunt = {};

export function naarWereld(level, z, x = 0, h = 0, uit = {}) {
  const m = middellijn(level, z, lijnpunt);
  uit.x = m.x + x * Math.cos(m.hoek);
  uit.y = m.y + h;
  uit.z = -(z - x * Math.sin(m.hoek));
  uit.hoek = m.hoek;
  uit.helling = m.helling;
  return uit;
}
