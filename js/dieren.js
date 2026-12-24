// Winterdieren op de piste. Ze kijken naar +z; de weergave draait ze in de looprichting. Poten zijn losse delen die om de heup zwaaien.
import * as THREE from './vendor/three.module.js';
import { Bouwer, buis, staaf, blok } from './decor.js';

const PI = Math.PI, ZWART = '#14161c';
const bol = (r, a = 12, b = 8) => new THREE.SphereGeometry(r, a, b);
const cm = (p, u) => {                 // vloeiend door de opgegeven waarden
  const t = u * (p.length - 1), i = Math.min(p.length - 2, Math.floor(t)), f = t - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
};
// Romp uit doorsneden [z, y, halve breedte, halve hoogte], rond gesloten.
function romp(s, nu = 16, nv = 14) {
  const k = [0, 1, 2, 3].map(j => s.map(q => q[j])), pos = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) {
    const u = i / nu, a = j / nv * 2 * PI;
    pos.push(Math.cos(a) * Math.max(0.004, cm(k[2], u)), cm(k[1], u) + Math.sin(a) * Math.max(0.004, cm(k[3], u)), cm(k[0], u));
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * nv + j, b = i * nv + (j + 1) % nv; idx.push(a, b, a + nv, b, b + nv, a + nv); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const RECHTOP = [-PI / 2, 0, 0];       // z wordt hoogte
const ogen = (b, x, y, z, r, wit) => { for (const k of [-1, 1]) { if (wit) b.voeg(bol(r * 1.5, 8, 6), { pos: [k * x, y, z], ruw: 0.5 }); b.voeg(bol(r, 8, 6), { pos: [k * (x + (wit ? r * 0.5 : 0)), y, z + (wit ? r * 0.9 : 0)], kleur: ZWART, ruw: 0.15 }); } };
const sjaal = (b, y, z, r, kleur, hel = 0) => { b.voeg(new THREE.TorusGeometry(r, r * 0.24, 7, 18), { pos: [0, y, z], rot: [PI / 2 + hel, 0, 0], kleur, cel: 'stof', ruw: 0.95 }); b.voeg(blok(r * 0.5, r * 1.5, 0.05, 0.02, 1), { pos: [r * 0.6, y - r * 0.7, z + r * 0.85], rot: [-0.25, 0, 0.15], kleur, cel: 'stof', ruw: 0.95 }); };

export const DIEREN = {
  pinguin: {
    aantal: [[-0.5, 0.75, 0.9], [0.1, -0.1, 1.05], [0.55, -0.95, 0.82]],   // drie op een rij: x, z, maat
    lijf() {
      const b = new Bouwer();
      b.voeg(romp([[0.06, 0, 0.13, 0.12], [0.2, -0.04, 0.31, 0.29], [0.5, -0.05, 0.36, 0.33], [0.82, 0, 0.26, 0.25], [0.98, 0, 0.2, 0.2], [1.12, -0.02, 0.215, 0.22], [1.28, -0.02, 0.15, 0.16], [1.34, -0.02, 0.01, 0.01]], 20, 16), { rot: RECHTOP, ruw: 0.55,
        tint: (k, p, n) => { const wang = p.y > 0.86 && p.y < 1.1 && Math.abs(p.x) > 0.1 && p.z > 0.02, buik = p.z > 0.05 && Math.abs(p.x) < 0.24 && p.y < 0.92; k.set(wang ? '#ffab1c' : buik ? '#f7fafc' : '#1d2433'); } });
      b.voeg(staaf(0.075, 0.008, 0.26, 8), { pos: [0, 1.1, 0.31], rot: [PI / 2 + 0.12, 0, 0], kleur: '#ff8a1c', ruw: 0.4 });
      ogen(b, 0.1, 1.18, 0.165, 0.028, true);
      for (const k of [-1, 1]) {
        b.voeg(romp([[0, 0, 0.02, 0.03], [0.15, 0, 0.05, 0.12], [0.4, 0, 0.045, 0.11], [0.6, 0, 0.01, 0.02]], 8, 8), { pos: [k * 0.32, 0.86, 0], rot: [PI / 2, k * -0.42, 0], kleur: '#1d2433', ruw: 0.6 });
        b.voeg(blok(0.17, 0.07, 0.3, 0.03, 1), { pos: [k * 0.14, 0.035, 0.1], rot: [0, k * 0.25, 0], kleur: '#ff8a1c', ruw: 0.6 });
      }
      sjaal(b, 0.92, 0, 0.225, '#e2352b');
      return b.klaar();
    },
  },
  zeehond: {
    aantal: [[0, 0, 1.15]],
    lijf() {
      const b = new Bouwer();
      b.voeg(romp([[-1.0, 0.1, 0.03, 0.03], [-0.75, 0.15, 0.13, 0.1], [-0.25, 0.3, 0.35, 0.28], [0.2, 0.36, 0.41, 0.34], [0.5, 0.52, 0.3, 0.31], [0.7, 0.7, 0.225, 0.24], [0.92, 0.76, 0.19, 0.185], [1.08, 0.72, 0.1, 0.1], [1.14, 0.71, 0.01, 0.01]], 26, 18), { ruw: 0.35,
        tint: (k, p) => { const vlek = Math.sin(p.x * 17 + p.z * 9) * Math.sin(p.z * 13 - p.x * 5 + p.y * 11) > 0.45; k.set(p.y < 0.22 || p.z > 0.93 ? '#dfe6ec' : vlek ? '#4c5a69' : '#8797a6'); } });
      ogen(b, 0.125, 0.84, 0.99, 0.042, false);
      b.voeg(bol(0.045, 8, 6), { pos: [0, 0.79, 1.12], schaal: [1.3, 0.9, 1], kleur: ZWART, ruw: 0.2 });
      for (const k of [-1, 1]) {
        b.voeg(romp([[0, 0, 0.05, 0.03], [0.2, 0, 0.12, 0.035], [0.45, 0, 0.09, 0.025], [0.55, 0, 0.01, 0.01]], 8, 10), { pos: [k * 0.3, 0.2, 0.3], rot: [0.25, k * 1.15, 0], kleur: '#6c7b8a', ruw: 0.4 });
        b.voeg(romp([[0, 0, 0.03, 0.02], [0.18, 0, 0.1, 0.025], [0.36, 0, 0.08, 0.02], [0.4, 0, 0.01, 0.01]], 8, 10), { pos: [k * 0.03, 0.12, -0.92], rot: [-0.15, PI - k * 0.4, 0], kleur: '#6c7b8a', ruw: 0.4 });
        for (let i = 0; i < 3; i++) b.voeg(staaf(0.006, 0.003, 0.22, 4), { pos: [k * 0.17, 0.71 + i * 0.03, 1.05], rot: [0, 0, k * (PI / 2 - 0.2 + i * 0.2)], kleur: '#f4f8fb' });
      }
      return b.klaar();
    },
  },
  rendier: {
    aantal: [[0, 0, 1.05]],
    heupen: [[-0.17, 0.95, 0.48, 0], [0.17, 0.95, 0.48, PI], [-0.17, 0.95, -0.52, PI], [0.17, 0.95, -0.52, 0]],
    lijf() {
      const b = new Bouwer(), bruin = (k, p) => { k.set(p.y < 0.86 ? '#cdb393' : p.z < -0.66 ? '#f3ece0' : '#7d5233'); };
      b.voeg(romp([[-0.78, 1.1, 0.02, 0.02], [-0.68, 1.1, 0.2, 0.22], [-0.3, 1.06, 0.3, 0.3], [0.15, 1.04, 0.31, 0.32], [0.5, 1.1, 0.26, 0.3], [0.68, 1.18, 0.14, 0.18], [0.74, 1.2, 0.01, 0.01]], 20, 16), { ruw: 0.9, tint: bruin });
      b.voeg(romp([[0, 0, 0.17, 0.2], [0.3, 0, 0.15, 0.18], [0.6, 0, 0.11, 0.13], [0.72, 0, 0.08, 0.09]], 10, 14), { pos: [0, 1.15, 0.5], rot: [-0.95, 0, 0], kleur: '#efe6d8', ruw: 0.95 });
      b.voeg(romp([[-0.2, 0.02, 0.02, 0.02], [-0.12, 0.02, 0.12, 0.13], [0.05, 0, 0.13, 0.14], [0.25, -0.05, 0.085, 0.09], [0.4, -0.07, 0.075, 0.075], [0.46, -0.07, 0.01, 0.01]], 16, 14), { pos: [0, 1.78, 0.98], rot: [0.12, 0, 0], ruw: 0.85, tint: (k, p) => k.set(p.z > 1.26 ? '#e9ddcc' : '#7d5233') });
      b.voeg(bol(0.068, 12, 8), { pos: [0, 1.7, 1.43], kleur: '#e8261c', ruw: 0.25, gloei: 0.5 });
      ogen(b, 0.115, 1.83, 1.06, 0.032, false);
      for (const k of [-1, 1]) {
        b.voeg(romp([[0, 0, 0.02, 0.02], [0.1, 0, 0.055, 0.025], [0.2, 0, 0.01, 0.01]], 6, 8), { pos: [k * 0.1, 1.86, 0.86], rot: [-0.3, k * 1.25, 0], kleur: '#8f6545', ruw: 0.9 });
        const g = { kleur: '#d9c3a0', ruw: 0.7 };
        b.voeg(buis([[k * 0.06, 1.9, 0.9], [k * 0.2, 2.12, 0.78], [k * 0.36, 2.35, 0.8], [k * 0.34, 2.66, 0.95]], 0.03, 12, 7), g);
        b.voeg(buis([[k * 0.19, 2.1, 0.78], [k * 0.2, 2.22, 0.98], [k * 0.17, 2.34, 1.12]], 0.022, 6, 6), g);
        b.voeg(buis([[k * 0.36, 2.35, 0.8], [k * 0.5, 2.5, 0.72], [k * 0.52, 2.68, 0.74]], 0.022, 6, 6), g);
        b.voeg(buis([[k * 0.37, 2.5, 0.86], [k * 0.24, 2.62, 0.82], [k * 0.2, 2.76, 0.86]], 0.02, 6, 6), g);
      }
      sjaal(b, 1.42, 0.7, 0.2, '#1f8f4d', 0.6);
      return b.klaar();
    },
    poot() {
      const b = new Bouwer();
      b.voeg(romp([[0.05, 0, 0.09, 0.11], [-0.2, 0, 0.085, 0.1], [-0.45, 0.01, 0.05, 0.055], [-0.8, 0, 0.04, 0.045], [-0.86, 0, 0.05, 0.06]], 12, 10), { rot: RECHTOP, ruw: 0.9, tint: (k, p) => k.set(p.y < -0.5 ? '#cdb393' : '#7d5233') });
      b.voeg(staaf(0.075, 0.055, 0.1, 10), { pos: [0, -0.9, 0.01], kleur: '#2b2320', ruw: 0.5 });
      return b.klaar();
    },
  },
  ijsbeer: {
    aantal: [[0, 0, 1.12]],
    heupen: [[-0.27, 0.72, 0.52, 0], [0.27, 0.72, 0.52, PI], [-0.27, 0.72, -0.55, PI], [0.27, 0.72, -0.55, 0]],
    lijf() {
      const b = new Bouwer(), vacht = { kleur: '#f6f1e4', ruw: 0.95 };
      b.voeg(romp([[-0.95, 0.95, 0.02, 0.02], [-0.85, 0.95, 0.3, 0.3], [-0.45, 0.98, 0.5, 0.48], [0.05, 0.95, 0.5, 0.46], [0.5, 0.98, 0.43, 0.44], [0.8, 1.06, 0.29, 0.31], [1.05, 1.12, 0.22, 0.23], [1.12, 1.12, 0.02, 0.02]], 22, 18), vacht);
      b.voeg(romp([[-0.24, 0, 0.02, 0.02], [-0.15, 0, 0.2, 0.2], [0.05, 0, 0.23, 0.22], [0.22, -0.05, 0.13, 0.125], [0.42, -0.07, 0.105, 0.1], [0.47, -0.07, 0.02, 0.02]], 16, 16), { pos: [0, 1.22, 1.16], ...vacht });
      b.voeg(bol(0.06, 10, 8), { pos: [0, 1.19, 1.63], schaal: [1.2, 0.85, 0.8], kleur: ZWART, ruw: 0.2 });
      ogen(b, 0.1, 1.31, 1.345, 0.032, false);
      for (const k of [-1, 1]) { b.voeg(bol(0.085, 10, 8), { pos: [k * 0.17, 1.43, 1.1], schaal: [1, 1, 0.55], ...vacht }); b.voeg(bol(0.05, 8, 6), { pos: [k * 0.17, 1.43, 1.135], schaal: [1, 1, 0.5], kleur: '#c9b7a5', ruw: 0.9 }); }
      b.voeg(bol(0.09, 8, 6), { pos: [0, 1.05, -0.95], ...vacht });
      sjaal(b, 1.1, 0.93, 0.29, '#2069d6', 1.2);
      return b.klaar();
    },
    poot() {
      const b = new Bouwer();
      b.voeg(romp([[0.1, 0, 0.17, 0.2], [-0.15, 0, 0.19, 0.21], [-0.45, 0, 0.14, 0.15], [-0.62, 0, 0.14, 0.15], [-0.7, 0, 0.12, 0.13]], 12, 12), { rot: RECHTOP, kleur: '#f1ebdc', ruw: 0.95 });
      b.voeg(blok(0.29, 0.14, 0.38, 0.06, 2), { pos: [0, -0.65, 0.07], kleur: '#f6f1e4', ruw: 0.95 });
      for (const x of [-0.08, 0, 0.08]) b.voeg(staaf(0.018, 0.004, 0.08, 5), { pos: [x, -0.67, 0.28], rot: [PI / 2, 0, 0], kleur: ZWART });
      return b.klaar();
    },
  },
};
