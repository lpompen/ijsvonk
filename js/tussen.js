// Vloeiend beeld tussen twee vaste rekenstappen. Zonder dit staat de slee op het ene beeld stil en springt hij het volgende dubbel.
import { TIK } from './config.js';

const mix = (a, b, f) => a + (b - a) * f;
const deel = (oud, nu, f) => (nu && oud && nu.u > oud.u ? { ...nu, u: mix(oud.u, nu.u, f) } : nu);

export const kiekje = (s) => ({ z: s.z, x: s.x, h: s.h, t: s.t, lucht: s.lucht && { u: s.lucht.u }, salto: s.salto && { u: s.salto.u } });

// Stand op deel f (0..1) tussen het kiekje van vóór de laatste stap en de stand van nu.
export function tussenstand(oud, s, f) {
  if (!oud || f >= 1) return s;
  return { ...s, z: mix(oud.z, s.z, f), x: mix(oud.x, s.x, f), h: mix(oud.h, s.h, f), t: mix(oud.t, s.t, f), lucht: deel(oud.lucht, s.lucht, f), salto: deel(oud.salto, s.salto, f) };
}

// Beeldtijden van een 60 Hz-scherm schommelen in de klok, niet op het scherm: rond af op hele stappen als het bijna klopt.
export function rustigeTijd(dt) {
  const n = Math.round(dt / TIK);
  return n > 0 && Math.abs(dt / TIK - n) < 0.13 ? n * TIK : dt;
}
