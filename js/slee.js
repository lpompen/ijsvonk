// De twaalf sleeën (elk een eigen silhouet) en de rijder. Vooruit = -z, y = 0 is de sneeuw.
import * as THREE from './vendor/three.module.js';
import { Bouwer, rooster, blok, buis, staaf, balkTussen, sjabloon, materialen, glad, ruis } from './decor.js';

const { sin, cos, PI, abs, min, max, sign } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const STAAL = { cel: 'metaal', ruw: 0.22, metaal: 1 }, DONKER = { kleur: '#232a36', cel: 'metaal', ruw: 0.45, metaal: 0.7 }, RUBBER = { kleur: '#1b1e25', ruw: 0.85 };

// Rompvorm: superellips-doorsneden van neus (z0) naar achterkant (z1); met open = uitgesneden achterkant.
function romp({ z0, z1, br, bo, on, y = () => 0, m = 2.6, open = 0, nu = 22, nv = 24 }) {
  const extra = open ? 4 : 0, n = nu + extra;
  return rooster(n, nv, (u, v) => {
    const r = Math.round(u * n), t = min(1, r / nu), a = v * 2 * PI, c = cos(a), s = sin(a);
    let z = mix(z0, z1, t), f = 1;
    if (r > nu) { const k = r - nu; f = [0.9, 0.82, 0.76, 0][k - 1]; z = z1 - [0, 0.02, open, open][k - 1]; }
    return [sign(c) * Math.pow(abs(c), 2 / m) * br(t) * f, y(t) + sign(s) * Math.pow(abs(s), 2 / m) * (s > 0 ? bo(t) : on(t)) * f + (r > nu ? 0.0 : 0), z];
  }, { dicht: true });
}
// Vin of plaat: omtrek in (vooruit, omhoog), dikte langs x.
function vin(punten, dik, ronding = 0.012) {
  const s = new THREE.Shape(); s.moveTo(...punten[0]);
  for (const p of punten.slice(1)) p.length === 2 ? s.lineTo(...p) : s.bezierCurveTo(...p);
  const g = new THREE.ExtrudeGeometry(s, { depth: dik, bevelEnabled: true, bevelSize: ronding, bevelThickness: ronding, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -dik / 2); g.rotateY(PI / 2);
  const P = g.attributes.position, U = g.attributes.uv; g.computeBoundingBox();
  const { min: a, max: b } = g.boundingBox;
  for (let i = 0; i < P.count; i++) U.setXY(i, 1 - (P.getZ(i) - a.z) / (b.z - a.z), (P.getY(i) - a.y) / (b.y - a.y));
  return g;
}
const bout = (b, x, y, z, rot = [0, 0, 0]) => b.voeg(staaf(0.02, 0.017, 0.02, 6), { pos: [x, y, z], rot, ...STAAL });

// Geborstelde glijder met opgekrulde neus; steunen naar het onderstel.
function glijders(b, { x = 0.36, voor = -0.98, achter = 0.86, krul = 0.36, dik = 0.036, kleur, hoogte = 0.3, steunen = [-0.42, 0.12, 0.62], punt = 0 }) {
  for (const k of [-1, 1]) {
    const X = k * x, p = [[X, dik, achter], [X, dik * 0.8, 0.3], [X, dik * 0.8, -0.35], [X, 0.075, voor + 0.3], [X - k * punt * 0.4, krul * 0.55, voor + 0.05], [X - k * punt, krul, voor + 0.05 + krul * 0.24]];
    b.voeg(buis(p, dik, 30, 8), { ...STAAL, kleur: '#e8eef6' });
    b.voeg(buis(p.slice(0, 4).map(([a, c, d]) => [a, c + 0.05, d]), 0.026, 18, 6), { kleur, ruw: 0.35, metaal: 0.2 });
    for (const z of steunen) { balkTussen(b, [X, 0.05, z], [X * 0.72, hoogte, z + 0.05], 0.04, { ...DONKER }); bout(b, X + k * 0.02, 0.1, z, [0, 0, PI / 2]); bout(b, X * 0.78, hoogte - 0.03, z + 0.05, [0, 0, PI / 2]); }
  }
}
// Stuurbeugel waar de rijder zich aan vasthoudt.
function beugel(b, z, kleur) {
  b.voeg(buis([[-0.3, 0.66, z + 0.03], [-0.2, 0.69, z], [0, 0.7, z - 0.03], [0.2, 0.69, z], [0.3, 0.66, z + 0.03]], 0.02, 14, 8), STAAL);
  for (const k of [-1, 1]) { b.voeg(buis([[k * 0.17, 0.35, z - 0.2], [k * 0.18, 0.69, z]], 0.018, 4, 6), DONKER); b.voeg(staaf(0.031, 0.031, 0.15, 10), { pos: [k * 0.27, 0.672, z + 0.02], rot: [0, 0, PI / 2 - k * 0.12], kleur, ruw: 0.8 }); }
}
const zitting = (b, kleur) => b.voeg(blok(0.42, 0.09, 0.62, 0.04, 2), { pos: [0, 0.42, 0.26], kleur, cel: 'stof', ruw: 0.85 });
// Geveerde neus: bumper op twee bladveren.
function neus(b, z, kleur, w = 0.5) {
  for (const k of [-1, 1]) { b.voeg(buis([[k * 0.14, 0.27, z + 0.26], [k * 0.17, 0.33, z + 0.12], [k * 0.15, 0.25, z + 0.02], [k * 0.13, 0.28, z - 0.05]], 0.016, 12, 6), STAAL); }
  b.voeg(buis([[-w / 2, 0.24, z + 0.1], [-w / 3, 0.27, z - 0.03], [0, 0.28, z - 0.08], [w / 3, 0.27, z - 0.03], [w / 2, 0.24, z + 0.1]], 0.036, 18, 10), { kleur, ruw: 0.4 });
}

const VORMEN = {
  // Houten latten, hoge krullen, touw: de klassieker.
  start(c, g, K, A) {
    glijders(g, { x: 0.38, krul: 0.58, voor: -1.06, dik: 0.032, kleur: K, hoogte: 0.29 });
    for (let i = 0; i < 5; i++) c.voeg(blok(0.135, 0.045, 1.52 - 0.13 * abs(i - 2), 0.018), { pos: [(i - 2) * 0.155, 0.345, 0.05], cel: 'hout', kleur: '#ffd9ac', ruw: 0.6, uv: [1, 0.24] });
    for (const z of [-0.45, 0.12, 0.66]) { c.voeg(blok(0.84, 0.06, 0.085, 0.02), { pos: [0, 0.3, z], cel: 'hout', kleur: '#d8a878', ruw: 0.7, uv: [1, 0.24] }); for (let i = 0; i < 5; i++) bout(c, (i - 2) * 0.155, 0.372, z); }
    c.voeg(buis([[-0.38, 0.55, -0.93], [-0.2, 0.5, -1.0], [0, 0.49, -1.02], [0.2, 0.5, -1.0], [0.38, 0.55, -0.93]], 0.028, 14, 8), { cel: 'hout', kleur: '#e2b482', ruw: 0.6 });
    for (const k of [-1, 1]) c.voeg(buis([[k * 0.3, 0.52, -0.96], [k * 0.34, 0.42, -0.6], [k * 0.29, 0.6, -0.34], [k * 0.27, 0.67, -0.26]], 0.013, 16, 6), { kleur: A, ruw: 0.9 });
    c.voeg(buis([[-0.36, 0.37, 0.78], [-0.36, 0.56, 0.9], [0, 0.6, 0.93], [0.36, 0.56, 0.9], [0.36, 0.37, 0.78]], 0.025, 22, 8), { kleur: K, ruw: 0.4, metaal: 0.2 });
    beugel(c, -0.28, A); zitting(c, K);
  },
  // Ronde raketneus, straalring achter en twee schuine staartvlakken.
  komeet(c, g, K, A) {
    glijders(g, { x: 0.4, krul: 0.26, kleur: A, hoogte: 0.24 });
    c.voeg(romp({ z0: -1.12, z1: 0.92, br: t => 0.34 * Math.pow(sin(min(1, t * 1.9 + 0.02) * PI / 2), 0.7) * (1 - 0.18 * glad(0.7, 1, t)), bo: t => 0.17 * Math.pow(sin(min(1, t * 2 + 0.02) * PI / 2), 0.7) - 0.05 * glad(0.35, 0.5, t) * (1 - glad(0.8, 1, t)), on: t => 0.13 * Math.pow(sin(min(1, t * 2 + 0.02) * PI / 2), 0.6), y: () => 0.33, m: 2.2, open: 0.28 }),
      { kleur: K, ruw: 0.22, metaal: 0.25, tint: (k, p) => { if (p.z < -0.78) k.set(A); if (p.z > 0.72) k.set('#20252f'); } });
    c.voeg(new THREE.TorusGeometry(0.25, 0.05, 12, 30), { pos: [0, 0.34, 0.95], ...STAAL }); c.voeg(new THREE.TorusGeometry(0.17, 0.03, 10, 26), { pos: [0, 0.34, 0.9], kleur: A, gloei: 1.4 });
    for (const k of [-1, 1]) {
      c.voeg(vin([[-0.62, 0], [-0.1, 0], [-0.42, 0.3, -0.62, 0.55, -0.95, 0.66], [-0.86, 0.36], [-0.78, 0.2, -0.7, 0.1, -0.62, 0]], 0.03), { pos: [k * 0.27, 0.42, 0.2], rot: [0, 0, -k * 0.62], kleur: K, ruw: 0.25, metaal: 0.25, tint: (q, p) => { if (p.y > 0.74) q.set(A); } });
      c.voeg(buis([[k * 0.35, 0.36, -0.55], [k * 0.37, 0.38, 0], [k * 0.33, 0.37, 0.6]], 0.022, 14, 6), { kleur: A, ruw: 0.3 });
    }
    neus(c, -1.14, A, 0.42); beugel(c, -0.3, A); zitting(c, '#1f2836');
  },
  // Haai: spitse kop met tanden en kieuwen, borstvinnen opzij en een hoge staart.
  haai(c, g, K, A) {
    glijders(g, { x: 0.36, krul: 0.2, voor: -0.86, kleur: K, hoogte: 0.24 });
    c.voeg(romp({ z0: -1.24, z1: 0.98, br: t => mix(0.05, 0.38, glad(0, 0.34, t)) * (1 - 0.78 * glad(0.55, 1, t)), bo: t => mix(0.03, 0.2, glad(0, 0.3, t)) * (1 - 0.4 * glad(0.3, 0.5, t)) * (1 - 0.35 * glad(0.7, 1, t)), on: t => mix(0.05, 0.16, glad(0.05, 0.3, t)) * (1 - 0.4 * glad(0.6, 1, t)), y: t => 0.34 + 0.1 * glad(0.7, 1, t), m: 2 }),
      { kleur: K, ruw: 0.3, metaal: 0.1, tint: (k, p) => { if (p.y < 0.31 + 0.1 * glad(0.3, 1, p.z)) k.set(A); } });
    c.voeg(vin([[0.0, 0], [0.3, 0.02], [0.12, 0.2, -0.05, 0.5, -0.3, 0.62], [-0.2, 0.4, -0.14, 0.32, -0.2, 0.24], [-0.24, 0.12, -0.34, -0.02, -0.36, -0.16], [-0.16, -0.12, -0.06, -0.08, 0, 0]], 0.045, 0.02), { pos: [0, 0.48, 0.94], kleur: K, ruw: 0.3 });
    for (const k of [-1, 1]) {
      c.voeg(vin([[0.24, 0], [-0.1, 0], [-0.2, 0.12, -0.34, 0.26, -0.44, 0.42], [-0.14, 0.38, 0.14, 0.22, 0.24, 0]], 0.035, 0.015), { pos: [k * 0.32, 0.32, -0.28], rot: [0, 0, -k * 1.95], kleur: K, ruw: 0.3 });
      for (let i = 0; i < 3; i++) c.voeg(blok(0.02, 0.15, 0.028, 0.008, 1), { pos: [k * (0.325 + i * 0.012), 0.37, -0.62 + i * 0.075], rot: [0.25, 0, -k * 0.35], kleur: '#17202c' });
      c.voeg(new THREE.SphereGeometry(0.042, 12, 8), { pos: [k * 0.215, 0.445, -0.86], kleur: '#fff', ruw: 0.2 }); c.voeg(new THREE.SphereGeometry(0.026, 10, 8), { pos: [k * 0.242, 0.453, -0.885], kleur: '#0d1016', ruw: 0.05 });
      for (let i = 0; i < 6; i++) c.voeg(staaf(0.026, 0.001, 0.065, 5), { pos: [k * (0.035 + i * 0.033), 0.265, -1.15 + i * 0.05], rot: [PI, 0, 0], kleur: '#fff', ruw: 0.25 });
    }
    beugel(c, -0.3, A); zitting(c, '#1f2836');
  },
  // Hotrod: zijvlammen die achter hoog oplaaien en vier uitlaten.
  vlam(c, g, K, A) {
    glijders(g, { x: 0.42, krul: 0.3, voor: -0.92, dik: 0.042, kleur: A, hoogte: 0.24 });
    c.voeg(romp({ z0: -0.98, z1: 0.84, br: t => mix(0.2, 0.36, glad(0, 0.4, t)), bo: t => mix(0.05, 0.13, glad(0, 0.5, t)), on: t => mix(0.07, 0.13, glad(0, 0.3, t)), y: t => 0.31 + 0.03 * t, m: 4, open: 0.3 }), { kleur: K, ruw: 0.2, metaal: 0.3, tint: (k, p) => { if (p.z > 0.6) k.set('#1c2029'); } });
    c.voeg(blok(0.34, 0.17, 0.3, 0.05), { pos: [0, 0.43, -0.62], ...STAAL }); for (let i = 0; i < 4; i++) c.voeg(blok(0.37, 0.018, 0.27, 0.006, 1), { pos: [0, 0.38 + i * 0.038, -0.62], ...DONKER });
    c.voeg(staaf(0.1, 0.12, 0.09, 16), { pos: [0, 0.56, -0.62], ...STAAL });
    for (const k of [-1, 1]) {
      c.voeg(vin([[0.92, 0], [-0.86, 0], [-1.0, 0.24, -1.02, 0.5, -1.22, 0.74], [-1.0, 0.68, -0.84, 0.56, -0.74, 0.38], [-0.72, 0.5, -0.74, 0.58, -0.8, 0.66], [-0.56, 0.56, -0.42, 0.42, -0.36, 0.24], [-0.34, 0.32, -0.36, 0.4, -0.4, 0.46], [-0.16, 0.36, 0.02, 0.24, 0.12, 0.13], [0.4, 0.14, 0.7, 0.1, 0.92, 0]], 0.028, 0.01), { pos: [k * 0.39, 0.27, 0.0], rot: [0, 0, -k * 0.16], cel: 'vlam', kleur: K, ruw: 0.28, metaal: 0.1, gloei: 0.12, tint: (q, p, n, x, y) => q.lerp(new THREE.Color(A), glad(0.05, 0.6, y)) });
      for (const j of [0, 1]) { c.voeg(buis([[k * (0.2 + j * 0.1), 0.33, 0.3], [k * (0.22 + j * 0.13), 0.3, 0.75], [k * (0.25 + j * 0.16), 0.38 + j * 0.05, 1.06]], 0.045, 14, 10), STAAL); c.voeg(staaf(0.036, 0.036, 0.012, 12), { pos: [k * (0.25 + j * 0.16), 0.38 + j * 0.05, 1.062], rot: [PI / 2 - 0.25, 0, 0], kleur: '#ff9a30', gloei: 1.5 }); }
    }
    neus(c, -1.02, A, 0.6); beugel(c, -0.3, '#1b1e25'); zitting(c, '#1b1e25');
  },
  // Lynx: lage brede kat met oorpluimen op de achterbeugel, snorharen en klauwen op de glijders.
  lynx(c, g, K, A) {
    glijders(g, { x: 0.47, krul: 0.2, voor: -0.84, dik: 0.045, kleur: A, hoogte: 0.23 });
    for (const k of [-1, 1]) for (let i = -1; i < 2; i++) g.voeg(staaf(0.03, 0.002, 0.17, 7), { pos: [k * 0.47 + i * 0.055, 0.17, -0.94], rot: [-PI / 2 - 0.5, 0, 0], kleur: '#f7f2e6', ruw: 0.25 });
    c.voeg(romp({ z0: -0.98, z1: 0.86, br: t => mix(0.24, 0.43, glad(0, 0.35, t)) * (1 - 0.1 * glad(0.7, 1, t)), bo: t => mix(0.12, 0.14, t) * mix(0.7, 1, glad(0, 0.2, t)), on: () => 0.12, y: () => 0.31, m: 2.9, open: 0.24 }), { cel: 'vlek', kleur: K, ruw: 0.7, tint: (k, p) => { if (p.z < -0.86) k.set('#fff6e8'); if (p.z > 0.66) k.set('#2a2420'); } });
    c.voeg(blok(0.13, 0.07, 0.07, 0.03), { pos: [0, 0.38, -0.98], kleur: '#3a2a28', ruw: 0.4 });
    for (const k of [-1, 1]) {
      c.voeg(new THREE.SphereGeometry(0.052, 14, 10), { pos: [k * 0.16, 0.44, -0.88], kleur: A, gloei: 0.7, ruw: 0.15 }); c.voeg(blok(0.014, 0.075, 0.03, 0.005, 1), { pos: [k * 0.163, 0.445, -0.925], kleur: '#101010' });
      for (let i = 0; i < 3; i++) c.voeg(buis([[k * 0.12, 0.36 - i * 0.02, -0.98], [k * 0.34, 0.38 + (1 - i) * 0.05, -1.02], [k * 0.52, 0.36 + (1 - i) * 0.09, -0.94]], 0.007, 8, 4), { kleur: '#fff', ruw: 0.4 });
      c.voeg(buis([[k * 0.36, 0.36, 0.55], [k * 0.42, 0.52, 0.78], [k * 0.4, 0.62, 0.86]], 0.04, 12, 8), { kleur: K, cel: 'vlek', ruw: 0.7 });
      const oor = rooster(10, 14, (u, v) => { const a = v * 2 * PI, r = Math.pow(1 - u, 0.75); return [cos(a) * 0.125 * r + k * 0.05 * u * u, u * 0.34, sin(a) * 0.055 * r + (sin(a) > 0 ? -0.045 * r * abs(sin(a)) : 0)]; }, { dicht: true });
      c.voeg(oor, { pos: [k * 0.37, 0.58, 0.85], rot: [0.08, 0, -k * 0.2], cel: 'vlek', kleur: K, ruw: 0.8 });
      c.voeg(staaf(0.026, 0.002, 0.15, 6), { pos: [k * 0.462, 0.955, 0.865], rot: [0.05, 0, -k * 0.22], kleur: '#17130f', ruw: 0.95 });
    }
    c.voeg(buis([[-0.4, 0.6, 0.86], [0, 0.55, 0.9], [0.4, 0.6, 0.86]], 0.04, 16, 8), { kleur: K, cel: 'vlek', ruw: 0.7 });
    c.voeg(buis([[0, 0.36, 0.84], [0, 0.4, 1.02], [0, 0.55, 1.1], [0, 0.66, 1.05]], 0.05, 12, 8), { kleur: K, cel: 'vlek', ruw: 0.8, tint: (k, p) => { if (p.y > 0.56) k.set('#17130f'); } });
    beugel(c, -0.3, A); zitting(c, '#3a2f2a');
  },
  // Poolster: ring met lange sterpunten achter de rijder, kristallen vleugels.
  poolster(c, g, K, A) {
    glijders(g, { x: 0.4, krul: 0.44, voor: -1.06, kleur: A, hoogte: 0.25, punt: 0.12 });
    c.voeg(romp({ z0: -1.18, z1: 0.88, br: t => mix(0.015, 0.35, glad(-0.05, 0.62, t)), bo: t => mix(0.02, 0.15, glad(0, 0.4, t)) - 0.02 * glad(0.4, 0.6, t), on: t => mix(0.02, 0.13, glad(0, 0.35, t)), y: t => 0.33 + 0.04 * (1 - t) * (1 - t), m: 1.7, open: 0.26 }), { cel: 'ster', kleur: K, ruw: 0.18, metaal: 0.35, tint: (k, p) => { if (p.z > 0.7) k.set('#141d3c'); } });
    c.voeg(new THREE.TorusGeometry(0.4, 0.035, 10, 44), { pos: [0, 0.68, 0.92], kleur: A, ruw: 0.2, metaal: 0.8 });
    for (let i = 0; i < 8; i++) {
      if (i === 4) continue;
      const a = i * PI / 4, l = i % 2 ? 0.17 : 0.36;
      c.voeg(new THREE.OctahedronGeometry(1, 0), { pos: [sin(a) * (0.43 + l * 0.42), 0.68 + cos(a) * (0.43 + l * 0.42), 0.92], rot: [0, 0, -a], schaal: [0.06, l * 0.62, 0.04], kleur: i % 2 ? A : '#eaf6ff', ruw: 0.08, metaal: 0.2, gloei: i % 2 ? 0.35 : 0.55 });
    }
    for (const k of [-1, 1]) {
      for (let i = 0; i < 3; i++) c.voeg(new THREE.OctahedronGeometry(1, 0), { pos: [k * (0.46 + i * 0.07), 0.38 + i * 0.055, 0.0 + i * 0.25], rot: [-1.2, k * 0.42, -k * 0.7], schaal: [0.07, 0.34 - i * 0.05, 0.035], kleur: '#bfe6ff', ruw: 0.06, metaal: 0.2, gloei: 0.32 });
      c.voeg(buis([[k * 0.3, 0.4, 0.62], [k * 0.36, 0.5, 0.86]], 0.028, 5, 8), STAAL);
    }
    c.voeg(new THREE.OctahedronGeometry(0.075, 0), { pos: [0, 0.4, -1.2], schaal: [1, 1, 1.9], kleur: A, gloei: 1.2, ruw: 0.1 });
    beugel(c, -0.3, A); zitting(c, '#1b2550');
  },
  // IJspijl: lange spitse naald met een pijlpunt van ijs voorop en drie veren achter.
  ijspijl(c, g, K, A) {
    glijders(g, { x: 0.36, krul: 0.22, voor: -0.9, kleur: A, hoogte: 0.24 });
    c.voeg(romp({ z0: -1.3, z1: 0.9, br: t => 0.3 * min(1, 0.04 + t / 0.6) * (1 - 0.12 * glad(0.75, 1, t)), bo: t => mix(0.02, 0.15, glad(0, 0.5, t)) - 0.02 * glad(0.45, 0.6, t), on: t => mix(0.02, 0.12, glad(0, 0.45, t)), y: () => 0.33, m: 1.6, open: 0.26 }),
      { kleur: K, ruw: 0.32, metaal: 0.12, tint: (k, p) => { if (p.z < -0.95 || (p.z > -0.25 && p.z < -0.05)) k.set(A); if (p.z > 0.7) k.set('#16324e'); } });
    const ijs = { cel: 'ijs', ruw: 0.08, metaal: 0.1, gloei: 0.18 }, veer = { kleur: '#2f8fdc', ruw: 0.4, tint: (q, p, n, x, y, z) => { if (z > 0.3) q.set(A); } };   // witte achterrand
    const VEER = [[0.42, 0], [-0.26, 0], [-0.42, 0.2], [-0.32, 0.27], [-0.02, 0.27]];
    c.voeg(vin([[0.34, 0], [-0.22, 0.18], [-0.12, 0.05], [-0.2, 0]], 0.03), { pos: [0, 0.34, -1.12], ...ijs });
    c.voeg(vin(VEER, 0.016, 0.006), { pos: [0, 0.44, 0.74], ...veer });
    c.voeg(new THREE.TorusGeometry(0.1, 0.022, 8, 20), { pos: [0, 0.33, -0.88], schaal: [1.08, 0.64, 1], ...STAAL });
    for (const k of [-1, 1]) {
      c.voeg(vin([[0.34, 0], [-0.26, 0.25], [-0.14, 0.07], [-0.2, 0]], 0.03), { pos: [0, 0.33, -1.12], rot: [0, 0, -k * PI / 2], ...ijs });
      c.voeg(vin(VEER, 0.016, 0.006), { pos: [k * 0.27, 0.36, 0.74], rot: [0, 0, -k * 1.25], ...veer });
      c.voeg(buis([[k * 0.18, 0.34, -0.6], [k * 0.31, 0.34, 0], [k * 0.29, 0.34, 0.62]], 0.018, 14, 6), { kleur: A, ruw: 0.3 });
    }
    beugel(c, -0.3, A); zitting(c, '#1d3b5c');
  },
  // Bliksem: hoekige gele wig met zwarte flitsen op de flanken en twee gloeiende schichten achterop.
  bliksem(c, g, K, A) {
    glijders(g, { x: 0.42, krul: 0.28, voor: -0.94, dik: 0.04, kleur: K, hoogte: 0.24 });
    c.voeg(romp({ z0: -1.06, z1: 0.86, br: t => mix(0.14, 0.37, glad(0, 0.42, t)), bo: t => mix(0.04, 0.14, glad(0, 0.5, t)), on: t => mix(0.06, 0.12, glad(0, 0.3, t)), y: t => 0.31 + 0.03 * t, m: 5, open: 0.26 }),
      { kleur: K, ruw: 0.25, metaal: 0.15, tint: (k, p) => { if (p.z < -0.86 || p.z > 0.6) k.set(A); } });
    for (const k of [-1, 1]) {
      c.voeg(vin([[0.75, -0.02], [-0.27, 0.04], [-0.14, 0.15], [-0.56, 0.2], [-0.8, 0.5], [0.18, 0.32], [0.04, 0.21]], 0.03, 0.01), { pos: [k * 0.385, 0.2, 0.02], rot: [0, k * 0.14, -k * 0.1], kleur: A, ruw: 0.35 });
      // schicht dwars op de rijrichting, zodat je hem ook van achteren ziet
      c.voeg(vin([[-0.1, 0], [0, 0.28], [-0.12, 0.28], [0.04, 0.62], [0.2, 0.62], [0.1, 0.36], [0.22, 0.36]], 0.035, 0.01).rotateY(PI / 2), { pos: [k * 0.3, 0.46, 0.92], rot: [0, 0, -k * 0.3], schaal: [k, 1, 1], kleur: K, ruw: 0.2, gloei: 0.5 });
    }
    c.voeg(buis([[-0.36, 0.45, 0.9], [0, 0.4, 0.94], [0.36, 0.45, 0.9]], 0.035, 12, 8), { kleur: A, ruw: 0.4 });
    neus(c, -1.1, A, 0.56); beugel(c, -0.3, A); zitting(c, '#15171c');
  },
  // Orka: ronde zwarte kop met witte oogvlek en buik, hoge rugvin en een liggende staartvin.
  orka(c, g, K, A) {
    glijders(g, { x: 0.38, krul: 0.2, voor: -0.86, kleur: A, hoogte: 0.24 });
    const bol = (t, s) => Math.pow(sin(min(1, t * s + 0.004) * PI / 2), 0.6);
    c.voeg(romp({ z0: -1.14, z1: 1.0, br: t => 0.38 * bol(t, 2.6) * (1 - 0.74 * glad(0.58, 1, t)), bo: t => 0.21 * bol(t, 2.4) * (1 - 0.36 * glad(0.3, 0.5, t)) * (1 - 0.5 * glad(0.72, 1, t)), on: t => 0.15 * bol(t, 2.4) * (1 - 0.55 * glad(0.6, 1, t)), y: t => 0.34 + 0.09 * glad(0.72, 1, t), m: 2.2 }),
      { kleur: K, ruw: 0.22, metaal: 0.1, tint: (k, p) => { if (p.y < 0.3 + 0.1 * glad(0.5, 1, p.z) + 0.06 * glad(-0.7, -1.1, p.z)) k.set(A); else if (p.z > 0.56 && p.z < 0.74 && p.y > 0.42) k.set('#8a93a3'); } });
    c.voeg(new THREE.SphereGeometry(1, 10, 8), { pos: [0, 0.43, 1.0], schaal: [0.105, 0.072, 0.09], kleur: K, ruw: 0.22 });
    c.voeg(vin([[0.24, 0], [0.16, 0.3, 0.06, 0.56, -0.08, 0.68], [-0.16, 0.5, -0.16, 0.24, -0.22, 0]], 0.05, 0.02), { pos: [0, 0.47, 0.8], kleur: K, ruw: 0.25 });
    for (const k of [-1, 1]) {
      c.voeg(vin([[0.14, 0], [0.04, 0.16, -0.12, 0.34, -0.32, 0.44], [-0.24, 0.3, -0.16, 0.12, -0.12, 0]], 0.035, 0.015), { pos: [0, 0.43, 1.02], rot: [0, 0, -k * (PI / 2 - 0.12)], kleur: K, ruw: 0.25 });
      c.voeg(vin([[0.2, 0], [-0.14, 0], [-0.3, 0.1, -0.34, 0.3, -0.22, 0.4], [-0.06, 0.42, 0.14, 0.26, 0.2, 0]], 0.035, 0.015), { pos: [k * 0.33, 0.3, -0.3], rot: [0, 0, -k * 1.95], kleur: K, ruw: 0.25 });
      c.voeg(new THREE.SphereGeometry(1, 12, 8), { pos: [k * 0.25, 0.44, -0.74], rot: [0, k * 0.3, k * 0.5], schaal: [0.025, 0.05, 0.12], kleur: A, ruw: 0.3 });
      c.voeg(new THREE.SphereGeometry(0.036, 10, 8), { pos: [k * 0.2, 0.385, -0.93], kleur: '#fff', ruw: 0.2 }); c.voeg(new THREE.SphereGeometry(0.022, 10, 8), { pos: [k * 0.222, 0.39, -0.95], kleur: '#0d1016', ruw: 0.05 });
    }
    beugel(c, -0.3, A); zitting(c, '#22262f');
  },
  // Draak: geschubde kop met hoorns, tanden en gloeiende neusgaten, vleermuisvleugels en een pijlstaart.
  draak(c, g, K, A) {
    glijders(g, { x: 0.4, krul: 0.34, voor: -0.96, kleur: A, hoogte: 0.24, punt: 0.06 });
    const schub = { cel: 'vlek', kleur: K, ruw: 0.6 };
    c.voeg(romp({ z0: -0.96, z1: 0.9, br: t => mix(0.15, 0.38, glad(0, 0.4, t)) * (1 - 0.6 * glad(0.7, 1, t)), bo: t => mix(0.08, 0.15, glad(0, 0.4, t)) * (1 - 0.35 * glad(0.75, 1, t)), on: t => mix(0.09, 0.12, glad(0, 0.3, t)) * (1 - 0.3 * glad(0.75, 1, t)), y: t => 0.32 + 0.03 * glad(0.75, 1, t), m: 2.4 }),
      { ...schub, tint: (k, p) => { if (p.y < 0.26) k.set('#f1dc8c'); } });
    c.voeg(blok(0.36, 0.2, 0.36, 0.08, 2), { pos: [0, 0.34, -1.02], ...schub });                                   // schedel
    c.voeg(blok(0.26, 0.13, 0.3, 0.05), { pos: [0, 0.37, -1.27], ...schub });                                       // snuit
    c.voeg(blok(0.22, 0.05, 0.3, 0.02), { pos: [0, 0.265, -1.24], rot: [0.2, 0, 0], kleur: '#f1dc8c', ruw: 0.6 });  // onderkaak
    c.voeg(new THREE.SphereGeometry(1, 10, 8), { pos: [0, 0.345, 0.9], schaal: [0.16, 0.11, 0.1], ...schub });
    c.voeg(buis([[0, 0.33, 0.78], [0, 0.36, 1.0], [0, 0.5, 1.17], [0, 0.7, 1.14]], 0.055, 12, 8), schub);
    c.voeg(new THREE.OctahedronGeometry(1, 0), { pos: [0, 0.8, 1.11], rot: [-0.2, 0, 0], schaal: [0.11, 0.15, 0.035], kleur: A, ruw: 0.4, gloei: 0.15 });
    for (const [y, z] of [[0.5, -1.0], [0.47, -0.72], [0.49, -0.6], [0.5, -0.48]]) c.voeg(staaf(0.05, 0.001, 0.13, 4), { pos: [0, y, z], schaal: [0.45, 1, 1.2], kleur: A, ruw: 0.4 });
    for (const k of [-1, 1]) {
      c.voeg(new THREE.SphereGeometry(0.05, 12, 8), { pos: [k * 0.15, 0.45, -1.02], kleur: '#ffe14a', gloei: 0.8, ruw: 0.15 }); c.voeg(blok(0.014, 0.07, 0.03, 0.005, 1), { pos: [k * 0.156, 0.455, -1.066], kleur: '#101010' });
      c.voeg(new THREE.SphereGeometry(0.022, 8, 6), { pos: [k * 0.07, 0.435, -1.39], kleur: '#ff8a1c', gloei: 1.5 });
      c.voeg(staaf(0.04, 0.003, 0.34, 7), { pos: [k * 0.13, 0.545, -0.82], rot: [PI / 2 - 0.55, 0, -k * 0.25], kleur: '#f3ead2', ruw: 0.35 });
      for (let i = 0; i < 4; i++) c.voeg(staaf(0.018, 0.001, 0.055, 5), { pos: [k * 0.115, 0.285, -1.38 + i * 0.07], rot: [PI, 0, 0], kleur: '#fff', ruw: 0.25 });
      c.voeg(vin([[0.3, 0], [0.22, 0.28, 0.08, 0.5, -0.14, 0.6], [-0.2, 0.46, -0.32, 0.42, -0.46, 0.42], [-0.4, 0.32, -0.46, 0.2, -0.58, 0.16], [-0.48, 0.12, -0.42, 0.06, -0.4, 0]], 0.02, 0.008), { pos: [k * 0.37, 0.42, 0.3], rot: [0, 0, -k * 0.95], kleur: A, ruw: 0.5 });
      c.voeg(buis([[k * 0.37, 0.42, 0], [k * 0.614, 0.595, 0.1], [k * 0.777, 0.711, 0.26], [k * 0.858, 0.769, 0.44]], 0.022, 10, 6), { kleur: K, ruw: 0.5 });   // vleugelarm langs de voorrand
    }
    beugel(c, -0.3, A); zitting(c, '#2a3a22');
  },
  // Nachtvalk: zilveren haaksnavel, brede achterovergeveegde vleugels met slagpennen en een staartwaaier.
  nachtvalk(c, g, K, A) {
    glijders(g, { x: 0.38, krul: 0.24, voor: -0.9, kleur: A, hoogte: 0.24, punt: 0.08 });
    const zilver = { kleur: A, cel: 'metaal', ruw: 0.25, metaal: 0.9 };
    c.voeg(romp({ z0: -1.22, z1: 0.9, br: t => mix(0.012, 0.34, glad(0, 0.5, t)) * (1 - 0.2 * glad(0.7, 1, t)), bo: t => mix(0.012, 0.16, glad(0, 0.36, t)) - 0.03 * glad(0.36, 0.55, t), on: t => mix(0.012, 0.12, glad(0, 0.4, t)), y: t => 0.36 - 0.1 * (1 - glad(0, 0.14, t)), m: 2, open: 0.24 }),
      { kleur: K, ruw: 0.3, metaal: 0.3, tint: (k, p) => { if (p.z < -0.98) k.set(A); if (p.z > 0.7) k.set('#140d26'); } });
    for (const k of [-1, 1]) {
      c.voeg(new THREE.SphereGeometry(0.035, 12, 8), { pos: [k * 0.085, 0.4, -0.86], kleur: '#ffc531', gloei: 1, ruw: 0.15 }); c.voeg(new THREE.SphereGeometry(0.018, 8, 6), { pos: [k * 0.105, 0.403, -0.885], kleur: '#0d1016', ruw: 0.05 });
      c.voeg(blok(0.035, 0.022, 0.13, 0.008, 1), { pos: [k * 0.092, 0.44, -0.87], rot: [-0.3, 0, k * 0.45], kleur: '#140d26', ruw: 0.4 });   // wenkbrauw
      c.voeg(vin([[0.5, 0], [-0.7, 0.56], [-0.58, 0.47], [-0.68, 0.41], [-0.48, 0.34], [-0.58, 0.28], [-0.38, 0.2], [-0.48, 0.14], [-0.3, 0.07], [-0.4, 0]], 0.025, 0.01), { pos: [k * 0.3, 0.4, 0.1], rot: [0, 0, -k * 1.42], kleur: K, ruw: 0.35, metaal: 0.2, tint: (q, p, n, x, y) => { if (y > 0.3) q.set(A); } });
      c.voeg(buis([[k * 0.3, 0.4, -0.4], [k * 0.854, 0.484, 0.8]], 0.02, 4, 6), zilver);
    }
    for (const yaw of [-0.42, 0, 0.42]) c.voeg(vin([[0.1, -0.05], [0.1, 0.05], [-0.46, 0.09], [-0.56, 0], [-0.46, -0.09]], 0.02, 0.008), { pos: [0, 0.45, 0.86], rot: [-0.15, yaw, PI / 2], kleur: K, ruw: 0.35, tint: (q, p, n, x, y, z) => { if (z > 0.4) q.set(A); } });
    beugel(c, -0.3, A); zitting(c, '#1c1430');
  },
  // Gouden Vonk: gouden racer met spoiler, het vonkteken op de flanken en vonken die van de ijzers spatten.
  goudvonk(c, g, K, A) {
    const goud = { kleur: K, ruw: 0.26, metaal: 0.3 };   // meer metaal wordt zonder omgeving olijfgroen
    const vonk = (b, x, y, z, s, kleur) => { for (const r of [0, PI / 2]) b.voeg(new THREE.OctahedronGeometry(1, 0), { pos: [x, y, z], rot: [0, 0, r], schaal: [s * 0.22, s, s * 0.22], kleur, gloei: 1.3, ruw: 0.1 }); };
    glijders(g, { x: 0.4, krul: 0.4, voor: -1.0, kleur: K, hoogte: 0.25 });
    c.voeg(romp({ z0: -1.14, z1: 0.9, br: t => mix(0.05, 0.36, glad(0, 0.5, t)), bo: t => mix(0.03, 0.15, glad(0, 0.45, t)) - 0.02 * glad(0.4, 0.6, t), on: t => mix(0.04, 0.13, glad(0, 0.35, t)), y: () => 0.33, m: 3, open: 0.28 }),
      { ...goud, tint: (k, p) => { if (p.z < -0.96) k.set(A); if (p.z > 0.7) k.set('#2a1a0c'); } });
    c.voeg(blok(0.96, 0.035, 0.22, 0.015), { pos: [0, 0.81, 0.99], rot: [0.14, 0, 0], ...goud });                  // spoiler
    vonk(c, 0, 0.41, -1.17, 0.13, A);
    for (const k of [-1, 1]) {
      for (let i = 0; i < 3; i++) vonk(g, k * (0.4 + i * 0.05), 0.1 + i * 0.13, 0.96 + i * 0.14, 0.085 - i * 0.018, i % 2 ? '#ffe9a0' : A);
      c.voeg(staaf(0.14, 0.14, 0.02, 24), { pos: [k * 0.372, 0.37, 0.28], rot: [0, 0, PI / 2], cel: 'vonk', ruw: 0.4 });
      c.voeg(new THREE.TorusGeometry(0.14, 0.014, 6, 24), { pos: [k * 0.372, 0.37, 0.28], rot: [0, PI / 2, 0], ...goud });
      balkTussen(c, [k * 0.24, 0.42, 0.74], [k * 0.28, 0.8, 0.98], 0.035, DONKER);
      c.voeg(vin([[0.16, -0.08], [0.16, 0.06], [-0.18, 0.14], [-0.18, -0.08]], 0.02, 0.008), { pos: [k * 0.49, 0.81, 0.99], kleur: A, ruw: 0.3 });
      c.voeg(buis([[k * 0.3, 0.42, -0.6], [k * 0.36, 0.45, 0], [k * 0.35, 0.46, 0.7]], 0.02, 14, 6), { kleur: A, ruw: 0.3, gloei: 0.3 });
    }
    beugel(c, -0.3, A); zitting(c, '#3a2412');
  },
};

export function maakSlee(slee) {
  const naam = VORMEN[slee.vorm] ? slee.vorm : 'start', K = slee.kleur || '#2f7fe0', A = slee.accent || '#ff7a1a', mat = materialen();
  const [cg, gg] = sjabloon(`slee-${naam}-${K}-${A}`, () => { const c = new Bouwer(), g = new Bouwer(); VORMEN[naam](c, g, K, A); return [c.klaar(), g.klaar()]; });
  const groep = new THREE.Group(), chassis = new THREE.Group(), romp1 = new THREE.Mesh(cg, mat.ding), onder = new THREE.Mesh(gg, mat.ding);
  for (const m of [romp1, onder]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }
  chassis.add(romp1); groep.add(chassis, onder);
  groep.userData = { chassis, glijders: onder };
  return groep;
}

// Tegenstander in een race (2.1): slee met rijder als één eenvoudige vorm (~300 driehoeken, één tekenopdracht, geen schaduw)
// in de kleur van die speler. Een echte slee met rijder kost 13.000 driehoeken; dat past niet drie keer in het budget.
export function maakTegenstander(kleur) {
  const geo = sjabloon(`tegenstander-${kleur}`, () => {
    const b = new Bouwer(), doos = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    for (const k of [-1, 1]) {
      b.voeg(doos(0.07, 0.07, 1.9), { pos: [k * 0.38, 0.04, -0.05], ...DONKER });                       // glijders
      b.voeg(doos(0.06, 0.24, 1.1), { pos: [k * 0.38, 0.19, 0.05], ...DONKER });
      b.voeg(doos(0.17, 0.17, 0.72), { pos: [k * 0.18, 0.5, -0.2], rot: [0.12, 0, 0], kleur: '#232c3f', cel: 'stof', ruw: 0.85 });   // benen
      b.voeg(doos(0.11, 0.11, 0.6), { pos: [k * 0.3, 0.86, -0.02], rot: [0.75, 0, 0], kleur, cel: 'stof', ruw: 0.78 });              // armen
    }
    b.voeg(doos(0.84, 0.1, 1.5), { pos: [0, 0.34, 0.05], kleur, ruw: 0.4 });                              // slee
    b.voeg(staaf(0.24, 0.19, 0.62, 8), { pos: [0, 0.74, 0.3], rot: [-0.22, 0, 0], kleur, cel: 'stof', ruw: 0.72 });   // jas
    b.voeg(new THREE.SphereGeometry(0.19, 10, 7), { pos: [0, 1.24, 0.2], kleur: '#f3f7fc', ruw: 0.25 });  // helm
    return b.klaar();
  });
  return new THREE.Mesh(geo, materialen().ding);
}

// ---------------------------------------------------------------- rijder: één huid over losse botten, armen en benen met IK
const BOT = { bekken: 0, romp: 1, hoofd: 2, arm: [3, 5], onderarm: [4, 6], been: [7, 9], scheen: [8, 10] };
const L = { schouder: [0.215, 0.43], arm: 0.27, onderarm: 0.27, heup: [0.12, 0.02], been: 0.37, scheen: 0.36, hals: 0.55 };
const BIND = (() => {
  const v = (x, y, z = 0) => new THREE.Vector3(x, y, z), r = [];
  r[0] = v(0, 0); r[1] = v(0, 0.05); r[2] = v(0, L.hals);
  [-1, 1].forEach((k, i) => { r[3 + i * 2] = v(k * L.schouder[0], L.schouder[1]); r[4 + i * 2] = v(k * L.schouder[0], L.schouder[1] - L.arm); r[7 + i * 2] = v(k * L.heup[0], L.heup[1]); r[8 + i * 2] = v(k * L.heup[0], L.heup[1] - L.been); });
  return r;
})();

function rijderGeo() {
  const b = new Bouwer(), I4 = [], W4 = [];
  const deel = (geo, o, bot) => {        // bot: nummer, of (x, y, z) -> [a, b, gewicht van b]
    const van = b.pos.length / 3; b.voeg(geo, o);
    for (let i = van; i < b.pos.length / 3; i++) {
      if (typeof bot === 'number') { I4.push(bot, 0, 0, 0); W4.push(1, 0, 0, 0); continue; }
      const [p, q, w] = bot(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]); I4.push(p, q, 0, 0); W4.push(1 - w, w, 0, 0);
    }
  };
  const ell = (m, a) => [sign(cos(a)) * Math.pow(abs(cos(a)), 2 / m), sign(sin(a)) * Math.pow(abs(sin(a)), 2 / m)];
  // jas: brede schouders, smalle taille, doorgestikte banen die echt bol staan
  deel(rooster(33, 24, (u, v) => {
    const y = mix(-0.1, 0.56, u), a = v * 2 * PI + PI, [c, s] = ell(2.5, a);     // v = 0,5 is de rug (+z)
    const w = mix(0.205, 0.18, glad(0, 0.25, u)) + 0.075 * glad(0.3, 0.78, u) - 0.2 * glad(0.82, 1, u), d = mix(0.165, 0.14, glad(0, 0.25, u)) + 0.03 * glad(0.3, 0.7, u) - 0.095 * glad(0.84, 1, u);
    const bol = 1 + 0.055 * Math.pow(abs(sin(u * 8 * PI)), 0.6) * (1 - glad(0.86, 0.95, u)) + (u < 0.05 ? -0.12 * (1 - u / 0.05) : 0);
    return [s * w * bol, y, -c * d * bol + 0.012 * sin(u * PI)];
  }, { dicht: true }), { cel: 'jas', ruw: 0.72 }, (x, y) => [0, 1, glad(-0.06, 0.12, y)]);
  deel(new THREE.TorusGeometry(0.1, 0.042, 7, 18), { pos: [0, 0.545, 0], rot: [PI / 2, 0, 0], schaal: [1, 1, 1.4], kleur: '#e9f1fa', cel: 'stof', ruw: 0.9 }, 1);
  deel(new THREE.TorusGeometry(0.113, 0.05, 8, 20), { pos: [0, 0.572, 0.005], rot: [PI / 2 + 0.12, 0, 0], kleur: '#ff7a1a', cel: 'stof', ruw: 0.95 }, 1);   // sjaal om de hals
  // helm: schaal met kam, luchtgleuven, asymmetrische streep, brede spiegelende vizierstrook
  const H = 0.75, R = 0.178;
  deel(rooster(16, 26, (u, v) => {
    const a = v * 2 * PI, e = mix(-0.62, PI / 2, u), kam = 1 + 0.035 * Math.exp(-Math.pow(cos(a) * cos(e) * 7, 2)) * glad(0.1, 0.7, e), r = R * kam;
    return [cos(a) * cos(e) * r * 0.95, H + sin(e) * r * 1.02 - (e < -0.3 ? 0.012 : 0), sin(a) * cos(e) * r * 1.13];
  }, { dicht: true }), { kleur: '#f3f7fc', ruw: 0.22, tint: (k, p) => { const x = p.x + 0.035; if (abs(x) < 0.036 && p.y > H - 0.06) k.set('#1b49c8'); else if (p.x > 0.09 && p.y > H + 0.02) k.set('#1b49c8'); if (p.y < H - 0.075) k.set('#16202f'); } }, 2);
  for (const k of [-1, 1]) for (let i = 0; i < 2; i++) deel(new THREE.BoxGeometry(0.022, 0.016, 0.1), { pos: [k * (0.055 + i * 0.045), H + 0.163 - i * 0.026, 0.04], rot: [0.12, 0, -k * (0.3 + i * 0.3)], ...RUBBER }, 2);
  const band = (a0, a1, e0, e1, r, bol, o) => deel(rooster(3, 20, (u, v) => { const a = mix(a0, a1, v), e = mix(e0, e1, u), q = r + bol * sin(u * PI) * Math.pow(sin(v * PI), 0.3); return [sin(a) * cos(e) * q * 0.95, H + sin(e) * q * 1.02, -cos(a) * cos(e) * q * 1.13]; }), o, 2);
  band(-1.72, 1.72, -0.40, 0.36, R + 0.004, 0.012, { ...RUBBER });
  band(-1.62, 1.62, -0.33, 0.29, R + 0.012, 0.022, { kleur: '#ff8a1c', ruw: 0.05, metaal: 0.95, gloei: 0.16 });
  band(1.7, 4.58, -0.13, 0.09, R + 0.005, 0.006, { kleur: '#ff7a1a', cel: 'stof', ruw: 0.85 });
  deel(blok(0.075, 0.05, 0.02, 0.008, 1), { pos: [0, H - 0.008, R * 1.13 + 0.012], ...STAAL }, 2);
  deel(blok(0.15, 0.07, 0.05, 0.025, 1), { pos: [0, H - 0.115, -0.165], kleur: '#16202f', ruw: 0.6 }, 2);
  // armen en benen
  [-1, 1].forEach((k, i) => {
    const X = k * L.schouder[0], Y = L.schouder[1], lang = L.arm + L.onderarm, bo = [3 + i * 2, 4 + i * 2];
    deel(rooster(18, 10, (u, v) => {
      const a = v * 2 * PI, t = u * (lang + 0.05) - 0.05, vorm = t < 0 ? Math.sqrt(max(0, 1 - (t / 0.05) ** 2)) : 1;
      const r = (0.088 - 0.03 * glad(0, lang, t)) * vorm * (1 + 0.07 * Math.pow(abs(sin(t * 34)), 0.6)) * (t > lang - 0.03 ? 0.93 : 1);
      return [X + cos(a) * r, Y - t, sin(a) * r];
    }, { dicht: true }), { cel: 'stof', kleur: '#1b49c8', ruw: 0.78, tint: (q, p) => { const t = Y - p.y; if (k > 0 && t < 0.15) q.set('#e9f1fa'); else if (k < 0 && t > 0.17 && t < 0.23) q.set('#ff7a1a'); else if (t > 0.42) q.set('#12307f'); } }, (x, y) => [bo[0], bo[1], glad(-0.07, 0.07, Y - y - L.arm)]);
    const hy = Y - lang;               // handschoen: manchet, vuist, duim
    deel(staaf(0.052, 0.072, 0.1, 16), { pos: [X, hy - 0.0, 0], kleur: '#ff7a1a', cel: 'stof', ruw: 0.8 }, bo[1]);
    deel(blok(0.105, 0.12, 0.115, 0.045, 1), { pos: [X, hy - 0.09, 0], kleur: '#1a1f2b', cel: 'stof', ruw: 0.75 }, bo[1]);
    for (let f = 0; f < 4; f++) deel(blok(0.026, 0.05, 0.06, 0.012, 1), { pos: [X - 0.039 + f * 0.026, hy - 0.115, -0.058], rot: [0.3, 0, 0], kleur: '#262d3b', ruw: 0.7 }, bo[1]);
    deel(blok(0.035, 0.075, 0.045, 0.016, 1), { pos: [X - k * 0.062, hy - 0.07, -0.03], rot: [0.4, 0, k * 0.4], kleur: '#262d3b', ruw: 0.7 }, bo[1]);

    const BX = k * L.heup[0], BY = L.heup[1], bl = L.been + L.scheen, bb = [7 + i * 2, 8 + i * 2];
    deel(rooster(18, 10, (u, v) => {
      const a = v * 2 * PI, t = u * (bl + 0.09) - 0.09, vorm = t < 0 ? Math.sqrt(max(0, 1 - (t / 0.09) ** 2)) : 1;
      const r = (0.115 - 0.042 * glad(0, bl, t)) * vorm * (1 + 0.05 * ruis(t * 26, cos(a) * 2 + k)); return [BX + cos(a) * r, BY - t, sin(a) * r];
    }, { dicht: true }), { cel: 'stof', kleur: '#232c3f', ruw: 0.85, tint: (q, p) => { if ((p.x - BX) * k > 0.045) q.set('#ff7a1a'); } }, (x, y) => [bb[0], bb[1], glad(-0.09, 0.09, BY - y - L.been)]);
    deel(blok(0.13, 0.15, 0.07, 0.035, 1), { pos: [BX, BY - L.been - 0.01, -0.085], kleur: '#e9f1fa', ruw: 0.4 }, (x, y) => [bb[0], bb[1], 0.5]);
    const vy = BY - bl;                // laars met zool en gesp
    deel(staaf(0.075, 0.09, 0.17, 16), { pos: [BX, vy + 0.04, 0], kleur: '#e9f1fa', ruw: 0.55 }, bb[1]);
    deel(blok(0.135, 0.13, 0.28, 0.05, 2), { pos: [BX, vy - 0.07, -0.055], kleur: '#e9f1fa', ruw: 0.5, tint: (q, p) => { if (p.z < -0.14) q.set('#1b49c8'); } }, bb[1]);
    deel(blok(0.145, 0.04, 0.3, 0.018, 1), { pos: [BX, vy - 0.14, -0.055], ...RUBBER }, bb[1]);
    for (const y of [0.02, 0.08]) deel(blok(0.17, 0.022, 0.03, 0.008, 1), { pos: [BX, vy + y, -0.08], kleur: '#ff7a1a', ruw: 0.5 }, bb[1]);
  });
  const g = b.klaar();
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I4, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W4, 4));
  return g;
}

const OMLAAG = new THREE.Vector3(0, -1, 0);
export function maakRijder() {
  const mat = materialen(), groep = new THREE.Group(), botten = BIND.map(() => new THREE.Bone());
  const mesh = new THREE.SkinnedMesh(sjabloon('rijder', rijderGeo), mat.ding);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  groep.add(mesh, ...botten);
  mesh.bind(new THREE.Skeleton(botten, BIND.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z))), new THREE.Matrix4());
  const sjaalGeo = sjabloon('sjaal', () => {
    const b = [0, 1].map(i => rooster(4, 12, (u, v) => [v, (u - 0.5) * (0.105 + 0.03 * v), 0.0]));
    const n = b[0].attributes.position.count, kl = new Float32Array(n * 3), o = new THREE.Color('#ff7a1a'), w = new THREE.Color('#fff3e6');
    for (let i = 0; i < n; i++) (b[0].attributes.position.getX(i) * 6.99 % 2 > 1.35 || b[0].attributes.position.getX(i) > 0.93 ? w : o).toArray(kl, i * 3);
    b[0].setAttribute('color', new THREE.BufferAttribute(kl, 3)); return b[0];
  });
  const sjaal = [0.52, 0.4].map((l, i) => { const m = new THREE.Mesh(sjaalGeo, mat.stof); m.scale.set(l, 1, l * 0.55); m.castShadow = true; m.frustumCulled = false; m.userData.i = i; groep.add(m); return m; });

  const S = new THREE.Vector3(), T = new THREE.Vector3(), E = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), eu = new THREE.Euler(), HK = new THREE.Vector3();
  function ledemaat(a, b, l1, l2) {      // S = begin, T = doel, P = kant waar de knik heen wijst
    D.subVectors(T, S); let d = D.length(); const mx = (l1 + l2) * 0.998;
    if (d > mx) { D.multiplyScalar(mx / d); T.addVectors(S, D); d = mx; } D.normalize();
    const p = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(max(0, l1 * l1 - p * p));
    P.addScaledVector(D, -P.dot(D)).normalize();
    E.copy(S).addScaledVector(D, p).addScaledVector(P, h);
    botten[a].position.copy(S); botten[a].quaternion.setFromUnitVectors(OMLAAG, HK.subVectors(E, S).normalize());
    botten[b].position.copy(E); botten[b].quaternion.setFromUnitVectors(OMLAAG, HK.subVectors(T, E).normalize());
  }
  // h: {hang, hurk, armen, terug, tijd, onrust, kijk, werp}; alles 0..1 behalve hang en kijk (rad). werp loopt van 1 naar 0.
  function houding(h) {
    const zwaai = sin(h.tijd * 11), y = 0.52 - 0.05 * h.hurk + 0.28 * h.sta, z = 0.3 + 0.02 * h.terug - 0.16 * h.sta;
    const voor = 0.12 + 0.5 * h.hurk - 0.42 * h.terug - 0.16 * h.armen + 0.02 * sin(h.tijd * 2.1);
    Q.setFromEuler(eu.set(-voor * 0.35, 0, -h.hang * 0.4));
    botten[0].position.set(h.hang * 0.12, y, z); botten[0].quaternion.copy(Q);
    S.set(0, 0.05, 0).applyQuaternion(Q); botten[1].position.copy(botten[0].position).add(S);
    Q.setFromEuler(eu.set(-voor, h.kijk * 0.4, -h.hang - 0.05 * h.armen * zwaai)); botten[1].quaternion.copy(Q);
    const R = botten[1].position;
    S.set(0, L.hals - 0.05, 0).applyQuaternion(Q); botten[2].position.copy(R).add(S);
    for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1;
      S.set(k * L.schouder[0], L.schouder[1] - 0.05, 0).applyQuaternion(botten[1].quaternion).add(R);
      T.set(k * 0.27, 0.71, -0.27);        // handen aan de beugel
      T.z += 0.05 * h.terug; T.y += 0.02 * h.terug;
      HK.set(k * (0.42 + 0.06 * zwaai * k), 1.62 + 0.06 * zwaai + 0.28 * h.sta, z - 0.1 + 0.1 * cos(h.tijd * 11 + i)); T.lerp(HK, h.armen);
      if (i && h.werp) { const p = 1 - h.werp; HK.set(0.3, 1.6 - 0.5 * p, -0.75 * p); T.lerp(HK, Math.min(1, 5.2 * p * (1 - p))); }   // sneeuwbal: rechterarm zwaait van boven naar voren
      P.set(k * (0.9 + h.armen), mix(-0.7, 0.1, h.armen), 0.55);
      ledemaat(BOT.arm[i], BOT.onderarm[i], L.arm, L.onderarm + 0.09);
      S.set(k * L.heup[0], 0.0, 0).applyQuaternion(botten[0].quaternion).add(botten[0].position);
      T.set(k * mix(0.21, 0.19, h.hurk), 0.44, mix(-0.36, -0.12, h.sta)); P.set(k * 0.45, 1, -0.2);
      ledemaat(BOT.been[i], BOT.scheen[i], L.been, L.scheen);
    }
    botten[2].quaternion.setFromEuler(eu.set(-0.05 - voor * 0.25 + 0.12 * h.armen, h.kijk, -h.hang * 0.35 + 0.05 * h.onrust * sin(h.tijd * 23)));
    for (const m of sjaal) {               // sjaaleinden vertrekken achter in de nek
      const i = m.userData.i; S.set(i ? 0.05 : -0.04, L.hals - 0.045, 0.125).applyQuaternion(botten[1].quaternion).add(R); m.position.copy(S);
      m.rotation.set(0.35 * (i ? 1 : -1), -PI / 2 + (i ? 0.95 : 0.62) * h.vaart + (i ? 0.2 : -0.2), mix(-0.9, 0.3, h.vaart), 'YXZ');
    }
  }
  const rust = { hang: 0, hurk: 0, armen: 0, terug: 0, sta: 0, tijd: 0, onrust: 0, kijk: 0, vaart: 0 };
  houding(rust);
  return { groep, houding, sjaal };
}
